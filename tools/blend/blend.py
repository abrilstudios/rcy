# /// script
# requires-python = ">=3.11"
# dependencies = ["mido", "python-rtmidi", "numpy", "soundfile"]
# ///
"""blend: play a layered break live in the Atlantis sampler and mix it from a browser page.

    uv run tools/blend/blend.py SESSION.json [--port 8950] [--check] [--restart] [--no-open]

The session file names the layers (rcy kits or one-bar loops), their own tempos and the pattern each plays.
blend writes one Atlantis program from it, starts Atlantis with that program, loops the pattern over CoreMIDI and
turns the page's controls into Akai S1000 SysEx (level, tune, envelope, filter per keygroup). README.md beside
this file states the session format.

  --check     build the program and print what would play; start nothing
  --restart   quit a running Atlantis first (its current program is lost unless saved)
  --no-open   do not open the page in the browser
Playback stops by itself after 128 loops, or 3 seconds after the page stops asking."""
import argparse, atexit, json, math, os, subprocess, sys, threading, time, webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import numpy as np, soundfile as sf

HERE = Path(__file__).parent
APP = Path.home() / "Development/atlantis/Plugin/build/VirtualS950_artefacts/Release/Standalone/Atlantis.app/Contents/MacOS/Atlantis"
SETTINGS = Path.home() / "Library/Application Support/Atlantis.settings"
DB_PER_UNIT, LOUD, MUTE_KEY, PACE, MAX_LOOPS, SR, COLS = 0.401, 51, 0, 0.0015, 128, 44100, 700
COLORS = ["#2ee6b8", "#ff9f43", "#e56bff", "#5b8cff", "#ffd84a", "#ff5d73", "#9be15d", "#c0c8d4"]

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("session"); ap.add_argument("--port", type=int, default=8950)
ap.add_argument("--check", action="store_true"); ap.add_argument("--restart", action="store_true"); ap.add_argument("--no-open", action="store_true")
args = ap.parse_args()
SESSION = Path(args.session).resolve(); ROOT = SESSION.parent
def fail(msg): print("error:", msg, file=sys.stderr); sys.exit(2)
try: ses = json.loads(SESSION.read_text())
except Exception as e: fail(f"{SESSION} could not be read ({e})")
if ses.get("blend") != 1: fail('the session must have "blend": 1')
NAME, BPM0 = ses.get("name", SESSION.stem), float(ses.get("bpm", 160))
if not 1 <= len(ses.get("layers", [])) <= 8: fail("a session has 1 to 8 layers")

# ---- layers: every slice becomes a keygroup; a loop is one keygroup retriggered every loop_beats
def load(p):
    x, sr = sf.read(str(p), dtype="float32")
    if sr != SR: fail(f"{p} is {sr} Hz; blend wants {SR}")
    return x.mean(1) if x.ndim > 1 else x
def transient(x, lead):       # the frame 1 ms before the hit: the first frame at a quarter of the hit's peak, looked for around the lead-in;
    lo, hi = max(0, lead - 300), min(len(x), lead + 900)        # a loud tail in the lead-in (the hit before) raises the mark above itself
    seg = np.abs(x[lo:hi])
    if not len(seg) or seg.max() <= 0: return min(lead, len(x))
    thr = min(0.9 * seg.max(), max(0.25 * seg.max(), 1.5 * float(np.abs(x[:lo]).max()) if lo else 0.0))
    return max(0, lo + int(np.argmax(seg >= thr)) - 44)
LAYERS, KG = [], []
for li, L in enumerate(ses["layers"]):
    name = L.get("name") or fail("every layer needs a name")
    lay = {"name": name, "color": L.get("color", COLORS[li % len(COLORS)]), "level_db": float(L.get("level_db", 0)), "tight": bool(L.get("tight", False)),
           "dial": bool(L.get("dial", False)), "slices": {}, "notes": []}
    if "loop" in L:
        p = (ROOT / L["loop"]).resolve(); x = load(p); beats = float(L.get("loop_beats", 4))
        lay.update(kind="loop", source_bpm=beats * 60 / (len(x) / SR), loop_beats=beats)
        lay["slices"][1] = {"file": str(p), "key": int(L.get("key", 96 + li)), "play_from": 0, "x": x}
    elif "hit" in L:              # one file played where "at" says (in beats), at a fixed tuning that the tempo does not move
        p = (ROOT / L["hit"]).resolve(); x = load(p); st = float(L.get("tune_st", 0))
        lay.update(kind="hit", fixed_st=st, source_bpm=BPM0 / 2 ** (st / 12))
        lay["slices"][1] = {"file": str(p), "key": int(L.get("key", 96 + li)), "play_from": 0, "x": x}
        lay["notes"] = [(float(t), 1, int(L.get("velocity", 127))) for t in L.get("at", [0])]
    else:
        d = (ROOT / L.get("kit", "")).resolve(); files = sorted(d.glob("[0-9][0-9][0-9].wav"))
        if not files: fail(f"layer {name}: no NNN.wav slices in {d}")
        if "source_bpm" not in L: fail(f"layer {name}: source_bpm (the break's own tempo) is required")
        man = next(iter(sorted(d.glob("*.rcy.json"))), None); man = json.loads(man.read_text()) if man else {}
        buf = int(L["lead_in"]) if "lead_in" in L else round(man.get("buffer_ms", 0) * SR / 1000)
        starts = {int(Path(sl["file"]).stem): sl["start"] for sl in man.get("slices", [])}      # a slice at the source's start has no lead-in
        al = L.get("align", []); first = int(L.get("first_key", 36 + 12 * li))
        lay.update(kind="kit", source_bpm=float(L["source_bpm"]))
        for f in files:
            n = int(f.stem); x = load(f); lead = min(buf, starts.get(n, buf))
            lay["slices"][n] = {"file": str(f), "key": first + n - 1, "play_from": (transient(x, lead) if lead else 0) if (al == "all" or n in al) else min(lead, len(x)), "x": x}
    for n, s in sorted(lay["slices"].items()):
        KG.append({"i": len(KG), "layer": name, "key": s["key"]})
        s["kg"] = {"sample": s["file"], "low_key": s["key"], "high_key": s["key"], "root_pitch": s["key"], "one_shot": True, "constant_pitch": True,
                   "choke_group": li + 1, "play_from": int(s["play_from"]), "vel_to_loudness": int(L.get("vel_to_loudness", 20))}
    LAYERS.append(lay)
if len({k["key"] for k in KG}) != len(KG): fail("two slices share a key; set first_key (kits) or key (loops) so layers do not overlap")
BY = {l["name"]: l for l in LAYERS}
CORNERS = [l["name"] for l in LAYERS if not l["dial"]][:3] if len([l for l in LAYERS if not l["dial"]]) >= 3 else []
DIALS = [l["name"] for l in LAYERS if l["name"] not in CORNERS]

# ---- the pattern: bars of {step: [slice, velocity]} per layer, an arrangement of bar names per layer
bars_def, arr = ses.get("bars", {}), {k: v.split() for k, v in ses.get("arrangement", {}).items()}
nbars = max([len(v) for v in arr.values()] + [1])
for name, seq in arr.items():
    if name not in BY or BY[name]["kind"] != "kit": fail(f"arrangement names {name}, which is not a kit layer")
    if len(seq) != nbars: fail(f"arrangement of {name} has {len(seq)} bars; the longest has {nbars}")
    for b, bar in enumerate(seq):
        if bar == "-": continue
        if bar not in bars_def.get(name, {}): fail(f"layer {name} has no bar named {bar}")
        for step, hit in bars_def[name][bar].items():
            sl, vel = (hit + [127])[:2] if isinstance(hit, list) else (hit, 127)
            if sl not in BY[name]["slices"]: fail(f"layer {name} bar {bar}: no slice {sl}")
            BY[name]["notes"].append((b * 4 + float(step) / 4, sl, int(vel)))
LOOP_BEATS = nbars * 4.0
for l in LAYERS:
    if l["kind"] == "loop":
        t = 0.0
        while t < LOOP_BEATS - 1e-9: l["notes"].append((t, 1, 127)); t += l["loop_beats"]
    l["notes"].sort()
EVENTS = sorted((t, BY[l["name"]]["slices"][sl]["key"], vel) for l in LAYERS for t, sl, vel in l["notes"])
if not EVENTS: fail("the session plays no notes")

PROGRAM = ROOT / f"{NAME}.program.json"
PROGRAM.write_text(json.dumps({"name": NAME[:12].upper(), "model": "s1000", "sample_rate": SR, "gain": float(ses.get("gain", 0.5)),
                               "keygroups": [s["kg"] for l in LAYERS for _, s in sorted(l["slices"].items())]}, indent=1))

def peaks(l):                 # the layer's loop as the sampler plays it at the session tempo: each slice until its layer's next note
    n = int(LOOP_BEATS * 60 / BPM0 * SR); out = np.zeros(n + SR); r = BPM0 / l["source_bpm"]; ns = l["notes"]
    for k, (t, sl, vel) in enumerate(ns):
        s = l["slices"][sl]; x = s["x"][s["play_from"]:]; y = np.interp(np.arange(0, max(1, len(x) - 1), r), np.arange(len(x)), x) * (vel / 127)
        a = int(t * 60 / BPM0 * SR); b = int(ns[k + 1][0] * 60 / BPM0 * SR) if k + 1 < len(ns) else n
        m = max(0, min(len(y), b - a)); out[a:a + m] += y[:m]
    out = out[:n]; rms = float(np.sqrt(np.mean(out ** 2))) or 1.0
    return [round(float(np.abs(out[int(i * n / COLS):int((i + 1) * n / COLS) or 1]).max()) / rms * 0.1, 4) for i in range(COLS)]

print(f"{NAME}: {len(LAYERS)} layers, {len(KG)} keygroups, {nbars} bars at {BPM0:g} bpm, {len(EVENTS)} notes a loop -> {PROGRAM}")
for l in LAYERS:
    print(f"  {l['name']:14s} {l['kind']:4s} own tempo {l['source_bpm']:7.2f}  tune at {BPM0:g}: {12 * math.log2(BPM0 / l['source_bpm']):+6.2f} st  keys {min(s['key'] for s in l['slices'].values())}-{max(s['key'] for s in l['slices'].values())}  "
          f"{len(l['notes'])} notes  {'corner' if l['name'] in CORNERS else 'dial'}")
if args.check: sys.exit(0)

# ---- state and what it asks of the sampler
W0 = {k: 1 / 3 for k in CORNERS}
state = {"playing": False, "bpm": round(BPM0), "pitch": True, "w": dict(W0), "level": {k: 0.0 for k in DIALS},
         "tight": {l["name"]: l["tight"] for l in LAYERS}, "tight_ms": 28, "filter": 99}
lock = threading.Lock(); last_poll = time.time(); transport = {"bar0": 0.0, "loops": 0}
def tune_bytes(st): w = math.floor(st); return [round((st - w) * 256) % 256, w & 0xFF]
def decay_value(ms):          # sampler decay value for a fall of 20 dB in `ms` (measured: 30 -> 28 ms, 40 -> 64, 50 -> 132, 60 -> 299)
    pts = [(28, 30), (64, 40), (132, 50), (299, 60)]; x = math.log(max(5, ms))
    for (m0, v0), (m1, v1) in zip(pts, pts[1:]):
        if ms <= m1 or (m1, v1) == pts[-1]:
            return int(round(min(99, max(1, v0 + (x - math.log(m0)) * (v1 - v0) / (math.log(m1) - math.log(m0))))))
def offset_db(s, name): return 20 * math.log10(max(1e-6, s["w"][name]) / W0[name]) if name in CORNERS else float(s["level"][name])
def wanted(s):                # every keygroup field the state asks for: {(keygroup, offset): bytes}
    out = {}
    for k in KG:
        l = BY[k["layer"]]; i = k["i"]; off = offset_db(s, l["name"]); db = l["level_db"] + off
        st = l["fixed_st"] if "fixed_st" in l else 12 * math.log2(s["bpm"] / l["source_bpm"]) if s["pitch"] else 0.0
        out[(i, 3)] = (MUTE_KEY, MUTE_KEY) if off < -19.5 else (k["key"], k["key"])     # a silent layer leaves its key
        out[(i, LOUD)] = (max(-50, min(50, round(db / DB_PER_UNIT))) & 0xFF,)
        out[(i, 5)] = tuple(tune_bytes(max(-50, min(50, st))))
        out[(i, 13)] = (decay_value(s["tight_ms"]), 0) if s["tight"][l["name"]] else (0, 99)   # decay, sustain
        out[(i, 7)] = (int(s["filter"]),)
    return out

# ---- Atlantis
import mido
def nib(bs): return [x for b in bs for x in (b & 0x0F, (b >> 4) & 0x0F)]
def kdata(kg, offset, values): return mido.Message("sysex", data=[0x47, 0, 0x09, 0x48, 0, 0, kg, offset & 0x7F, offset >> 7] + nib([v & 0xFF for v in values]))
def read_kg(out, inp, kg, wait=0.5):
    for _ in inp.iter_pending(): pass
    out.send(mido.Message("sysex", data=[0x47, 0, 0x08, 0x48, 0, 0, kg])); t = time.time()
    while time.time() - t < wait:
        for m in inp.iter_pending():
            if m.type == "sysex" and m.data[2] == 0x09:
                d = m.data; b = [d[9 + 2 * i] | (d[10 + 2 * i] << 4) for i in range((len(d) - 9) // 2)]; return {"low": b[3], "high": b[4]}
        time.sleep(0.01)
    return None
def port_names(): return [n for n in mido.get_output_names() if n and "Atlantis MIDI In" in n], [n for n in mido.get_input_names() if n and "Atlantis MIDI Out" in n]   # a port that is going away lists as None
def ours(out, inp):
    a, b = read_kg(out, inp, 0), read_kg(out, inp, len(KG) - 1)
    return bool(a and b and a["low"] in (MUTE_KEY, KG[0]["key"]) and b["low"] in (MUTE_KEY, KG[-1]["key"]))   # a read past the last keygroup answers with the last one, so the count is not checked
app = None
if all(port_names()):
    o, i_ = port_names(); out, inp = mido.open_output(o[0]), mido.open_input(i_[0]); time.sleep(0.3)
    if not ours(out, inp):
        out.close(); inp.close()
        if not args.restart: fail("Atlantis is running with another program. Quit it, or pass --restart to have blend quit it (its program is lost unless saved).")
        subprocess.run(["pkill", "-x", "Atlantis"])
        for _ in range(50):
            if not any(port_names()): break
            time.sleep(0.2)
        out = inp = None
else: out = inp = None
if out is None:
    if not APP.exists(): fail(f"the Atlantis Standalone is not built at {APP}")
    if SETTINGS.exists() and "filterState" in SETTINGS.read_text(errors="ignore"):   # a remembered program would win over ours
        bak = SETTINGS.with_suffix(".settings.before-blend")
        if not bak.exists(): bak.write_bytes(SETTINGS.read_bytes())
        SETTINGS.write_text("".join(ln for ln in SETTINGS.read_text(errors="ignore").splitlines(True) if "filterState" not in ln))
        print(f"removed Atlantis's remembered program from its settings (copy kept at {bak})")
    app = subprocess.Popen([str(APP)], env={**os.environ, "ATLANTIS_AUTOLOAD": str(PROGRAM)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    atexit.register(app.terminate)
    for _ in range(100):
        if all(port_names()): break
        time.sleep(0.2)
    o, i_ = port_names()
    if not (o and i_): fail("Atlantis did not open its MIDI ports")
    out, inp = mido.open_output(o[0]), mido.open_input(i_[0]); time.sleep(1.0)
    if not ours(out, inp): fail("Atlantis started but did not load the session's program")
out_lock = threading.Lock()
def send(m):
    with out_lock: out.send(m)
def quiet(): send(mido.Message("control_change", control=123, value=0))
atexit.register(quiet)

sent = {}
def sender():                 # the state, kept true in the sampler: only what changed, paced so no queue overflows
    while True:
        with lock: w = wanted(state)
        n = 0
        for key, val in w.items():
            if sent.get(key) != val: send(kdata(key[0], key[1], list(val))); sent[key] = val; n += 1; time.sleep(PACE)
        time.sleep(0.03 if n == 0 else 0.005)
def player():                 # the pattern, looped while playing; tempo is read at every note, so it follows the dial
    while True:
        if not state["playing"]: time.sleep(0.01); continue
        transport["loops"] = 0; due = time.perf_counter() + 0.05
        while state["playing"]:
            transport["bar0"] = time.time() + (due - time.perf_counter()); prev = 0.0
            for t, key, vel in EVENTS + [(LOOP_BEATS, None, 0)]:
                due += (t - prev) * 60 / state["bpm"]; prev = t
                while state["playing"] and time.perf_counter() < due: time.sleep(min(0.002, max(0, due - time.perf_counter())))
                if not state["playing"]: break
                if key is not None: send(mido.Message("note_on", note=key, velocity=vel)); send(mido.Message("note_off", note=key, velocity=0))
            transport["loops"] += 1
            if transport["loops"] >= MAX_LOOPS or time.time() - last_poll > 3: state["playing"] = False   # nobody is listening
        quiet()

# ---- the page
SAVES = ROOT / "blends"
def merge(d, s):
    for k, v in s.items():
        if isinstance(v, dict) and isinstance(d.get(k), dict): merge(d[k], v)
        elif k in d: d[k] = v
PEAKS = {l["name"]: peaks(l) for l in LAYERS}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, body, ctype="application/json"):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(200); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)
    def info(self):
        return {"state": state, "loop_s": LOOP_BEATS * 60 / state["bpm"], "bar0": transport["bar0"], "now": time.time(), "loops": transport["loops"],
                "st": {l["name"]: (l["fixed_st"] if "fixed_st" in l else 12 * math.log2(state["bpm"] / l["source_bpm"]) if state["pitch"] else 0.0) for l in LAYERS}}
    def do_GET(self):
        global last_poll
        p = self.path.split("?")[0]
        if p == "/": return self.reply((HERE / "ui.html").read_bytes(), "text/html; charset=utf-8")
        if p == "/poll": last_poll = time.time(); return self.reply(self.info())
        if p == "/init":
            last_poll = time.time()
            saves = [json.loads(f.read_text()) for f in sorted(SAVES.glob("*.blend.json"), key=lambda f: f.stat().st_mtime)] if SAVES.exists() else []
            return self.reply({**self.info(), "name": NAME, "loop_beats": LOOP_BEATS, "corners": CORNERS, "dials": DIALS, "w0": W0, "saves": saves,
                               "layers": [{"name": l["name"], "color": l["color"], "level_db": l["level_db"], "notes": [t for t, _, _ in l["notes"]], "peaks": PEAKS[l["name"]]} for l in LAYERS]})
        self.send_error(404)
    def do_POST(self):
        global last_poll
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}"); last_poll = time.time()
        if self.path == "/set":
            with lock: merge(state, body)
            return self.reply(self.info())
        if self.path == "/save":
            name = "".join(c for c in str(body.get("name", "blend")) if c.isalnum() or c in "-_") or "blend"
            with lock: s = json.loads(json.dumps(state))
            ir = {"rcy_blend": 1, "name": name, "session": str(SESSION), "tempo": {"bpm": s["bpm"], "play": "pitch" if s["pitch"] else "trigger"},
                  "levels_db": {l["name"]: round(l["level_db"] + offset_db(s, l["name"]), 1) for l in LAYERS},
                  "sampler": {"model": "s1000", "program": str(PROGRAM), "keygroup_edits": [{"keygroup": k[0], "offset": k[1], "bytes": list(v)} for k, v in sorted(wanted(s).items())]},
                  "state": {k: v for k, v in s.items() if k != "playing"}}
            SAVES.mkdir(exist_ok=True); (SAVES / f"{name}.blend.json").write_text(json.dumps(ir, indent=1)); return self.reply(ir)
        self.send_error(404)
threading.Thread(target=sender, daemon=True).start(); threading.Thread(target=player, daemon=True).start()
URL = f"http://127.0.0.1:{args.port}"; print(URL, flush=True)
try: srv = ThreadingHTTPServer(("127.0.0.1", args.port), H)
except OSError as e: fail(f"port {args.port} is in use ({e}); pass --port")
if not args.no_open: webbrowser.open(URL)
try: srv.serve_forever()
except KeyboardInterrupt: pass
