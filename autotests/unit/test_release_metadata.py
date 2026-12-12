import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_package_and_lockfile_root_versions_match():
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    lockfile = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))

    assert package["version"] == lockfile["version"]
    assert package["version"] == lockfile["packages"][""]["version"]
