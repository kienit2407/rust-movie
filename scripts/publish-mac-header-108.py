"""Publish the one-off v1.0.8 macOS header patch without moving the tag."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlencode

REPO = "kienit2407/rust-movie"
RELEASE = "/releases/489204317"
TAG = "/git/ref/tags/v1.0.8"
TAG_OBJECT = "fd85368dd19864047c5caec244c7bc0632fe2f88"
BASE_COMMIT = "592045efa103433f9509820162f0343c2f2bc7dd"
MARKER = "Sửa header cửa sổ macOS"
MAC = {
    f"rust-movie-1.0.8-macos-{arch}.dmg"
    for arch in ("aarch64", "x86_64")
} | {
    f"rust-movie-portable-1.0.8-macos-{arch}.zip"
    for arch in ("aarch64", "x86_64")
}
CHECKSUM = "SHA256SUMS.txt"


def fetch(url, *, method="GET", payload=None, upload=None, file=None, auth=False):
    args = ["curl", "-fsS", "--max-time", "90", "-X", method, url]
    credential = None
    if auth:
        args += ["--config", "-", "-H", "Accept: application/vnd.github+json"]
        credential = f'header = "Authorization: Bearer {os.environ["GH_TOKEN"]}"\n'.encode()
    else:
        args += ["-L"]
    if payload is not None:
        args += ["-H", "Content-Type: application/json", "--data-binary", json.dumps(payload)]
    if upload:
        args += ["-H", "Content-Type: application/octet-stream", "--data-binary", f"@{upload}"]
    if file:
        args += ["-o", str(file)]
    result = subprocess.check_output(args, input=credential)
    return json.loads(result) if result else None


def api(path, **kwargs):
    if path.startswith("https://"):
        assert path.startswith(f"https://uploads.github.com/repos/{REPO}/")
        url = path
    else:
        url = f"https://api.github.com/repos/{REPO}{path}"
    return fetch(url, auth=True, **kwargs)


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def rename(asset, name):
    api(f'/releases/assets/{asset["id"]}', method="PATCH", payload={"name": name})


def remove(asset):
    api(f'/releases/assets/{asset["id"]}', method="DELETE")


def main():
    assert os.environ["GITHUB_REPOSITORY"] == REPO
    assert os.environ["GITHUB_REF"] == "refs/heads/release/macos-header-v1.0.8"
    sha = os.environ["GITHUB_SHA"]
    tag = api(TAG)["object"]
    assert tag["sha"] == TAG_OBJECT and api(f"/git/tags/{TAG_OBJECT}")["object"]["sha"] == BASE_COMMIT
    release = api(RELEASE)
    assert not release["draft"] and not release["immutable"] and release["tag_name"] == "v1.0.8"
    notes = release["body"]
    if MARKER in notes:
        print("Header patch already published; nothing changed.")
        return
    old = {a["name"]: a for a in release["assets"]}
    assert set(old) == MAC | {CHECKSUM, "Rust.Movie_1.0.8_x64-setup.exe", "Rust.Movie_1.0.8_x64_en-US.msi"}
    names = [*sorted(MAC), CHECKSUM]
    untouched = set(old) - set(names)
    with tempfile.TemporaryDirectory(prefix="rustmovie-mac-publish-") as folder:
        temp = Path(folder)
        files = {name: Path("out") / name for name in MAC}
        checks = {name: old[name]["digest"].removeprefix("sha256:") for name in untouched}
        checks.update({name: digest(file) for name, file in files.items()})
        files[CHECKSUM] = temp / "new-checksums"
        files[CHECKSUM].write_text("".join(f"{value}  {name}\n" for name, value in sorted(checks.items())))
        remote = release["upload_url"].split("{", 1)[0]
        patch_notes = (
            f"\n- **{MARKER}:** ba nút cửa sổ không còn nằm đè lên nội dung; "
            "thanh cửa sổ vẫn kéo được ở trang xem phim. "
            f"[Mã nguồn bản vá](https://github.com/{REPO}/commit/{sha})."
        )
        new_notes = notes.replace("### Bản vá bộ cài macOS v1.0.8", "### Bản vá bộ cài macOS v1.0.8" + patch_notes, 1)
        assert new_notes != notes
        staged, swaps = {}, []
        edited_notes = False
        try:
            for name in names:
                new = api(remote + "?" + urlencode({"name": f"header-stage-{name}"}), method="POST", upload=files[name])
                staged[name] = new
                assert new["state"] == "uploaded" and new["digest"] == f"sha256:{digest(files[name])}"
            for name in names:
                rename(old[name], f"header-backup-{name}")
                swaps.append((name, False))
                rename(staged[name], name)
                swaps[-1] = (name, True)
            current = {a["name"]: a for a in api(RELEASE)["assets"]}
            for name in untouched:
                assert current[name]["id"] == old[name]["id"] and current[name]["digest"] == old[name]["digest"]
            for name in names:
                assert current[name]["id"] == staged[name]["id"]
                actual = temp / "download"
                fetch(current[name]["browser_download_url"] + "?header=" + sha[:12], file=actual)
                assert digest(actual) == digest(files[name])
            assert api(TAG)["object"] == tag
            updated = api(RELEASE, method="PATCH", payload={"body": new_notes})
            edited_notes = True
            assert MARKER in updated["body"]
        except Exception:
            if edited_notes:
                api(RELEASE, method="PATCH", payload={"body": notes})
            for name, moved in reversed(swaps):
                if moved:
                    rename(staged[name], f"header-stage-{name}")
                rename(old[name], name)
            for asset in staged.values():
                remove(asset)
            raise
        for name in names:
            remove(old[name])
        print(f"Verified all Mac downloads; tag and Windows unchanged: {release['html_url']}")


if __name__ == "__main__":
    main()
