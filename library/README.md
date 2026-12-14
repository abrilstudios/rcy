# Chop library

One folder per break, one manifest per way of chopping it. Each manifest names
its audio in `presets/` and holds the cut points, so a kit can be cut from it
at any time:

    just export --from-manifest library/untouchables/hits.rcy.json --out /tmp/kits/untouchables

or opened in the window to start a session from it:

    just window --manifest library/untouchables/hits.rcy.json --out OUT.rcy.json --record RUN.json

The `bpm` in a manifest is the break's own tempo, not a tempo it was auditioned at.

## untouchables (presets/untouchables.wav, 1 bar, 95.85 bpm)

Two schools:

- `hits.rcy.json`: 11 chops on the hits, cut by ear (2026-12-09). 8ths where
  nothing falls between; the hits just after 2 e and 4 e get their own
  chops, so a pattern can drop or move them.
- `16ths.rcy.json`: 16 straight 16ths.

## amen (presets/amen.wav, 4 bars; drummer measured at about 136.9 bpm)

- `hits.rcy.json`: 12 chops on one bar, from bar 3 beat 3 & to bar 4 beat 3 &,
  the part of the break with the best kick and snare (2026-12-09). 8ths where
  nothing falls between, 16ths on the busy hits; cuts fall just before each hit.

## mice-lion (presets/mice-lion.wav, Mice in the Presence of the Lion 0:06 to 0:18, 113.81 bpm)

- `hits.rcy.json`: 17 chops on bar 1, roughly one per 16th, each cut just
  before its hit, plus the pickup into bar 2 (2026-12-09).
