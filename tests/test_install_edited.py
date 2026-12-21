"""The edit check reads every file of the manifest: no earlier entry and no byte order hides an edit."""

from pathlib import Path

import pytest

import install


@pytest.mark.parametrize("first", ["unchanged", "deleted"])
def test_an_edit_after_an_unchanged_or_deleted_preset_is_reported(tmp_path: Path, first: str) -> None:
    src, dest, state = tmp_path / "out", tmp_path / "default", tmp_path / "state"
    src.mkdir()
    state.mkdir()
    for name in ("a.json", "b.json"):
        _ = (src / name).write_text('{"v": "5"}\n', encoding="utf-8")
    _ = install.install("orca", src, dest, state)
    if first == "deleted":
        (dest / "a.json").unlink()
    # "1" sorts before "5": the edited file is the smaller one.
    _ = (dest / "b.json").write_text('{"v": "1"}\n', encoding="utf-8")
    [report] = install.edited("orca", state)
    assert report.startswith(f"{dest / 'b.json'}:")
