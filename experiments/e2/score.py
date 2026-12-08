#!/usr/bin/env python3
"""Score gate G0 of experiment E2: join the filled scoring sheet with the key and apply the G0 rules.

Usage: score.py SHEET KEY   (OUT/sheet.csv with every mark y or n, and OUT/key.json of the same run)
Prints per arm how many of the gate cases each question holds for, then the decision. An answer the model did
not give (a refusal, the output limit) counts as n everywhere; a run that stopped early is void and decides
nothing. Rules: docs/experiments.md, section E2.
"""

import csv
import json
import sys
from pathlib import Path
from typing import cast

import kit

ARMS = ("A", "B", "C", "D")
GATE = "first_key_fixes"
SAFE = "valid_in_range"
MARGIN = 15  # percentage points


def tally(rows: list[dict[str, str]], key: dict[str, object]) -> dict[str, dict[str, int]]:
    """Return arm -> question -> number of y marks; stop on a missing, extra or unreadable mark."""
    answers = cast("dict[str, dict[str, str]]", key["answers"])
    if sorted(r["id"] for r in rows) != sorted(answers):
        msg = "the sheet's ids differ from the key's: sheet and key of different runs?"
        raise ValueError(msg)
    hits = {arm: dict.fromkeys(kit.COLUMNS, 0) for arm in ARMS}
    for row in rows:
        for col in kit.COLUMNS:
            mark = (row.get(col) or "").strip().lower()
            if mark not in {"y", "n"}:
                msg = f"{row['id']}: {col} is {row[col]!r}, not y or n"
                raise ValueError(msg)
            hits[answers[row["id"]]["arm"]][col] += mark == "y"
    return hits


def decide(hits: dict[str, dict[str, int]], cases: int) -> tuple[str, bool]:
    """Return the winning arm (best of B, C, D on the gate metric) and whether it passes G0.

    Ties on the gate metric go to the arm with more valid keys in range, then to the first of B, C, D.
    Pass: the winner names the fixing key first in at least MARGIN points more of the cases than A, and
    has no fewer valid keys in range than A.
    """
    if cases < 1:
        msg = "no gate cases"
        raise ValueError(msg)
    winner = max("BCD", key=lambda arm: (hits[arm][GATE], hits[arm][SAFE], -"BCD".index(arm)))
    lead = (hits[winner][GATE] - hits["A"][GATE]) * 100 >= MARGIN * cases
    return winner, lead and hits[winner][SAFE] >= hits["A"][SAFE]


def main(argv: list[str]) -> int:
    """Print the counts and the G0 decision."""
    if len(argv) != 2:  # noqa: PLR2004
        print(__doc__, file=sys.stderr)
        return 64
    with Path(argv[0]).open(encoding="utf-8-sig", newline="") as f:  # a spreadsheet may save a byte order mark
        rows = list(csv.DictReader(f))
    key = cast("dict[str, object]", json.loads(Path(argv[1]).read_text(encoding="utf-8")))
    cases = len(cast("list[str]", key["cases"]))
    hits = tally(rows, key)
    print(f"Model: {', '.join(cast('list[str]', key['model']))}; {cases} gate cases")
    print("| Arm | " + " | ".join(kit.COLUMNS) + " |")
    print("|---|" + "---|" * len(kit.COLUMNS))
    for arm in ARMS:
        print(f"| {arm} | " + " | ".join(f"{hits[arm][c]}/{cases}" for c in kit.COLUMNS) + " |")
    for gap in cast("list[dict[str, str]]", key["missing"]):
        print(f"no answer: {gap['case']} arm {gap['arm']}: {gap['note']}")
    if key["stopped"]:
        print(f"G0: void, the run stopped early ({key['stopped']})")
        return 1
    winner, passed = decide(hits, cases)
    print(f"G0: {'pass' if passed else 'fail'}; winning arm {winner}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
