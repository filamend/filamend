"""Install guard: a preset changed in the app stops the next install."""

from collections.abc import Callable
from pathlib import Path
from typing import cast

import pytest

import install


@pytest.fixture
def dirs(tmp_path: Path) -> tuple[Path, Path, Path]:
    src, dest, state = tmp_path / "out" / "orca", tmp_path / "user" / "default", tmp_path / ".installed"
    (src / "filament").mkdir(parents=True)
    _ = (src / "filament" / "PLA.json").write_text('{\n "nozzle_temperature": ["215"]\n}\n', encoding="utf-8")
    state.mkdir()
    return src, dest, state


def test_untouched_install_passes(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    assert install.install("orca", src, dest, state) == 0
    manifest = install.read_manifest("orca", state)
    assert manifest is not None
    assert manifest["files"] == {"filament/PLA.json": install.sha256(src / "filament" / "PLA.json")}
    assert install.edited("orca", state) == []


def test_edit_in_the_app_is_reported_with_a_diff(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    _ = (dest / "filament" / "PLA.json").write_text('{\n "nozzle_temperature": ["220"]\n}\n', encoding="utf-8")
    [report] = install.edited("orca", state)
    assert '- "nozzle_temperature": ["215"]' in report
    assert '+ "nozzle_temperature": ["220"]' in report


def test_check_stops_without_force(
    dirs: tuple[Path, Path, Path], monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    _ = (dest / "filament" / "PLA.json").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(install, "STATE", state)
    assert install.main(["check", "orca"]) == 1
    assert "1 orca presets were changed in the app" in capsys.readouterr().err
    assert install.main(["check", "orca", "--force"]) == 0


def test_deleted_preset_is_not_an_edit(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    (dest / "filament" / "PLA.json").unlink()
    assert install.edited("orca", state) == []


def test_reinstall_removes_old_files_and_info_sidecars(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    _ = (dest / "filament" / "PLA.info").write_text("sync", encoding="utf-8")
    _ = (src / "filament" / "PLA.json").rename(src / "filament" / "PETG.json")
    _ = install.install("orca", src, dest, state)
    assert sorted(p.name for p in (dest / "filament").iterdir()) == ["PETG.json"]


def test_v010_manifest_compares_with_the_last_build(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    (dest / "filament").mkdir(parents=True)
    _ = (dest / "filament" / "PLA.json").write_bytes((src / "filament" / "PLA.json").read_bytes())
    _ = (state / "orca.txt").write_text(f"#dest={dest}\nfilament/PLA.json\n", encoding="utf-8")
    assert install.edited("orca", state, src.parent) == []
    _ = (dest / "filament" / "PLA.json").write_text("{}", encoding="utf-8")
    assert len(install.edited("orca", state, src.parent)) == 1
    assert install.install("orca", src, dest, state) == 0
    assert not (state / "orca.txt").exists()


def test_account_folder_warns_about_cloud_sync(
    dirs: tuple[Path, Path, Path], capsys: pytest.CaptureFixture[str]
) -> None:
    src, _, state = dirs
    _ = install.install("orca", src, src.parent.parent / "user" / "123456", state)
    assert "may sync these presets to the vendor's cloud" in capsys.readouterr().err


def test_v010_manifest_without_folder_removes_from_the_new_folder(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    (dest / "filament").mkdir(parents=True)
    _ = (dest / "filament" / "Old.json").write_text("{}", encoding="utf-8")
    _ = (state / "orca.txt").write_text("filament/Old.json\n", encoding="utf-8")
    assert install.edited("orca", state) == []
    _ = install.install("orca", src, dest, state)
    assert sorted(p.name for p in (dest / "filament").iterdir()) == ["PLA.json"]


class Interrupted(BaseException):
    """Stands in for Ctrl-C or a killed process."""


def interrupt_after(monkeypatch: pytest.MonkeyPatch, steps: int) -> None:
    """Let STEPS calls that change the file system pass, then interrupt every one after them."""
    done = 0

    def counted(real: Callable[..., object]) -> Callable[..., object]:
        def step(*args: object, **kwargs: object) -> object:
            nonlocal done
            if done >= steps:
                raise Interrupted
            done += 1
            return real(*args, **kwargs)

        return step

    for name in ("replace", "unlink", "write_bytes", "write_text"):
        monkeypatch.setattr(Path, name, counted(cast("Callable[..., object]", getattr(Path, name))))


def presets_text(folder: Path) -> dict[str, str]:
    return {p.name: p.read_text(encoding="utf-8") for p in (folder / "filament").glob("*.json")}


@pytest.mark.parametrize("folder", ["default", "123"])
def test_an_interrupted_install_still_reports_an_edit_with_a_diff(tmp_path: Path, folder: str) -> None:
    finished = False
    steps = 0
    while not finished:
        run = tmp_path / str(steps)
        src, dest, state = run / "out", run / "default", run / "state"
        (src / "filament").mkdir(parents=True)
        state.mkdir()
        for name in ("Changed", "Gone", "Kept"):
            _ = (src / "filament" / f"{name}.json").write_text(f'{{"v": "old {name}"}}\n', encoding="utf-8")
        _ = install.install("orca", src, dest, state)
        target = run / folder  # the same folder, or the folder of another account
        (src / "filament" / "Gone.json").unlink()
        _ = (src / "filament" / "Changed.json").write_text('{"v": "new"}\n', encoding="utf-8")
        _ = (src / "filament" / "Added.json").write_text('{"v": "added"}\n', encoding="utf-8")
        with pytest.MonkeyPatch.context() as monkeypatch:
            interrupt_after(monkeypatch, steps)
            try:
                _ = install.install("orca", src, target, state)
                finished = True
            except Interrupted:
                pass
        assert install.edited("orca", state) == [], f"false report after {steps} steps"
        manifest = install.read_manifest("orca", state)
        assert manifest is not None
        watched = Path(manifest["dest"])
        # what the next install overwrites is what `check` looks at
        assert watched == target or (watched == dest and (target == dest or not presets_text(target)))
        for name, text in presets_text(watched).items():
            path = watched / "filament" / name
            _ = path.write_text('{"v": "edit"}\n', encoding="utf-8")
            [report] = install.edited("orca", state)
            assert '+{"v": "edit"}' in report, f"no diff for {name} after {steps} steps: {report}"
            _ = path.write_text(text, encoding="utf-8")
        # Running it again finishes the job.
        assert install.install("orca", src, target, state) == 0
        assert presets_text(target) == presets_text(src)
        assert presets_text(state / "orca") == presets_text(src)
        steps += 1
    assert steps > 5


def test_a_second_spelling_of_the_folder_keeps_the_new_presets(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    alias = dest.parent / "alias"
    alias.symlink_to(dest, target_is_directory=True)
    _ = install.install("orca", src, alias, state)
    assert (dest / "filament" / "PLA.json").is_file()


def test_a_new_account_folder_empties_the_old_one(dirs: tuple[Path, Path, Path]) -> None:
    src, dest, state = dirs
    _ = install.install("orca", src, dest, state)
    account = dest.parent / "123"
    _ = install.install("orca", src, account, state)
    assert list((dest / "filament").iterdir()) == []
    assert (account / "filament" / "PLA.json").is_file()


def test_two_interrupted_installs_report_no_edit(
    dirs: tuple[Path, Path, Path], monkeypatch: pytest.MonkeyPatch
) -> None:
    src, dest, state = dirs
    preset = src / "filament" / "PLA.json"
    _ = install.install("orca", src, dest, state)
    # The first stops after the preset is written, the second before it is.
    for text, steps in (('{"v": 2}', 6), ('{"v": 3}', 4)):
        _ = preset.write_text(text, encoding="utf-8")
        with monkeypatch.context() as patched:
            interrupt_after(patched, steps)
            with pytest.raises(Interrupted):
                _ = install.install("orca", src, dest, state)
        assert (dest / "filament" / "PLA.json").read_text(encoding="utf-8") == '{"v": 2}'
        assert install.edited("orca", state) == []
