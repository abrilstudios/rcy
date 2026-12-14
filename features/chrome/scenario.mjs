// rcy in Chrome, end to end in a real Chrome for Testing window.
//
//   node features/chrome/scenario.mjs CHROME EXTENSION_DIR RCY_EXPORT SOURCE.wav
//
// A local page plays SOURCE.wav (at low volume, under a strict Content
// Security Policy). The scenario presses rcy's toolbar button on that tab
// (CDP Extensions.triggerAction, the same path as a click), clicks Record in
// the popup, closes the popup mid-recording and reopens it, clicks Stop,
// Split by Transients and Download, then checks the downloaded kit: the take
// has sound, and rcy-export rebuilds the same slice files from its manifest.
//
// The window must be visible and unmuted: headless Chrome and --mute-audio
// give tab capture silence. Downloads go to a temporary folder, not the
// user's. Exit code 0 when every check passes, 1 otherwise.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const require = createRequire(path.join(path.dirname(new URL(import.meta.url).pathname), "../../tools/chrome-runtime/"));
const puppeteer = require("puppeteer-core");

const [exe, ext, rcyExport, source] = process.argv.slice(2);
if (!source) { console.error("usage: scenario.mjs CHROME EXTENSION_DIR RCY_EXPORT SOURCE.wav"); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(ok, what) { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures++; }

// The page that plays the break.
const PAGE = `<!DOCTYPE html><title>break</title><audio id="a" src="break.wav" loop></audio>
<script>const a = document.getElementById("a"); a.volume = 0.1; a.play().then(() => document.title = "playing");</script>`;
const server = http.createServer((q, r) => {
  if (q.url === "/break.wav") { r.writeHead(200, { "content-type": "audio/wav" }); return fs.createReadStream(source).pipe(r); }
  r.writeHead(200, { "content-type": "text/html",
    "content-security-policy": "default-src 'self'; frame-src 'none'; script-src 'unsafe-inline'; media-src 'self'" });
  r.end(PAGE);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pageUrl = `http://127.0.0.1:${server.address().port}/page.html`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rcy-chrome-"));
const downloads = path.join(tmp, "downloads");
fs.mkdirSync(path.join(tmp, "profile", "Default"), { recursive: true });
fs.writeFileSync(path.join(tmp, "profile", "Default", "Preferences"),
  JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } }));

const browser = await puppeteer.launch({
  executablePath: exe, headless: false, pipe: true, enableExtensions: [ext], defaultViewport: null,
  userDataDir: path.join(tmp, "profile"),
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--autoplay-policy=no-user-gesture-required",
    "--enable-unsafe-extension-debugging", "--window-size=1100,860"],
});
try {
  const sw = await browser.waitForTarget((t) => t.type() === "service_worker" && t.url().startsWith("chrome-extension://"));
  const id = new URL(sw.url()).host;
  const cdp = await browser.target().createCDPSession();

  async function openRcy() {
    const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{}] });
    const tab = targetInfos.find((t) => t.type === "tab" && t.url === pageUrl);
    await cdp.send("Extensions.triggerAction", { id, targetId: tab.targetId });
    const t = await browser.waitForTarget((t) => t.url().endsWith("/panel.html"), { timeout: 5000 });
    const p = await t.asPage();
    p.on("pageerror", (e) => check(false, `no error in the popup: ${e.message}`));
    await p.waitForSelector("#go");
    await sleep(300);
    return p;
  }
  const state = (p) => p.evaluate(() => ({ button: document.getElementById("go").textContent,
    msg: document.getElementById("msg").textContent, frames: take && take.frames, live: live.length,
    peak: live.reduce((m, b) => Math.max(m, b[0]), 0), size: [innerWidth, innerHeight] }));

  const page = await browser.newPage();
  await page.goto(pageUrl);
  await page.waitForFunction(() => document.title === "playing", { timeout: 5000 });

  let p = await openRcy();
  let s = await state(p);
  check(s.size[0] === 780 && s.size[1] === 560, `the popup opens at 780 x 560 (${s.size})`);
  await p.click("#go");
  await sleep(1500);
  s = await state(p);
  check(s.button.includes("Stop"), "Record starts recording");
  check(s.live > 0 && s.peak > 0.01, `the waveform draws live (${s.live} buckets, peak ${s.peak.toFixed(3)})`);

  await p.close(); // as when the person clicks on the page
  await sleep(1500);
  p = await openRcy();
  const before = s.live;
  await sleep(400);
  s = await state(p);
  check(s.button.includes("Stop") && s.live > before, "recording carries on while the popup is closed, and shows on reopening");

  await p.click("#go");
  await p.waitForFunction(() => take && !recording, { timeout: 8000 });
  s = await state(p);
  check(s.frames > 44100 * 2, `Stop keeps the take (${(s.frames / 44100).toFixed(2)} s)`);
  check(!fs.existsSync(downloads) || fs.readdirSync(downloads).length === 0, "nothing is downloaded before Download");

  await p.click("#split-transients");
  const folder = "scenario-kit";
  await p.evaluate((f) => { document.getElementById("folder").value = f; }, folder);
  await p.click("#download");
  await p.waitForFunction(() => document.getElementById("msg").className === "ok", { timeout: 8000 }).catch(() => {});
  s = await state(p);
  check(s.msg.startsWith("Downloaded"), `Download reports success (${s.msg})`);

  await p.close();
  p = await openRcy();
  await p.waitForFunction(() => take, { timeout: 5000 });
  check((await state(p)).frames === s.frames, "the take is still there after closing and reopening");

  // The kit on disk.
  const kit = path.join(downloads, "rcy", folder);
  for (let i = 0; i < 50 && !fs.existsSync(path.join(kit, `${folder}.rcy.json`)); i++) await sleep(100);
  const files = fs.existsSync(kit) ? fs.readdirSync(kit).sort() : [];
  check(["source.wav", "001.wav", `${folder}.sfz`, `${folder}.mid`, `${folder}.rcy.json`].every((f) => files.includes(f)),
    `the kit folder holds source, slices, sfz, mid and manifest (${files.join(" ")})`);
  const wav = fs.readFileSync(path.join(kit, "source.wav"));
  let peak = 0;
  for (let i = 44; i + 1 < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  check(peak / 32768 > 0.01, `source.wav has sound (peak ${(peak / 32768).toFixed(3)})`);
  const rebuilt = path.join(tmp, "rebuilt");
  execFileSync("node", [rcyExport, "--from-manifest", path.join(kit, `${folder}.rcy.json`), "--out", rebuilt]);
  const slices = files.filter((f) => /^\d{3}\.wav$/.test(f));
  check(slices.length > 0 && slices.every((f) => fs.readFileSync(path.join(kit, f)).equals(fs.readFileSync(path.join(rebuilt, f)))),
    `rcy-export rebuilds the same ${slices.length} slice files from the manifest`);
  check(fs.readFileSync(path.join(kit, `${folder}.mid`)).equals(fs.readFileSync(path.join(rebuilt, "rebuilt.mid"))),
    "rcy-export rebuilds the same MIDI file");
} finally {
  await browser.close();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `${failures} check(s) failed` : "all checks passed");
process.exit(failures ? 1 : 0);
