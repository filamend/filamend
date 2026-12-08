# E2 arms

| Arm | What answers | Files |
|---|---|---|
| A | The model, asked in plain words with the photos and the settings file | `a.md` (the prompt) |
| B | The same model, its answer bound to a schema: a defect label from `c.json` and changes whose keys are the case's native keys; the settings file holds their current values | `b.md` (the prompt), `schema()` in `../run.py` |
| C | Rules on a defect picked by hand from the photos, reading the settings the case carries | `c.json`, `apply()` in `../kit.py` |
| D | The rules of C on the defect label B gave | `c.json`, `apply()` in `../kit.py` |

A rule of `c.json` fires when the key's value is past its limit in the wrong direction (below for `up`, above for `down`); the change sets the key to the limit. A limit can be per material (`filament_type`). When no rule of the defect fires, the first rule that applies and is not at its `bound` moves its key by `step`, at most to the bound.
