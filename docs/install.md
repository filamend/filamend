# Install the presets

Download `filamend-bambu-<version>.zip` from the [latest release](https://github.com/filamend/filamend/releases/latest) and import it into Bambu Studio. It holds the print and filament presets for the Bambu Lab H3C; every preset is listed in [catalog.md](catalog.md), and `NOTICE.md` in the release names its license.

## Check the download

Each release also carries `SHA256SUMS` and `manifest.json` (every preset with its checksum and license). In the download folder:

```
sha256sum --ignore-missing -c SHA256SUMS
```

## Import

1. In Bambu Studio, choose **File > Import > Import Configs**.
2. Select the zip, or the JSON files from inside it, and confirm.
3. Compare the number in the "Import result" message with the number of presets in the zip: **30 presets**, 13 print and 17 filament. Earlier releases have other numbers.
4. Restart Bambu Studio if the new presets do not show up.

If the number is lower, some presets were skipped. Bambu Studio gives no other message; it only writes the reason to its log. Compare the preset lists in the app with [catalog.md](catalog.md) to see which ones are missing. The two reasons to expect:

- You answered No when it asked to overwrite a preset with the same name. Import again and choose Yes.
- Your Bambu Studio lacks the stock preset it builds on. Compare your version with the one in the [README](https://github.com/filamend/filamend/blob/main/README.md).

## Fallback: unzip into the preset folder

If the import refuses the zip, close Bambu Studio, unzip into its user preset folder and start it again. The zip holds `process/` and `filament/`; both must land directly in the preset folder, `~/.config/BambuStudio/user/default/` on Linux (tested). When you are logged in, use the folder `user/<account id>/` that the app loads (`preset_folder` in `~/.config/BambuStudio/BambuStudio.conf`) instead of `default`; presets there may sync to Bambu's cloud. Windows and macOS keep the same folder in the app's data directory (unverified: `%APPDATA%\BambuStudio\` and `~/Library/Application Support/BambuStudio/`).

Set `version` to the release you downloaded, as in the name of the zip:

```
cd ~/.config/BambuStudio/user/default
version=vX.Y.Z
unzip -o ~/Downloads/filamend-bambu-$version.zip
```

## After the import

- Choose the stock `Bambu Lab H3C <size> nozzle` printer; the presets show for the nozzles they are made for.
- The presets inherit from Bambu Studio's stock profiles by name. They match the version in the [README](https://github.com/filamend/filamend/blob/main/README.md).
- After you sync the filament list with the AMS, look at the list. The sync can only choose stock presets, so it puts a slot on, for example, `Generic PLA`. Choose the Filamend preset for that slot again by hand.

## Update

Import the new zip the same way and choose **Yes to All** when Bambu Studio asks to overwrite. This replaces values you changed in these presets, so save your own version under another name first. Presets that a new release no longer has stay in the app until you delete them.

## Remove

Bambu Studio can delete many presets at once:

1. Choose **File > Batch Preset Management**.
2. On the **Process presets** tab, tick the print presets of Filamend. Typing `@H3C` into the search box shortens the list to them and your own presets with that text in the name.
3. Click **Delete** and confirm. The question names how many presets go.
4. Do the same on the **Filament presets** tab. Switch it to **Others**: presets that build on a stock preset are listed there. `HQ` finds the ones of Filamend.

**Select All** ticks every preset of yours in that list, also the ones the search box hides. Use it only if you want to delete them all.

For a single preset, select it, open its settings and click the **×** next to the save button ("Delete this preset").

If you use a Bambu account and presets sync to the cloud, stay logged in while you delete: the app then deletes the cloud copy too. A preset deleted while logged out, or by removing its file, can come back from the cloud at the next login.

After an update from v0.5.0 or earlier, delete the 8 print presets with `MM-Support` in the name. Bambu Studio now suggests those settings itself: [Supports from a second filament](profiles.md#supports-from-a-second-filament).

The import count and the skipped presets ([`PresetBundle.cpp`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/libslic3r/PresetBundle.cpp#L1236-L1433), [`MainFrame.cpp`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/slic3r/GUI/MainFrame.cpp#L4314-L4357)), the removal of many presets ([`UserPresetsDialog.cpp`](https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/slic3r/GUI/UserPresetsDialog.cpp)), the AMS sync and the cloud copies are described from Bambu Studio's source at the version in the README and [Bambu's wiki](https://wiki.bambulab.com/en/software/bambu-studio/preset).
