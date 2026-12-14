# rcy-window

A slicing window. It shows a source WAV file with the cuts a kit manifest
holds, lets a person correct the cuts by eye and ear and set the tempo, and writes the manifest
back. A program or agent starts it with a manifest and reads the result when
it exits. It cuts no audio files; `rcy-export --from-manifest` does that from
the manifest this window saves.

The window is one file, `rcy-window`: the SDK followed by the program, as
`rcy-sdk/dist/bundle.cjs` writes it. Electron runs that file as its main
script; the page and everything it needs are inside it. Where the SDK offers
a function for something this document asks for, the program calls it.

This document is written against rcy-sdk 0.1.0, the file
`rcy-sdk/dist/rcy-sdk.js` with SHA-256
`e085372bdf8300d42011b56add3432da47402a9ad9cd6e936c48f66021e66874`,
described by `rcy-sdk/README.md` with SHA-256
`32e035c08ab6ef72921b87377481eb931b000813a9d5b195583461ac4eac5a60`.

## Terms

- **Frame**: one sample instant across all channels. Positions are integer
  frame numbers; `N` is the source's frame count.
- **Boundaries**: the strictly increasing list of frame positions in the
  manifest. The first and last are the ends of the **sliced
  region**; the others are **cuts**. Slice `k` (1-based) covers `boundary[k-1]` up to but
  not including `boundary[k]`.
- **Locators**: the two loop markers, drawn as L and R. Each stands on a
  slice edge and they mark what plays as a loop and what Save keeps (W26).
- **The plot**: the rectangle in which horizontal position maps linearly to
  frames. Its left edge is frame `viewStart` and its right edge is frame
  `viewEnd`.

## Constants

| Name | Value | Class | Reason |
|---|---|---|---|
| `FIRST_KEY` | 60 | default | MIDI key of the first slice after a split, as in `rcy-export`. |
| `LAST_KEY` | 127 | invariant | The highest MIDI key; no edit may produce a higher one. |
| `MIN_VIEW_FRAMES` | 32 frames | parameter | Narrowest view; wide enough to see a zero crossing, narrow enough to place a cut on one frame. |
| `ZOOM_STEP` | 0.5 | parameter | One zoom-in key press halves the visible span; zoom-out doubles it. |
| `PICK_PIXELS` | 6 px | parameter | A press within this distance of a boundary's line acts on that boundary; a press on the strip becomes a reorder drag (W25) after more than this travel. |
| `FLAG_PIXELS` | 12 px | parameter | Width of the L and R flags in the strip above the plots. Each flag reaches this far into the loop from its locator's line, or half the width of the slot it stands in when that is less, and a press on a flag moves that locator (W26). |
| `TAIL_FADE_MS` | 3 ms | default | Audition ends each slice with a fade to zero of this length, the value rcy uses. |
| `TAIL_FADE_POWER` | 3 | default | The fade gain is `t^3` for `t` falling from 1 to 0, rcy's "exponential" curve. |
| `DEFAULT_RESOLUTION` | 4 slices per measure | default | Initial value of the resolution control. |
| `DEFAULT_SENSITIVITY` | 50 | default | Initial value of the sensitivity control, range 0 to 99. |
| `AUDITION_KEYS` | `1234567890qwertyuiop` | default | Key `i` (0-based) in this string plays slice `i + 1`. |
| `ORDER_MAX_SLOTS` | 256 slots | parameter | Longest order paste and duplicate build (W25); it bounds the audio the window lays out. A manifest's own longer order is read as it is. |
| `BEATS_PER_MEASURE` | 4 | invariant | Every source is treated as 4/4, as rcy-export treats it (SPEC.md); Split by Measures counts the loop's measures with it (W11). |
| `MAX_DECAY_MS` | 10000 ms | parameter | The largest decay accepted (W29), rcy-export's bound (SPEC.md `MAX_DECAY_MS`). |
| `MIN_RECYCLE_DECAY_MS` | 27 ms | parameter | The shortest recycle decay accepted (W29), rcy-export's bound (SPEC.md `MIN_RECYCLE_DECAY_MS`). |
| `DECAY_SLIDER_MAX_MS` | 2000 ms | default | The recycle decay at the slider's last step before ∞ (W29); longer decays are typed. |
| `DECAY_SLIDER_STEP_MS` | 5 ms | default | The tinnitus decay slider's step (W29). |
| `MIN_PLAY_RATIO` | 0.25 | parameter | Audition is never slower than this times the recorded speed (W30); slower than any break is auditioned at. |
| `MAX_PLAY_RATIO` | 4 | parameter | Audition is never faster than this times the recorded speed (W30); it bounds the audio a rendered loop holds. |
| `TEMPO_DECIMALS` | 2 decimal places | default | The tempo control shows the tempo rounded to this many places. Display only: the stored tempo is not rounded. Two places is what `rcy-export` prints (SPEC.md R18); the two need not match. |

## Launch

```
electron rcy-window --manifest FILE --record FILE [--out FILE]
                     [--split {measures,transients}] [--resolution R] [--sensitivity S]
                     [--bpm B]
                     [--view START:END] [--select I] [--task TEXT] [--title TEXT]
                     [--expect-slices K]
```

The command line is the whole statement of a run: the state the window
opens in and the state its result must be in when it is saved. The window
asks the person for nothing the command line could have said.

**W01.** The program's arguments are those that follow its own path in
`process.argv`. Electron's own switches before that path are ignored.

**W02.** `--manifest FILE` and `--record FILE` are required. `--out FILE` names the file Save
writes; without it Save writes `FILE`.

**W03.** Before any window is created the program checks, in this order, and
on the first failure writes one line to stderr, exits with code 2 and creates
or changes no file:

1. the arguments are well formed (W02, no unknown option);
2. `FILE` exists and is valid JSON holding an object;
3. its `rcy` member equals `rcySdk.MANIFEST_VERSION`;
4. `boundaries` is an array of at least two integers, strictly increasing,
   the first at least 0;
5. `slices` is an array with one object per pair of neighbouring boundaries,
   each with an integer `key` from 0 to `LAST_KEY`, a string `file`, and a
   `role` that is a string or absent (absent reads as the empty string);
   `order`, when present, is a non-empty array of integers from 1 to the
   slice count (W25);
6. `source`, resolved against the manifest's directory when relative, is a
   file `rcySdk.parseWav` accepts with 16 bits per sample;
7. the last boundary is at most `N`;
8. `bpm` is a finite number above 0 and `measures` is an integer of at least
   1; `sample_rate` and `channels`, when present, equal the source's;
9. `decay_ms`, when present, is an integer from 0 to `MAX_DECAY_MS`;
   `decay_mode`, when present, is `"recycle"` or `"tinnitus"`; and a recycle
   `decay_ms` (`decay_mode` absent or `"recycle"`) is 0 or at least
   `MIN_RECYCLE_DECAY_MS`.

Paths are made absolute lexically; symbolic links are not resolved, here or
in W04.

The wording of the line is not specified. `sample_rate`, `channels` and
`measures` are read and kept as they are, and `bpm` is kept unless W24
changes it; `sample_rate` and `channels`
are replaced by the source's own values on save only if they were absent.

## Declared opening state and end condition

**W20.** After the source is loaded and before `ready` becomes true, in this
order: `--resolution` and `--sensitivity` set their controls; `--bpm` sets
the tempo (W24) as an undoable edit when it differs from the manifest's;
`--split` runs W11 or W12 once, as an undoable edit (after either of these
edits the window opens with unsaved edits);
`--view` sets `viewStart` and `viewEnd` in frames; `--select` selects that
boundary index if it exists; `--task` is shown in an element with id `task`
above the plot; `--title TEXT` is the window's title and the text of the
element with id `file-name`, which without it are `rcy-window — ` followed by
the manifest's file name and the manifest's file name alone. `--resolution` is one of the control's values, `--sensitivity`
a whole number from 0 to 99, `--view` two whole numbers with the first below
the second and the second at most `N`, `--bpm` a decimal number (digits,
optionally a point and more digits) that either equals the manifest's `bpm`
or makes `rcySdk.tempoWritable` true. A value outside these is a W03 refusal.

**W21.** With `--expect-slices K`, Save is refused while the slice count is
not `K`: the `save` button is disabled, the shortcut writes nothing and the
status line says why. The `task` element shows the count asked for and the
current count. Exit code 0 therefore means the declared end condition held.

**W22. Run record.** `--record FILE` is required. On every exit after
launch, whether saved or closed, the program writes `FILE` as JSON:
`rcy_window_run` (1), `arguments`, `started_at`, `ended_at`, `duration_ms`,
`exit_code`, `outcome`, `manifest`, `manifest_read` (boundaries, slices, bpm,
`decay_ms`, `decay_mode`, measures as read), `opening` (boundaries, slices, bpm, view, selection and
control values once W20 is applied), `events` and `final` (boundaries, slices,
bpm, `decay_ms`, `decay_mode`, and whether edits were unsaved). `events` lists, in order with `t_ms`
since the page started, every edit (`kind` "edit", a description, the
boundaries and `bpm` after it), undo, redo (each with the boundaries and `bpm`
after it), audition (`kind` "play", `from`, `to`) and change of the play
tempo or mode (`kind` "play-at", `bpm`, `mode`, W30) the person made.
`opening`, `final` and each reorder, undo and redo event also hold `order`
(W25); boundaries in the record are the manifest's, in source order, and a
"play" event's `from` and `to` are frames of the audio as shown.
If the record can't be written the program writes a line to stderr and exits
with code 1. A W03 refusal writes no record.

**W23.** A manifest's `buffer_ms` member, when present, is written unchanged
to the saved manifest. The window never shows or edits it; the buffer
belongs to the export (SPEC.md R25).

## Exit

| Outcome | Exit code | Files |
|---|---|---|
| Saved | 0 | the output file was written at least once via Save, then the window was closed |
| Closed without saving | 3 | only the run record is written |
| Refused at launch (W03) | 2 | nothing is written or changed |

**W04. Save** is Cmd+S (Ctrl+S elsewhere) or the `Save` button. It writes the output file as the
UTF-8 text `rcySdk.manifestText` returns for: `source`, the source's path
relative to the output file's directory with `/` separators; `sampleRate`,
`channels` and `measures` as read; the current `bpm`, decay and decay mode (W29, as
`decayMs` and `decayMode`), with the `boundaries`,
`slices` and `order` the loop keeps (W26). It also writes the run record (`--record`),
clears the unsaved state, and keeps the window open so editing can continue. If the file can't be written,
the status line says why and the edits stay unsaved. A save with no edit, writing in
place, leaves a manifest written by `rcy-export` byte for byte the same.

**W05. Close** is Cmd+W (Ctrl+W elsewhere), the `Close` button, or the window's close button. With
no unsaved edit the program exits with code 0 if the session saved at least once, or 3 otherwise.
With unsaved edits it shows, inside the page, an element with id `discard-confirm` holding buttons with
ids `discard-yes` and `discard-no`; `discard-yes` exits (code 0 if saved earlier, 3 otherwise) and
`discard-no` returns to editing. No native dialog is used anywhere.

## What the window changes

**W06.** The window changes `boundaries`, `slices`, `bpm`, `decay_ms`,
`decay_mode` and `order` and nothing else. Only W24 changes `bpm` and only W29 `decay_ms` and `decay_mode`. Moving a locator changes none of them while the
window is open; at Save the locators decide which slices are written (W26).

**W07. Default names.** The file names are *default* when slice `k`'s file is
`k` as three decimal digits followed by `.wav`, for every slice.

**W08. Move a cut.** Moving a cut changes that boundary only. A cut stays at
least one frame from each neighbour. A moved cut lands on a zero crossing of
the source, a frame `f` where the sum of the channels at `f - 1` and at `f`
differ in sign or either is 0: a drag puts it on the crossing nearest the
pointer (the line shows that place while it moves), and an arrow key on the
first crossing at or past the frames the key moves it, in the key's direction.
When there is no crossing between the neighbours the cut goes where it was
moved. Nothing turns this off. Every slice keeps its `key`, `file` and
`role`.

**W08a. The ends of the sliced region stay.** The first and last boundary
are not moved or removed by any edit.

**W09. Add.** Adding a cut at frame `f` strictly between two neighbouring
boundaries splits that slice. The cut goes on the zero crossing (W08) nearest
`f` strictly inside the slice, or at `f` when the slice has none. The left part keeps the slice's `key`, `file`
and `role`; the right part has the next key and the empty role; every later
slice's key rises by one. If the names were default before the edit, all
files are renamed by position (W07); otherwise the new slice's file is the
first name `NNN.wav`, counting `NNN` up from the new slice count, that no
slice uses. An add that would give any slice a key above `LAST_KEY`, or at a
frame that already is a boundary or lies outside the sliced region, is not
applied.

**W10. Remove.** Removing a cut merges the slice on its right into the slice
on its left, which keeps its `key`, `file` and `role`. Every later slice's
key falls by one. If the names were default before the edit, all files are
renamed by position.

**W11. Split by Measures** removes every cut and splits the loop into equal
slices. With `L` and `R` the source frames at the start and end of the slices
Save would keep (W26), `bpm` the tempo, `sr` the sample rate and `r` the
resolution control's value, the loop holds

```
m = max(1, round((R - L) / (sr * 60 * BEATS_PER_MEASURE / bpm)))
```

measures, `n = m * r` and

```
boundary[i] = L + floor(i * (R - L) / n)        for i = 0 .. n
```

in exact integer arithmetic. The ends of the sliced region stay where they
are: audio before `L` becomes one slice and audio after `R` another. Slices
are keyed from `FIRST_KEY` in source order, with the default file names and
the empty role, and the loop becomes the `n` new slices. If the tempo is not
positive, `n` exceeds `R - L`, or a key would exceed `LAST_KEY`, nothing
changes and the status line says why. When the loop is the whole region and
the tempo is the one rcy-export worked out from the measure count, `m` is
that measure count and the cuts are rcy-export's (SPEC.md R07).

**W12. Split by Transients** replaces every cut with one cut at each
detected hit onset strictly inside the sliced region, and names the slices as W11
does. The detection method is the program's own. It must satisfy:

- a cut is placed at or just before the first frame of a hit's attack, never
  after its peak;
- for material made of hits separated by digital silence, at
  `DEFAULT_SENSITIVITY` there is exactly one cut per hit, excluding a hit that
  starts at the start of the sliced region;
- raising the sensitivity control never reduces the number of cuts for the
  same audio and sliced region;
- if the cuts found would put a key above `LAST_KEY`, the quietest onsets are
  dropped until they fit.

On a recorded drum break, sensitivity 99 gives more cuts than sensitivity 0.

Changing the sensitivity control after a Split by Transients, with no other
edit (a tempo change is one) in between, runs the split again before the control's event handler
returns; the new result replaces the previous split as one undo step.

**W13. Undo** is Cmd+Z and **redo** Shift+Cmd+Z (Ctrl elsewhere). Each move,
add, remove, split, run of tempo changes (W24) and run of decay changes (W29) and change of decay mode is one step; a drag from press to release is one move. Undoing every step leaves the boundaries,
slices, tempo, decay and decay mode as read, and the window then has no unsaved edit.

**W24. Tempo.** The tempo is the `bpm` the saved manifest will hold: the
manifest's value at launch, then whatever `--bpm` or the `bpm` control last
set. `rcy-export --from-manifest` takes it from the manifest (SPEC.md R21)
and writes it to the kit's MIDI file (R15). Changing it changes no boundary
and no slice; it changes what is heard (W30), so the person hears the kit as
its MIDI file will play it.

The `bpm` control shows the tempo rounded to `TEMPO_DECIMALS` places, without
trailing zeros (`165.5`, `137.72`). Its `step` attribute is `any`, so one
press of the element's arrows adds or subtracts 1 from the shown value. When
the control reports a change after the person typed or stepped in it:

- text equal to the shown text is no change;
- text in the `--bpm` form (W20) whose number makes `rcySdk.tempoWritable`
  true becomes the tempo, exactly as typed and unrounded, as one edit;
- any other text is refused: the tempo is unchanged, the control shows the
  tempo again and the status line says why.

The range check applies to a new tempo only. A manifest tempo that fails it
is shown, and saved unchanged, like any other.

A tempo the control never changed is saved as the exact number read, so W04's
byte-for-byte rule holds for a manifest whose tempo has more decimal places
than the control shows.

A tempo change made through the control that directly follows another, with
no other edit, undo or redo between them, replaces it, so a run of changes is
one undo step. If a change brings the shown text back to the text shown
before the run, the run is removed and the tempo is again the exact number it
was before the run. `--bpm` is not part of a run.

**W25. Order.** The order is the sequence the slices play in: a list of
slice numbers (1-based, by position in the source), each entry a **slot**. A
slice may fill several slots or none. It is the manifest's `order` member at
launch, source order (every slice once, ascending) when the manifest has
none, and the saved manifest holds it as `rcySdk.manifestText` writes it: no
member for source order. W03 refuses a manifest whose `order` is anything else.

The window shows and plays the audio in that order. Inside the sliced region
the slots are laid end to end, each with its slice's own frames and length;
outside it the audio is the source's. With repeats or slices left out the
shown audio is longer or shorter than the source, and the shown length is
`shownFrames` (W19). The waveform, the cut lines, the playback line, a click
on a slice and Space (L to R, looping) all follow this layout, so Space plays
the loop as arranged. Only the edits in this section change the order;
moving a locator never does. A slice keeps its
number, `key`, `file` and `role` wherever it plays; a slice shown away from
its source position has its number in the cut colour. The manifest's
`boundaries` and `slices` stay in source order: reordering changes `order`
and nothing else.

Each slice wide enough shows a handle of six dots before its number. Dragging
a slice by the strip moves it to the drop line: before the first slice whose
middle is right of the pointer, or last. A drop that leaves the order
unchanged is no edit. A reorder is one undo step and clears the selection and
the cursor. A press on the strip while audio plays does not stop it until
the release shows the press was a click; when the L-to-R loop is playing at
a reorder, it starts again from L in the new order, and any other sound stops.

A click on a slice in the strip selects its slot, shown with a tint; a click
in the strip outside every slice clears the selection. With a slot selected:

| Key | Effect |
|---|---|
| Cmd+C (Ctrl elsewhere) | Copies the slot's slice. No edit. |
| Cmd+V | Inserts the copied slice after the selected slot, or last when none is selected, and selects the new slot. |
| Cmd+D | Inserts the slot's slice again directly after it and selects the new slot. |
| Cmd+X | Copies the slot's slice and removes the slot. The only slot can't be cut. |

Each is one undo step. Paste and duplicate are not applied when the order
already holds `ORDER_MAX_SLOTS` slots. While the `bpm` control has focus
these keys belong to it.

Cuts are edited in any order. A shown line stands for a source cut: each
line is the start of the slice in the slot on its right, and the last line is
the end of the last slot's slice. A line that stands for an end of the sliced
region can't be moved or removed (W08a). An edit changes the source cuts and
the order follows:

- **Move** (drag or arrow keys). The source cut moves by the number of frames
  the pointer or key moved it, limited as W08 limits it against its
  neighbours in the source. During a drag only the dragged line moves; the
  release lays the slots out again, and every slot of the two slices that
  meet at that cut takes its new length.
- **Add.** A cut added at a point in a slot goes the same distance into that
  slot's slice. The slice splits as in W09, and every slot of it becomes two
  slots, the two halves in source order. The cut is not added when the order
  would exceed `ORDER_MAX_SLOTS` slots.
- **Remove.** Removing a line merges the slice on its right into the slice
  before it in the source, as in W10. Each slot of either slice plays the
  merged slice, and two slots that played them one after the other become
  one.
- **Split by Measures and Split by Transients** replace every slice, so the
  order returns to source order; the split and that return are one undo step.

An edit that changes the number of slices clears the slot selection and the
copied slice. The edit's entry in the run record holds the source
`boundaries`, and `order` when the order is not source order.

**W26. Loop.** L and R are loop markers on the arranged slices. The loop is
a run of one or more neighbouring slots: L stands at the start of its first
slot and R at the end of its last. At launch, and after Split by
Transients or Source order, the loop is every slot; after Split by Measures it
is the slices that split made (W11).

Dragging a locator's flag moves that locator to the slice edge nearest the
pointer, and L stays at least one slot before R. Moving a locator changes no
cut, no slice and no slot of the order: it changes what Space plays, what is
shaded as outside the loop, and what Save keeps. A move is one undo step, and
its entry in the run record has `loop`, the numbers of the loop's first and
last slot. When the loop is playing at the release it starts again from the
new L.

The loop keeps its slots through other edits. A reorder drag leaves L and R
at their positions, so the slots between them may change. A slot pasted or
duplicated inside the loop lengthens it; a slot cut from it shortens it, and a
loop left with no slot becomes every slot. A cut added or removed leaves the
loop over the same audio.

Save keeps the loop and discards the rest. With `lo` and `hi` the lowest and
highest slice numbers among the loop's slots, the written manifest has the
boundaries of slices `lo` to `hi`, those slices with each `key` lowered by
`lo - 1` and renamed by position when the names were default (W07), and an
`order` that lists the loop's slots numbered from `lo` as 1. A slice between
`lo` and `hi` that no slot of the loop plays stays in the kit, because a
manifest's boundaries are one unbroken run of the source. `--expect-slices`
(W21) and the run record's `final` count and hold what Save writes.

The joins between reordered slices are played as cut, with no fade.

**W27. Range to loop.** A press on the plots below the strip, not on a
boundary or a flag, dragged more than `PICK_PIXELS`, marks a candidate range
from the press to the pointer, kept inside the sliced region. The range is
shaded and does not change the kit; an edit or undo clears it, and so does
the next press on the plots. On the release the cursor goes to the range's
start. Audio playing when the drag starts is stopped.

Shift-L makes the range the loop: a cut goes at each end of the range that
is not already a boundary or an end of the sliced region, as W09 adds one,
and L and R go to the range's ends. The cuts and the loop are one undo step,
and the cursor goes to L. Shift-L is refused, with the reason on the status
line, when no range is marked, when the order is not source order, or when a
key would exceed `LAST_KEY`.
`rcy-export` writes the kit's MIDI file in this order and keeps `order` in the kit's manifest (SPEC.md R15, R21).

**W28. Clip to L and R.** The `clip` button trims the active sliced region to what lies between L and R (the same boundaries, slices and order that W26 keeps on Save), resets L and R to the clipped span, and fits the view to `[boundaries[0], boundaries[last]]`. It is one undoable edit and is disabled when L and R already cover every slice. Subsequent splits (W11, W12) and audition keys operate only on the clipped region.

**W29. Decay.** The decay and its mode are the `decay_ms` and `decay_mode`
the saved manifest will hold: the manifest's values at launch (0 and
`recycle` when absent), then whatever the decay controls last set. With `D`
the whole number of frames nearest the decay in milliseconds at the source's
rate, every frame of a slice is heard multiplied by the gain rcy-export
prints into the slice's file (SPEC.md R26), so what is heard is what is
exported:

- `recycle`: from the slice's first frame the gain is `(1 - k/D)^2`, `k`
  frames into the slice, falling to 0 at `D` and 0 from there (ReCycle's
  Envelope Decay). A shorter decay gives a tighter hit.
- `tinnitus`: the gain is 1 until the last `min(D, slice length)` frames of
  the slice, then falls as the cube of the frames left over that length to 0
  at the slice's end.

A decay of 0 means every slice sounds whole, in both modes. An audition of a
slice (a strip click, an audition key) plays from its start, or from the
click, with that gain, and in `recycle` mode stops at `slice start + D`; it
ends with the tail fade. A click at or after that point plays nothing and the
status line says why. Changing the decay or its mode changes no boundary,
slice or order.

The controls are the `decay-mode` select, the `decay-slider` and the `decay`
field, which hold the same value. In `recycle` mode the field shows a decay of
0 as `∞`; it takes `∞` (or empty) for 0, or a whole number from
`MIN_RECYCLE_DECAY_MS` to `MAX_DECAY_MS`; the slider's steps 0 to 99 run from
`MIN_RECYCLE_DECAY_MS` to `DECAY_SLIDER_MAX_MS` evenly on a log scale and its
last step, 100, is ∞. In `tinnitus` mode the field takes empty for 0, or a
whole number from 0 to `MAX_DECAY_MS`, and the slider runs from 0 in steps of
`DECAY_SLIDER_STEP_MS`. Any other text is refused, the decay is unchanged,
the field shows it again and the status line says why. Each mode keeps its
own decay: choosing a mode gives back the decay it last had (0 the first
time), and the choice is one edit. Each accepted decay change is an edit; a
change that directly follows another in the same mode, with no other edit,
undo or redo between them, replaces it, so a run of changes is one undo step,
and a run that comes back to the decay it started from is removed. A loop
that is playing goes on with the new decay.

While the decay is above 0, each channel's plot draws the waveform at the
level heard, `gain x sample`, in the waveform's colours, over the original
waveform in a dim grey (`#3a434d`): the grey shows what the decay takes away.
No line, curve or box is drawn for the decay.

**W30. Tempo heard and mode.** Audition is heard at the tempo (W24). The
tempo as read at launch is the one at which the audio plays as recorded; the
play ratio `r` is the tempo over that tempo, held within `MIN_PLAY_RATIO` to
`MAX_PLAY_RATIO` (the status line says when it is held). So a tempo below
the one read is slower and one above is faster, and typing a tempo is enough
to hear it. The play mode is `time` or `pitch`, set by the `play-mode` control
or the `m` key; it is not an edit, is not saved, and a change is logged as a
"play-at" event. A loop that is playing goes on from where it is after a
change of tempo, mode or decay, and after an undo or redo.

- In `pitch` mode every sound is resampled by `r`, as a sampler plays a kit
  faster or slower: pitch rises with the tempo.
- In `time` mode every slice keeps its pitch. A single slice plays as W18
  says. Space and Shift-Space play the audio as a sampler plays the kit's
  MIDI file at the tempo: each slot of the loop, and the unsliced audio
  outside the region, starts at its place on the tempo's grid (its
  distance from the start of what plays, divided by `r`) and sounds until its
  recycle decay or the next slot's start, whichever is first, at its decay gain. Slow, a gap of silence
  follows each slot; fast, each slot is cut short.

In both modes a slot that is cut short, or followed by silence, ends with the
tail fade, and the playhead moves `r` frames of the shown audio per frame
heard. With `r` 1 in `time` mode, or a decay of 0 in `pitch` mode, the audio
plays as recorded, with no fade at the joins.

**W31. Opening.** The window comes to the front and takes focus when it
opens, so the person it is launched for sees it. With the environment
variable `RCY_WINDOW_HIDDEN` set to `1` it is never shown and takes no focus;
the scenarios launch it that way, so a test never covers or ends a person's
session.

## Display

**W14.** One plot per channel, stacked, sharing the horizontal axis; one plot
for a mono source. The reference is ReCycle's main window: a waveform across
the full width, a vertical line with a small triangle at its top for each
cut, and the two locators marked L and R (W26).

**W15.** Each pixel column draws the minimum and maximum sample it covers.
When the view holds fewer frames than the plot has pixels, the samples are
drawn as points joined by lines and each channel's zero line is drawn, so
zero crossings can be read. Drawing is sharp on high-density displays.

**W16.** Each slice shows its number and, when it has one, its role. A status
line shows the frame under the pointer, the selected boundary's frame, and
each channel's sample value at that frame. A line follows playback.

**W17.** On launch the view is the whole file: `viewStart` 0, `viewEnd` `N`.

## Pointer and keys

A horizontal position `x` in the plot is frame
`viewStart + (x - plot.x) / plot.width * (viewEnd - viewStart)`; a boundary
moved or added by the pointer takes that value rounded to the nearest
integer, then limited by W08 or W09.

| Input | Effect |
|---|---|
| Press within `PICK_PIXELS` of a boundary's line, anywhere in the plot's height, and drag | Moves that cut (W08, W25); it follows the pointer. The boundary becomes the selected one. A press on an end of the sliced region selects it and moves nothing (W08a). |
| Press on a locator's flag in the strip above the plots (`FLAG_PIXELS`) and drag | Moves that locator to the slice edge nearest the pointer (W26). The flag wins over a cut's line and over a slice's handle under it; where the two flags overlap, the nearer locator's line wins. |
| Press and release on a boundary without moving | Selects it. |
| Left or Right with a boundary selected | Moves it one frame, then on to the next zero crossing that way (W08). With Shift, the number of frames one pixel covers, at least one, then on to the next crossing. |
| Double-click, or Option-click (Alt-click), in the plot, not on a boundary | Adds a cut at that frame (W09) and selects it. Audio the first click of a double-click started is stopped. |
| Double-click or Option-click on a cut, or Delete or Backspace with a cut selected | Removes it (W10). |
| Press on a slice in the strip above the plots (its handle and number), not on a boundary, and drag more than `PICK_PIXELS` | Reorders (W25): a line shows where the slice would drop, and the release moves it there. A press released without that travel is a click in the plot. |
| Click in the plot, not on a boundary, no modifier | Sets the cursor to that frame. If audio is playing, stops it. Otherwise, a click in the strip above the plots plays the slice under the pointer from its start; a click on the plots plays nothing, and Space then plays from the cursor. |
| Shift-click in the plot | Plays from the clicked frame to the end of that slice. |
| Space | If Space started the audio that is playing, stops it. Otherwise stops any audition (a slice clicked in the strip, a number key) and plays from the cursor (W27): from a cursor between L and R, on to R and then from L to R, looping until stopped; from a cursor outside the loop, to the end of the shown audio. With no cursor, plays from L to R, looping. |
| Press on the plots, not on a boundary, and drag more than `PICK_PIXELS` | Marks a candidate range (W27). |
| Shift-L | Makes the candidate range the loop (W27). |
| Shift-Space | Plays from L to R, looping until stopped, whatever is playing and wherever the cursor is. It never stops playback; Space stops it. |
| A key in `AUDITION_KEYS` | Plays the slice with that number (W25) from its start. A press while audio plays replaces the sound. |
| `=` | Zooms in by `ZOOM_STEP`, keeping the frame under the pointer at the same pixel when the pointer is over the plot, otherwise the frame at the plot's centre. The new span is `max(span * ZOOM_STEP, MIN_VIEW_FRAMES)`. |
| `-` | Zooms out the same way. The view never extends outside 0 to `N`. |
| Wheel or pinch over the plot | Vertical wheel zooms about the pointer; horizontal wheel scrolls. |
| `f` | Fits the active sliced region (`boundaries[0]` to `boundaries[last]`), or toggles to the whole file (`0` to `N`) when already showing that region. |
| `z` | Fits the view to the slice under the pointer. |
| `m` | Switches the play mode between `time` and `pitch` (W30). |

`viewStart` and `viewEnd` may be fractional. No boundary ever snaps to
anything.

Every key in this document, including Save, Close, Undo and Redo, acts when
its `keydown` event reaches the page, whichever element has focus, except
that Left and Right belong to the sensitivity control while it has focus, and
that every key pressed without Cmd or Ctrl belongs to the `bpm` or `decay`
field while it has focus. There, Enter applies the typed value
(W24, W29) and Escape restores the shown value, and both release focus;
a press in the plot applies the typed value and releases focus. Save and
Close, by key or by button, apply the typed value first and do not act if it
is refused. Undo and Redo discard the
typed text and then act. An
application menu item with the same shortcut, if there is one, does the same
thing. Closing through the window's own close event follows W05 too.

A row that names a plain key applies only when Cmd, Ctrl and Alt are up. A
key this document gives a meaning never also activates a focused button or
changes a focused `select`: Space after a click on a split button plays, and
does not split again.

## Controls

These are HTML elements with these ids, visible in the window:

| id | Element | Behaviour |
|---|---|---|
| `split-measures` | button | W11 |
| `split-transients` | button | W12 |
| `resolution` | `select` | Option values `1`, `2`, `4`, `8`, `16`, `32` (slices per measure); initial `DEFAULT_RESOLUTION` |
| `sensitivity` | `input type="range"` | `min` 0, `max` 99, step 1; initial `DEFAULT_SENSITIVITY` |
| `bpm` | `input type="number"` | The tempo in beats per minute (W24); typed, or stepped with the element's own arrows |
| `decay-mode` | `select` | Option values `recycle` and `tinnitus` (W29); initial the manifest's `decay_mode`, else `recycle` |
| `decay-slider` | `input type="range"` | `min` 0, `max` 100, step 1: the decay by W29's scale for the mode |
| `decay` | `input type="text"` | The decay in milliseconds (W29); `∞` is a recycle decay of 0 |
| `play-mode` | `select` | Option values `time` (labelled "same pitch") and `pitch` (labelled "pitch follows") (W30); initial `time` |
| `status` | any | The status line (W16) |
| `add-cut` | button | Adds a cut at the cursor (W09) and selects it. Disabled while there is no cursor or a cut can't be added there. |
| `delete-cut` | button | Removes the selected cut (W10). Disabled unless a cut is selected. |
| `clip` | button | Trims the active region to what lies between L and R and zooms to fit (W28). Disabled when L and R already cover every slice. |
| `source-order` | button | Puts the slices back in source order (W25), as one edit. Disabled while they are in source order. |
| `save` | button | Save (W04). Its label includes the shortcut. |
| `close` | button | Close (W05), labelled so that it is clear nothing is saved. Its label includes the shortcut. |
| `hint` | any | One line, always visible, naming how to audition, move, add and remove a cut, zoom and save. |

The cursor is the frame of the most recent click in the plot that was not on
a boundary; there is none at launch. It is drawn as a thin line distinct from
cuts and from the playback line. `save` and `close` sit together at the top
right, and the window shows plainly when there are unsaved edits.

Everything a person needs in order to cut, correct and save a break is
reachable with the mouse alone from what is visible on screen; shortcuts are
an addition.

## Audition

**W18.** Audio plays through the Web Audio API, one voice, with a hard cut
when a new sound replaces the current one. A slice plays exactly its frames,
with its decay (W29), ending with the tail fade (`TAIL_FADE_MS`,
`TAIL_FADE_POWER`); in pitch mode it is resampled by the play ratio (W30).
With the tempo as read and no decay, everything plays at the
source's own rate as recorded. No time-stretch and no fade-in.

## State for a driver

**W19.** The page defines a global function `rcyWindowState()` that returns,
at any time after load:

```
{
  ready: boolean,            // true once the source is decoded, the opening state is applied and the first frame is on screen
  frames: number,            // N
  boundaries: number[],      // the manifest's, in source order
  slices: { key, file, role }[],
  order: number[],           // slice numbers in play order (W25)
  loop: [number, number],    // the loop's first and last slot, 1-based (W26)
  shown: number[],           // the boundaries as drawn, one more than the order has slots; equal to boundaries in source order
  shownFrames: number,       // length of the audio as shown; equal to frames in source order
  slot: number | null,       // the selected slot, 0-based index into order
  viewStart: number,
  viewEnd: number,
  plot: { x, y, width, height },   // CSS pixels in the viewport; the top channel's plot
  selected: number | null,   // index into boundaries
  cursor: number | null,     // frame
  playing: boolean,
  bpm: number,               // the applied tempo (W24); text still being typed in the control is not in it
  decay: number,             // the applied decay in milliseconds (W29); 0 is none
  decayMode: "recycle" | "tinnitus",  // W29
  playRate: number,          // the play ratio r (W30); 1 plays the audio as recorded
  playMode: "time" | "pitch",  // W30
  dirty: boolean,            // an unsaved edit exists
}
```

What it returns reflects an edit as soon as the event handler that made the
edit returns. The function only reports. The page offers no function that edits, saves or
closes; those happen through the pointer, the keys and the controls above.

## Page and main process

The page is created with `nodeIntegration: true` and `contextIsolation:
false` and talks to the main process through `ipcRenderer`; there is no
preload file. The main process reads the manifest and the source and hands
the page the samples; it writes no temporary file. The rule in W19 concerns
global functions a driver could call, not this channel.

## Out of scope

Opening another file, changing the source, export of audio or kit files,
measure editing, stretching audio to another tempo at the same pitch, effects,
settings, and any network access.
