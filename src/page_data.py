#!/usr/bin/env python3
"""Generate the data of the site's tools: Bambu's stock values and the makers' ranges, and the print levels.

Usage: page_data.py           rewrite site/src/check/data/stock.json and site/src/choose/data/levels.json
       page_data.py --check   exit 1 when a committed file differs (the drift test runs this too)
Reads the pinned stock profiles (src/fetch.py) and config/. It writes single values of the keys the pages
compare, show or calculate with, never a whole preset. A maker's nozzle range is the table's; the bed range
and the source are read from the filament's notes, the one place that records them.
"""

import json
import re
import sys
from pathlib import Path

from generate import (
    PLATE_KEYS,
    VENDOR,
    Filament,
    filament_groups,
    filaments,
    presets,
    printer,
    process_jobs,
    process_name,
)
from resolve import Preset, Value, names, resolve, source
from targets import load

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site" / "src"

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
    "overhang_fan_speed",
    "chamber_temperatures",
)
# What the choice of a preset shows, and what its estimate of time and filament calculates with
LEVEL_NOZZLE = "0.4"  # the only one with every style
LEVEL_KEYS = (
    "layer_height",
    "initial_layer_print_height",
    "wall_loops",
    "top_shell_layers",
    "top_shell_thickness",
    "bottom_shell_layers",
    "bottom_shell_thickness",
    "sparse_infill_density",
    "sparse_infill_pattern",
    "outer_wall_line_width",
    "inner_wall_line_width",
    "sparse_infill_line_width",
    "internal_solid_infill_line_width",
    "top_surface_line_width",
    "initial_layer_speed",
    "outer_wall_speed",
    "inner_wall_speed",
    "sparse_infill_speed",
    "internal_solid_infill_speed",
    "top_surface_speed",
    "bridge_speed",
    "overhang_1_4_speed",
    "overhang_2_4_speed",
    "overhang_3_4_speed",
    "overhang_4_4_speed",
    "default_acceleration",
    "outer_wall_acceleration",
    "inner_wall_acceleration",
    "sparse_infill_acceleration",
    "top_surface_acceleration",
)
MATERIAL_KEYS = (
    "filament_max_volumetric_speed",
    "filament_flow_ratio",
    "filament_density",
    "slow_down_layer_time",
    "slow_down_min_speed",
)
_BED = re.compile(r"\bbed (\d+)-(\d+)")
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
    url = _URL.search(said)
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


def _first(preset: Preset, keys: tuple[str, ...]) -> dict[str, str]:
    """Return the preset's values of KEYS for the first hotend variant, the standard one."""
    return {k: v if isinstance(v := preset[k], str) else v[0] for k in keys}


def render_levels() -> str:
    """Return the full text of the levels' data file."""
    p = printer()
    machine = resolve(f"{p['printer']} {LEVEL_NOZZLE} nozzle", VENDOR)
    corner = machine["printable_area"][2]  # the plate's corners: 0x0, 330x0, 330x320, 0x320
    built = presets(source("bambu"))
    levels: dict[str, object] = {}
    for nozzle, style_name, style in process_jobs(p):
        if nozzle != LEVEL_NOZZLE:
            continue
        name = process_name(p, nozzle, style_name, style)
        whole = resolve(style["parent"], VENDOR) | built[f"bambu/process/{name}.json"]
        levels[name.split(" @")[0]] = {"preset": name, "values": _first(whole, LEVEL_KEYS)}
    generic = {m: resolve(p["materials"][m][LEVEL_NOZZLE], VENDOR) for m in ("PLA", "PETG", "ASA", "TPU")}
    data = {
        "bed": [*(int(side) for side in corner.split("x")), int(str(machine["printable_height"]))],
        "levels": levels,
        "materials": {m: {"preset": f["name"], "values": _first(f, MATERIAL_KEYS)} for m, f in generic.items()},
    }
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


FILES = {SITE / "check" / "data" / "stock.json": render, SITE / "choose" / "data" / "levels.json": render_levels}


def main(argv: list[str]) -> int:
    """Write the data files, or with --check report the stale ones."""
    stale = 0
    for path, text in ((path, make()) for path, make in FILES.items()):
        if "--check" not in argv:
            path.parent.mkdir(parents=True, exist_ok=True)
            _ = path.write_text(text, encoding="utf-8")
            print(f"{path.relative_to(ROOT)} from {source('bambu')}")
        elif not path.is_file() or path.read_text(encoding="utf-8") != text:
            print(f"{path.relative_to(ROOT)} is out of date: run src/page_data.py", file=sys.stderr)
            stale = 1
    return stale


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
