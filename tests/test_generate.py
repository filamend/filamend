"""H3C generator rules that need no stock profiles."""

import json
from pathlib import Path
from typing import TYPE_CHECKING

import pytest

import generate

if TYPE_CHECKING:
    from resolve import Preset

PRINTER = generate.Printer(
    printer="Bambu Lab H3C",
    tag="H3C",
    nozzles=["0.2", "0.4", "0.6"],
    materials={"PLA": {"0.2": "Generic PLA 0.2", "0.4": "Generic PLA", "0.6": "Generic PLA"}, "TPU": {}},
    styles={"Strong": {"0.4": [{"parent": "0.20mm Standard @BBL H3C", "s": {"wall_loops": 5}}]}},
)


def test_process_name_takes_the_parent_layer_height() -> None:
    names = [generate.process_name(PRINTER, *job) for job in generate.process_jobs(PRINTER)]
    assert names == ["0.20mm Strong @H3C 0.4"]


def test_nozzles_that_share_a_parent_share_a_preset() -> None:
    pla = generate.Filament(material="PLA", notes="", s={})
    assert generate.filament_groups(PRINTER, pla) == {"Generic PLA 0.2": ["0.2"], "Generic PLA": ["0.4", "0.6"]}
    assert generate.filament_name("SUNLU PLA+", ["0.4", "0.6"]) == "SUNLU PLA+"
    assert generate.filament_name("SUNLU PLA+", ["0.2"]) == "SUNLU PLA+ 0.2 nozzle"


def test_a_nozzle_without_a_parent_stops_the_build() -> None:
    tpu = generate.Filament(material="TPU", notes="", s={})
    with pytest.raises(ValueError, match=r"'TPU' has no parent for the 0.2 nozzle"):
        _ = generate.filament_groups(PRINTER, tpu)


def test_a_filament_may_name_its_own_nozzles() -> None:
    pla = generate.Filament(material="PLA", notes="", s={}, nozzles=["0.4"])
    assert generate.filament_groups(PRINTER, pla) == {"Generic PLA": ["0.4"]}
    pla["nozzles"] = ["0.8"]
    with pytest.raises(ValueError, match=r"nozzles \['0.8'\] are not in config/h3c.json"):
        _ = generate.filament_groups(PRINTER, pla)


def test_values_fill_every_slot_of_the_parent() -> None:
    parent: Preset = {"nozzle_temperature": ["220", "220", "220"], "wall_loops": "2"}
    assert generate.fit("nozzle_temperature", 215, parent, "P") == ["215", "215", "215"]
    assert generate.fit("wall_loops", 5, parent, "P") == "5"
    assert generate.fit("filament_notes", "dry first", parent, "P") == "dry first"


def test_a_key_the_parent_lacks_stops_the_build() -> None:
    with pytest.raises(ValueError, match="'bed_temperature_formula' is not a key of the stock preset 'P'"):
        _ = generate.fit("bed_temperature_formula", "by_first_filament", {}, "P")


def test_parent_must_serve_every_claimed_printer() -> None:
    parent: Preset = {"compatible_printers": ["Bambu Lab H3C 0.4 nozzle"]}
    generate.compatible(parent, "P", ["Bambu Lab H3C 0.4 nozzle"])
    with pytest.raises(ValueError, match=r"not compatible with \['Bambu Lab H3C 0.2 nozzle'\]"):
        generate.compatible(parent, "P", ["Bambu Lab H3C 0.4 nozzle", "Bambu Lab H3C 0.2 nozzle"])


def test_a_plate_the_printer_does_not_support_stops_the_build() -> None:
    model: Preset = {"name": "H3C", "not_support_bed_type": "Cool Plate;Smooth PEI Plate / High Temp Plate"}
    generate.check_plates("ASA", {"eng_plate_temp": 100, "textured_plate_temp_initial_layer": 100}, model)
    for key in ("hot_plate_temp", "hot_plate_temp_initial_layer", "cool_plate_temp"):
        with pytest.raises(ValueError, match=rf"'ASA' sets \['{key}'\], but the H3C does not support that plate"):
            generate.check_plates("ASA", {key: 100}, model)


def test_printer_field_of_the_wrong_type_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "h3c.json"
    styles = {"Strong": {"0.4": [{"parent": "P", "s": {"wall_loops": True}}]}}
    _ = path.write_text(json.dumps({**PRINTER, "styles": styles}), encoding="utf-8")
    with pytest.raises(ValueError, match=r"h3c\.json: .*\nstyles\.Strong\.`0\.4`\.0\.s\.wall_loops\.str\n"):
        _ = generate.printer(path)


def test_filament_field_of_the_wrong_shape_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "filaments.json"
    _ = path.write_text(json.dumps({"X PLA": {"material": "PLA", "notes": "", "s": {}, "temp": 215}}), encoding="utf-8")
    with pytest.raises(ValueError, match=r"filaments\.json: .*\nX PLA\.temp\n"):
        _ = generate.filaments(path)


def test_committed_config_names_a_parent_for_every_filament_and_nozzle() -> None:
    p = generate.printer()
    for f in generate.filaments().values():
        assert sum(len(n) for n in generate.filament_groups(p, f).values()) == len(f.get("nozzles", p["nozzles"]))


def test_a_filament_value_of_the_wrong_type_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "filaments.json"
    _ = path.write_text('{"X": {"material": "PLA", "notes": "", "s": {"filament_density": true}}}', encoding="utf-8")
    with pytest.raises(ValueError, match=r"filament_density"):
        _ = generate.filaments(path)


def test_a_parent_key_with_an_empty_list_still_takes_one_value() -> None:
    assert generate.fit("nozzle_temperature", 215, {"nozzle_temperature": []}, "P") == ["215"]
