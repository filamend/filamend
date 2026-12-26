"""The data of the sliced file check (site/src/check/data/stock.json) matches the tables and the stock profiles."""

import pytest

import page_data
from fetch import PROFILES, tree_dir
from targets import load


@pytest.mark.skipif(not (tree_dir(load()["bambu"]) / PROFILES).is_dir(), reason="needs src/fetch.py run first")
def test_committed_data_is_current() -> None:
    assert page_data.OUT.read_text(encoding="utf-8") == page_data.render(), "run src/page_data.py"
