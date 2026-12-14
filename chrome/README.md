# rcy in Chrome

Record what a Chrome tab is playing, slice it in rcy's popup the way rcy's
window does, and download the kit. Nothing is downloaded until you
press Download, and nothing leaves the machine.

## Install (once)

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. **Load unpacked** and choose this folder, `chrome/`.
3. Pin **rcy** from the puzzle-piece menu.

After `just build` changes `lib/`, press the reload arrow on rcy's card in
`chrome://extensions`.

## Record

On the page that is playing, click **rcy** in the toolbar: its popup opens
over the window. Press **Record**; the audio draws as it arrives and the page
stays audible. Clicking on the page closes the popup but not the recording
(the button shows `REC`); click rcy to see it again. Press **Stop**. The take
stays until the next recording replaces it (Record asks again first).
Option+Shift+R starts and stops recording the page you are on.

The popup records the page it was opened on: Chrome lets rcy hear a page
once rcy has been opened on it. Chrome's own pages and the Web Store don't
allow it.

## Slice

As in the window: drag the blue **L** and **R** flags around what you want;
only what lies between them is written. Split by Measures or Split by
Transients cut between L and R. Double-click (or Option-click) adds or
removes a cut; drag a cut to move it; Delete removes the selected one, Left
and Right nudge it. Space plays from the cursor, looping L to R; Shift-Space
loops L to R; 1 to 0 and q to p play the slices; a click on a slice number
plays it; `=` and `-` zoom, `f` fits L to R; Cmd-Z undoes. Measures sets the
tempo the kit's MIDI file uses.

## Download

Name the folder and press **Download**. It writes `~/Downloads/rcy/<folder>/`:
`source.wav` (L to R), `001.wav`... (one per slice), `<folder>.sfz`,
`<folder>.mid` and `<folder>.rcy.json`, the files `rcy-export` writes for the
same cuts. It refuses a folder name that is already there.

```bash
just player ~/Downloads/rcy/<folder> 2         # hear it
workflows/from-chrome runs/my-break            # refine the newest one in the window
```

## Test

`just setup-chrome` once, then `just test-chrome`: it records a tab in a
visible Chrome for Testing window (the page plays quietly), slices, downloads
to a temporary folder and checks the kit against `rcy-export`
(`features/chrome/scenario.mjs`).

`lib/` is built from `rcy-sdk/dist/rcy-sdk.js` and the window's onset
detector by `chrome/build.cjs` (`just build`); don't edit it.
