# rcy commands. Install just with `brew install just`.

default:
    @just --list

# Cut a kit from this repository's preset catalog or any WAV:
# just export --preset amen_classic --out /tmp/amen --exs --buffer-ms 20
export *ARGS:
    RCY_PRESETS="{{justfile_directory()}}/presets" node export/rcy-export {{ARGS}}

# Open the slicing window: just window --manifest KIT.rcy.json --record RUN.json --out OUT.rcy.json
[positional-arguments]
window *ARGS:
    tools/window-runtime/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron window/rcy-window "$@"

# Play a kit's MIDI file against its slices, to check it by ear: just player KIT_DIR [LOOPS] [BPM] [--pitch] [--out FILE.wav]
player *ARGS:
    node player/rcy-player {{ARGS}}

# Mix a layered break live in Atlantis from a browser page: just blend SESSION.json [--check]  (tools/blend/README.md)
[positional-arguments]
blend *ARGS:
    uv run -q tools/blend/blend.py "$@"

# Install Electron and Playwright for the window and its scenarios
setup-window:
    npm ci --prefix tools/window-runtime

# Rebuild the SDK, both programs and rcy in Chrome's copy of them after editing rcy-sdk/src, export/main.js or window/main.js
build:
    node rcy-sdk/bin/build.cjs
    node rcy-sdk/dist/bundle.cjs export/main.js export/rcy-export
    node rcy-sdk/dist/bundle.cjs window/main.js window/rcy-window
    node chrome/build.cjs

# Install Chrome for Testing and puppeteer for the rcy in Chrome scenario (desktop Chrome won't load an unpacked extension from the command line)
setup-chrome:
    npm ci --prefix tools/chrome-runtime
    tools/chrome-runtime/node_modules/.bin/browsers install chrome@stable --path "$PWD/tools/chrome-runtime/chrome"

# rcy in Chrome end to end: records a tab in a visible, unmuted Chrome window at low volume, slices, downloads, checks the kit
test-chrome:
    node features/chrome/scenario.mjs "$(find tools/chrome-runtime/chrome -path '*MacOS/Google Chrome for Testing' -type f | sort | tail -n 1)" \
        "$PWD/chrome" "$PWD/export/rcy-export" "$PWD/presets/amen.wav"

# SDK tests and the window scenarios (the scenarios open real windows)
test:
    cd rcy-sdk && node --test "test/*.test.ts"
    NODE_PATH=tools/window-runtime/node_modules node features/window/scenarios.js \
        "$PWD/tools/window-runtime/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" \
        "$PWD/window/rcy-window" "$PWD/export/rcy-export" "$PWD/presets/amen.wav"
