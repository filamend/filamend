"""Docs drift test: the generated pages match the tables they come from."""

from pathlib import Path

import pytest

import docs


def test_generated_pages_are_up_to_date() -> None:
    assert docs.main(["--check"]) == 0, "run `uv run python src/docs.py` and commit the pages"


def test_zip_counts_follow_the_tables() -> None:
    counts = {kind: len(names) for kind, names in docs.contents().items()}
    assert counts == {"process": 10, "filament": 17}
    install = (docs.ROOT / "docs" / "install.md").read_text(encoding="utf-8")
    assert f"**{sum(counts.values())} presets**, {counts['process']} print and {counts['filament']} filament" in install


def test_unknown_block_is_named(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    page = tmp_path / "profiles.md"
    _ = page.write_text("<!-- generated: style -->\n<!-- end generated -->\n", encoding="utf-8")
    monkeypatch.setattr(docs, "PROFILES", page)
    with pytest.raises(ValueError, match="unknown or repeated block <!-- generated: style -->"):
        _ = docs.render()
