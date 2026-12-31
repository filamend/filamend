<h1><picture><source media="(prefers-color-scheme: dark)" srcset="brand/lockup-dark.svg"><img src="brand/lockup-light.svg" alt="Filamend" height="92"></picture></h1>

[![Sponsor](https://img.shields.io/badge/Sponsor-eikelandin-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/eikelandin)
[![CI](https://github.com/filamend/filamend/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/filamend/filamend/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/filamend/filamend/badge)](https://scorecard.dev/viewer/?uri=github.com/filamend/filamend)
[![License: AGPL-3.0 code, CC0-1.0 data tables and presets](https://img.shields.io/badge/license-AGPL--3.0%20code%20%2B%20CC0--1.0%20data-blue)](REUSE.toml)
[![Release](https://img.shields.io/github/v/release/filamend/filamend?sort=semver)](https://github.com/filamend/filamend/releases/latest)

Filamend generates Bambu Studio user presets for the Bambu Lab H3C from a few tables: third-party filaments on the H3C Generic parents for each nozzle, and four print styles (Draft, Default, High Quality and Strong; layers of 0.08 to 0.24 mm on the 0.4 nozzle) on the stock print presets, so a change is made once in data and reaches every nozzle. Download the ready-made zip or generate your own.

v0.1.0 and earlier targeted the Snapmaker U1, Bambu Lab P2S and Qidi X-Max 4; those printers are no longer maintained, and their release stays available as history. OrcaSlicer returns as a target once a stable release ships H3C profiles.

## Choose a preset, check a sliced file

Both on [one page](https://filamend.github.io/filamend/check), for the H3C. Drop a model (`.stl` or `.3mf`) before slicing: it names a print preset, says if the part should lie another way or needs supports, and estimates time and filament of each level. Drop the sliced file before you print it: it shows what is likely to go wrong and which setting fixes it. After a failed print, pick the defect below that report (stringing, warping, splitting layers, poor overhangs, elephant foot or bands on the walls): it names one setting to change next, or says "not known". You can save that diagnosis, with a note and up to four photos, as one HTML file of your own. No print has confirmed these rules yet. The page runs in the browser and sends nothing. Once opened, it also works without network, at the address the link leads to (`/next/check`).

## Tune a filament

[This page](https://filamend.github.io/filamend/tune) names the next test print for a spool on the H3C, works out the value from what you read on the print, and keeps a log you can take back line by line. The log stays in the browser; export it to a file to keep it safe. Its sums come from Bambu Studio's source; no print has proven them yet.

## Download

The zip is attached to each [release](https://github.com/filamend/filamend/releases/latest): [docs/install.md](docs/install.md). Which print preset for what, what the presets set, how they differ from Bambu's stock presets and how to print supports with a second filament: [docs/profiles.md](docs/profiles.md). Every preset: [docs/catalog.md](docs/catalog.md).

## Layout

| Path | What it is |
| --- | --- |
| `config/h3c.json` | The printer: nozzles, the stock Generic filament preset per material and nozzle, print styles with the stock print preset each builds on |
| `config/filaments.json` | One entry per filament: material, maker notes, the maker's values |
| `upstream.lock.toml` | The Bambu Studio release the presets are built for and its stock profile tree |
| `src/generate.py` | Builds the presets into `out/bambu/` |
| `src/resolve.py` | Resolves stock preset inheritance; shows the value of any stock setting |
| `src/fetch.py`, `src/targets.py` | Fetch and read the pinned stock profiles |
| `src/lint.py`, `src/install.py`, `src/release.py`, `src/docs.py`, `src/page_data.py` | lint (no G-code, post-processing or printer address in a preset), install guard, release files, generated docs, data of the choice of a preset, the sliced file check and the tuning log |
| `scripts/build.sh` | Generate into `out/` and install into Bambu Studio |
| `scripts/release.sh` | Build the release files into `dist/` |
| `release-please-config.json`, `.release-please-manifest.json`, `.github/workflows/release.yml` | Releases: [Release](#release) |
| `experiments/e2/` | Experiment E2: induced cases, test models, arms, the run and score scripts ([docs/experiments.md](docs/experiments.md)) |
| `tests/` | pytest tests, `check.sh` (the generated output against the golden files in `tests/golden/`) |
| `brand/` | The logo: the mark (the spliced f), the wordmark and the lockup (mark and wordmark side by side) in light, dark and one color, favicons, avatar and social preview |
| `site/` | The docs site (Docusaurus, pnpm), built from `docs/` |
| `site/src/check/` | The sliced file check: `read/` reads the file, `rules/` finds what is wrong, `data/` holds the stock values and makers' ranges (`src/page_data.py` writes them) and `rules.json`, the rules from a defect to a setting, `page/` shows the result |
| `site/src/choose/` | The choice of a preset on the same page: `read/` reads the model, `measure/` measures it, `rules/` chooses the preset and the notes, `estimate/` gives time and filament, `data/` holds values of the presets (`src/page_data.py` writes them), `page/` shows the result |
| `site/src/tune/` | The tuning log: `tests.ts` and `foot.ts` hold the tests and their sums, `log.ts` the log, its file and take back, `store.ts` keeps it in the browser, `page/` shows it. `fixtures/log-v1.json` must open in every later version |
| `.devcontainer/` | The dev container: [Dev container](#dev-container) |
| `scripts/logo/` | Builds `brand/`: `uv run scripts/logo/generate.py` (needs `rsvg-convert` from librsvg) |

## Build your own

Close Bambu Studio, then `scripts/build.sh` (or `--no-install` to only generate into `out/`). It installs into the preset folder Bambu Studio loads (`preset_folder` in its `.conf`: the logged-in account's folder, else `user/default`) and stops with a diff if a preset it installed was changed in the slicer since (`--force` overwrites). Change values here, not in the GUI.

## Setup

Linux with Python 3.12 or later, [uv](https://docs.astral.sh/uv/), `bash` and `git` (on macOS, generating, checking and releasing work; installing does not, since the preset folders differ). The scripts run the generators with `uv run`, which installs their pinned dependencies from `uv.lock`. The generator validates `config/` and `upstream.lock.toml` when it reads them and stops with the file and field of a wrong value. It reads Bambu Studio's stock profiles: `FILAMEND_BAMBU` if set, else the tree `src/fetch.py` fetched (`tests/check.sh` and `scripts/release.sh` fetch it), else the installed app in `/opt/bambustudio-bin`. The presets are built for this release (`upstream.lock.toml`):

| Slicer | Version | Stock profiles |
|---|---|---|
| Bambu Studio | 02.09.02.65 | [`bambulab/BambuStudio` v02.09.02.65](https://github.com/bambulab/BambuStudio/tree/v02.09.02.65/resources/profiles) |

## Dev container

`.devcontainer/` holds a container with uv, Node.js 26, pnpm and git, for rootless Podman: `devcontainer up --workspace-folder . --docker-path podman --docker-compose-path podman-compose`, or VS Code Dev Containers. Its `initializeCommand`, `.devcontainer/initialize.sh`, runs on the host and writes `.devcontainer/.env` and `.devcontainer/compose.git.yaml`. The container mounts the checkout at its host path. Read-only inside it: the git directory (`git rev-parse --git-common-dir`), a worktree's `.git` file and `.devcontainer/`. It gets no host home, no credentials and no container engine socket.

Commits run on the host. Review what the container changed in hook configs, install scripts, `.vscode/` or a new `.git` directory in a subfolder before the next host git command or commit: host tools run them.

Use one checkout for the host and another for the container. Both would install into the same `site/node_modules` and `.venv`, whose native files and Python differ between the two.

The devcontainer CLI forwards no credentials. VS Code Dev Containers can forward the host's git credentials and Docker credentials into the container, copies the host's `.gitconfig`, and forwards a running SSH agent (`SSH_AUTH_SOCK`). Turn the first three off in your VS Code user settings:

```json
"dev.containers.gitCredentialHelperConfigLocation": "none",
"dev.containers.dockerCredentialHelper": false,
"dev.containers.copyGitConfig": false
```

VS Code documents no setting for the SSH agent ([Sharing Git credentials](https://code.visualstudio.com/remote/advancedcontainers/sharing-git-credentials)): start it with `SSH_AUTH_SOCK` unset to keep the agent out.

## Check

The gates CI runs (one required check, `check`) need [uv](https://docs.astral.sh/uv/), which installs the pinned tools from `uv.lock`:

```
uv sync --locked
uv run ruff check && uv run ruff format --check && uv run basedpyright && uv run pytest
uv run shellcheck scripts/*.sh tests/*.sh .devcontainer/*.sh && uv run actionlint && uv run zizmor --format=github .github && uv run typos && uv run reuse lint
```

zizmor runs its online audits only when `GH_TOKEN`, `GITHUB_TOKEN` or `ZIZMOR_GITHUB_TOKEN` is set ([operating modes](https://docs.zizmor.sh/usage/#operating-modes)). In CI, actionlint, zizmor, dependency review, the pull request title check and CodeQL run in the shared workflows of [LandinHaus/workflows](https://github.com/LandinHaus/workflows), pinned in `.github/workflows/ci.yml`.

The docs site needs Node.js 26 and pnpm, which runs the version `packageManager` in `site/package.json` pins. In `site/`: `pnpm install --frozen-lockfile --ignore-scripts && pnpm test && pnpm typecheck && pnpm build && pnpm test:browser`. The last one opens the built site in Chromium. If Playwright's Chromium is missing, `pnpm exec playwright install --no-remove chromium` downloads it.

`uv run python src/fetch.py` fetches the stock profiles pinned in `upstream.lock.toml` (only their JSON files, checked against the locked commit, tree and index version) into `~/.cache/filamend/upstream`. Before the rename to Filamend, the variables were `SLICER_PROFILES_BAMBU` and `SLICER_PROFILES_CACHE` and the cache was `~/.cache/slicer-profiles/upstream`: rename any you set, and delete the old cache folder. `tests/check.sh` fetches them, regenerates every preset and compares it with the readable golden files in `tests/golden/`; CI runs it, so no slicer has to be installed. After an intended change, run `tests/check.sh --update` and review `git diff tests/golden`.

## Release

Releases come from CI; the maintainer only merges the release pull request.

1. [release-please](https://github.com/googleapis/release-please) keeps one release pull request open from the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) on `main`: it sets the version in `pyproject.toml`, `uv.lock` and `.release-please-manifest.json` and adds the changelog to `CHANGELOG.md`. Only commits of the types the changelog shows (`feat`, `fix`, `perf`, `revert`, `docs`) and breaking changes make a release; the hidden types (`refactor`, `test`, `build`, `ci`, `chore`, `style`) alone make none (`release-please-config.json`). Before 1.0.0, a `feat` or breaking commit raises the minor version, any other the patch version. The pull request runs the same required checks as any other.
2. Merging it creates the tag `v<x.y.z>` and a draft GitHub release with that changelog (`draft` and `force-tag-creation` in `release-please-config.json`).
3. The same run then starts the `assets` job of `.github/workflows/release.yml`: it checks that release-please released the commit of this push and that `pyproject.toml` carries the tag's version, builds the release files with `scripts/release.sh v<x.y.z>` and attaches them to the draft, and the job `publish` publishes it with the release App's token. The job `finish` then names the release `filamend v<x.y.z>` and rewrites its notes as one flat list. Immutable releases are on, so a published release takes no more files, but it still takes a new title and notes. If `assets` or `publish` fails, the release stays a draft. When `release-please` succeeded, "Re-run failed jobs" finishes it ("Re-run all jobs" skips `assets`, since release-please finds the release already created). If the release is still a draft after that, or `assets` stopped because release-please released another commit (a re-run stops again), build the files on the tagged commit with `scripts/release.sh v<x.y.z>`, attach `dist/*` to the draft and publish it by hand.

`scripts/release.sh vX.Y.Z` builds the same files locally into `dist/` from `git archive HEAD` (commit first). release-please runs as the org's release GitHub App (repository variable `RELEASE_APP_CLIENT_ID`, secret `RELEASE_APP_PRIVATE_KEY` of the environment `release`), since a pull request opened with `GITHUB_TOKEN` starts no checks ([GitHub docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow)).

## License

| What | License |
|---|---|
| Code, docs, the docs site and the manifest schema (`src/`, `scripts/`, `tests/` except `tests/golden/`, `docs/`, `site/`, `schemas/`, workflows) | GNU Affero General Public License, version 3 or (at your option) any later version (AGPL-3.0-or-later), see [LICENSE](LICENSE). The GitHub Octicons icon paths in `site/src/components/RepoWidget.tsx` are MIT, see [LICENSES/MIT.txt](LICENSES/MIT.txt). The stock values in `site/src/check/data/stock.json` and `site/src/choose/data/levels.json` come from the profiles of [Bambu Studio](https://github.com/bambulab/BambuStudio) (AGPL-3.0) |
| Data (`config/`, `site/src/check/data/rules.json`), the generated presets in the release zip and their copy in `tests/golden/`, `manifest.json` and `SHA256SUMS` | [CC0 1.0](LICENSES/CC0-1.0.txt) |
| The Filamend name and logo (`brand/`) and the logo generator (`scripts/logo/generate.py`) | All rights reserved, see [LICENSES/LicenseRef-Brand.txt](LICENSES/LicenseRef-Brand.txt). Its font, Nunito in `scripts/logo/`, is [OFL-1.1](LICENSES/OFL-1.1.txt) |

`REUSE.toml` states the license of every file. Third-party material keeps its license: the presets name the slicers' stock presets as their parents and do not copy them, and values taken from makers' data sheets, the slicers' stock profiles and filament databases are cited, not relicensed. v0.2.0 and earlier releases stay MIT for their code, docs and schema.
