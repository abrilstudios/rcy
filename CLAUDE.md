# RCY Development Guide

Core principles for working effectively in this codebase.

---

## 🎯 Core Principle: Use Tools, Not Scripts

**CRITICAL: Prefer composable CLI tools over writing one-off code.**

### Bad (a script that reimplements the export):
```python
import soundfile as sf
audio, rate = sf.read("presets/amen.wav")
for i, (a, b) in enumerate(cuts):
    # inline slicing, WAV writing, SFZ and MIDI by hand...
```

### Good (using existing tools):
```bash
for p in amen_classic apache_break; do
  just export --preset $p --out /tmp/kits/$p
  just player /tmp/kits/$p 2
done
```

**Why this matters:**
- Tools are composable and reusable
- Each command is visible and debuggable
- Failures are isolated and recoverable
- No import boilerplate or error handling needed
- Easier to modify and adapt

---

## 🔧 Available Tools

### Kit programs
- `workflows/new-kit`, `workflows/pick-hits`, `workflows/recut` - Whole tasks: prepare the manifest, open the window, cut the kit on Save. Start here; see `README.md`
- `workflows/from-chrome TASK_DIR [KIT_DIR]` - opens the window on the newest kit downloaded from rcy in Chrome (`chrome/`: records a tab, slices it between L and R, downloads to `~/Downloads/rcy/<folder>/`; load unpacked, see `chrome/README.md`)
- `just export ...` - Cut a kit (`node export/rcy-export`); `SPEC.md` states every option
- `just window ...` - Open the slicing window (`window/rcy-window` under Electron); `WINDOW.md` states its behaviour
- `just player KIT_DIR [LOOPS|forever] [BPM]` - Play a kit's MIDI file against its slices (`player/rcy-player`, plays through macOS's `afplay`), to check a kit by ear; `forever` repeats until Ctrl-C and picks up a rewritten MIDI or SFZ file at the next repeat; BPM moves the notes and plays each slice as it is (`--pitch` also resamples them), `--out FILE.wav` writes instead of playing
- `just build` - Rebuild the SDK and both programs after editing a source
- `just test` - SDK tests and the window scenarios
- `just setup-window` - Install Electron and Playwright
- `just test-chrome` - rcy in Chrome end to end in a visible Chrome for Testing window (`just setup-chrome` once)

### Hardware tools
The S2800, MPC2000XL and EP-133 MIDI tools live in `abrilstudios/akai-tools`
(`~/Development/akai-tools`); its CLAUDE.md holds the S2800 guidance. Run them
from there (`just s2800-agent ...`, `just s2800 upload ...`) on a kit's WAVs.

### Playing a file locally
```bash
afplay /tmp/kit/001.wav
```

---

## 🚨 Critical Rules

### The window is launched with its whole task
A person does only what needs eyes and ears. The command line states the
manifest, the first-pass split, the task text, where the result goes (`--out`)
and where the run record goes (`--record`). Never add a file picker, a
save-as dialog or a setup question to the window.

### Specifications match the code
`SPEC.md` describes `export/main.js` and `WINDOW.md` describes
`window/main.js`. A change to either program changes its specification in the
same commit, and `just build` regenerates `export/rcy-export` and
`window/rcy-window`, which are never edited directly. A change under
`rcy-sdk/src` also changes the two SHA-256 pins in each specification
(`python3 bin/check-sdk` reports a mismatch).

### Run records are kept
Every window run writes its `--record` file. Keep the records; they are the
history of what a person changed. They name local paths, so `runs/` is
ignored by git.

### Before Long Operations
**Ask the user before operations >5 minutes.**

Examples:
- Bulk audio processing

### Git Workflow
- Never commit without explicit permission or passing tests
- Never work directly on main unless requested
- Use descriptive branch names: `feature/`, `fix/`, `enhancement/`

### Error Handling
- Never use `hasattr()` to check if a method exists
- Let errors fail explicitly rather than silently degrade
- Better to crash with a clear error than skip functionality

---

## 🏗️ Project Structure

```
SPEC.md, WINDOW.md   # behaviour of rcy-export and rcy-window
export/              # rcy-export: main.js (source) and the built program
window/              # rcy-window: main.js (source) and the built program
player/              # rcy-player: plays a kit's MIDI file against its slices
chrome/              # rcy in Chrome: record a tab, slice it, download the kit (lib/ built from rcy-sdk and window/main.js)
rcy-sdk/             # file formats: WAV, MIDI, SFZ, EXS, manifest
features/            # acceptance scenarios
presets/             # preset catalog and audio
```

---

## 🧪 Testing

```bash
just test                                              # SDK tests and window scenarios
```

- Add a scenario for a new behaviour of the window or the export
- Run tests before committing

---

## 📝 Key Takeaways

1. **Use tools, not scripts** - CLI tools are composable and debuggable
2. **Break into tasks** - Long operations should use task lists
3. **Bash loops > Python loops** - For simple iterations, bash is clearer
4. **Ask before long ops** - Get permission for >5 minute operations
5. **The command line is the task** - Windows open in the state it declares and report through the exit code, `--out` and `--record`

---

## 🔍 When You're Stuck

1. Check available tools: `just --list`
2. Read the specifications: `SPEC.md` (export), `WINDOW.md` (window)
3. Ask the user before writing new Python code
