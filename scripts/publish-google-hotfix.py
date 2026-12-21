import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

repo = os.environ["GITHUB_REPOSITORY"]
assert repo == "kienit2407/rust-movie"
ci_sha = os.environ["GITHUB_SHA"]
directory = Path(sys.argv[1])
metadata_name = "latest-google-login-patch.json"

def gh(*args):
    return subprocess.check_output(["gh", *args], text=True)

def release():
    result = json.loads(gh("api", f"repos/{repo}/releases/tags/v1.0.11"))
    assert result["tag_name"] == "v1.0.11" and not result["draft"]
    return result

def asset_map(result):
    return {item["name"]: item for item in result["assets"]}

def sha256(path):
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()

def rename(asset_id, new_name):
    result = json.loads(gh("api", "-X", "PATCH", f"repos/{repo}/releases/assets/{asset_id}", "-f", f"name={new_name}"))
    assert result["name"] == new_name

tag = json.loads(gh("api", f"repos/{repo}/git/ref/tags/v1.0.11"))
assert tag["object"]["type"] == "tag" and tag["object"]["sha"] == "736f7ae6b4cb6a585e68f23566e0cb101ea2bc49"
record = release()
old = asset_map(record)
assert "latest.json" in old and "latest-before-google-patch.json" not in old
for file in sorted(directory.iterdir()):
    if file.name in old:
        assert old[file.name]["digest"] == sha256(file), file.name
    else:
        gh("release", "upload", "v1.0.11", str(file), "--repo", repo)
staged = asset_map(release())
for file in directory.iterdir():
    assert staged[file.name]["state"] == "uploaded" and staged[file.name]["digest"] == sha256(file)
for entry in json.loads((directory / metadata_name).read_text())["platforms"].values():
    name = entry["url"].rsplit("/", 1)[1]
    assert staged[name]["browser_download_url"] == entry["url"]

# Keep a copy of the old signed manifest as a fallback. Switch only after all new
# files are uploaded and their checksums agree with the verified build artifacts.
backup_name = "latest-before-google-patch.json"
rename(staged["latest.json"]["id"], backup_name)
try:
    rename(staged[metadata_name]["id"], "latest.json")
except Exception:
    observed = asset_map(release())
    if "latest.json" not in observed:
        rename(staged["latest.json"]["id"], "latest.json")
    raise

published = asset_map(release())
assert published["latest.json"]["digest"] == sha256(directory / metadata_name)
notes = f"""### Bản vá đăng nhập Google · 1.0.11

Popup đăng nhập tự đóng sau khi ứng dụng nhận phiên. App cũ hơn 1.0.11 nhận gói đã vá qua **Khởi động lại để cập nhật**. Nếu đã cài 1.0.11 gốc, tải và cài tay một lần.

- [Mac Apple Silicon](https://github.com/{repo}/releases/download/v1.0.11/rust-movie-1.0.11-google-login-patch-macos-aarch64.dmg)
- [Mac Intel](https://github.com/{repo}/releases/download/v1.0.11/rust-movie-1.0.11-google-login-patch-macos-x86_64.dmg)
- [Windows EXE](https://github.com/{repo}/releases/download/v1.0.11/Google-Login-Patch-Rust.Movie_1.0.11_x64-setup.exe) · [Windows MSI](https://github.com/{repo}/releases/download/v1.0.11/Google-Login-Patch-Rust.Movie_1.0.11_x64_en-US.msi)
- [SHA256 cho bản vá](https://github.com/{repo}/releases/download/v1.0.11/SHA256SUMS-google-login-patch.txt) · [Mã nguồn bản vá](https://github.com/{repo}/commit/{ci_sha})

Các file không ghi bản vá ở dưới thuộc build gốc; chỉ cần tải một bộ cài đúng máy.

"""
note_file = directory / ".release-notes"
note_file.write_text(notes + record["body"])
gh("release", "edit", "v1.0.11", "--repo", repo, "--notes-file", str(note_file))
note_file.unlink()
print("Verified and published all four signed Google login hotfix targets as 1.0.11.")
