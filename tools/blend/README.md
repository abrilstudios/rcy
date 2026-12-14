# blend

Play a layered break live in the Atlantis sampler (S1000 mode) and mix it from a browser page: a blend triangle
for the first three layers, a level dial for any others, tempo, tight envelopes, filter, and saved blends.

    just blend SESSION.json            # or: uv run tools/blend/blend.py SESSION.json
    just blend SESSION.json --check    # build the program and print what would play; start nothing

A new break needs a new session file, not a change to the program. `--restart` quits a running Atlantis that
holds another program; `--port N` moves the page; `--no-open` leaves the browser alone.

## Session file

Paths are relative to the session file.

```json
{
 "blend": 1,
 "name": "ussr-untouchables-tamb",
 "bpm": 160,
 "gain": 0.5,
 "layers": [
  {"name": "untouchables", "kit": "untouchables-kit", "source_bpm": 95.85, "first_key": 36, "align": [1, 3, 8, 9]},
  {"name": "ussr", "kit": "../ussr/kit", "source_bpm": 124.28, "first_key": 72, "align": "all"},
  {"name": "tamb", "loop": "tamb-loop.wav", "loop_beats": 4, "key": 96, "level_db": -4}
 ],
 "bars": {
  "untouchables": {"A": {"0": [1, 127], "4": [3, 127], "10": [8, 127], "12": [9, 127]}},
  "ussr": {"A": {"7": [7, 95], "9": [12, 110]}, "B": {"14": [3, 110]}}
 },
 "arrangement": {"untouchables": "A A A A", "ussr": "A A A B"}
}
```

- **A kit layer** is a folder of `NNN.wav` slices as `rcy-export` writes them. `source_bpm` is the break's own
  tempo; the slices are tuned by `12 * log2(bpm / source_bpm)`, live, so the tempo on the page retunes them.
  If the folder holds the kit's `.rcy.json`, its `buffer_ms` is the lead-in each slice starts after; without
  one, give `lead_in` in frames. `align` lists the slices (or `"all"`) that start 1 ms before their transient
  instead, so layered hits land together.
- **A loop layer** is one file retriggered every `loop_beats`; its tempo comes from its length.
- **A hit layer** is one file played at the beats listed in `at` (0 is the loop's start), at a fixed tuning that the
  tempo does not move: `{"name": "vocal", "hit": "vox.wav", "key": 48, "at": [0, 16], "tune_st": 0, "velocity": 100}`.
- **bars** names one-bar patterns per kit layer: 16th step (0 to 15) to `[slice, velocity]`. **arrangement**
  strings them; every layer's arrangement has the same number of bars, and `-` is an empty bar.
- Optional per layer: `level_db`, `tight` (short envelope), `color`, `vel_to_loudness` (default 20), and
  `dial: true` to keep a layer out of the triangle. With fewer than three triangle layers, every layer gets a dial.

## What it does to the machine

- Writes `NAME.program.json` beside the session and starts the Atlantis Standalone with it.
- Atlantis's remembered program would override that, so blend removes it from
  `~/Library/Application Support/Atlantis.settings` and keeps a copy as `Atlantis.settings.before-blend`.
- Playback stops after 128 loops, or 3 seconds after the page stops asking (a closed tab).
- `+` on the page saves the current mix to `blends/NAME.blend.json` beside the session.

Levels move by SysEx in steps of about 0.4 dB over ±20 dB; below -19.5 dB a layer is taken off its keys.
