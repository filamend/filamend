#!/usr/bin/env python3
"""Run gate G0 of experiment E2: ask the four arms about every case, then write a blind scoring sheet.

Usage: run.py PHOTOS PICKS OUT
  PHOTOS  one folder per case id (c01, c02, ...) with the photos of its print (.jpg, .png or .webp, at most 5 MB)
  PICKS   JSON {case id: defect}: the defect picked by hand from the photos alone, for arm C
  OUT     a new folder; the run writes OUT/sheet.csv (blind) and OUT/key.json (private: which arm wrote what)
Needs ANTHROPIC_API_KEY. Arms A and B call MODEL; the run stops before its calls could pass CAP_USD.
Docs: docs/experiments.md, section E2.
"""

import base64
import csv
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, cast

import kit
from resolve import Preset, source
from targets import load

if TYPE_CHECKING:
    from http.client import HTTPResponse

MODEL = "claude-opus-5-5"
PRICE_IN, PRICE_OUT = (
    4 / 1e6,
    20 / 1e6,
)  # USD per token of MODEL, https://platform.claude.com/docs/en/about-claude/pricing
CAP_USD = 10.0
MAX_TOKENS = 16000
API = "https://api.anthropic.com"
MEDIA = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
MAX_PHOTO = 5 * 1024 * 1024
# Preset bookkeeping, not settings: left out of the settings file and of arm B's keys.
META = {
    "name",
    "inherits",
    "from",
    "type",
    "instantiation",
    "setting_id",
    "filament_id",
    "version",
    "renamed_from",
    "description",
    "compatible_printers",
    "compatible_printers_condition",
    "compatible_prints",
    "compatible_prints_condition",
    "is_custom_defined",
}

type Json = dict[str, object]
type Post = Callable[[str, Json], Json]


class StopError(Exception):
    """The run makes no more model calls: the budget, or an API error."""


@dataclass
class Budget:
    """Model spend so far, checked against the cap before each call with that call's worst case."""

    cap: float = CAP_USD
    spent: float = 0.0

    def check(self, input_tokens: int) -> None:
        """Stop when a call of INPUT_TOKENS that writes MAX_TOKENS could pass the cap."""
        worst = input_tokens * PRICE_IN + MAX_TOKENS * PRICE_OUT
        if self.spent + worst > self.cap:
            msg = f"budget: {self.spent:.2f} USD spent, the next call could cost {worst:.2f}, cap {self.cap:.2f}"
            raise StopError(msg)

    def charge(self, usage: dict[str, int]) -> None:
        """Add the cost of one call's usage."""
        # cache writes at the 1 h rate (2x), the upper bound; the run sets no cache_control
        cache = 2 * usage.get("cache_creation_input_tokens", 0) + usage.get("cache_read_input_tokens", 0)
        self.spent += (usage["input_tokens"] + cache) * PRICE_IN + usage["output_tokens"] * PRICE_OUT


def ask(post: Post, budget: Budget, request: Json) -> tuple[str | None, str]:
    """Send one request to MODEL; return (answer text or None, the model that answered or why there is none)."""
    count = post("/v1/messages/count_tokens", request)
    budget.check(cast("int", count["input_tokens"]))
    reply = post("/v1/messages", {**request, "max_tokens": MAX_TOKENS, "output_config": _config(request)})
    budget.charge({k: v for k, v in cast("dict[str, object]", reply["usage"]).items() if isinstance(v, int)})
    if reply["stop_reason"] != "end_turn":
        return None, f"stop_reason {reply['stop_reason']}"
    blocks = cast("list[Json]", reply["content"])
    return "".join(cast("str", b["text"]) for b in blocks if b["type"] == "text"), cast("str", reply["model"])


def _config(request: Json) -> Json:
    return {**cast("Json", request.get("output_config", {})), "effort": "high"}


def _prompt(arm: str) -> str:
    text = (kit.ARMS / f"{arm.lower()}.md").read_text(encoding="utf-8")
    return text.replace("{version}", load()["bambu"]["version"])


def content(photos: list[tuple[str, bytes]], settings: str, prompt: str) -> list[Json]:
    """Return the user turn: the photos, the settings file, the prompt."""
    out: list[Json] = [
        {"type": "image", "source": {"type": "base64", "media_type": media, "data": base64.b64encode(data).decode()}}
        for media, data in photos
    ]
    out.append(
        {
            "type": "document",
            "title": "settings.json",
            "source": {"type": "text", "media_type": "text/plain", "data": settings},
        }
    )
    out.append({"type": "text", "text": prompt})
    return out


def schema(defects: list[str], keys: list[str]) -> Json:
    """Return arm B's answer schema: a defect label and ordered changes, each a native key of the case."""
    change = {
        "type": "object",
        "properties": {"key": {"type": "string", "enum": keys}, "value": {"type": "string"}},
        "required": ["key", "value"],
        "additionalProperties": False,
    }
    return {
        "type": "object",
        "properties": {"defect": {"type": "string", "enum": defects}, "changes": {"type": "array", "items": change}},
        "required": ["defect", "changes"],
        "additionalProperties": False,
    }


def _structured(text: str) -> tuple[str, list[tuple[str, str]]]:
    """Return arm B's defect and changes from its JSON answer (the schema holds them to this shape)."""
    answer = cast("dict[str, object]", json.loads(text))
    changes = cast("list[dict[str, str]]", answer["changes"])
    return cast("str", answer["defect"]), [(c["key"], c["value"]) for c in changes]


def requests(defects: list[str], settings: Preset, photos: list[tuple[str, bytes]]) -> dict[str, Json]:
    """Return the requests of arms A and B for one case: the same photos and settings file, B bound to a schema."""
    kept = {k: v for k, v in settings.items() if k not in META}
    document = json.dumps(kept, indent=1, sort_keys=True)
    b_format = {"type": "json_schema", "schema": schema(defects, sorted(kept))}
    return {
        "A": {"model": MODEL, "messages": [{"role": "user", "content": content(photos, document, _prompt("A"))}]},
        "B": {
            "model": MODEL,
            "messages": [{"role": "user", "content": content(photos, document, _prompt("B"))}],
            "output_config": {"format": b_format},
        },
    }


def answers(
    cases: dict[str, kit.Case],
    photos: dict[str, list[tuple[str, bytes]]],
    picks: dict[str, str],
    merged: dict[str, Preset],
    post: Post,
) -> tuple[list[Json], Json]:
    """Ask every arm about every case; return the answers ({case, arm, text, note}) and the run facts."""
    table, budget, stopped, models = kit.rules(), Budget(), "", set[str]()
    out: list[Json] = []
    for cid, case in cases.items():
        b: tuple[str, list[tuple[str, str]]] | None = None
        for arm, request in requests(list(table), merged[cid], photos[cid]).items():
            text, note = None, stopped or "not asked"
            if not stopped:
                try:
                    text, note = ask(post, budget, request)
                except StopError as e:
                    stopped = note = str(e)
            if text is not None:
                models.add(note)
                if arm == "B":
                    b = _structured(text)
                    text = kit.render(*b)
            out.append({"case": cid, "arm": arm, "text": text, "note": note})
        c = kit.render(picks[cid], kit.apply(table, picks[cid], case["settings"]))
        out.append({"case": cid, "arm": "C", "text": c, "note": ""})
        d = kit.render(b[0], kit.apply(table, b[0], case["settings"])) if b else None
        out.append({"case": cid, "arm": "D", "text": d, "note": "" if b else "no answer from B"})
    facts: Json = {"model": sorted(models), "spent_usd": round(budget.spent, 4), "cap_usd": budget.cap}
    return out, {**facts, "stopped": stopped}


def blind(cases: dict[str, kit.Case], given: list[Json], rng: random.Random) -> tuple[list[dict[str, str]], Json]:
    """Shuffle the answers within each case and number them; return the sheet rows and the key."""
    rows: list[dict[str, str]] = []
    key: dict[str, Json] = {}
    missing: list[Json] = []
    for cid, case in cases.items():
        mine = [a for a in given if a["case"] == cid and a["text"] is not None]
        missing += [a for a in given if a["case"] == cid and a["text"] is None]
        rng.shuffle(mine)
        for n, a in enumerate(mine, 1):
            aid = f"{cid}-{n}"
            key[aid] = {"case": cid, "arm": a["arm"]}
            rows.append(
                {
                    "id": aid,
                    "induced_defect": case["defect"],
                    "fixing_key": case["key"],
                    "wrong_to_correct": f"{case['wrong']} -> {case['correct']}",
                    "answer": cast("str", a["text"]),
                    **dict.fromkeys(kit.COLUMNS, ""),
                }
            )
    return rows, {"cases": list(cases), "answers": key, "missing": missing}


def _post(api_key: str) -> Post:
    def post(path: str, body: Json) -> Json:
        request = urllib.request.Request(  # noqa: S310 (a fixed https URL)
            API + path,
            data=json.dumps(body).encode(),
            headers={"x-api-key": api_key, "anthropic-version": "2026-10-21", "content-type": "application/json"},
        )
        for attempt in range(3):
            try:
                with cast("HTTPResponse", urllib.request.urlopen(request, timeout=900)) as r:  # noqa: S310
                    return cast("Json", json.load(r))
            except urllib.error.HTTPError as e:
                # overloaded or rate limited: the request was refused, not billed; anything else ends the run
                if e.code not in {429, 529} or attempt == 2:  # noqa: PLR2004
                    msg = f"{path}: HTTP {e.code} {e.read().decode(errors='replace')[:300]}"
                    raise StopError(msg) from e
                time.sleep(30 * (attempt + 1))
            except urllib.error.URLError as e:
                msg = f"{path}: {e.reason}"
                raise StopError(msg) from e
        raise AssertionError  # the loop returns or raises

    return post


def _photos(folder: Path, ids: list[str]) -> dict[str, list[tuple[str, bytes]]]:
    out: dict[str, list[tuple[str, bytes]]] = {}
    for cid in ids:
        files = sorted(p for p in (folder / cid).glob("*") if p.suffix.lower() in MEDIA)
        if not files:
            msg = f"no photo of {cid} in {folder / cid}"
            raise ValueError(msg)
        if big := [p.name for p in files if p.stat().st_size > MAX_PHOTO]:
            msg = f"{cid}: photos over 5 MB: {big}"
            raise ValueError(msg)
        out[cid] = [(MEDIA[p.suffix.lower()], p.read_bytes()) for p in files]
    return out


def _picks(path: Path, ids: list[str], defects: list[str]) -> dict[str, str]:
    picks = cast("object", json.loads(path.read_text(encoding="utf-8")))
    if not isinstance(picks, dict) or sorted(cast("dict[str, object]", picks)) != sorted(ids):
        msg = f"{path}: needs exactly one pick per case: {ids}"
        raise ValueError(msg)
    picks = cast("dict[str, object]", picks)
    if bad := {k: v for k, v in picks.items() if v not in defects}:
        msg = f"{path}: unknown defects {bad}; known: {defects}"
        raise ValueError(msg)
    return cast("dict[str, str]", picks)


def main(argv: list[str]) -> int:
    """Check every input, run the arms, write the sheet and the key."""
    api_key = os.environ.get("ANTHROPIC_API_KEY", "")
    if len(argv) != 3 or not api_key:  # noqa: PLR2004
        print(__doc__, file=sys.stderr)
        return 64
    out = Path(argv[2])
    if out.exists():
        print(f"{out} exists: a run writes a new folder", file=sys.stderr)
        return 1
    cases = kit.cases()
    photos = _photos(Path(argv[0]), list(cases))
    picks = _picks(Path(argv[1]), list(cases), list(kit.rules()))
    root = source("bambu")
    merged = {cid: kit.presets(case, root)[2] for cid, case in cases.items()}
    given, facts = answers(cases, photos, picks, merged, _post(api_key))
    rows, key = blind(cases, given, random.SystemRandom())
    out.mkdir(parents=True)
    with (out / "sheet.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    _ = (out / "key.json").write_text(json.dumps({**facts, **key}, indent=1), encoding="utf-8")
    print(f"model {', '.join(cast('list[str]', facts['model'])) or 'none'}, spent {facts['spent_usd']} USD")
    print(f"{len(rows)} answers -> {out / 'sheet.csv'}; key in {out / 'key.json'}")
    if facts["stopped"]:
        print(f"stopped early: {facts['stopped']}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
