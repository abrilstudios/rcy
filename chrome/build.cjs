// Copies into chrome/lib what rcy in Chrome shares with the rest of rcy, so
// there is one source for each: the SDK (file formats) and the window's
// onset detector (Split by Transients). Run by `just build`; lib/ is never
// edited by hand.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const lib = path.join(__dirname, "lib");
fs.mkdirSync(lib, { recursive: true });

fs.copyFileSync(path.join(root, "rcy-sdk/dist/rcy-sdk.js"), path.join(lib, "rcy-sdk.js"));

const win = fs.readFileSync(path.join(root, "window/main.js"), "utf8");
const from = win.indexOf("    // dB of rise needed at sensitivity 0 and at 99");
const to = win.indexOf("    // ---- detect end");
if (from < 0 || to < 0) throw new Error("window/main.js: onset detector markers not found");
fs.writeFileSync(path.join(lib, "onsets.js"),
  "// Built by chrome/build.cjs from window/main.js (Split by Transients, W12); don't edit.\n" +
  "const rcyOnsets = (() => {\n" + win.slice(from, to) +
  "    return { detectOnsets, thresholdFor };\n})();\n");
console.log("chrome/lib: rcy-sdk.js, onsets.js");
