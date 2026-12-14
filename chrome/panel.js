// rcy's popup, opened from the toolbar over the page. While recording it draws the audio as it
// arrives; after Stop it holds the take, lets a person place L, R and cuts
// the way rcy's window does, and on Download writes a kit into
// Downloads/rcy/<folder>/. Nothing is downloaded before that.

const K = {
  SR: 44100,
  FIRST_KEY: 60, LAST_KEY: 127,
  BEATS_PER_MEASURE: 4,
  MIDI_DIVISION: 960, MIDI_VELOCITY: 100,
  PICK_PIXELS: 6, FLAG_PIXELS: 14, STRIP_H: 26,
  MIN_VIEW_FRAMES: 32, ZOOM_STEP: 0.5,
  TAIL_FADE_MS: 3,
  AUDITION_KEYS: "1234567890qwertyuiop",
  BUCKET_SECONDS: 0.01, LIVE_SECONDS: 8,
  BLOCK: 256,
  MIN_DISPLAY_PEAK: 0.02, // display only: quieter audio than this is not enlarged further
};
const COLORS = {
  bg: "#0f1216", plotBg: "#151a21", plotBgOut: "#0c0f13", strip: "#12161b",
  grid: "rgba(255,255,255,0.05)", zero: "rgba(170,200,220,0.28)",
  env: "#2f7f78", rms: "#6fd0c4", line: "#8fe8dc", clip: "#ff6b5e",
  cut: "#f3c04f", cutSel: "#ff6b5e", cutOut: "rgba(243,192,79,0.3)", loc: "#5aaeff",
  label: "#c8d2dc", labelDim: "#7d8995", play: "#ffffff", cursor: "rgba(255,255,255,0.55)",
};

const $ = (id) => document.getElementById(id);
const canvas = $("plot"), g = canvas.getContext("2d");
const send = (type, extra = {}) => chrome.runtime.sendMessage({ target: "background", type, ...extra });

// The tab the popup was opened on: the one it records.
let TAB_ID = null;
chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => { TAB_ID = t ? t.id : null; });
let armed = 0;
$("close").onclick = () => window.close();

// ---- state
let recording = null;          // { title, startedAt } while recording
let live = [];                 // [peak, rms] buckets while recording
let take = null;               // { title, recordedAt, frames, ch: [Float32Array, Float32Array], pcm: Uint8Array, blocks }
let L = 0, R = 0, cuts = [];   // frames; cuts sorted, anywhere in the take
let selected = -1;             // index into cuts
let cursor = null;
let vs = 0, ve = 1;            // view
let history = [], hpos = -1;
let candidates = null, transientLive = false;
let drag = null;               // { kind: "cut"|"L"|"R", i }
let audio = null, voice = null; // AudioContext, { src, t0, from, to, loop, loopA, loopB }

function message(text, cls = "") { const m = $("msg"); m.textContent = text; m.className = cls; }
function secs(f) { return f / K.SR; }
function fmtTime(s) { return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`; }

// ---- boundaries: what Download writes
function inner() { return cuts.filter((c) => c > L && c < R); }
function boundaries() { return [L, ...inner(), R]; }
function measures() { const m = Number($("measures").value); return Number.isInteger(m) && m >= 1 ? m : null; }
function bpmOf() { const m = measures(); return m && R > L ? (60 * m * K.BEATS_PER_MEASURE) / secs(R - L) : null; }

// ---- history (undo / redo), and the edit kept per take across panel closes
function snapshot() { return { L, R, cuts: cuts.slice() }; }
function commit() {
  history = history.slice(0, hpos + 1);
  history.push(snapshot()); hpos = history.length - 1;
  changed();
}
function restore(s) { L = s.L; R = s.R; cuts = s.cuts.slice(); selected = -1; changed(); }
function changed() {
  readout(); draw();
  if (take) chrome.storage.local.set({ edit: { recordedAt: take.recordedAt, L, R, cuts, measures: $("measures").value,
    resolution: $("resolution").value, sensitivity: $("sensitivity").value, folder: $("folder").value } });
}

function readout() {
  if (!take) { $("readout").textContent = ""; return; }
  const n = boundaries().length - 1, bpm = bpmOf();
  $("readout").textContent = `L–R ${secs(R - L).toFixed(3)} s · ${n} slice${n === 1 ? "" : "s"}` + (bpm ? ` · ${bpm.toFixed(2)} bpm` : "");
}

// ---- loading a take
async function loadTake() {
  const t = await rcyDb.get();
  if (t && take && take.recordedAt === t.recordedAt) return; // already shown; keep the edit in hand
  if (!t) { take = null; showMode(); draw(); return; }
  const wav = rcySdk.parseWav(new Uint8Array(await t.wav.arrayBuffer()));
  const n = wav.frames, d = new DataView(wav.data.buffer, wav.data.byteOffset, wav.data.byteLength);
  const ch = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { ch[0][i] = d.getInt16(i * 4, true) / 32768; ch[1][i] = d.getInt16(i * 4 + 2, true) / 32768; }
  take = { title: t.title, recordedAt: t.recordedAt, frames: n, ch, pcm: wav.data, blocks: blocksOf(ch, n), buffer: null };
  let peak = 0;
  for (const b of take.blocks) for (let i = 0; i < b.mx.length; i++) peak = Math.max(peak, b.mx[i], -b.mn[i]);
  take.gain = displayGain(peak);
  candidates = null; transientLive = false;
  const { edit } = await chrome.storage.local.get("edit");
  if (edit && edit.recordedAt === t.recordedAt) {
    L = edit.L; R = edit.R; cuts = edit.cuts;
    $("measures").value = edit.measures; $("resolution").value = edit.resolution;
    $("sensitivity").value = edit.sensitivity; $("sens-value").textContent = edit.sensitivity; $("folder").value = edit.folder;
  } else {
    L = 0; R = n; cuts = [];
    $("folder").value = defaultFolder(t);
  }
  vs = 0; ve = n; cursor = null; selected = -1;
  history = [snapshot()]; hpos = 0;
  showMode(); changed();
  message(`${fmtTime(secs(n))} recorded. Set L and R around the break, cut it, then Download.`);
}

function defaultFolder(t) {
  const d = new Date(t.recordedAt), p = (x) => String(x).padStart(2, "0");
  const title = (t.title || "tab").replace(/\s*-\s*YouTube$/, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).toLowerCase();
  return `${title || "tab"}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// Per-channel min, max and sum of squares over blocks of BLOCK frames, so a
// zoomed-out view draws without reading every frame.
function blocksOf(ch, n) {
  const nb = Math.ceil(n / K.BLOCK);
  return ch.map((c) => {
    const mn = new Float32Array(nb), mx = new Float32Array(nb), sq = new Float32Array(nb);
    for (let b = 0; b < nb; b++) {
      let lo = 0, hi = 0, s = 0;
      const e = Math.min(n, (b + 1) * K.BLOCK);
      for (let i = b * K.BLOCK; i < e; i++) { const v = c[i]; if (v < lo) lo = v; if (v > hi) hi = v; s += v * v; }
      mn[b] = lo; mx[b] = hi; sq[b] = s;
    }
    return { mn, mx, sq };
  });
}

function showMode() {
  const editing = !!take && !recording;
  $("edit").classList.toggle("off", !editing);
  $("go").textContent = recording ? "■ Stop" : "● Record";
  $("go").classList.toggle("rec", !!recording);
  $("task").textContent = recording ? "Recording this tab. Stop when the break has played."
    : take ? "Drag the L and R flags around what you want · double-click adds or removes a cut · Space plays, Shift-Space loops L–R · 1–0, q–p play slices · = − zoom, f fits · ⌘Z undo"
    : "Play the break on this page and press Record.";
  $("source").textContent = recording ? recording.title || "" : take ? take.title || "" : "";
  if (take && !recording) $("time").textContent = fmtTime(secs(take.frames));
}

// ---- geometry
function size() {
  const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { dpr, W: r.width, H: r.height };
}
function xOf(f) { return ((f - vs) / (ve - vs)) * canvas.getBoundingClientRect().width; }
function fOf(x) { return vs + (x / canvas.getBoundingClientRect().width) * (ve - vs); }
function clampView() {
  const n = take.frames, span = Math.max(K.MIN_VIEW_FRAMES, Math.min(n, ve - vs));
  vs = Math.max(0, Math.min(n - span, vs)); ve = vs + span;
}

// ---- drawing
function draw() {
  const { dpr, W, H } = size();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = COLORS.bg; g.fillRect(0, 0, W, H);
  if (recording) return drawLive(W, H);
  if (!take) {
    g.fillStyle = COLORS.plotBg; g.fillRect(0, K.STRIP_H, W, H - K.STRIP_H);
    g.fillStyle = COLORS.labelDim; g.font = "17px -apple-system, system-ui, sans-serif"; g.textAlign = "center";
    g.fillText("Nothing recorded yet.", W / 2, H / 2);
    return;
  }
  const top = K.STRIP_H, ph = (H - top) / 2;
  for (let c = 0; c < 2; c++) drawChannel(c, top + c * ph, ph, W);
  // cuts
  const b = boundaries();
  for (let i = 0; i < cuts.length; i++) {
    const x = xOf(cuts[i]);
    if (x < -2 || x > W + 2) continue;
    const inside = cuts[i] > L && cuts[i] < R;
    g.fillStyle = i === selected ? COLORS.cutSel : inside ? COLORS.cut : COLORS.cutOut;
    g.fillRect(Math.round(x) - 1, top, 2, H - top);
  }
  // locators and the strip
  g.fillStyle = COLORS.strip; g.fillRect(0, 0, W, top);
  g.font = "13px -apple-system, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  for (let k = 0; k + 1 < b.length; k++) {
    const xa = xOf(b[k]), xb = xOf(b[k + 1]);
    if (xb < 0 || xa > W || xb - xa < 16) continue;
    g.fillStyle = COLORS.label;
    g.fillText(String(k + 1), Math.max(xa + 18, Math.min(xb - 18, (xa + xb) / 2)), top / 2);
  }
  for (const [f, name] of [[L, "L"], [R, "R"]]) {
    const x = Math.round(xOf(f));
    if (x < -K.FLAG_PIXELS || x > W + K.FLAG_PIXELS) continue;
    g.fillStyle = COLORS.loc; g.fillRect(x - 1, 0, 2, H);
    const fx = name === "L" ? x : x - K.FLAG_PIXELS;
    g.fillRect(fx, 2, K.FLAG_PIXELS, top - 4);
    g.fillStyle = COLORS.bg; g.font = "bold 13px -apple-system, system-ui, sans-serif";
    g.fillText(name, fx + K.FLAG_PIXELS / 2, top / 2);
  }
  if (cursor !== null) { g.fillStyle = COLORS.cursor; g.fillRect(Math.round(xOf(cursor)), top, 1, H - top); }
  const at = playFrame();
  if (at !== null) { g.fillStyle = COLORS.play; g.fillRect(Math.round(xOf(at)) - 1, 0, 2, H); }
}

function displayGain(peak) { return 1 / Math.max(K.MIN_DISPLAY_PEAK, peak); }
function drawChannel(c, y, h, W) {
  const mid = y + h / 2, half = (h / 2 - 4) * take.gain, data = take.ch[c], blk = take.blocks[c];
  g.fillStyle = COLORS.plotBg; g.fillRect(0, y, W, h);
  // outside L..R is darker: it is not written
  const xl = xOf(L), xr = xOf(R);
  g.fillStyle = COLORS.plotBgOut;
  if (xl > 0) g.fillRect(0, y, Math.min(W, xl), h);
  if (xr < W) g.fillRect(Math.max(0, xr), y, W - Math.max(0, xr), h);
  g.fillStyle = COLORS.zero; g.fillRect(0, Math.round(mid), W, 1);
  const spp = (ve - vs) / W;
  if (spp < 1.5) {
    g.strokeStyle = COLORS.line; g.lineWidth = 1.5; g.beginPath();
    for (let f = Math.floor(vs); f <= Math.ceil(ve) && f < take.frames; f++) {
      const x = xOf(f), yy = mid - data[f] * half;
      f === Math.floor(vs) ? g.moveTo(x, yy) : g.lineTo(x, yy);
    }
    g.stroke();
    return;
  }
  for (let x = 0; x < W; x++) {
    const a = Math.max(0, Math.floor(vs + x * spp)), e = Math.min(take.frames, Math.floor(vs + (x + 1) * spp));
    if (e <= a) continue;
    let lo = 0, hi = 0, s = 0, n = 0;
    if (e - a >= 4 * K.BLOCK) {
      for (let bI = Math.floor(a / K.BLOCK); bI < Math.ceil(e / K.BLOCK); bI++) {
        if (blk.mn[bI] < lo) lo = blk.mn[bI]; if (blk.mx[bI] > hi) hi = blk.mx[bI]; s += blk.sq[bI];
      }
      n = (Math.ceil(e / K.BLOCK) - Math.floor(a / K.BLOCK)) * K.BLOCK;
    } else {
      for (let i = a; i < e; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; s += v * v; }
      n = e - a;
    }
    const rms = Math.sqrt(s / n);
    g.fillStyle = hi >= 0.999 || lo <= -0.999 ? COLORS.clip : COLORS.env;
    g.fillRect(x, mid - hi * half, 1, Math.max(1, (hi - lo) * half));
    g.fillStyle = COLORS.rms;
    g.fillRect(x, mid - rms * half, 1, rms * half * 2);
  }
}

function drawLive(W, H) {
  let loud = 0;
  for (const b of live) if (b[0] > loud) loud = b[0];
  const top = K.STRIP_H, mid = top + (H - top) / 2, half = ((H - top) / 2 - 6) * displayGain(loud);
  g.fillStyle = COLORS.strip; g.fillRect(0, 0, W, top);
  g.fillStyle = COLORS.plotBg; g.fillRect(0, top, W, H - top);
  const perPx = K.LIVE_SECONDS / K.BUCKET_SECONDS / W;
  const shown = Math.min(live.length, Math.floor(W * perPx)), first = live.length - shown, x0 = W - shown / perPx;
  const total = live.length * K.BUCKET_SECONDS;
  g.fillStyle = COLORS.grid;
  g.font = "13px -apple-system, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  for (let s = Math.max(0, Math.ceil(total - K.LIVE_SECONDS)); s <= total; s++) {
    const x = W - ((total - s) / K.LIVE_SECONDS) * W;
    g.fillStyle = COLORS.grid; g.fillRect(Math.round(x), top, 1, H - top);
    g.fillStyle = COLORS.labelDim; if (x > 12 && x < W - 12) g.fillText(`${s}s`, x, top / 2);
  }
  g.fillStyle = COLORS.zero; g.fillRect(0, Math.round(mid), W, 1);
  for (let x = Math.max(0, Math.floor(x0)); x < W; x++) {
    const a = Math.max(0, first + Math.floor((x - x0) * perPx)), e = Math.max(a + 1, first + Math.floor((x + 1 - x0) * perPx));
    let peak = 0, rms = 0;
    for (let i = a; i < e && i < live.length; i++) { if (live[i][0] > peak) peak = live[i][0]; if (live[i][1] > rms) rms = live[i][1]; }
    if (!peak) continue;
    g.fillStyle = peak >= 0.999 ? COLORS.clip : COLORS.env; g.fillRect(x, mid - peak * half, 1, peak * half * 2);
    g.fillStyle = COLORS.rms; g.fillRect(x, mid - rms * half, 1, rms * half * 2);
  }
  g.fillStyle = COLORS.clip; g.fillRect(W - 3, 0, 3, H);
}

// ---- recording
$("go").onclick = async () => {
  if (recording) {
    message("Saving the take…");
    const r = await send("stop");
    if (!r.ok) message(r.error, "error");
    return;
  }
  // A second press within 4 s confirms replacing the take (no dialogs in a page frame).
  if (take && !(armed && Date.now() - armed < 4000)) {
    armed = Date.now();
    $("go").textContent = "● Replace take?";
    setTimeout(() => { if (!recording) showMode(); }, 4000);
    return;
  }
  armed = 0;
  stopAudio();
  live = [];
  if (TAB_ID === null) { message("No page to record.", "error"); return; }
  const r = await send("start", { tabId: TAB_ID });
  if (!r.ok) message(r.error, "error"); else message("");
  poll();
};

async function poll() {
  const r = await send("status", { since: live.length });
  const was = recording;
  recording = r && r.ok ? r.rec : null;
  if (recording && r.wave) {
    if (r.wave.total < live.length) live = [];
    live.push(...r.wave.buckets);
    $("time").textContent = fmtTime(r.wave.frames / r.wave.sampleRate);
  }
  if (!!was !== !!recording) showMode();
  if (recording) draw();
}
setInterval(poll, 50);

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== "panel") return;
  if (msg.type === "recorded") { recording = null; showMode(); loadTake(); }
  if (msg.type === "error") message(msg.error, "error");
});

// ---- playback
function ensureBuffer() {
  if (!audio) audio = new AudioContext({ sampleRate: K.SR });
  if (!take.buffer) {
    take.buffer = audio.createBuffer(2, take.frames, K.SR);
    take.buffer.copyToChannel(take.ch[0], 0); take.buffer.copyToChannel(take.ch[1], 1);
  }
  return take.buffer;
}
function stopAudio() { if (voice) { try { voice.src.stop(); } catch (_) {} voice = null; } }
function play(from, to, loop) {
  stopAudio();
  const buf = ensureBuffer();
  const src = audio.createBufferSource(); src.buffer = buf;
  const gain = audio.createGain(); src.connect(gain).connect(audio.destination);
  const t = audio.currentTime + 0.01;
  if (loop) { src.loop = true; src.loopStart = secs(L); src.loopEnd = secs(R); src.start(t, secs(from)); }
  else {
    const dur = secs(to - from), fade = K.TAIL_FADE_MS / 1000;
    src.start(t, secs(from), dur);
    if (dur > fade) { gain.gain.setValueAtTime(1, t + dur - fade); gain.gain.linearRampToValueAtTime(0, t + dur); }
  }
  voice = { src, t0: t, from, to, loop };
  src.onended = () => { if (voice && voice.src === src) { voice = null; draw(); } };
  animate();
}
function playFrame() {
  if (!voice || !audio) return null;
  const el = Math.max(0, audio.currentTime - voice.t0) * K.SR;
  if (!voice.loop) return Math.min(voice.to, voice.from + el);
  const first = R - voice.from;
  return el < first ? voice.from + el : L + ((el - first) % (R - L));
}
function animate() { if (!voice) return; draw(); requestAnimationFrame(animate); }
function playSlice(k) {
  const b = boundaries();
  if (k < 0 || k + 1 >= b.length) return;
  play(b[k], b[k + 1], false);
}

// ---- pointer
function hit(x, y) {
  if (y < K.STRIP_H) {
    const xl = xOf(L), xr = xOf(R);
    const onL = x >= xl - 2 && x <= xl + K.FLAG_PIXELS, onR = x >= xr - K.FLAG_PIXELS && x <= xr + 2;
    if (onL && onR) return { kind: Math.abs(x - xl) < Math.abs(x - xr) ? "L" : "R" };
    if (onL) return { kind: "L" };
    if (onR) return { kind: "R" };
    return { kind: "strip" };
  }
  let best = -1, bd = K.PICK_PIXELS + 1;
  cuts.forEach((c, i) => { const d = Math.abs(xOf(c) - x); if (d < bd) { bd = d; best = i; } });
  return best >= 0 ? { kind: "cut", i: best } : { kind: "plot" };
}
function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function frameAt(x) { return Math.max(0, Math.min(take.frames, Math.round(fOf(x)))); }

canvas.addEventListener("mousedown", (e) => {
  if (!take || recording) return;
  const { x, y } = pos(e), h = hit(x, y);
  if (e.altKey && y >= K.STRIP_H) { toggleCut(h, x); return; }
  if (h.kind === "L" || h.kind === "R") { drag = { kind: h.kind, moved: false }; return; }
  if (h.kind === "cut") { selected = h.i; drag = { kind: "cut", i: h.i, moved: false }; draw(); return; }
  if (h.kind === "strip") {
    const f = fOf(x), b = boundaries();
    for (let k = 0; k + 1 < b.length; k++) if (f >= b[k] && f < b[k + 1]) { playSlice(k); return; }
    return;
  }
  selected = -1;
  if (voice) stopAudio();
  cursor = frameAt(x);
  if (e.shiftKey) { const b = boundaries(); const end = b.find((v) => v > cursor) ?? take.frames; play(cursor, end, false); }
  draw();
});
window.addEventListener("mousemove", (e) => {
  if (!drag) return;
  const f = frameAt(pos(e).x);
  drag.moved = true;
  if (drag.kind === "L") L = Math.min(f, R - 1);
  else if (drag.kind === "R") R = Math.max(f, L + 1);
  else { cuts[drag.i] = Math.max(1, Math.min(take.frames - 1, f)); }
  readout(); draw();
});
window.addEventListener("mouseup", () => {
  if (!drag) return;
  if (drag.moved) {
    if (drag.kind === "cut") {
      const v = cuts[drag.i];
      cuts.sort((a, b) => a - b);
      cuts = cuts.filter((c, i) => i === 0 || c !== cuts[i - 1]);
      selected = cuts.indexOf(v);
    }
    transientLive = false;
    commit();
  }
  drag = null;
});
canvas.addEventListener("dblclick", (e) => {
  if (!take || recording) return;
  const { x, y } = pos(e);
  if (y < K.STRIP_H) return;
  stopAudio();
  toggleCut(hit(x, y), x);
});
function toggleCut(h, x) {
  if (h.kind === "cut") { cuts.splice(h.i, 1); selected = -1; }
  else {
    const f = frameAt(x);
    if (f <= 0 || f >= take.frames || cuts.includes(f)) return;
    cuts.push(f); cuts.sort((a, b) => a - b); selected = cuts.indexOf(f);
  }
  transientLive = false;
  commit();
}
canvas.addEventListener("wheel", (e) => {
  if (!take || recording) return;
  e.preventDefault();
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    const d = (e.deltaX / canvas.getBoundingClientRect().width) * (ve - vs);
    vs += d; ve += d;
  } else {
    const at = fOf(pos(e).x), k = Math.exp(e.deltaY * 0.004);
    vs = at - (at - vs) * k; ve = at + (ve - at) * k;
  }
  clampView(); draw();
}, { passive: false });

// ---- keys
document.addEventListener("keydown", (e) => {
  if (!take || recording) return;
  if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
  const k = e.key;
  if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) { if (hpos < history.length - 1) restore(history[++hpos]); }
    else if (hpos > 0) restore(history[--hpos]);
    return;
  }
  if (e.metaKey || e.ctrlKey) return;
  if (k === " ") {
    e.preventDefault();
    if (e.shiftKey) { play(L, R, true); return; }
    if (voice) { stopAudio(); draw(); return; }
    const from = cursor ?? L;
    if (from >= L && from < R) play(from, R, true); else play(from, take.frames, false);
    return;
  }
  const ai = K.AUDITION_KEYS.indexOf(k.toLowerCase());
  if (ai >= 0 && !e.altKey) { playSlice(ai); return; }
  if ((k === "Delete" || k === "Backspace") && selected >= 0) { cuts.splice(selected, 1); selected = -1; transientLive = false; commit(); return; }
  if ((k === "ArrowLeft" || k === "ArrowRight") && selected >= 0) {
    e.preventDefault();
    const step = (e.shiftKey ? Math.max(1, Math.round((ve - vs) / canvas.getBoundingClientRect().width)) : 1) * (k === "ArrowLeft" ? -1 : 1);
    const v = Math.max(1, Math.min(take.frames - 1, cuts[selected] + step));
    if (!cuts.includes(v)) { cuts[selected] = v; cuts.sort((a, b) => a - b); selected = cuts.indexOf(v); commit(); }
    return;
  }
  if (k === "=" || k === "+" || k === "-") {
    const at = (vs + ve) / 2, span = k === "-" ? (ve - vs) / K.ZOOM_STEP : Math.max((ve - vs) * K.ZOOM_STEP, K.MIN_VIEW_FRAMES);
    vs = at - span / 2; ve = at + span / 2; clampView(); draw(); return;
  }
  if (k === "f") {
    if (Math.round(vs) === L && Math.round(ve) === R) { vs = 0; ve = take.frames; } else { vs = L; ve = R; }
    clampView(); draw();
  }
});

// ---- splits (as rcy's window: W11 by measures, W12 by transients), between L and R
$("split-measures").onclick = () => {
  const m = measures(), r = Number($("resolution").value);
  if (!m) { message("Measures must be a whole number from 1.", "error"); return; }
  const n = m * r;
  if (n > K.LAST_KEY - K.FIRST_KEY + 1) { message(`${m} × ${r} = ${n} slices would need keys above ${K.LAST_KEY}.`, "error"); return; }
  if (n > R - L) { message(`${n} slices don't fit between L and R.`, "error"); return; }
  const grid = [];
  for (let i = 1; i < n; i++) grid.push(L + Number((BigInt(i) * BigInt(R - L)) / BigInt(n)));
  cuts = cuts.filter((c) => c < L || c > R).concat(grid).sort((a, b) => a - b);
  selected = -1; transientLive = false;
  commit();
  message(`Split by Measures: ${n} slices between L and R (${m} × ${r}, ${bpmOf().toFixed(2)} bpm)`);
};
function transientCuts(sens) {
  if (!candidates) candidates = rcyOnsets.detectOnsets(take.ch, K.SR, take.frames);
  const theta = rcyOnsets.thresholdFor(sens);
  let c = candidates.filter((x) => x.odf >= theta && x.frame > L && x.frame + 1 < R);
  const max = K.LAST_KEY - K.FIRST_KEY;
  if (c.length > max) c = c.slice().sort((a, b) => b.loud - a.loud || a.frame - b.frame).slice(0, max).sort((a, b) => a.frame - b.frame);
  return c.map((x) => x.frame);
}
function splitTransients(replaceStep) {
  const sens = Number($("sensitivity").value);
  const found = transientCuts(sens);
  cuts = cuts.filter((c) => c < L || c > R).concat(found).sort((a, b) => a - b);
  selected = -1;
  if (replaceStep) { history[hpos] = snapshot(); changed(); } else commit();
  transientLive = true;
  message(`Split by Transients: ${found.length} cut${found.length === 1 ? "" : "s"} at sensitivity ${sens}`);
}
$("split-transients").onclick = () => splitTransients(false);
$("sensitivity").oninput = () => {
  $("sens-value").textContent = $("sensitivity").value;
  if (transientLive) splitTransients(true);
};
for (const id of ["measures", "resolution", "folder"]) $(id).addEventListener("change", changed);
$("measures").addEventListener("input", readout);

// ---- download: Downloads/rcy/<folder>/, the kit rcy-export would write for these cuts
function folderName() {
  const v = $("folder").value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(v) && !v.includes("..") ? v : null;
}
async function exists(name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = await chrome.downloads.search({ filenameRegex: `[/\\\\]rcy[/\\\\]${esc}[/\\\\]`, exists: true });
  return found.length > 0;
}
$("download").onclick = async () => {
  const name = folderName();
  if (!name) { message("Name the folder with letters, digits, spaces, - _ or .", "error"); return; }
  const m = measures(), bpm = bpmOf();
  if (!m) { message("Measures must be a whole number from 1.", "error"); return; }
  if (!rcySdk.tempoWritable(bpm)) { message(`${bpm.toFixed(2)} bpm can't be written to MIDI.`, "error"); return; }
  const b = boundaries(), n = b.length - 1;
  if (K.FIRST_KEY + n - 1 > K.LAST_KEY) { message(`${n} slices need keys above ${K.LAST_KEY}.`, "error"); return; }
  if (await exists(name)) { message(`Downloads/rcy/${name} already exists; choose another folder name.`, "error"); return; }

  const rel = b.map((v) => v - L);
  const slices = rel.slice(1).map((_, k) => ({ key: K.FIRST_KEY + k, file: `${String(k + 1).padStart(3, "0")}.wav`, role: "" }));
  const kit = { source: "source.wav", sampleRate: K.SR, channels: 2, bpm, measures: m, boundaries: rel, slices };
  const wavOf = (a, e) => rcySdk.encodeWav({ channels: 2, sampleRate: K.SR, bitsPerSample: 16, data: take.pcm.slice(a * 4, e * 4) });
  const notes = slices.map((s, k) => ({
    key: s.key, velocity: K.MIDI_VELOCITY,
    onTick: rcySdk.tickAtFrame(rel[k], bpm, K.MIDI_DIVISION, K.SR),
    offTick: rcySdk.tickAtFrame(rel[k + 1], bpm, K.MIDI_DIVISION, K.SR),
  }));
  const files = [
    ["source.wav", wavOf(L, R), "audio/wav"],
    ...slices.map((s, k) => [s.file, wavOf(b[k], b[k + 1]), "audio/wav"]),
    [`${name}.sfz`, new TextEncoder().encode(rcySdk.sfzText(kit, "files", R - L)), "application/octet-stream"],
    [`${name}.mid`, rcySdk.encodeMidi({ division: K.MIDI_DIVISION, bpm, notes }), "application/octet-stream"],
    [`${name}.rcy.json`, new TextEncoder().encode(rcySdk.manifestText(kit)), "application/octet-stream"],
  ];
  const urls = [];
  try {
    for (const [file, bytes, type] of files) {
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      urls.push(url);
      await chrome.downloads.download({ url, filename: `rcy/${name}/${file}`, conflictAction: "overwrite", saveAs: false });
    }
    message(`Downloaded ${n} slice${n === 1 ? "" : "s"} to Downloads/rcy/${name}/`, "ok");
  } catch (e) {
    message(String(e.message || e), "error");
  } finally {
    setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000);
  }
};

new ResizeObserver(() => draw()).observe($("wrap"));
poll().then(() => { if (!recording) loadTake(); });
