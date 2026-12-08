"""Experiment E2 kit: the cases, the rules arms, the budget stop, the blind sheet and the G0 decision."""

import json
import random
from pathlib import Path
from typing import cast

import pytest

import kit
import run
import score
from fetch import PROFILES, tree_dir
from targets import load

CASES = kit.cases()
TABLE = kit.rules()


def test_fifteen_cases_cover_six_defect_classes() -> None:
    assert len(CASES) == 15
    assert len({c["defect"] for c in CASES.values()}) >= 6


def test_each_case_carries_its_one_wrong_value() -> None:
    for cid, case in CASES.items():
        assert case["wrong"] != case["correct"], cid
        assert case["settings"][case["key"]] == case["wrong"], cid


@pytest.mark.skipif(not (tree_dir(load()["bambu"]) / PROFILES).is_dir(), reason="needs src/fetch.py run first")
def test_carried_settings_are_the_stock_values_with_the_wrong_one() -> None:
    root = tree_dir(load()["bambu"]) / PROFILES
    for cid, case in CASES.items():
        kind, parent, merged = kit.presets(case, root)
        stock = parent[case["key"]]
        assert case["correct"] == (stock[0] if isinstance(stock, list) else stock), cid
        assert case["settings"] == kit.carried(merged, kit.rule_keys(TABLE)), cid
        assert kind in {"filament", "process"}


def test_rules_fire_past_the_limit_per_material() -> None:
    pla = {"filament_type": "PLA", "filament_flow_ratio": "0.98", "nozzle_temperature": "190"}
    assert kit.apply(TABLE, "under-extrusion", pla) == [("nozzle_temperature", "200")]
    asa = {**pla, "filament_type": "ASA", "nozzle_temperature": "260"}
    assert kit.apply(TABLE, "under-extrusion", asa) == [("filament_flow_ratio", "1.01")]  # none fired: first by step


def test_rules_skip_a_rule_without_a_limit_for_the_material() -> None:
    pla = {"filament_type": "PLA", "chamber_temperatures": "0", "textured_plate_temp": "55"}
    assert kit.apply(TABLE, "warping", pla) == [("textured_plate_temp", "60")]


def test_rules_step_no_further_than_the_bound() -> None:
    pla = {"filament_type": "PLA", "overhang_fan_speed": "100", "fan_max_speed": "100"}
    assert kit.apply(TABLE, "poor-overhangs", pla) == []
    assert kit.apply(TABLE, "poor-overhangs", {**pla, "fan_max_speed": "90"}) == [("fan_max_speed", "100")]


def test_rules_with_the_right_pick_name_each_fixing_key_first() -> None:
    for cid, case in CASES.items():
        assert kit.apply(TABLE, case["defect"], case["settings"])[0][0] == case["key"], cid


def fake_post(tokens: int, output: int) -> tuple[run.Post, list[str]]:
    """Return a model that names the stringing defect; each call reads TOKENS and writes OUTPUT."""
    calls: list[str] = []

    def post(path: str, body: run.Json) -> run.Json:
        calls.append(path)
        if path.endswith("count_tokens"):
            return {"input_tokens": tokens}
        text = "Defect: stringing"
        if "format" in cast("dict[str, object]", body["output_config"]):
            text = json.dumps({"defect": "stringing", "changes": [{"key": "nozzle_temperature", "value": "240"}]})
        usage = {"input_tokens": tokens, "output_tokens": output}
        return {
            "stop_reason": "end_turn",
            "model": run.MODEL,
            "usage": usage,
            "content": [{"type": "text", "text": text}],
        }

    return post, calls


def ask_all(tokens: int, output: int = 2000) -> tuple[list[run.Json], run.Json, list[str]]:
    post, calls = fake_post(tokens, output)
    photos = {cid: [("image/png", b"png")] for cid in CASES}
    picks = dict.fromkeys(CASES, "stringing")
    merged = {cid: {"name": "x", "nozzle_temperature": ["250", "250"]} for cid in CASES}
    given, facts = run.answers(CASES, photos, picks, merged, post)
    return given, facts, calls


def test_run_stops_before_the_cap() -> None:
    given, facts, calls = ask_all(100_000, run.MAX_TOKENS)  # 1.04 USD a call, 1.06 at worst: the 10th could pass 10 USD
    assert calls.count("/v1/messages") == 9
    assert cast("float", facts["spent_usd"]) <= run.CAP_USD
    assert str(facts["stopped"]).startswith("budget")
    assert sum(a["text"] is None for a in given) == 2 * 15 - 9 + (15 - 4)  # A and B unasked, D without B


def test_arm_answers_follow_their_rules() -> None:
    given, facts, _ = ask_all(1000)
    assert not facts["stopped"]
    assert facts["model"] == [run.MODEL]
    c01 = {cast("str", a["arm"]): a["text"] for a in given if a["case"] == "c01"}
    assert c01["B"] == "Defect: stringing\nChanges:\n1. nozzle_temperature = 240"
    assert c01["C"] == c01["D"] == kit.render("stringing", kit.apply(TABLE, "stringing", CASES["c01"]["settings"]))


def test_sheet_is_blind_and_the_key_names_every_arm() -> None:
    given, _, _ = ask_all(1000)
    rows, key = run.blind(CASES, given, random.Random(1))  # noqa: S311 (a fixed seed for the test)
    answers = cast("dict[str, dict[str, str]]", key["answers"])
    assert len(rows) == 60
    assert all("arm" not in row and set(kit.COLUMNS) <= set(row) for row in rows)
    assert sorted(a["arm"] for a in answers.values() if a["case"] == "c07") == ["A", "B", "C", "D"]
    defects = {row["id"]: row["induced_defect"] for row in rows}
    assert all(defects[aid] == CASES[a["case"]]["defect"] for aid, a in answers.items())
    assert [answers[f"{n:03}"]["case"] for n in range(1, 5)] != ["c01"] * 4  # one shuffle over all cases


def hits(a: int, best: int, a_valid: int = 10, best_valid: int = 10) -> dict[str, dict[str, int]]:
    out = {arm: dict.fromkeys(kit.COLUMNS, 0) for arm in score.ARMS}
    out["A"].update({score.GATE: a, score.SAFE: a_valid})
    out["D"].update({score.GATE: best, score.SAFE: best_valid})
    return out


def test_g0_needs_fifteen_points_over_a() -> None:
    assert score.decide(hits(5, 8), 15) == ("D", True)  # 20 points
    assert score.decide(hits(5, 7), 15) == ("D", False)  # 13.3 points


def test_g0_fails_when_the_winner_is_less_valid_than_a() -> None:
    assert score.decide(hits(5, 10, a_valid=12, best_valid=11), 15) == ("D", False)


def test_g0_tie_goes_to_more_valid_keys() -> None:
    h = hits(2, 9, best_valid=8)
    h["B"].update({score.GATE: 9, score.SAFE: 12})
    assert score.decide(h, 15) == ("B", True)


def test_a_stopped_run_decides_nothing(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    sheet = tmp_path / "sheet.csv"
    _ = sheet.write_text("id," + ",".join(kit.COLUMNS) + "\nc01-1," + ",".join("y" * 4) + "\n", encoding="utf-8")
    key = {"cases": ["c01"], "model": [run.MODEL], "answers": {"c01-1": {"case": "c01", "arm": "C"}}}
    _ = (tmp_path / "key.json").write_text(json.dumps({**key, "missing": [], "stopped": "budget"}), encoding="utf-8")
    assert score.main([str(sheet), str(tmp_path / "key.json")]) == 1
    assert "G0: void" in capsys.readouterr().out


def test_a_missing_answer_counts_as_n_and_a_blank_mark_stops() -> None:
    row = {"id": "c01-1", **dict.fromkeys(kit.COLUMNS, "y")}
    key: dict[str, object] = {"answers": {"c01-1": {"case": "c01", "arm": "C"}}}
    assert score.tally([row], key)["A"][score.GATE] == 0
    with pytest.raises(ValueError, match="not y or n"):
        _ = score.tally([{**row, score.GATE: ""}], key)
