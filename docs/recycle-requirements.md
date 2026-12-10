# Requirements derived from ReCycle 2.0, compared with rcy

## 1. Scope and sources

This document states what Propellerhead ReCycle 2.0 (2002) does, as its
manuals describe it, in the form of numbered requirements, and compares each
one with rcy as it stands on the branch `feature/audition-tempo-decay`
(`SPEC.md` for `rcy-export`, `WINDOW.md` for `rcy-window`, `player/rcy-player`).
It is a reference for deciding what rcy should borrow, not a plan to copy
ReCycle. Sampler transfer (SCSI, MIDI SDS/SMDI, sampler lists), installation,
audio drivers and registration are left out, because rcy reaches hardware by
other tools. Only the manuals were read; where they are silent this document
says so, and anything not stated in them is marked INFERRED.

Page numbers are the numbers printed on the pages. In the Operation Manual
and the Menu Reference the PDF page is the printed page plus 2; in the
Keyboard Shortcuts the PDF page is the printed page plus 2 as well.

Abbreviations: **OM** Operation Manual, **MR** Menu and Dialog Reference,
**KS** Keyboard Shortcuts.

| Document | Section | Printed pages |
|---|---|---|
| OM | Introduction: What can I do with ReCycle? | 6 |
| OM | Quick Tour: How ReCycle Works; Step by Step; Exporting to File | 24-28 |
| OM | Opening and Receiving Audio (formats, file info, left locator dialog) | 36-39 |
| OM | The ReCycle Window (overview, toolbox, status bar, level meter, magnification, display options, View and Edit menus, context menus) | 42-48 |
| OM | Playing Audio (playing the loop, auditioning slices, Preview mode, Preview tutorial with Envelope and Stretch) | 50-52 |
| OM | Setting Slices and Loops (Sensitivity, Hide, Lock, selecting, manual slices, locators, tempo, bars and beats) | 54-60 |
| OM | Processing Audio (effects, Envelope, Stretch, Transient Shaper, Equalizer, Process menu, Gain, Gate, Pitch, Tempo) | 62-67 |
| OM | Transmit and Sampler Options (Transmit as One Sample, Silence Selected, Transmit dialog) | 70-73 |
| OM | Saving and Exporting (REX2, export formats, export settings, MIDI files) | 76-79 |
| OM | Example Applications | 82-86 |
| MR | File menu (Open, Save, Export Sound, formats) | 4-6 |
| MR | Edit menu (Undo list, Delete, Select All, Invert Selection, Preferences) | 8-9 |
| MR | View menu (effects, Envelope, Stretch, Transient Shaper, EQ, Magnify, Grid, Scroll) | 16-19 |
| MR | Process menu (Transmit as One Sample, Silence Selected, Normalize, Mono, Sample Rate, Crop Loop, Remove DC, Re-Analyze) | 22-23 |
| MR | Sampler menu (Transmit dialog, Program Name) | 26-27 |
| KS | File, Playback/Audition, Edit, Magnification, Other | 1-3 |

## 2. Functional requirements

Each requirement has an ID, one sentence, and its source.

### 2.1 Loading and editing audio

| ID | Requirement | Source |
|---|---|---|
| RC-001 | The program opens mono or stereo WAV and AIFF files (and SD2 on Mac, and its own REX2/RCY/REX files) of 8, 16 or 24 bits, 11.025 kHz to 1.0 MHz, up to 5 minutes long. | OM p. 37 |
| RC-002 | The Open dialog shows file type, channels, length, bit depth, sample rate and size, and for ReCycle files also tempo, time signature, length in bars and beats, usage, slice count and export size. | OM p. 37 |
| RC-003 | The Open dialog can play the selected file looped (Play/Stop), and Auto Play starts playback on selection for files up to 30 seconds. | OM p. 37 |
| RC-004 | Files open by drag and drop onto the program icon, each in its own window. | OM p. 38 |
| RC-005 | On opening a file with no loop, or with the loop start at the file start, the program offers to move the Left Locator to the first slice point "to avoid very short slices at the beginning"; a preference makes this automatic. | OM p. 39; MR p. 9 |
| RC-006 | Any number of files may be open, one per window, limited by memory. | OM p. 44 |
| RC-007 | Copy Loop copies the audio between the locators; Paste as New Document opens it in a new window. | OM p. 46; KS p. 2 |
| RC-008 | Undo and Redo cover: move, delete, hide, lock and insert slice; move locator; Convert to Mono; Normalize; Crop Loop; Convert Sample Rate; Re-Analyze; effect preset selection. | OM p. 46; MR p. 8 |
| RC-009 | A preference, "Set Bars to 1 in New Documents", opens new files in Preview mode with the tempo calculated as one bar. | MR p. 9 |

### 2.2 Slicing: Sensitivity

| ID | Requirement | Source |
|---|---|---|
| RC-010 | On load the program analyses the audio for slice points; the Sensitivity slider then sets how many of them are shown as slices. | OM p. 54 |
| RC-011 | Sensitivity runs from 0 (minimum) to 99 (maximum), and its value is shown next to the slider. | OM p. 54 |
| RC-012 | Typing a digit on the main keyboard sets Sensitivity to that digit times 11 ("1" gives 11, "2" gives 22). | OM p. 54; KS p. 3 |
| RC-013 | The [+] and [-] keys nudge Sensitivity up and down one step. | OM p. 54; KS p. 3 |
| RC-014 | For stereo files both channels are analysed, and a slice always cuts both channels at the same position. | OM p. 54 |
| RC-015 | Re-Analyze runs detection again and adds every found slice at a position not already holding one; whether it shows depends on Sensitivity. | OM p. 66; MR p. 23 |
| RC-016 | The manual recommends setting Sensitivity "roughly between 70 - 80" and hiding unwanted slices. | OM p. 54 |

### 2.3 Slices and slice markers

| ID | Requirement | Source |
|---|---|---|
| RC-020 | A slice is the audio from one slice marker to the next, drawn as a vertical line with a triangle handle at its top. | OM p. 24, 54 |
| RC-021 | The Toolbox holds four tools: Arrow (select), Hide, Lock, Pencil (add); KS also calls Hide the "Mute Tool". | OM p. 43; KS p. 3 |
| RC-022 | The tools are chosen with [Cmd/Ctrl]-[1] to [4]. | KS p. 3 |
| RC-023 | Clicking a marker's triangle with the Arrow selects it; [Shift]-click adds or removes markers from the selection; a drag between markers in the marker strip selects by rectangle; clicking between markers on the ruler deselects all. | OM p. 57 |
| RC-024 | Select All ([Cmd/Ctrl]-[A]) and Invert Selection act on slice markers. | OM p. 57; MR p. 8 |
| RC-025 | The Pencil shows a line that "snaps to zero crossings" and adds a slice where clicked; over a stretch of zero amplitude it moves continuously. | OM p. 57 |
| RC-026 | Holding [Option]/[Alt] while adding or moving a slice turns off the zero-crossing snap. | OM p. 58; KS p. 2 |
| RC-027 | A slice marker is moved by dragging it with the Arrow or Pencil; the line snaps to zero crossings; only one marker moves at a time; locked markers can move, hidden ones cannot. | OM p. 58 |
| RC-028 | Selected markers are deleted with [Backspace]/[Delete] or Edit > Delete; Re-Analyze can bring back deleted detected slices. | OM p. 58 |
| RC-029 | The manual advises adding or moving slices by hand only when a slice holds two sounds even at Sensitivity 99. | OM p. 57-58 |

### 2.4 Hiding and locking markers

| ID | Requirement | Source |
|---|---|---|
| RC-030 | Clicking a marker with the Hide tool deactivates it: its handle "gets diminished and its line disappears", and the two slices play as one. | OM p. 54 |
| RC-031 | Clicking a hidden marker with the Hide tool brings it back. | OM p. 55 |
| RC-032 | Clicking one marker of a selection with Hide or Lock applies it to every selected marker. | OM p. 55-56 |
| RC-033 | A locked marker stays "even if you drag the Sensitivity slider all the way to zero"; clicking it again with Lock unlocks it. | OM p. 56 |
| RC-034 | A slice added by hand is locked; once unlocked it disappears like any other below Sensitivity 50. | OM p. 57 |
| RC-035 | The slice-handle context menu toggles Locked and Hidden, deletes, selects all, inverts, and sets either locator to that slice. | OM p. 48 |

### 2.5 Preview and audition

| ID | Requirement | Source |
|---|---|---|
| RC-040 | [Num Enter] or Play plays the loop between the locators, repeating until Stop; [Num 0] or Stop stops; [Space] toggles. | OM p. 25, 50; KS p. 1 |
| RC-041 | In Stop, [Num 0] moves the play position to the Left Locator, or to the file start if already there. | KS p. 1 |
| RC-042 | Over the waveform the pointer is a speaker; a click plays that slice to its end; a drag left or right auditions consecutive slices in the order passed over. | OM p. 26, 50 |
| RC-043 | The last slice clicked is the Current Slice, drawn as a dotted marker line. | OM p. 26, 51 |
| RC-044 | Three buttons and [Num 7], [Num 8], [Num 9] play the previous slice (and make it current), the current slice, and the current slice then move to the next. | OM p. 50-51; KS p. 1 |
| RC-045 | [Num 4]/[Num 6] (or Left/Right arrows) move the current slice without playing; [Num 1]/[Num 2] move to the Left/Right Locator; Up arrow plays the current slice. | OM p. 51; KS p. 1 |
| RC-046 | The manual's main advice: "Always audition each slice", stepping with "Play Slice and Move to Next". | OM p. 55 |
| RC-047 | Preview mode plays the loop "exactly as it will sound" when saved or transmitted; tempo, pitch, gain and effects are live in it and are applied to the result. | OM p. 51-52 |
| RC-048 | Preview mode for a plain audio file needs locators, bars and beats, and enough slices first. | OM p. 51, 62 |
| RC-049 | During playback a dotted line travels across the waveform; "Scroll during Playback" ([F]) keeps it in view; Jump to Cursor ([Cmd/Ctrl]-[J]) scrolls to it. | OM p. 46; KS p. 1 |

### 2.6 Tempo, bars and beats, locators

| ID | Requirement | Source |
|---|---|---|
| RC-050 | The Left and Right Locators set the loop; dragging snaps them to slices when any are shown; [Option]/[Alt] places them freely. | OM p. 59 |
| RC-051 | [Shift]-click on the ruler sets the Left Locator; [Cmd/Ctrl]-click sets the Right. | OM p. 59 |
| RC-052 | Context menus set the Left or Right Locator to a slice, or "Set Loop Around This Slice". | OM p. 47 |
| RC-053 | Only the audio between the locators is transmitted, saved or written to a MIDI file, and the locators are used to calculate the tempo. | OM p. 59 |
| RC-054 | The loop length is entered as Bars and Beats with a time signature from the Sign menu; odd meters are made by combining them (two bars of 7/4 as 3 bars + 2 beats of 4/4). | OM p. 60 |
| RC-055 | From locators, Bars/Beats and signature the program shows the calculated Original Tempo. | OM p. 26, 60 |
| RC-056 | Preview Tempo is set from 20 to 450 BPM by knob or by typing and [Enter]; [Cmd/Ctrl]-click resets it to the original; [Shift] gives finer steps. | OM p. 67 |
| RC-057 | Preview Tempo changes tempo without changing pitch, because the slices are retriggered at the new tempo. | OM p. 6, 51 |
| RC-058 | Preview Pitch changes pitch by up to 24 semitones either way without changing tempo; [Cmd/Ctrl]-click resets, [Shift] is finer. | OM p. 51, 67 |
| RC-059 | In a sequencer or sampler with a MIDI file, the loop follows the sequencer's tempo whatever Preview Tempo says. | OM p. 26 |

### 2.7 Stretch

| ID | Requirement | Source |
|---|---|---|
| RC-060 | Stretch adds "an extra tail of audio to each slice", "derived from the natural decay of the sound", to fill the gaps that appear when the tempo is lowered. | OM p. 52, 63 |
| RC-061 | Stretch is a percentage of extra length; 100% makes a slice twice its length; the attack "is not affected in any way". | OM p. 63 |
| RC-062 | "Stretch is not Time Stretch": it only adds sound to the end of each slice. | OM p. 63 |
| RC-063 | Stretch defaults to 40%. | OM p. 83 |
| RC-064 | The manual's method: lower Preview Tempo as far as intended and raise Stretch until no "discernible gap of silence" is heard. | OM p. 52, 63 |
| RC-065 | When transmitting, "always use at least a small amount of Stretch" to avoid gaps; for a simple trim, set Stretch to 0%. | OM p. 82, 85 |

### 2.8 Envelope (Attack and Decay)

Section 4 treats this in detail.

| ID | Requirement | Source |
|---|---|---|
| RC-070 | The Envelope's Attack and Decay "govern how the volume of a slice should change over time, from the time it is triggered (the slice note starts) until the slice note ends." | OM p. 63; MR p. 17 |
| RC-071 | Attack sets the attack length of every slice in milliseconds; higher is slower. | OM p. 63 |
| RC-072 | Decay "controls the length of the end portion (tail) of each slice"; turning the knob anticlockwise shortens it; range 27 ms to Infinite ("full decay"). | OM p. 63; MR p. 17 |
| RC-073 | The Envelope applies to all slices equally. | OM p. 62; MR p. 16 |

### 2.9 Gate

| ID | Requirement | Source |
|---|---|---|
| RC-080 | Gate Sensitivity is a noise gate opened by "every active slice start" that closes for material in each slice that falls below a threshold. | OM p. 67 |
| RC-081 | The gated part of the waveform "will be greyed out", and it is not transmitted or exported. | OM p. 67 |
| RC-082 | Gate is for removing silence (smaller exports), separating sounds that have air between them, and effects such as "abruptly chopping off a reverb tail". | OM p. 67 |
| RC-083 | Gate Sensitivity is a toolbar knob; the figure shows it reading "Off". | OM p. 42, 67 (figures) |

### 2.10 Transient Shaper

| ID | Requirement | Source |
|---|---|---|
| RC-090 | The Transient Shaper is an attack/release envelope "likened to compression", triggered by each slice instead of by peaks, and "won't work as intended unless the file contains slices". | OM p. 64 |
| RC-091 | It has automatic gain compensation and a Gain meter showing the net change in dB. | OM p. 64 |
| RC-092 | Parameters: Threshold -6 to -40 dB, Amount 0 to 99, Attack 0 to 91 ms, Release 13 ms to 1.4 s. | OM p. 64; MR p. 18 |

### 2.11 Equalizer

| ID | Requirement | Source |
|---|---|---|
| RC-100 | The Equalizer has Lo Cut (high-pass, 15 Hz to 12 kHz) and Hi Cut (low-pass, 20 kHz down to 100 Hz). | OM p. 64 |
| RC-101 | It has a low band (20 Hz to 3 kHz) and a high band (1.5 kHz to 16 kHz), each with gain of plus or minus 18 dB and Q of 0.5 to 10. | OM p. 64 |

### 2.12 Effects in general

| ID | Requirement | Source |
|---|---|---|
| RC-110 | Three effect processors, Envelope, Transient Shaper and Equalizer, run in that order in the signal path. | OM p. 62; MR p. 16 |
| RC-111 | Effects need Preview mode, and "what you hear is what you get" applies to the saved, exported or transmitted result. | OM p. 62 |
| RC-112 | Each effect has a panel below the toolbar, opened by its toolbar button, the View menu, or [Cmd/Ctrl]-[5]/[6]/[7]; adding [Shift] shows only that panel. | OM p. 62; KS p. 3 |
| RC-113 | An effect is switched on by its panel's On/Off button or by [Option/Alt]-clicking its toolbar button; an active effect shows a green light in its toolbar button, whether or not the panel is open. | OM p. 62; MR p. 16 |
| RC-114 | Each effect has factory presets in a pop-up; user presets cannot be stored. | OM p. 62 |
| RC-115 | For every effect knob, [Shift]-click gives finer resolution and [Cmd/Ctrl]-click resets to the default. | OM p. 62; KS p. 2 |

### 2.13 Silence, gain and offline processing

| ID | Requirement | Source |
|---|---|---|
| RC-120 | Processing Gain boosts by up to 18 dB or cuts to -80 dB, in Preview mode, and is applied to the result. | OM p. 66 |
| RC-121 | Silence Selected silences the slices whose markers are selected when exporting; with Transmit as One Sample off those slices are skipped, leaving gaps in the key map and the MIDI file. | OM p. 71; MR p. 22 |
| RC-122 | Silence Selected can be auditioned in Preview mode. | OM p. 70 |
| RC-123 | Normalize applies to the whole file or to each slice; the manual warns per-slice normalising "will disrupt the inherent dynamics of the loop". | OM p. 65 |
| RC-124 | Convert to Mono (Left, Right or mix), Convert Sample Rate, Crop Loop (remove audio outside the locators) and Remove DC are offline, undoable processes. | OM p. 65-66 |
| RC-125 | Remove DC matters because DC offset "affects zero crossing detection" and Re-Analyze and Normalize. | OM p. 66 |
| RC-126 | The level meter shows output level with clip indicators, after the effects in Preview mode. | OM p. 43 |

### 2.14 Export: REX2, audio files, MIDI

| ID | Requirement | Source |
|---|---|---|
| RC-130 | Save writes a REX2 (.rx2) file: losslessly compressed audio, slice points and their status, and all Preview settings. | OM p. 36, 76 |
| RC-131 | REX2 stores effects and Stretch as settings applied on load, so they can be changed later; old REX files have stretch baked in irreversibly. | OM p. 63 |
| RC-132 | Export Sound ([Cmd/Ctrl]-[E]) writes WAV, AIFF or SD2 either as one file per slice or as one file, according to "Transmit as One Sample". | OM p. 76-77 |
| RC-133 | Export also writes SoundFont 2, Akai S5000/S6000 program, SampleCell instrument and Mixman TRK files. | OM p. 77 |
| RC-134 | Export Settings offer a sample rate and "Export MIDI File with Same Name". | OM p. 78 |
| RC-135 | A MIDI file is type 1 with one track plus a tempo track; with slices it holds one note per slice; with Transmit as One Sample, one note; Export Standard MIDI File starts at C1. | OM p. 79 |
| RC-136 | Transmit as One Sample with a new Preview Tempo or Pitch renders the whole loop at that tempo or pitch, for programs that cannot read REX2. | OM p. 28, 70 |
| RC-137 | A MIDI file of the slices doubles as a groove template for match quantize. | OM p. 85 |
| RC-138 | Transmitted slices are named after the program with a number (BigDrums#01) and mapped chromatically. | OM p. 24, 72 |

### 2.15 Display and zoom

| ID | Requirement | Source |
|---|---|---|
| RC-140 | The window shows a toolbar, a thumbnail overview, a slice marker strip, the waveform with a vertical scale in dB, locator handles, a level meter and a status bar. | OM p. 42 (figure) |
| RC-141 | The horizontal magnification indicator zooms when clicked or dragged; the vertical one zooms in 6 dB steps, 0 dB at minimum zoom. | OM p. 44 |
| RC-142 | [Cmd/Ctrl]-click zooms in one step centred on the click; adding [Option/Alt] zooms out; a [Cmd/Ctrl]-drag draws a zoom rectangle, also in the overview. | OM p. 44-45; KS p. 2 |
| RC-143 | The thumbnail overview shows a dark rectangle for the visible part that can be dragged or clicked to scroll. | OM p. 45 |
| RC-144 | Magnify to Fit ([Cmd/Ctrl]-[F]), Magnify to Fit Loop ([Cmd/Ctrl]-[L]), Magnify to Fit Slice (context menu), zoom in and out ([Cmd/Ctrl]-[+]/[-]). | OM p. 46-47; KS p. 2 |
| RC-145 | Show Grid ([Cmd/Ctrl]-[G]) draws bars, beats and 16th notes once a loop length is set. | OM p. 46; KS p. 3 |
| RC-146 | Preferences set waveform look (Plain, 3D, Shaded), colour, contrast, stereo shown as sum of L+R, and ruler units (seconds or samples). | OM p. 45; MR p. 9 |
| RC-147 | The status bar shows tooltips with shortcuts, the position under the pointer, and stereo/mono, sample rate, slices between locators, length and export size. | OM p. 43 |
| RC-148 | The window title marks unsaved files with an asterisk. | OM p. 43 |

### 2.16 Keyboard shortcuts

The shortcuts are given in the sections above. KS (p. 1-3) lists: Open,
Close, Save, Export Sound, Quit; Num Enter, Num 0, Space, Num 7/8/9, Num
4/6 or Left/Right, Up arrow, Num 1/2, F, Cmd-J; Undo/Redo Cmd-Z, Copy Loop
Cmd-C, Paste as New Cmd-V, Option/Alt (no snap), Shift (fine knob),
Cmd-click (reset knob); Cmd-F, Cmd-L, Cmd-+, Cmd--; 0-9 and +/- for
Sensitivity, Cmd-A, Cmd-1 to 4 for tools, Cmd-T transmit, Cmd-R receive,
Cmd-G grid, Cmd-5/6/7 effect panels. There is no shortcut for any effect
parameter; they are knobs adjusted with the mouse.

## 3. Technical requirements

| Parameter | Range and unit | Default | Global or per slice | When applied | How shown | Source |
|---|---|---|---|---|---|---|
| Sensitivity | 0 to 99 | Not stated; the tutorial sets 70 to 80 | Global threshold; Hide/Lock per marker | Editing; sets the slices exported | Slider with number; markers appear and disappear | OM p. 25, 54 |
| Preview Tempo | 20 to 450 BPM | The calculated Original Tempo | Global | Preview and result | Knob with typed field | OM p. 67 |
| Preview Pitch | -24 to +24 semitones | 0.00 (figure) | Global | Preview and result | Knob with number | OM p. 67 |
| Processing Gain | -80 dB to +18 dB | 0.0 dB (figure p. 42) | Global | Preview and result | Knob with number; level meter | OM p. 66 |
| Gate Sensitivity | Not stated | Off (figure) | Global setting, acting per slice from each slice start | Preview and result | Knob; gated audio greyed out in the waveform | OM p. 67 |
| Envelope Attack | 0 to 0.5 s (OM); 0 to 430 ms (MR). The manuals disagree. | Not stated; figures show 0 ms | Global, the same for every slice | Preview and result | Knob with number in ms | OM p. 63; MR p. 17 |
| Envelope Decay | 27 ms to Infinite | Not stated; figures show "Inf" | Global | Preview and result | Knob with number (figures read "4.8 s", "Inf") | OM p. 52, 63 |
| Stretch | 0% to 100% extra length | 40% | Global | Preview and result | Knob with % | OM p. 63, 83 |
| Transient Shaper | Threshold -6 to -40 dB; Amount 0-99; Attack 0-91 ms; Release 13 ms-1.4 s | Not stated | Global, triggered per slice | Preview and result | Knobs; Gain meter in dB | OM p. 64 |
| EQ | Lo Cut 15 Hz-12 kHz; Low 20 Hz-3 kHz; High 1.5-16 kHz; gains +/-18 dB; Q 0.5-10; Hi Cut 20 kHz-100 Hz | Not stated | Global | Preview and result | Knobs | OM p. 64 |
| Vertical zoom | 6 dB steps from 0 dB | 0 dB | View | Display only | Indicator, dB scale | OM p. 44 |
| Bars, Beats, Sign | Bars typed, Beats pop-up, common signatures | Not stated | Loop | Tempo calculation, MIDI length | Toolbar fields | OM p. 60 |

Rules that hold across these parameters:

- All effects and Preview settings are global: "they will affect all slices
  equally in a loop" (OM p. 62). The manuals describe no per-slice setting of
  any effect; per-slice differences come only from the slices themselves
  (Gate and Transient Shaper are retriggered at each slice start).
- Effects need Preview mode, and whatever Preview plays is what is saved,
  exported or transmitted (OM p. 51-52, 62).
- In REX2 the settings are stored, not printed into the audio (OM p. 63).
  For WAV or AIFF export, INFERRED: the settings are printed into the
  exported audio, since export is "what you hear is what you get".
- Effect parameter changes are not in the list of undoable actions; only
  preset selection is (OM p. 46). INFERRED: turning a knob is not undoable.
- The manuals give no curve shapes for Attack, Decay or Stretch.

## 4. Decay, and the Envelope it belongs to

### 4.1 What the manual says

The Envelope is one of three effect processors and the first in the signal
path (OM p. 62). Its panel holds three knobs in one row: Attack, Decay and
Stretch, preceded by the On/Off button and the Preset button (figures,
OM p. 52, 62, 63).

What it does, in the manual's words (OM p. 63, repeated in MR p. 17):

- "The Envelope Attack and Decay parameters govern how the volume of a slice
  should change over time, from the time it is triggered (the slice note
  starts) until the slice note ends."
- It is used "to make a loop more distinct (by having a snappy attack and a
  short decay time) or more spaced-out (by raising the attack time)".
- "Short attacks can also be used to mask out clicks that may occur with
  certain types of loops, when played back with a different tempo than the
  original."
- Attack "determines the attack length (in milliseconds) for each slice. The
  higher the setting, the slower the attack." Range 0 to 0.5 s (OM p. 63);
  MR p. 17 says 0 to 430 ms.
- Decay "controls the length of the end portion (tail) of each slice. The
  more the knob is turned anti-clockwise, the shorter the decay. Range is
  27ms - Infinite (=full decay)."

### 4.2 Answers to the specific questions

| Question | Answer | Basis |
|---|---|---|
| What it does to each slice | Shapes the slice's volume from its trigger to the note's end: Attack fades the start in, Decay shortens the tail. | OM p. 63 |
| Range and units | Decay 27 ms to Infinite, shown in ms or s ("4.8 s", "Inf"). Attack 0 to 0.5 s or 430 ms. | OM p. 52, 63; MR p. 17 |
| Default | Not stated. Every figure of a fresh panel shows Attack 0 ms and Decay Inf; a file "saved with non-default Attack and Decay" has the Envelope "already turned on" (OM p. 52). INFERRED: the defaults are 0 ms and Inf, meaning no change to the sound. | OM p. 52, 62-63 |
| Curve shape | Not stated. | Silent |
| Measured from where | Only "from the time it is triggered (the slice note starts) until the slice note ends". Whether the decay time counts from the slice start, from the end of the attack, or back from the slice end is not stated. INFERRED: a decay range of seconds with "Infinite" as the top reads like a decay time (how long the level takes to fall), not a cut-off point. | OM p. 63 |
| Interaction with slice length | Not stated. INFERRED: a Decay longer than a slice changes it little; at 27 ms almost every drum hit is cut down. | Silent |
| Interaction with Stretch | Not stated. They share a panel. Stretch adds a tail made from the slice's own decay and does not touch the attack (OM p. 63). INFERRED: as the Envelope is first in the signal path, Decay probably also shapes the stretched tail, but the manual does not say. | OM p. 62-63 |
| Interaction with tempo | The Envelope follows the "slice note", so it is tied to each trigger, not to the source timeline. Short attacks mask clicks at changed tempo. | OM p. 63 |
| Per slice or global | Global. "All effects are applied globally, i.e. they will affect all slices equally in a loop." | OM p. 62; MR p. 16 |
| Shown in the waveform | No. No passage says the Envelope is drawn on the waveform, and no figure shows it. The waveform figures (OM p. 42, 54-57) show only the waveform, markers, locators and dB scale. | OM p. 42-57, 62-63 |
| How it is shown instead | A numeric readout beside the knob; a dark On/Off button and a green light on the Envelope toolbar button when active (OM p. 62); the level meter, which in Preview shows the level "post any applied effects" (OM p. 43). | OM p. 43, 62 |
| How the user adjusts it | A rotary knob, dragged with the mouse; [Shift]-click for finer resolution; [Cmd/Ctrl]-click to reset; a preset pop-up; [Cmd/Ctrl]-[5] shows or hides the panel; [Option/Alt]-click on the Envelope button toggles it on and off. No key steps the value. | OM p. 62; KS p. 2-3 |
| Bypass | Yes. The On/Off button switches the Envelope without losing its values, and leaving Preview mode plays the raw loop. INFERRED: this is how a person compares the result with the original. | OM p. 51, 62 |
| Affects export | Yes. "What you hear is what you get" for saved, exported or transmitted results. REX2 stores the setting; it is applied on load and can be changed later. | OM p. 52, 62-63 |
| Undo | Not listed as undoable; only preset selection is. | OM p. 46 |

### 4.3 The one thing ReCycle does draw: Gate

The only processing the manual says is drawn on the waveform is Gate
Sensitivity: "When you set the Gate Sensitivity so that the end part of the
slice(s) fall below the threshold, the gated part of the waveform will be
greyed out. The 'gated out' material is not transmitted or exported."
(OM p. 67). Gate is also the closest relative of rcy's decay: it is triggered
at every slice start and removes the end of each slice, for uses like
"abruptly chopping off a reverb tail".

So ReCycle marks removed audio by changing the colour of the waveform itself.
It adds no line, curve or box on top of the plot. The Hide tool works the
same way: a hidden marker "gets diminished and its line disappears"
(OM p. 54). ReCycle removes marks rather than adding them.

### 4.4 Why the first rcy mockup felt wrong, read against ReCycle

The first mockup drew an orange gain line across the top of every slice,
falling to zero at the decay point, and shaded the rest of each slice
(WINDOW.md W29, last paragraph). Against ReCycle:

1. **ReCycle never draws an envelope.** Decay is a sound setting on a panel,
   judged by ear and read as a number. A person who knows ReCycle expects
   a knob and a readout, not a drawing.
2. **A line per slice repeats one global value many times.** Decay is the
   same for every slice in both programs (OM p. 62; W29). Drawing it on 16 or
   32 slices draws the same shape 16 or 32 times. At the top of the plot and
   along its bottom these lines join up across the slice edges into
   horizontal rules, and with the slice markers they form the grid the
   person saw.
3. **Lines on top of a waveform compete with the markers.** In ReCycle the
   only vertical lines on the plot are slice markers, locators, the current
   slice (dotted) and the play position (dotted). Extra lines and a curve
   make it harder to read the cut lines, which are the main thing the window
   is for.
4. **What ReCycle does show is the result, as a dimmed waveform.** For Gate,
   the removed audio is greyed out and nothing else changes. A person
   expects to see what will not sound, not the gain curve that removes it.

What this suggests for rcy (recommendations, not ReCycle behaviour):

- Show decay as Gate is shown: draw the waveform after `slice start + D` in a
  dim grey, with no line and no extra shading box. Where a slice is shorter
  than `D`, nothing changes.
- Keep the control a single number with a readout, as now (`decay`, W29),
  and add a clear on/off (bypass) state that keeps the value, like the
  Envelope's On/Off button, so the person can A/B by ear.
- If a picture of the curve is wanted at all, draw it once, in the control
  (a small envelope icon beside the number), not on every slice.
- If Attack is added, it belongs beside Decay in the same control group,
  since ReCycle treats them as one Envelope.

### 4.5 Where rcy's decay differs from ReCycle's

| Aspect | ReCycle | rcy (W29, R26) |
|---|---|---|
| Meaning | Length of the tail; envelope on each slice note | Slice sounds for its first `D` frames, then silent |
| Off value | Infinite ("full decay") | 0 |
| Smallest value | 27 ms | 1 ms (any whole ms above 0) |
| Largest value | Infinite | 10000 ms |
| End shape | Not stated | 3 ms fade, `t^3` |
| Attack | Yes, 0 to 0.5 s | None |
| Shown on waveform | No | Yes (gain line and shading, W29) |
| Control | Knob, Shift fine, Cmd reset, presets | Number field, arrows step 5 ms |
| Bypass | On/Off button | None besides setting 0 |
| Undo | Not undoable (INFERRED from OM p. 46) | Undoable, runs merge (W29) |
| Export | Stored in REX2; printed into audio exports (INFERRED) | Printed into slice WAVs; SFZ `offsets` hears none (R26) |

rcy's decay behaves more like ReCycle's Gate set by time than like its
Envelope Decay. That supports drawing it the way ReCycle draws Gate.

## 5. Comparison

| ReCycle feature | rcy today | Status | Note |
|---|---|---|---|
| Open WAV/AIFF/SD2/REX, 8-24 bit, any rate (RC-001) | 16-bit WAV, 44.1 kHz only (SPEC R05; W03) | different | rcy opens from a manifest; no file picker by design (CLAUDE.md). |
| Open dialog info and audition (RC-002, RC-003) | None | missing | By design: the command line states the file. |
| Multiple windows (RC-006) | One window per run | different | By design. |
| Move Left Locator to first slice (RC-005) | None | missing | |
| Copy Loop / Paste as New (RC-007) | Slot copy/paste/duplicate/cut (W25) | different | rcy copies slices into the order, not audio to a new document. |
| Undo/Redo (RC-008) | W13; covers moves, adds, removes, splits, tempo, decay, reorder, locators | same | rcy also undoes tempo and decay runs. |
| Sensitivity 0-99 (RC-010, RC-011) | `sensitivity` control 0-99, default 50 (W12) | same | rcy re-splits on change only if no other edit came between (W12); ReCycle's threshold is always live. |
| Digit and +/- keys for Sensitivity (RC-012, RC-013) | Digits audition slices (`AUDITION_KEYS`); `=`/`-` zoom | different | Keys are taken. |
| Stereo analysed together, cut both channels (RC-014) | One boundary list for all channels (W14) | same | |
| Re-Analyze (RC-015) | Split by Transients (W12) | different | rcy replaces all cuts; ReCycle adds without removing. |
| Marker with triangle handle (RC-020) | W14 | same | |
| Toolbox: Arrow, Hide, Lock, Pencil (RC-021, RC-022) | No tools; pointer gestures (Pointer and keys table) | different | |
| Multi-select markers, rectangle, Select All, Invert (RC-023, RC-024) | One selected boundary (W19 `selected`) | missing | |
| Add slice snapped to zero crossing (RC-025) | Double-click or Option-click adds at the exact frame; "No boundary ever snaps" | different | rcy shows zero lines when zoomed in (W15). |
| Alt disables snap (RC-026) | Option-click adds a cut | different | Same key, opposite meaning. |
| Move marker by drag, snapped (RC-027) | Drag, arrow keys 1 frame, Shift 1 pixel (W08) | different | No snap. |
| Delete markers (RC-028) | Delete/Backspace, double-click (W10) | same | One at a time. |
| Hide markers (RC-030 to RC-032) | None | missing | Removing a cut is permanent until undo. |
| Lock markers against Sensitivity (RC-033, RC-034) | None | missing | |
| Play loop, stop, Space (RC-040) | Space, Shift-Space (Pointer and keys) | same | |
| Click to audition slice, drag across slices (RC-042) | Strip click plays slice (W25); Shift-click plays from frame | different | No drag-audition across slices. |
| Current slice, dotted (RC-043) | Cursor line; selected slot tint (W25) | different | |
| Previous / current / next-and-advance (RC-044, RC-045) | `AUDITION_KEYS` play slices 1-20 directly | different | No stepping; slices past 20 have no key. |
| Preview mode, WYHIWYG (RC-047) | Audition always reflects tempo, mode and decay (W24, W29, W30) | same | rcy has no Preview switch; always "preview". |
| Playback line, scroll during playback (RC-049) | Line follows playback (W16) | different | No auto-scroll; `f` is fit in rcy. |
| Locators snap to slices, Alt free (RC-050) | L/R on slice edges only (W26) | different | No free placement. |
| Shift/Cmd-click ruler for locators (RC-051) | Drag flags (W26) | different | |
| Set loop around this slice (RC-052) | Range to loop, Shift-L (W27) | different | rcy adds cuts at the range ends. |
| Only loop exported (RC-053) | Save keeps the loop (W26); Clip (W28) | same | |
| Bars, Beats, time signature (RC-054) | `measures` from manifest; 4/4 only (W11, SPEC `BEATS_PER_MEASURE`) | different | No half-bar or odd meters. |
| Original tempo calculated (RC-055) | R07 computes from length and measures | different | rcy computes from the whole region, not the locators. |
| Preview Tempo 20-450 BPM (RC-056) | `bpm` control, typed (W24); play ratio 0.25-4 (W30) | different | rcy tempo is the saved tempo; ReCycle's is a preview setting. |
| Tempo without pitch by retriggering (RC-057) | `time` mode (W30) | same | Same principle: slots on the new grid. |
| Pitch +/-24 semitones (RC-058) | `pitch` mode resamples with tempo (W30); rcy-player `--keep-pitch` | different | No independent pitch. |
| Stretch (RC-060 to RC-065) | None; `time` mode leaves gaps when slow (W30) | missing | |
| Envelope Attack (RC-071) | None; audition has no fade-in (W18) | missing | |
| Envelope Decay (RC-072) | `decay` ms, global, saved, printed into slices (W29, R26) | different | See 4.5. |
| Gate Sensitivity, greyed out (RC-080 to RC-083) | None | missing | |
| Transient Shaper (RC-090 to RC-092) | None ("effects" out of scope, WINDOW.md) | missing | |
| Equalizer (RC-100, RC-101) | None | missing | |
| Effect panels, on/off, presets, fine/reset (RC-110 to RC-115) | None | missing | |
| Processing Gain (RC-120) | None; R12 forbids gain change | missing | |
| Silence Selected (RC-121, RC-122) | Order can drop slices (W25, Cmd+X) | different | rcy skips a slot; it does not silence in place. |
| Normalize whole/each slice (RC-123) | None | missing | |
| Convert to Mono / Sample Rate / Remove DC (RC-124) | None; 44.1 kHz required (R05) | missing | |
| Crop Loop (RC-124) | Clip to L and R (W28) | same | |
| Level meter with clip lights (RC-126) | None | missing | |
| REX2 save (RC-130, RC-131) | Manifest JSON (R16) holds cuts, tempo, order, decay, buffer | different | Both store settings separately from audio. |
| WAV per slice or one file (RC-132, RC-136) | WAV per slice (R12); rcy-player `--out` renders the MIDI at a BPM | different | No one-file export from the window or export tool. |
| SF2, AKP, SampleCell, TRK (RC-133) | SFZ (R13, R14), EXS (R24) | different | |
| MIDI with export (RC-134, RC-135) | Always written (R15) at the kit tempo in play order | same | rcy starts at key 60, not C1; rcy plays the arranged order. |
| Groove template (RC-137) | The kit MIDI file (R15) | same | Not named as such. |
| Transmit to sampler (RC-138) | `hardware/` tools outside the specs | different | |
| dB vertical scale, 6 dB zoom steps (RC-140, RC-141) | No vertical zoom | missing | |
| Cmd-click zoom, zoom rectangle (RC-142) | `=`/`-`, wheel and pinch (Pointer and keys) | different | |
| Thumbnail overview (RC-143) | None | missing | |
| Magnify to fit, fit loop, fit slice (RC-144) | `f` fits region or whole file; `z` fits slice | same | No fit-to-loop. |
| Show Grid (RC-145) | None; Split by Measures makes cuts (W11) | missing | |
| Waveform look, colour, L+R sum, units (RC-146) | Stacked channels (W14); frames | missing | |
| Status bar info (RC-147) | Status line: frame, selected frame, sample values (W16) | different | |
| Unsaved mark (RC-148) | Window shows unsaved edits (Controls) | same | |
| Slice reordering in place | W25 | rcy-only | ReCycle leaves reordering to the sequencer (OM p. 84). |
| Required slice count | `--expect-slices` (W21) | rcy-only | |
| Task text and launch state | W20 | rcy-only | |
| Run record | W22 | rcy-only | |
| Buffer around slices | R25, W23 | rcy-only | |
| Range to loop | W27 | rcy-only | |
| Roles per slice | W16 | rcy-only | |
| Split by Measures into equal slices | W11, R08 | rcy-only | ReCycle only draws a grid. |

## 6. Gaps ranked for cutting jungle and hip-hop breaks

1. **Zero-crossing snap when adding or moving a cut, with a key to turn it
   off** (RC-025 to RC-027). Breaks recorded live have no silence between
   hits, so a cut off a zero crossing clicks on every trigger; snapping
   removes that class of error.
2. **Hide and Lock with a live Sensitivity** (RC-030 to RC-034). A person can
   sweep Sensitivity and keep the cuts they chose by hand, instead of a
   re-split wiping them.
3. **Step audition: previous, current, play-and-advance** (RC-044 to
   RC-046). The manual's own method is to step through every slice by ear;
   rcy's 20 direct keys stop at slice 20 and give no stepping.
4. **Decay drawn the Gate way, with a bypass, and an Attack beside it**
   (section 4, RC-071, RC-081). Fixes the grid-like display, and a short
   attack hides the clicks at slice starts that jungle edits expose.
5. **Stretch** (RC-060 to RC-065). Hip-hop slows breaks down; in `time` mode
   rcy then leaves a gap after every slot, which Stretch exists to fill.
6. **Gate Sensitivity with greyed-out audio** (RC-080 to RC-083). Cuts ride
   wash and room tails per slice by level rather than by a fixed time, which
   suits a break whose hits differ in length.
7. **Show Grid** (RC-145). Shows bars, beats and 16ths over the waveform, so
   a person can check how far a cut sits from the grid without making grid
   cuts.
8. **Silence Selected and Invert Selection** (RC-121, RC-024). Separates the
   snares or kicks of a break into their own file for their own processing,
   a common jungle move.
9. **Processing Gain, level meter with clip lights, Normalize** (RC-120,
   RC-123, RC-126). Quiet vinyl breaks need level before they go to a
   hardware sampler, and the person needs to see clipping.
10. **One-file render at the chosen tempo** (RC-136). A hip-hop producer
    often wants the loop as one WAV at the track tempo; today only
    rcy-player `--out` does this, outside the window.

Below the top ten: multi-marker selection, the thumbnail overview, free
locator placement, Bars/Beats with half bars and other meters, independent
pitch, Transient Shaper and EQ.

## 7. Decisions (2026-12-09)

- Decay follows ReCycle (OM p. 63; MR p. 17): the length of each slice's tail.
  From the slice start the level falls to silence at D ms. Range 27 ms to
  infinity; infinity (the default) leaves the slice whole. Smaller is tighter.
  The curve is (1 - t/D)^2; the manuals do not state a shape.
- Display: the waveform is drawn at the level that sounds, over the original in
  grey. No line, curve or box on the waveform. No words or readouts in the UI.
- No on/off button: infinity is off.
- Two decay modes, chosen with a selector next to the control, each keeping its own value:
  - recycle: as above (27 ms to infinity, default 120 ms in the mockup).
  - tinnitus: the last N ms of each slice fade to zero (curve (rem/N)^3); 0 is
    off; a slice shorter than N fades over its whole length.
- Mockup: docs/mockups/decay.html.
