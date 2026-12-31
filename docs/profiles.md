# What the presets do

The presets are Bambu Studio user presets for the Bambu Lab H3C. Each one inherits a stock H3C preset by name and stores only the values set here; everything else shows as inherited, so vendor updates still reach you. The data lives in `config/h3c.json` and `config/filaments.json`, and `src/docs.py` generates three tables on this page from it: the zips, the stock parent and changed keys per style, and the filament presets. The other tables are written by hand. Every preset is listed by name in [catalog.md](catalog.md).

## What the presets aim for

The presets keep Bambu's H3C tuning and change only what a print style or a spool needs.

- The filament presets replace the generic temperatures and density with the maker's numbers for that spool. They set no speed and no flow limit, and only the two ASA presets set a fan value.
- The print presets change the infill, and slow down only what shows or shakes: the outer wall in Default and the infill acceleration. Inner walls and solid infill keep Bambu's speeds, because nobody sees them and the filament's flow limit slows them anyway.

## What is in each zip

<!-- generated: zips -->

| Zip | Print presets | Filament presets | License |
|---|---|---|---|
| `bambu` (Bambu Studio) | 13 | 17 | CC0-1.0 |

<!-- end generated -->

There are no printer presets: choose the stock `Bambu Lab H3C <size> nozzle` printer and pick the print and filament presets. OrcaSlicer has no H3C profiles yet; its zip returns once a stable OrcaSlicer release ships them.

## Print presets

**Nobody has printed these presets yet.** The values come from Bambu's own presets, published tests and test slices. All times are Bambu Studio's estimates, and an estimate says nothing about how a print looks. [Three trial prints](#check-them-yourself) help you check.

| Preset | For | Nozzles | Bracket | Solid box |
|---|---|---|---|---|
| Draft | Quick tries, parts whose looks don't matter | 0.4 | 39 min | 33 min |
| Default | Most parts | 0.2, 0.4, 0.6, 0.8 | 49 min | 45 min |
| Default, 0.16 mm layers | Everyday parts with slopes: smaller steps | 0.4 | 60 min | 52 min |
| High Quality, 0.16 mm layers | Parts to look at | 0.4 | 62 min | 65 min |
| High Quality, 0.12 mm layers | Round tops and small detail | 0.4 | 79 min | 80 min |
| High Quality, 0.08 mm layers | Small parts with flat round tops or very fine detail | 0.4 | 119 min | 124 min |
| Strong | Parts that carry load | 0.2, 0.4, 0.6, 0.8 | 60 min | 87 min |
| *Bambu's 0.20mm Standard, to compare* | | | 43 min | 34 min |

The times are for the 0.4 nozzle and Generic PLA, without the 7 minutes the printer needs to start. The bracket is 60 × 40 × 50 mm, the box 80 × 60 × 16 mm. With this nozzle, Draft has 0.24 mm layers, and Default and Strong have 0.20 mm where the table names no other.

Finer layers make the steps on a slope or a round top smaller; upright walls gain little. Against Default with 0.20 mm layers, the bracket takes about 1.2 times as long at 0.16 mm (Default), 1.6 times at 0.12 mm and 2.4 times at 0.08 mm.

The 0.2, 0.6 and 0.8 nozzles have no Draft and no High Quality. Their flow limit already holds PLA walls at about 80, 72 and 41 mm/s, so a slower outer wall would bring little. For finer layers on the 0.2 nozzle, use Bambu's `0.08mm High Quality @BBL H3C 0.2 nozzle`.

Each style changes only the keys below on its stock print preset:

<!-- generated: styles -->

| Style | Nozzle | Stock parent | Changed keys |
|---|---|---|---|
| Draft | 0.4 | `0.24mm Standard @BBL H3C` | `sparse_infill_density` 10%, `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000 |
| Default | 0.2 | `0.10mm Standard @BBL H3C 0.2 nozzle` | `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000 |
| Default | 0.4 | `0.20mm Standard @BBL H3C` | `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000, `outer_wall_speed` 60, `outer_wall_acceleration` 4000 |
| Default | 0.4 | `0.16mm Standard @BBL H3C` | `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000, `outer_wall_speed` 60, `outer_wall_acceleration` 4000 |
| Default | 0.6 | `0.30mm Standard @BBL H3C 0.6 nozzle` | `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000 |
| Default | 0.8 | `0.40mm Standard @BBL H3C 0.8 nozzle` | `sparse_infill_pattern` crosshatch, `sparse_infill_acceleration` 8000 |
| High Quality | 0.4 | `0.16mm High Quality @BBL H3C` | `z_direction_outwall_speed_continuous` 1 |
| High Quality | 0.4 | `0.12mm High Quality @BBL H3C` | `z_direction_outwall_speed_continuous` 1 |
| High Quality | 0.4 | `0.08mm High Quality @BBL H3C` | `z_direction_outwall_speed_continuous` 1 |
| Strong | 0.2 | `0.10mm Standard @BBL H3C 0.2 nozzle` | `wall_loops` 5, `sparse_infill_density` 25%, `sparse_infill_pattern` gyroid, `sparse_infill_acceleration` 8000, `top_shell_thickness` 1.0, `bottom_shell_thickness` 0.8 |
| Strong | 0.4 | `0.20mm Standard @BBL H3C` | `wall_loops` 6, `sparse_infill_density` 25%, `sparse_infill_pattern` gyroid, `sparse_infill_acceleration` 8000, `top_shell_thickness` 1.4, `bottom_shell_thickness` 1.2 |
| Strong | 0.6 | `0.30mm Standard @BBL H3C 0.6 nozzle` | `wall_loops` 4, `sparse_infill_density` 25%, `sparse_infill_pattern` gyroid, `sparse_infill_acceleration` 8000, `top_shell_thickness` 1.6, `bottom_shell_thickness` 1.2 |
| Strong | 0.8 | `0.40mm Standard @BBL H3C 0.8 nozzle` | `wall_loops` 3, `sparse_infill_density` 25%, `sparse_infill_pattern` gyroid, `sparse_infill_acceleration` 8000, `top_shell_thickness` 1.8, `bottom_shell_thickness` 1.4 |

<!-- end generated -->

Names read `<layer>mm <style> @H3C <nozzle>`, for example `0.20mm Strong @H3C 0.4`. Each value is written once per slot of the stock preset's list for that setting, so every slot gets it: a print preset has a slot per hotend variant (Standard, High Flow and TPU 2.85 mm; no TPU slot on the 0.2 nozzle), and a filament preset holds one or two copies.

The stock values below are from the stock profiles of the Bambu Studio release in the [README](https://github.com/filamend/filamend/blob/main/README.md); `uv run python src/resolve.py BBL "<preset>" <setting>` prints any of them.

### Why these values

- **Cross hatch infill** (Draft, Default): its lines don't cross within a layer, so the nozzle doesn't run over them as it does with Bambu's stock grid ([Bambu on infill patterns](https://wiki.bambulab.com/en/software/bambu-studio/fill-patterns)). In the test slices of the box, its infill took about a third less time than gyroid. No strength test of it turned up, so Strong uses gyroid.
- **Infill acceleration 8000 mm/s²** (Draft, Default, Strong): Bambu's own quality presets for the H3C use it, Standard has 20000. Bambu Studio 2.9.2 and later warns about vibration and noise with gyroid and honeycomb infill from 10000 on the H3C.
- **Outer wall 60 mm/s and 4000 mm/s²** (Default, 0.4 nozzle only): the values of Bambu's High Quality presets, on every hotend. Bambu's 0.20mm Standard has 200 mm/s, 500 on High Flow, its 0.16mm Standard 200 mm/s on both; the acceleration is 7000 mm/s². Walls that change speed less also change [gloss](https://wiki.bambulab.com/en/filament-acc/filament/print-quality/different-gloss) less. Whether it has to be as slow as 60 on the H3C is open.
- **Smoothing wall speed along Z** (High Quality): evens out the wall speed from layer to layer and took next to no time in test slices of other presets. Bambu Studio marks it as experimental. Everything else is Bambu's own preset, its gyroid infill included. So is the thinner top at 0.12 mm layers: 5 layers, 0.6 mm; at 0.08 and 0.16 mm layers it is at least 1 mm.
- **10 % infill** (Draft): enough to hold the top layers in most parts. That is a guess, not a test.

### Strong

Strong is for parts that carry load. Values are per nozzle, 0.2 / 0.4 / 0.6 / 0.8:

| Setting | Bambu stock | Strong |
|---|---|---|
| `wall_loops` | 4 / 2 / 2 / 2 | 5 / 6 / 4 / 3 |
| `sparse_infill_density` | 15% | 25% |
| `sparse_infill_pattern` | grid | gyroid |
| `top_shell_thickness` (mm) | 0.8 / 1.0 / 0.8 / 0.8 | 1.0 / 1.4 / 1.6 / 1.8 |
| `bottom_shell_thickness` (mm) | 0 | 0.8 / 1.2 / 1.2 / 1.4 |
| `sparse_infill_acceleration` (mm/s²) | 20000 (100% of the default acceleration) | 8000 |

In earlier releases, Strong had 40 % infill on every nozzle and 5 walls on the 0.4 nozzle. Now it has 25 % and 6 walls there; the other nozzles keep their walls. The reasons:

- A wall gives more strength for its plastic than infill. In one test, 1 kg more breaking load took 0.25 m of filament in walls and 0.64 m in infill ([HackSpace](https://magazine.raspberrypi.com/articles/experiments-with-strong-3d-prints)). In another, a hook with 5 walls and 10 % infill held about 22 % more than one of the same weight with 2 walls and 42 % ([CNC Kitchen's test, on 3ders](https://www.3ders.org/articles/20190208-stefan-at-cnc-kitchen-experimenting-with-smart-infill-for-stronger-3d-prints.html)).
- 40 % gyroid took 100 of the 132 minutes of the solid box. The new Strong takes 87 minutes for it, and 60 instead of 69 for the bracket.
- Bambu's own Strength presets for the X1C and A1 also use 6 walls and 25 % on the 0.4 nozzle, and 4 walls and 25 % on the 0.6 nozzle.

The price: only the 0.4 nozzle has one more wall, and it does not make up for all of the infill, so a part with a big core gets somewhat weaker than before. On the 0.2, 0.6 and 0.8 nozzles Strong only lost infill, so every part is somewhat weaker there than before. **Set 40 % for parts with a big core, and grid at 40 % for parts that are squeezed.**

Strong keeps its name, so when you [import the new zip](install.md#update) and choose **Yes to All**, it replaces the Strong you have; with No, the old values stay.

Bambu Studio adds top and bottom layers until a shell reaches its thickness. With the 0.4 nozzle at 0.2 mm layers, that gives 7 top layers instead of 5 and 6 bottom layers instead of 3. No reason is recorded for the individual shell values.

### Which infill for what

Walls first: for more strength, add a wall before you add infill. These are starting points, not proven on the H3C.

| Part | Infill | Walls |
|---|---|---|
| Decorative | cross hatch 10 %; lightning if it only has to hold up the top | 2 |
| Everyday | cross hatch 15 % | 2 |
| Functional | gyroid 25 % | 4 to 6 |
| Load-bearing | gyroid 25 %; 40 % with a big core | 6 |
| Squeezed | grid 40 % | 6 |
| Flexible (TPU) | gyroid or concentric, 10 to 30 % | 2 to 3 |
| Large flat top | cross hatch or gyroid, 15 % or more, with 5 top layers; not adaptive cubic | 2 |

Grid was the strongest and gyroid the weakest of four patterns in a [crush test](https://www.mdpi.com/2073-4360/18/15/1845) at 20 %. Grid lines cross in every layer, though, and the nozzle may scrape over them.

### Check them yourself

| Print | Look at | It passes when |
|---|---|---|
| **Outer wall:** three square tubes, 40 × 40 × 25 mm, in shiny PLA with Default, the outer wall at 60, 100 and 150 mm/s | Fine vertical lines, and ripples after the corners, in light from the side | 60 shows none. If 150 looks the same, the slower wall is not needed |
| **Infill:** two blocks, 40 × 40 × 16 mm, 6 walls and 25 %, one gyroid and one cubic; time both with a watch | Real time against the estimate, knocking, marks on the top | Gyroid takes at most 10 % more or less than the estimate |
| **Layer time:** a post, 12 mm wide and 40 mm high, alone on the plate, once with 8 s and once with 4 s as the filament's layer time | Soft edges, bulges, changes in gloss | The 4 s post has edges as sharp as the 8 s one and is as wide, within 0.1 mm |

## Supports from a second filament

A support whose interface (the layers that touch the part) is printed in a filament that doesn't bond to the part can touch it without a gap, so the underside prints on a solid surface and the support still comes off. Examples are PLA under a PETG part or HIPS under ASA. No preset is needed: Bambu Studio suggests the settings.

1. Add both filaments to the project, place the part and give it its filament.
2. In the print settings, open **Support** and turn on **Enable support**.
3. Under **Support filament**, set **Support/raft interface** to the second filament. Leave **Support/raft base** at Default.
4. Accept the suggestion Bambu Studio shows. It sets the top gap and the interface spacing to 0, the interface pattern to interlaced and the support layers to the part's layer height; for some pairs also a few more.
5. Slice and look at the preview: the interface in the second filament, the prime tower, the time and the filament used.

The suggestion comes for PLA with PETG (either way round), PLA under TPU, soluble filaments, and filaments marked as support material, which the CC3D HIPS presets are.

What it does not do:

- It does not turn supports on, and for PLA with PETG and for HIPS it leaves the support type, the number of interface layers and the gap below a support that stands on the part at the preset's values.
- For other pairs there is no suggestion. Don't set the gap to 0 when interface and part are the same material: they fuse.
- It does not check that the two materials separate. Try a new pair on a small part first. If the HIPS fuses to ASA, drop its temperature toward 245 C.
- It does not avoid filament changes: every layer with interface needs at least one. When the interface filament has its own PrintTool, Bambu calls the change [close to no purging](https://wiki.bambulab.com/en/h3c/manual/faq); filaments that share a PrintTool purge.

This is read from Bambu Studio's source ([`support_recommended_params.json`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/resources/profiles/BBL/filament/support_recommended_params.json), [`Tab.cpp`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/slic3r/GUI/Tab.cpp)) and not tried in the app.

Releases up to v0.5.0 had MM-Support and Strong MM-Support print presets for this. They are gone; [delete the old ones](install.md#remove) in the app.

## Filament presets

Third-party filaments without an H3C stock preset. Each preset inherits the H3C Generic preset of its material for the nozzle; where the stock tree has a separate Generic preset for a nozzle, the filament gets a separate preset for it.

<!-- generated: filaments -->

| Preset | Material | Stock parent | Nozzles |
|---|---|---|---|
| SUNLU PLA+ 2.0 HQ 0.2 nozzle | PLA | `Generic PLA @BBL H3C 0.2 nozzle` | 0.2 |
| SUNLU PLA+ 2.0 HQ | PLA | `Generic PLA @BBL H3C` | 0.4, 0.6, 0.8 |
| SUNLU PLA Matte HQ 0.2 nozzle | PLA | `Generic PLA @BBL H3C 0.2 nozzle` | 0.2 |
| SUNLU PLA Matte HQ | PLA | `Generic PLA @BBL H3C` | 0.4, 0.6, 0.8 |
| SUNLU PETG 2.0 HQ 0.2 nozzle | PETG | `Generic PETG @BBL H3C 0.2 nozzle` | 0.2 |
| SUNLU PETG 2.0 HQ | PETG | `Generic PETG @BBL H3C` | 0.4, 0.6, 0.8 |
| eSUN PETG HQ 0.2 nozzle | PETG | `Generic PETG @BBL H3C 0.2 nozzle` | 0.2 |
| eSUN PETG HQ | PETG | `Generic PETG @BBL H3C` | 0.4, 0.6, 0.8 |
| SUNLU HS Matte PETG HQ 0.2 nozzle | PETG HF | `Generic PETG HF @BBL H3C 0.2 nozzle` | 0.2 |
| SUNLU HS Matte PETG HQ | PETG HF | `Generic PETG HF @BBL H3C 0.4 nozzle` | 0.4, 0.6, 0.8 |
| CC3D HIPS HQ 0.2 nozzle | HIPS | `Generic HIPS @BBL H3C 0.2 nozzle` | 0.2 |
| CC3D HIPS HQ | HIPS | `Generic HIPS @BBL H3C 0.4 nozzle` | 0.4, 0.6, 0.8 |
| Anycubic ASA HQ 0.2 nozzle | ASA | `Generic ASA @BBL H3C 0.2 nozzle` | 0.2 |
| Anycubic ASA HQ | ASA | `Generic ASA @BBL H3C 0.4 nozzle` | 0.4, 0.6, 0.8 |
| SUNLU ASA HQ 0.2 nozzle | ASA | `Generic ASA @BBL H3C 0.2 nozzle` | 0.2 |
| SUNLU ASA HQ | ASA | `Generic ASA @BBL H3C 0.4 nozzle` | 0.4, 0.6, 0.8 |
| SUNLU TPU 95A HQ | TPU | `Generic TPU @BBL H3C` | 0.4 |

<!-- end generated -->

Each preset sets the maker's nozzle temperatures and range, the density where a source gives it, and the maker as `filament_vendor`. Anycubic ASA HQ also sets the textured and engineering plate to 100 C (Generic: 90) and eSUN PETG HQ sets them to 75 C (Generic: 70), first layer included. Compared with the Generic parents, which hold the same values on every nozzle for these settings (a dash keeps the Generic value):

| Filament | Generic parent | Nozzle C | First layer C | Range C | Density g/cm³ |
|---|---|---|---|---|---|
| SUNLU PLA+ 2.0 HQ | PLA | 220 → 215 | - | 190-240 → 205-245 | 1.24 → 1.21 |
| SUNLU PLA Matte HQ | PLA | 220 → 215 | - | 190-240 → 205-245 | 1.24 → 1.31 |
| SUNLU PETG 2.0 HQ | PETG | 255 → 240 | 255 → 245 | 220-270 → 230-270 | 1.27 → 1.22 |
| eSUN PETG HQ | PETG | 255 → 245 | 255 → 245 | 220-270 → 230-260 | - |
| SUNLU HS Matte PETG HQ | PETG HF | 220 → 245 | 220 → 250 | 220-270 → 240-260 | - |
| CC3D HIPS HQ | HIPS | 240 → 250 | 240 → 250 | 220-270 → 240-260 | 1.06 → 1.04 |
| Anycubic ASA HQ | ASA | 260 → 265 | 260 → 265 | 240-280 → 260-280 | 1.04 → 1.09 |
| SUNLU ASA HQ | ASA | - | - | 240-280 → 250-280 | - |
| SUNLU TPU 95A HQ | TPU | 230 → 220 | 230 → 225 | 200-250 → 190-230 | 1.24 → 1.21 |

**The ASA fan:** both ASA presets run the part cooling fan at 35 % at most (`fan_max_speed`, Generic: 80 %), on every nozzle. It is the value of Bambu's own `Bambu ASA @BBL H3C`. [Anycubic's data sheet](https://cdn.shopify.com/s/files/1/0245/5519/2380/files/ANYCUBIC_TDS_ASA_V3.0_2.pdf) recommends 10 %, SUNLU's gives no number. Only short layers change: the fan reaches its maximum at a layer time of 12 s and is at 10 % from 35 s on, as in the Generic preset. Overhangs keep the 80 % of the Generic preset. ASA can warp and split when it cools fast, but nobody has printed with this value yet.

The temperatures and ranges come from the maker's data sheet named in each preset's notes, and the densities from that data sheet or the filament database named there. Where a maker ties its temperatures to print speeds, [Temperature and print speed](#temperature-and-print-speed) gives the reason for the value; for the other filaments, no reason is recorded for where each temperature sits inside the maker's range. No reason is recorded for the first layer running 5 C hotter on some filaments. Every other value, the chamber target included, comes from the H3C Generic parent, unless a data sheet or a filament database (named in the preset's notes) gives a number. ASA heats the chamber to the stock 60 C; HIPS keeps the stock chamber off. A job heats the chamber to the highest target among its filaments, so an ASA part with HIPS support prints at 60 C. The Notes tab carries the maker's data sheet values and drying advice. SUNLU's sheets give a drying temperature but no hours; the hours in those notes have no recorded source.

### Temperature and print speed

Some makers give one temperature band for slow printing and a hotter one for fast printing. Only the outer wall of Default on the 0.4 nozzle is slower than stock, so the band that applies depends on how fast the stock presets actually print.

The filament's flow limit (`filament_max_volumetric_speed`) caps the speed: Bambu Studio slows any line whose flow would pass it. The fastest a line can print is the flow limit divided by the line's cross-section, which Bambu Studio takes as `h × (w − 0.215 h)` for layer height `h` and line width `w` ([`Flow.cpp`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/libslic3r/Flow.cpp#L235-L241)). With the stock presets:

| Nozzle | Stock print preset: layer, line width | Stock flow limit (mm³/s) | Fastest line (mm/s) |
|---|---|---|---|
| 0.2 | 0.10 mm, 0.22 mm | PLA 1.6, PETG 1, PETG HF 1, ASA 2, HIPS 0.5 | PLA 81, PETG 50, PETG HF 50, ASA 101, HIPS 25 |
| 0.4 | 0.20 mm, 0.42-0.45 mm | PLA, PETG, ASA 12, PETG HF 16, HIPS 8, TPU 3.2 | PLA, PETG, ASA 147-159, PETG HF 197-212, HIPS 98-106, TPU 39-42 |
| 0.6 | 0.30 mm, 0.62 mm | PLA, PETG, ASA 12, PETG HF 16, HIPS 8 | PLA, PETG, ASA 72, PETG HF 96, HIPS 48 |
| 0.8 | 0.40 mm, 0.82 mm | PLA, PETG, ASA 12, PETG HF 16, HIPS 8 | PLA, PETG, ASA 41, PETG HF 54, HIPS 27 |

So with PLA, PETG and ASA the 0.4 nozzle prints in the makers' fast band, the 0.2 and 0.6 nozzles in the slow band, and the 0.8 nozzle below the slowest band the makers name, where the slow band is the closest guidance. The outer walls of Default and High Quality on the 0.4 nozzle, at 60 mm/s, are in the slow band too. One filament preset serves the 0.4, 0.6 and 0.8 nozzles, so it needs a temperature that fits both bands. The maker's bands meet at one value, and each of these presets except TPU already uses it:

| Filament | Maker's bands | Nozzle C | First layer C | Decision |
|---|---|---|---|---|
| SUNLU PLA+ 2.0 HQ | 205-215 C at 50-100 mm/s, 215-245 C at 100-200 mm/s ([SUNLU](https://www.sunlu.com/products/pla-plus-2.0-3d-printing-filament)) | 215 | 220 | No change |
| SUNLU PLA Matte HQ | 205-215 C at 50-100 mm/s, 215-245 C at 100-230 mm/s ([SUNLU](https://www.sunlu.com/products/pla-matte-filament)) | 215 | 220 | No change |
| SUNLU PETG 2.0 HQ | 230-240 C at 50-100 mm/s, 240-270 C at 100-200 mm/s ([SUNLU](https://www.sunlu.com/products/petg-2.0)) | 240 | 245 | No change |
| SUNLU ASA HQ | 250-260 C at 50-100 mm/s, 260-280 C at 100-200 mm/s ([SUNLU](https://www.sunlu.com/products/asa-uv-resistant-filament)) | 260 | 260 | No change |
| SUNLU TPU 95A HQ (0.4 nozzle only) | 190-210 C at 50-80 mm/s, 210-230 C at 80-120 mm/s ([data sheet](https://media.sunlu.com/prod/20260330/e8b9c06a-4b93-46cb-9532-d9deb185a7c8.pdf?filename=TDS)) | 220 | 225 | Open: see below |

- A hotter temperature would suit the 0.4 nozzle's fast band, but would put the 0.6 and 0.8 nozzles above the slow band.
- A lower flow limit could keep the 0.4 nozzle under 100 mm/s (about 7.5 mm³/s), but the same limit would slow the 0.6 nozzle to about 45 mm/s and the 0.8 nozzle to about 26 mm/s.
- The flow limits stay at stock.
- The first layer prints its walls at 50 mm/s, in the slow band (40 mm/s on the 0.2 nozzle, below it), and its infill on the 0.4 nozzle at 105 mm/s, in the fast band. On PLA and PETG its temperature is 5 C above the slow band and inside the fast band. The makers give no first-layer temperature, so it stays.

Three questions are for a test print to decide: whether the 0.4 nozzle, at the cool end of the fast band, prints better hotter inside that band, whether the first layer on PLA and PETG prints better at the slow band's top value, and which temperature suits the TPU. It prints at about 40 mm/s, where SUNLU's table points to 190-210 C, but SUNLU printed its own test bars at 45 mm/s and 230 C, and Bambu's Generic TPU also uses 230 C. The preset stays at 220 C until a temperature tower decides.

## Limits

- The presets match the Bambu Studio version in the [README](https://github.com/filamend/filamend/blob/main/README.md). Another version skips a preset whose stock parent it lacks ([install.md](install.md#import)).
- Temperatures and drying advice come from the makers' data sheets and are starting points for your own spool.
