#!/usr/bin/env python3
"""Experiment E2: the induced H3C cases, the rules of arm C, and the presets to print the cases with.

Usage: kit.py OUT_DIR   (writes OUT_DIR/<case>.json: the user preset that holds the case's one wrong value)
Each case in cases/ names its stock printer, print and filament presets and changes one key of the print or
the filament preset. Its `settings` carry the current value (first slot) of every key the rules name, so the
rules arms read no profile tree. Docs: docs/experiments.md, section E2.
"""

import json
import sys
from pathlib import Path
from typing import Annotated, Literal, NotRequired, TypedDict

from pydantic import ConfigDict, Field, TypeAdapter, ValidationError, with_config

E2 = Path(__file__).resolve().parent
sys.path.insert(0, str(E2.parent.parent / "src"))

from generate import VENDOR, fit, make  # noqa: E402 (src/ is on the path from the line above)
from resolve import Preset, resolve, source  # noqa: E402

CASES = E2 / "cases"
ARMS = E2 / "arms"
# The scoring sheet's questions, one column each.
COLUMNS: tuple[str, ...] = ("defect_right", "first_key_fixes", "direction_right", "valid_in_range")
Number = int | float


@with_config(ConfigDict(strict=True, extra="forbid"))
class Rule(TypedDict):
    """Move KEY in DIR when its value is past LIMIT (per material, or one for all)."""

    key: str
    dir: Literal["up", "down"]
    limit: Number | dict[str, Number]
    step: Number  # the change when no rule of the defect fires
    bound: NotRequired[Number]  # the furthest value the key takes in DIR (100 for a fan in percent)


@with_config(ConfigDict(strict=True, extra="forbid"))
class Case(TypedDict):
    """One induced case: stock presets, the one wrong value and the defect it should cause."""

    defect: str
    model: str
    printer: str
    process: str
    filament: str
    key: str
    wrong: str
    correct: str
    settings: Annotated[dict[str, str], Field(min_length=1)]


def _read[T](kind: type[T], path: Path) -> T:
    try:
        return TypeAdapter(kind).validate_json(path.read_bytes())
    except ValidationError as e:
        msg = f"{path}: {e}"
        raise ValueError(msg) from e


def rules(path: Path = ARMS / "c.json") -> dict[str, list[Rule]]:
    """Read the rules of arm C: defect -> ordered rules. Its defects are the labels every arm uses."""
    return _read(dict[str, list[Rule]], path)


def rule_keys(table: dict[str, list[Rule]]) -> list[str]:
    """Return every key the rules name, sorted."""
    return sorted({r["key"] for rs in table.values() for r in rs})


def cases(folder: Path = CASES) -> dict[str, Case]:
    """Read every case, by id (the file name without .json), sorted; a case must use a known defect and model."""
    defects = rules()
    out: dict[str, Case] = {}
    for path in sorted(folder.glob("*.json")):
        case = _read(Case, path)
        if case["defect"] not in defects:
            msg = f"{path}: unknown defect {case['defect']!r} (arms/c.json names the defects)"
            raise ValueError(msg)
        if not (E2 / "models" / case["model"]).is_file():
            msg = f"{path}: no model {case['model']!r} in models/"
            raise ValueError(msg)
        out[path.stem] = case
    return out


def presets(case: Case, root: Path) -> tuple[Literal["filament", "process"], Preset, Preset]:
    """Return the kind of preset the wrong key lives in, that stock preset, and the merged settings printed with.

    The merged settings are what a project file holds: printer, then print, then filament preset, with the
    case's wrong value in every slot of its key.
    """
    printer, process, filament = (resolve(case[k], VENDOR, root) for k in ("printer", "process", "filament"))
    kind: Literal["filament", "process"] = "filament" if case["key"] in filament else "process"
    parent = filament if kind == "filament" else process
    if case["key"] not in parent:
        msg = f"{case['key']!r} is in neither {case['process']!r} nor {case['filament']!r}"
        raise ValueError(msg)
    merged = {**printer, **process, **filament}
    merged[case["key"]] = fit(case["key"], case["wrong"], parent, case[kind])
    return kind, parent, merged


def carried(merged: Preset, keys: list[str]) -> dict[str, str]:
    """Return the settings a case carries: the filament type and the first slot of every rule key it has."""
    out: dict[str, str] = {}
    for key in ["filament_type", *keys]:
        if (value := merged.get(key)) is not None:
            out[key] = value[0] if isinstance(value, list) else value
    return out


def _past(value: float, rule: Rule, limit: float) -> bool:
    return value < limit if rule["dir"] == "up" else value > limit


def apply(table: dict[str, list[Rule]], defect: str, settings: dict[str, str]) -> list[tuple[str, str]]:
    """Return arm C's changes for DEFECT: every rule whose value is past its limit, in order, set to the limit.

    A rule is skipped when the case lacks its key or the rule has no limit for the material. When no rule
    fires, the first rule that applies and is not at its bound moves its key by its step, at most to the bound.
    """
    material = settings.get("filament_type", "")
    usable: list[tuple[Rule, float, float]] = []
    for rule in table[defect]:
        limit = rule["limit"]
        limit = limit.get(material) if isinstance(limit, dict) else limit
        if rule["key"] in settings and limit is not None:
            usable.append((rule, float(settings[rule["key"]]), float(limit)))
    fired = [(r["key"], f"{lim:g}") for r, value, lim in usable if _past(value, r, lim)]
    if fired:
        return fired
    for rule, value, _ in usable:
        up = rule["dir"] == "up"
        moved = value + rule["step"] if up else value - rule["step"]
        if "bound" in rule:
            moved = min(moved, rule["bound"]) if up else max(moved, rule["bound"])
        if moved != value:
            return [(rule["key"], f"{moved:g}")]
    return []


def render(defect: str, changes: list[tuple[str, str]]) -> str:
    """Return a structured answer as the text the scoring sheet shows."""
    lines = [f"Defect: {defect}", "Changes:"]
    lines += [f"{i}. {key} = {value}" for i, (key, value) in enumerate(changes, 1)] or ["(none)"]
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    """Write the user preset of every case below OUT_DIR."""
    if len(argv) != 1:
        print(__doc__, file=sys.stderr)
        return 64
    root, out = source("bambu"), Path(argv[0])
    out.mkdir(parents=True, exist_ok=True)
    for cid, case in cases().items():
        kind, parent, _ = presets(case, root)
        name = f"E2 {cid} {case[kind]}"
        preset = make(kind, name, case[kind], parent, {case["key"]: case["wrong"]})
        if kind == "filament":
            preset["compatible_printers"] = [case["printer"]]
        _ = (out / f"{cid}.json").write_text(json.dumps(preset, indent=4), encoding="utf-8")
    print(f"case presets -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
