"""The data of the site's tools (stock.json, levels.json) matches the tables and the stock profiles."""

from pathlib import Path

import pytest

import page_data
from fetch import PROFILES, tree_dir
from targets import load


@pytest.mark.skipif(not (tree_dir(load()["bambu"]) / PROFILES).is_dir(), reason="needs src/fetch.py run first")
@pytest.mark.parametrize("path", page_data.FILES, ids=str)
def test_committed_data_is_current(path: Path) -> None:
    assert path.read_text(encoding="utf-8") == page_data.FILES[path](), "run src/page_data.py"
