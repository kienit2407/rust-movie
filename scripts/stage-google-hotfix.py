import hashlib
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import quote, unquote

source, output = map(Path, sys.argv[1:])
output.mkdir()
metadata = json.loads((source / "latest.json").read_text())
assert metadata["version"] == "1.0.11"
platforms = metadata["platforms"]
assert set(platforms) == {
    "darwin-aarch64", "darwin-x86_64",
    "windows-x86_64", "windows-x86_64-nsis", "windows-x86_64-msi",
}
originals = {}
for file in sorted(source.iterdir()):
    if file.name.startswith("rust-movie-1.0.11-") or file.name.startswith("rust-movie-portable-1.0.11-"):
        name = file.name.replace("1.0.11-", "1.0.11-google-login-patch-", 1)
    elif file.name.startswith("Rust.Movie_1.0.11_"):
        name = "Google-Login-Patch-" + file.name
    else:
        assert file.name == "latest.json", file.name
        continue
    originals[file.name] = name
    shutil.copyfile(file, output / name)

assert len(originals) == 12
for entry in platforms.values():
    base, original = entry["url"].rsplit("/", 1)
    assert base == "https://github.com/kienit2407/rust-movie/releases/download/v1.0.11"
    original = unquote(original)
    assert (source / (original + ".sig")).read_text().strip() == entry["signature"]
    entry["url"] = base + "/" + quote(originals[original])
(output / "latest-google-login-patch.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n")
(output / "SHA256SUMS-google-login-patch.txt").write_text("".join(
    f"{hashlib.sha256((output / name).read_bytes()).hexdigest()}  {name}\n"
    for name in sorted(originals.values())
))
