#!/usr/bin/env python3
"""Generate Bambu Studio user presets for the Bambu Lab H3C from config/h3c.json and config/filaments.json.

Usage: generate.py OUT_DIR   (writes OUT_DIR/bambu/filament/ and OUT_DIR/bambu/process/)
Every preset inherits a stock H3C preset by name and stores only the values set here. A value is written
once per slot of the parent's list for its key, so every slot gets it: a print preset has a slot per hotend
variant (Direct Drive Standard, High Flow and TPU285; no TPU285 on the 0.2 nozzle), a filament preset has
one or two. A key the parent does not have stops the build, unless it is in EXTRA_KEYS; so does the temperature
of a plate the printer does not support. Written keys are checked against the parent, not a key list from the
app source; for the H3C this replaces plan item SE9 (owner, 2026-11-04).
"""

import json
import sys
from pathlib import Path
from typing import NotRequired, TypedDict

from pydantic import ConfigDict, TypeAdapter, ValidationError, with_config

from resolve import Preset, Value, resolve, source
from targets import preset_version

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config"
VENDOR = "BBL"
# Keys Bambu Studio defines (src/libslic3r/PrintConfig.cpp at v02.09.02.65) that its stock files leave out;
# a single value (coString), so it is written as one string.
EXTRA_KEYS = {"filament_notes"}
# Plate name in a stock printer's not_support_bed_type -> temperature key (get_bed_temp_key, PrintConfig.hpp, same tag)
PLATE_KEYS = {
    "Cool Plate": "cool_plate_temp",
    "Engineering Plate": "eng_plate_temp",
    "Smooth PEI Plate / High Temp Plate": "hot_plate_temp",
    "Textured PEI Plate": "textured_plate_temp",
    "Bambu Cool Plate SuperTack": "supertack_plate_temp",
    "3D Effect Plate": "effect_plate_temp",
}
# A plain alias: pydantic 2.14 drops strict mode for a `type` alias used twice in one model (a bool passes as int).
Values = dict[str, str | int | float]


@with_config(ConfigDict(strict=True, extra="forbid"))
class Style(TypedDict):
    """One print preset: a style on one nozzle at the parent's layer height."""

    parent: str  # the stock print preset it builds on
    s: Values


@with_config(ConfigDict(strict=True, extra="forbid"))
class Printer(TypedDict):
    """config/h3c.json: the printer, its nozzles and the stock parents to build on."""

    printer: str
    tag: str
    nozzles: list[str]
    materials: dict[str, dict[str, str]]  # material -> nozzle -> stock Generic filament preset
    styles: dict[str, dict[str, list[Style]]]  # style -> the nozzles it is made for -> one per layer height


@with_config(ConfigDict(strict=True, extra="forbid"))
class Filament(TypedDict):
    """One entry of config/filaments.json."""

    material: str
    notes: str
    s: Values
    nozzles: NotRequired[list[str]]  # the nozzles this filament is made for; default: all of the printer's


def read_config[T](kind: type[T], path: Path) -> T:
    """Read and validate one config file; an error names the file and the field."""
    try:
        return TypeAdapter(kind).validate_json(path.read_bytes())
    except ValidationError as e:
        msg = f"{path.name}: {e}"
        raise ValueError(msg) from e


def printer(path: Path = CONFIG / "h3c.json") -> Printer:
    """Read config/h3c.json."""
    return read_config(Printer, path)


def filaments(path: Path = CONFIG / "filaments.json") -> dict[str, Filament]:
    """Read config/filaments.json."""
    return read_config(dict[str, Filament], path)


def process_jobs(p: Printer) -> list[tuple[str, str, Style]]:
    """Return (nozzle, style, its parent and values) for every print preset."""
    return [
        (nozzle, name, style)
        for name, by_nozzle in p["styles"].items()
        for nozzle, styles in by_nozzle.items()
        for style in styles
    ]


def process_name(p: Printer, nozzle: str, name: str, style: Style) -> str:
    """Return e.g. "0.20mm Strong @H3C 0.4": the parent's layer height, then the style."""
    layer = style["parent"].split()[0]
    return f"{layer} {name} @{p['tag']} {nozzle}"


def filament_groups(p: Printer, f: Filament) -> dict[str, list[str]]:
    """Return stock parent -> the nozzles it serves, for the nozzles one filament is made for."""
    material, nozzles = f["material"], f.get("nozzles", p["nozzles"])
    if unknown := [n for n in nozzles if n not in p["nozzles"]]:
        msg = f"config/filaments.json: nozzles {unknown} are not in config/h3c.json"
        raise ValueError(msg)
    groups: dict[str, list[str]] = {}
    for nozzle in nozzles:
        parent = p["materials"][material].get(nozzle)
        if parent is None:
            msg = f"config/h3c.json: material {material!r} has no parent for the {nozzle} nozzle"
            raise ValueError(msg)
        groups.setdefault(parent, []).append(nozzle)
    return groups


def filament_name(name: str, nozzles: list[str]) -> str:
    """Return the preset name: the filament name for the group with the 0.4 nozzle, else with its nozzles."""
    return name if "0.4" in nozzles else f"{name} {'/'.join(nozzles)} nozzle"


def fit(key: str, value: object, parent: Preset, parent_name: str) -> Value:
    """Return VALUE as the parent stores KEY: one string per slot of the parent's list, or one string."""
    text = str(value)
    if key not in parent:
        if key not in EXTRA_KEYS:
            msg = f"{key!r} is not a key of the stock preset {parent_name!r}"
            raise ValueError(msg)
        return text
    slots = parent[key]
    return [text] * max(1, len(slots)) if isinstance(slots, list) else text


def compatible(parent: Preset, parent_name: str, printers: list[str]) -> None:
    """Stop when the stock parent is not made for every printer preset the user preset claims."""
    missing = [p for p in printers if p not in parent.get("compatible_printers", [])]
    if missing:
        msg = f"stock preset {parent_name!r} is not compatible with {missing}"
        raise ValueError(msg)


def check_plates(name: str, values: Values, model: Preset) -> None:
    """Stop when VALUES set the temperature of a plate the stock printer MODEL does not support."""
    unsupported = {PLATE_KEYS[plate] for plate in str(model["not_support_bed_type"]).split(";")}
    if bad := [key for key in values if key.removesuffix("_initial_layer") in unsupported]:
        msg = f"config/filaments.json: {name!r} sets {bad}, but the {model['name']} does not support that plate"
        raise ValueError(msg)


def make(kind: str, name: str, parent_name: str, parent: Preset, values: Values) -> Preset:
    """Return one user preset: header keys, then VALUES fitted to the resolved parent."""
    out: Preset = {"type": kind, "from": "User", "name": name, "inherits": parent_name, "is_custom_defined": "0"}
    out["version"] = preset_version("bambu")
    out["print_settings_id" if kind == "process" else "filament_settings_id"] = name if kind == "process" else [name]
    for key, value in values.items():
        out[key] = fit(key, value, parent, parent_name)
    return out


def presets(root: Path) -> dict[str, Preset]:
    """Return every preset by its path below the output folder (bambu/<kind>/<name>.json)."""
    p = printer()
    out: dict[str, Preset] = {}
    for nozzle, style_name, style in process_jobs(p):
        parent_name, values = style["parent"], style["s"]
        name = process_name(p, nozzle, style_name, style)
        parent = resolve(parent_name, VENDOR, root)
        compatible(parent, parent_name, [f"{p['printer']} {nozzle} nozzle"])
        out[f"bambu/process/{name}.json"] = make("process", name, parent_name, parent, values)
    model = resolve(p["printer"], VENDOR, root)
    for fname, f in filaments().items():
        check_plates(fname, f["s"], model)
        for parent_name, nozzles in filament_groups(p, f).items():
            printers = [f"{p['printer']} {n} nozzle" for n in nozzles]
            parent = resolve(parent_name, VENDOR, root)
            compatible(parent, parent_name, printers)
            name = filament_name(fname, nozzles)
            preset = make("filament", name, parent_name, parent, {**f["s"], "filament_notes": f["notes"]})
            preset["compatible_printers"] = printers
            out[f"bambu/filament/{name}.json"] = preset
    return out


def main(argv: list[str]) -> int:
    """Write every preset below OUT_DIR."""
    if len(argv) != 1:
        print(__doc__, file=sys.stderr)
        return 64
    built = presets(source("bambu"))
    for rel, preset in built.items():
        path = Path(argv[0]) / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        _ = path.write_text(json.dumps(preset, indent=4), encoding="utf-8")
    print(f"{len(built)} presets -> {argv[0]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
