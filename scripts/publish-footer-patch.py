import hashlib
import json
import os
from pathlib import Path
import subprocess

tag = "v1.0.14"
repo = os.environ["GITHUB_REPOSITORY"]
assert repo == "kienit2407/rust-movie"
api = f"repos/{repo}/releases"
directory = Path("release-files")
backup = "before-footer-patch-"
stage = "staged-footer-patch-"

def gh(*args):
    return subprocess.check_output(["gh", *args], text=True)

def release():
    record = json.loads(gh("api", f"{api}/tags/{tag}"))
    assert record["tag_name"] == tag and not record["draft"] and not record["prerelease"] and not record.get("immutable")
    return record

def assets():
    return {a["name"]: a for a in release()["assets"]}

def rename(asset_id, name):
    found = json.loads(gh("api", "-X", "PATCH", f"{api}/assets/{asset_id}", "-f", f"name={name}"))
    assert found["name"] == name

def digest(file):
    return "sha256:" + hashlib.sha256(file.read_bytes()).hexdigest()

def verify_mappings(files, mapping, prefix):
    for name, file in files.items():
        asset = mapping[prefix + name]
        assert asset["state"] == "uploaded" and asset["digest"] == digest(file), name

tag_ref = json.loads(gh("api", f"repos/{repo}/git/ref/tags/{tag}"))["object"]
assert tag_ref["type"] == "tag"
target = json.loads(gh("api", f"repos/{repo}/git/tags/{tag_ref['sha']}"))["object"]
assert target["type"] == "commit" and target["sha"] == "239f50baf82ea9c580457cd64d34f05ecba14b0a"
record = release()
original = {a["name"]: a for a in record["assets"]}
patch_files = {f.name: f for f in directory.iterdir() if f.is_file()}
assert len(patch_files) == 14, sorted(patch_files)
assert set(patch_files) == set(original), (sorted(patch_files), sorted(original))
manifest = json.loads(patch_files["latest.json"].read_text())
assert manifest["version"] == "1.0.14" and len(manifest["platforms"]) == 5
for entry in manifest["platforms"].values():
    assert entry["url"].startswith(f"https://github.com/{repo}/releases/download/{tag}/")
    artifact = entry["url"].rsplit("/", 1)[1]
    assert entry["signature"] == patch_files[artifact + ".sig"].read_text().strip()
tmp = Path("staged")
tmp.mkdir()
for name, file in patch_files.items():
    staged = tmp / (stage + name)
    staged.write_bytes(file.read_bytes())
    gh("release", "upload", tag, str(staged), "--repo", repo)
staged = assets()
verify_mappings(patch_files, staged, stage)

# Switch only after every signed download is available. Always move the updater
# manifest last, and restore the original asset IDs if a rename fails.
order = sorted(set(patch_files) - {"latest.json"}) + ["latest.json"]
try:
    for name in order:
        rename(original[name]["id"], backup + name)
        rename(staged[stage + name]["id"], name)
    verify_mappings(patch_files, assets(), "")
except Exception:
    by_id = {a["id"]:a["name"] for a in assets().values()}
    for name in reversed(order):
        new_id = staged[stage + name]["id"]
        old_id = original[name]["id"]
        if by_id[new_id] == name: rename(new_id, stage + name)
        if by_id[old_id] != name: rename(old_id, name)
    raise

sha = subprocess.check_output(["git", "rev-parse", "HEAD^"], text=True).strip()
note = Path("patched-notes.md")
note.write_text(
    "### Bản vá 1.0.14\n\n"
    "- Sửa khoảng trống dưới footer khi mở thẳng đến bình luận từ liên kết phim trên macOS và Windows.\n"
    "- Nếu đã cài 1.0.14 trước bản vá, tải và cài lại một lần vì số phiên bản không đổi.\n"
    f"- [Mã nguồn bản vá](https://github.com/{repo}/commit/{sha}).\n\n"
    + record["body"]
)
gh("release", "edit", tag, "--repo", repo, "--notes-file", str(note))
# Remove only the exact original asset IDs whose names were successfully replaced.
for name in order:
    gh("api", "-X", "DELETE", f"{api}/assets/{original[name]['id']}")
verify_mappings(patch_files, assets(), "")
