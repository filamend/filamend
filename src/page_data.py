#!/usr/bin/env python3
"""Generate the data of the sliced file check and the tuning log: Bambu's stock values and the makers' ranges.

Usage: page_data.py           rewrite site/src/check/data/stock.json
       page_data.py --check   exit 1 when the committed file differs (the drift test runs this too)
Reads the pinned stock profiles (src/fetch.py) and config/. It writes single values of the keys the page
compares or shows, never a whole preset. A maker's nozzle range is the table's; the bed range and the source
are read from the filament's notes, the one place that records them.
"""

import json
import re
import sys
from pathlib import Path
from typing import cast

from generate import PLATE_KEYS, VENDOR, Filament, filament_groups, filaments, printer
from resolve import Preset, Value, names, resolve, source
from targets import load

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "src" / "check" / "data" / "stock.json"

PROCESS_KEYS = (
    "layer_height",
    "wall_loops",
    "outer_wall_speed",
    "inner_wall_speed",
    "outer_wall_acceleration",
    "outer_wall_line_width",
    "z_direction_outwall_speed_continuous",
    "elefant_foot_compensation",
    "seam_position",
    "top_shell_layers",
    "bottom_shell_layers",
    "sparse_infill_density",
    "sparse_infill_pattern",
    "enable_support",
    "brim_type",
)
FILAMENT_KEYS = (
    "nozzle_temperature_initial_layer",
    "nozzle_temperature",
    "nozzle_temperature_range_low",
    "nozzle_temperature_range_high",
    "filament_max_volumetric_speed",
    "filament_flow_ratio",
    "filament_retraction_length",
    "cooling_slowdown_logic",
    "slow_down_for_layer_cooling",
    "slow_down_layer_time",
    "slow_down_min_speed",
    "no_slow_down_for_cooling_on_outwalls",
    "fan_min_speed",
    "fan_max_speed",
)
_BED = re.compile(r"\bbed (\d+)-(\d+)")
_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
_URL = re.compile(r"https://[^\s)]+")


def _values(preset: Preset, keys: tuple[str, ...]) -> dict[str, Value]:
    """Return the preset's values of KEYS; a list whose slots all agree becomes the one value."""
    found = {k: preset[k] for k in keys if k in preset}
    return {k: v[0] if isinstance(v, list) and len(set(v)) == 1 else v for k, v in found.items()}


def _presets(machines: list[str], variant_key: str, keys: tuple[str, ...], first: str) -> dict[str, object]:
    """Return every stock preset made for one of MACHINES that has the key FIRST."""
    out: dict[str, object] = {}
    for name in names(VENDOR):
        preset = resolve(name, VENDOR)
        fits = [m for m in machines if m in preset.get("compatible_printers", [])]
        if preset.get("instantiation") == "true" and first in preset and fits:
            out[name] = {"printers": fits, "variants": preset[variant_key], "values": _values(preset, keys)}
    return out


def maker(name: str, filament: Filament) -> dict[str, object]:
    """Return one maker's ranges with their source: the first sentence of the notes, which cites it."""
    notes, s = filament["notes"], filament["s"]
    bed = _BED.search(notes)
    if bed is None:
        msg = f"{name}: the notes give no bed range (bed LOW-HIGH)"
        raise ValueError(msg)
    said = notes.split(". ")[0].rstrip(".")
    url, dates = _URL.search(said), cast("list[str]", _DATE.findall(notes))
    groups = filament_groups(printer(), filament)
    return {
        "material": filament["material"],
        "nozzle": [s["nozzle_temperature_range_low"], s["nozzle_temperature_range_high"]],
        "bed": [int(bed[1]), int(bed[2])],
        "temperature": str(s["nozzle_temperature"]),
        "plates": {k: v for k, v in s.items() if "plate_temp" in k},
        "parents": {nozzle: parent for parent, nozzles in groups.items() for nozzle in nozzles},
        "source": _URL.sub("", said).replace(" ()", ""),
        "url": url[0] if url else None,
        "read": max(dates, default=None),
    }


def render() -> str:
    """Return the full text of the data file."""
    p, target = printer(), load()["bambu"]
    machines = [f"{p['printer']} {n} nozzle" for n in p["nozzles"]]
    listed = resolve(p["printer"], VENDOR)["not_support_bed_type"]  # of the model, for every nozzle
    unsupported = listed.split(";") if isinstance(listed, str) else listed
    beds = [f"{k}{part}" for n, k in PLATE_KEYS.items() if n not in unsupported for part in ("_initial_layer", "")]
    # every hotend type of a nozzle has the same one; a filament preset without its own ("nil") uses it
    retraction = {m: str(resolve(m, VENDOR)["retraction_length"][0]) for m in machines}
    data = {
        "source": {
            "app": target["app"],
            "version": target["version"],
            "url": f"https://github.com/{target['repository']}/tree/{target['tag']}/resources/profiles/{VENDOR}",
        },
        "printers": machines,
        "retraction": retraction,
        "unsupportedPlates": unsupported,
        "plateKeys": PLATE_KEYS,
        "process": _presets(machines, "print_extruder_variant", PROCESS_KEYS, "outer_wall_speed"),
        "filament": _presets(machines, "filament_extruder_variant", (*FILAMENT_KEYS, *beds), "nozzle_temperature"),
        "makers": {name: maker(name, f) for name, f in filaments().items()},
    }
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


def main(argv: list[str]) -> int:
    """Write the data file, or with --check report that it is stale."""
    text = render()
    if "--check" in argv:
        if OUT.is_file() and OUT.read_text(encoding="utf-8") == text:
            return 0
        print(f"{OUT.relative_to(ROOT)} is out of date: run src/page_data.py", file=sys.stderr)
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    _ = OUT.write_text(text, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} from {source('bambu')}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
