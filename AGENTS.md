# AGENTS.md

## Commands

- Setup: `uv sync --locked`, and for the docs site `pnpm install --frozen-lockfile --ignore-scripts` in `site/`.
- Changed-files check, before every push. Commit first: its last step builds from `git archive HEAD`, not the working tree. Without its first step the E2 tests skip.
  `uv run python src/fetch.py && uv run ruff check && uv run ruff format --check && uv run basedpyright && uv run pytest && uv run shellcheck scripts/*.sh tests/*.sh .devcontainer/*.sh && uv run actionlint && uv run zizmor --format=github .github && uv run typos && uv run reuse lint && tests/check.sh && scripts/release.sh v0.0.0`
- When `site/` or `docs/` changed, also run `pnpm test && pnpm typecheck && pnpm build && pnpm test:browser` in `site/`.
- After a data change, `uv run python src/docs.py` rewrites the docs tables. After a data or `upstream.lock.toml` change, `uv run python src/page_data.py` (after `src/fetch.py`) rewrites the data of the choice of a preset, the sliced file check and the tuning log.
- After an intended preset change, run `tests/check.sh --update` and review `git diff tests/golden`.
- To generate presets into `out/`, run `uv run python src/fetch.py`, then `scripts/build.sh --no-install`. Without the fetch, the build reads the installed Bambu Studio instead of the pinned profiles.

## Limits

- Never run `scripts/build.sh` without `--no-install`: it writes into the owner's Bambu Studio presets.
- Never merge the release pull request, create or publish a release, re-run a release job or push a `v*` tag. Publishing is the owner's step.
- Never add the label `cl:ready-for-agent`: it starts agent work.
- Fix a failing check at its cause. Skip or loosen one only when the user asks. Never use `--no-verify`.
- A red `main` is fixed before anything else merges.

## Every change considers

- Generating, checking and releasing work on Linux and macOS, but CI runs only Linux. Installing is Linux only.
- A change under a `riskyPaths` entry of [orchestration.json](docs/agents/orchestration.json) is at least elevated risk.
- [Side effects](docs/agents/side-effects.md): read before you set `FILAMEND_BAMBU`, update the golden files, or change the build, fetch, release or Pages scripts and workflows.

## Pointers

- [Principles](https://github.com/LandinHaus/handbook/blob/main/docs/principles.md) for code and new dependencies, and the [test policy](https://github.com/LandinHaus/handbook/blob/main/docs/testing.md).
