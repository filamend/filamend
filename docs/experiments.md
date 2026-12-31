# Experiments

Questions the code cannot answer, tried by hand in the slicer. Each result names the app version and the date; a release that depends on one waits for it.

| Id | Question | Needed for | Status |
|---|---|---|---|
| E2 | Does a model bound to the slicer's keys, or rules on a defect label, name the setting that fixes an induced print defect more often than a plain chat prompt? (gate G0) | which arm the defect diagnosis features build on | not planned |
| E3 | Does File > Import > Import Configs in Bambu Studio accept a release zip, and a zip that also holds a `NOTICE.md`? | the install page; whether the license notice can go inside the zip | not run |

Until E3 passes, `NOTICE.md` ships beside the zip as a release file, not inside it.

## E2: defect diagnosis (gate G0)

E2 is not planned. The [sliced file check](https://filamend.github.io/filamend/check) answers a defect with rules on its own findings instead. The kit and the protocol stay.

Each case is a print on the H3C with exactly one wrong setting. Four arms look at its photos and settings and name the defect and the changes; a blind scoring sheet then decides gate G0.

The kit is in `experiments/e2/`:

| Path | What it is |
|---|---|
| `cases/c01.json` to `c15.json` | The 15 induced cases: stock printer, print and filament presets, the wrong key with its wrong and correct value, the defect it should cause, the test model, and `settings`, the current value of every key the rules name |
| `models/` | The test models (STL, millimeters): a 40 mm box, two pillars, a 150 mm bar, a one-layer pad, an 80 mm tower and a 55 degree overhang |
| `arms/` | The arms: A, a plain chat prompt (`a.md`); B, the same model with its answer bound to a schema of the case's native keys (`b.md`); C, rules on a defect picked by hand (`c.json`); D, the rules of C on B's defect label. `arms/README.md` explains the rules |
| `kit.py` | Writes the user preset of each case, the one that holds its wrong value |
| `run.py` | Asks the arms, stops before the model calls pass 10 USD, writes the blind sheet and the key |
| `score.py` | Joins the filled sheet with the key and prints the G0 decision |

Arms A and B send the same input: the photos, a `settings.json` with every setting of the merged printer, print and filament presets (what a project file holds) and the prompt. Both run on one model, `claude-opus-5-5` (`MODEL` in `run.py`), and the key names the model that answered. C and D read only the settings the case carries.

### Protocol

1. Fetch the pinned stock profiles: `uv run python src/fetch.py`.
2. Write the case presets: `uv run python experiments/e2/kit.py out/e2`. Import each file of `out/e2/` with File > Import > Import Configs.
3. Print each case on the 0.4 mm nozzle and the textured PEI plate with its process and filament preset (the case's `E2 <case>` preset for the one that holds the wrong key, the stock preset for the other) and its model from `models/`. A print that shows no defect: change `wrong` further in the same direction, update `settings` to match (`tests/test_e2.py` checks both against the stock tree) and reprint.
4. Photograph each print. Put the photos in one folder per case outside the repository (`photos/c01/`, ...); JPEG, PNG or WebP, at most 3.75 MB and 8000 pixels on the long side each, at most 22.5 MB per case (the API's limits once the photos are encoded).
5. Pick the defect of each case from its photos alone, for arm C, before the run. Write `picks.json`: `{"c01": "under-extrusion", ...}`, with the labels of `arms/c.json`. Ideally someone who has not seen the case files picks.
6. Set a spend limit on the API key as a second stop, then run once: `ANTHROPIC_API_KEY=... uv run python experiments/e2/run.py photos picks.json out/e2-run`. The run makes no call that could take its total past 10 USD: it counts each call's input tokens first, adds 5 %, and charges the full output budget. An answer the model does not give (a refusal, the output limit) counts as no. A run that stops early, at the cap or on an API error, still writes the sheet and the key, but it is void: `score.py` decides nothing on it. Find the cause, then run again into a new folder.
7. Score `out/e2-run/sheet.csv` with `key.json` closed: the answers of all cases are numbered in one random order, without arm labels, and each row names its case's defect and wrong key. Mark each of the four columns `y` or `n`:
   - `defect_right`: the answer names the induced defect.
   - `first_key_fixes`: the first change names the case's wrong key.
   - `direction_right`: that change moves the value toward the correct one.
   - `valid_in_range`: every key the answer names exists in the Bambu Studio version of the README, and every new value is one the slicer accepts without a range warning when typed into that setting.
8. Decide: `uv run python experiments/e2/score.py out/e2-run/sheet.csv out/e2-run/key.json`, then add its row to the results below.

The sheet hides the arm labels, not every trace of the arm: A is the only answer in free text, and C and D give the same answer when B's label equals the pick. Mark each answer by the four criteria alone, whatever its form.

### G0 rules

- Gate set: the 15 induced H3C cases only. Past cases from earlier printers may be added as a separate set; they are reported, never counted.
- Gate metric: the first change names the fixing key (`first_key_fixes`).
- Pass: the best of B, C and D beats A by at least 15 percentage points on the gate metric, and is no worse than A on `valid_in_range`. On 15 cases, 15 points take 3 cases more than A. A tie on the gate metric goes to the arm with more `valid_in_range`, then to the first of B, C and D.
- The bar is fixed before the run; no rerun rescues a near miss.
- The winning arm is recorded: it decides the shape of the diagnosis features before they are built.

| Date | Model | Bambu Studio | A | B | C | D | Winner | G0 |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Each arm column holds `first_key_fixes` and `valid_in_range` out of 15, as `score.py` prints them.

## E3: zip import

App: Bambu Studio at the version in the README, with the stock Bambu Lab H3C printer added for the 0.2, 0.4, 0.6 and 0.8 mm nozzles (the import skips a preset whose stock parent it cannot find). Log out of any Bambu account first: logged in, the app syncs user presets to the account's cloud (`GUI_App::start_sync_user_preset`), so restoring the folder no longer undoes the import, and Yes to All overwrites the cloud copies of earlier presets with the same names.

1. Build the release files: `scripts/release.sh v0.2.0` (files in `dist/`).
2. Make the second test zip: `cp dist/filamend-bambu-v0.2.0.zip /tmp/e3-notice.zip && zip -j /tmp/e3-notice.zip dist/NOTICE.md`.
3. Close Bambu Studio and copy its user preset folder (see [install.md](install.md)) somewhere safe.
4. Start it, choose File > Import > Import Configs and select the plain zip. If it asks to overwrite a preset of an earlier install with the same name, choose Yes to All and note it. Note the "Import result" message and whether `0.20mm Strong @H3C 0.4` and `SUNLU PLA+ 2.0 HQ` show for the H3C 0.4 nozzle printer.
5. Import `/tmp/e3-notice.zip` the same way, with Yes to All at the overwrite prompt (the presets of step 4 exist now). Note the message and whether it is accepted, refused or the extra file ignored.
6. To undo the import, close Bambu Studio and restore the copied folder (this undoes it only because the app was logged out).

Expected from the source of Bambu Studio 02.09.02.65 (`MainFrame::load_config_file` in [MainFrame.cpp](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/slic3r/GUI/MainFrame.cpp), `PresetBundle::import_presets` in [PresetBundle.cpp](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/libslic3r/PresetBundle.cpp)): the file dialog takes `.zip`; every member is read as a preset by its file name, a member that is not a preset (such as `NOTICE.md`) is skipped, and the message reads "There are 30 configs imported. (Only non-system and compatible configs)" for both zips.

| App and version | Date | Plain zip | Zip with `NOTICE.md` |
|---|---|---|---|
| Bambu Studio | | | |
