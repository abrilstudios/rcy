// Holds the tab stream, keeps the tab audible, collects samples, and on Stop
// stores the take as a 44.1 kHz 16-bit stereo WAV in IndexedDB (db.js).

let ctx = null, stream = null, node = null;
let left = [], right = [], frames = 0;
// One envelope bucket per BUCKET frames, [peak, rms], for the live drawing.
const BUCKET = 441; // 10 ms at 44.1 kHz
let buckets = [], bPeak = 0, bSq = 0, bN = 0;

async function start({ streamId, sampleRate }) {
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false,
  });
  ctx = new AudioContext({ sampleRate });
  await ctx.audioWorklet.addModule("capture-worklet.js");
  const src = ctx.createMediaStreamSource(stream);
  // Capturing a tab mutes it; route it back out so it stays audible.
  src.connect(ctx.destination);
  node = new AudioWorkletNode(ctx, "capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: "explicit" });
  left = []; right = []; frames = 0;
  buckets = []; bPeak = 0; bSq = 0; bN = 0;
  node.port.onmessage = (e) => {
    const L = e.data[0], R = e.data[1];
    left.push(L); right.push(R); frames += L.length;
    for (let i = 0; i < L.length; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i])), m = (L[i] + R[i]) / 2;
      if (a > bPeak) bPeak = a;
      bSq += m * m; bN++;
      if (bN === BUCKET) { buckets.push([bPeak, Math.sqrt(bSq / bN)]); bPeak = 0; bSq = 0; bN = 0; }
    }
  };
  src.connect(node);
  // The node writes silence; connecting it keeps Chrome rendering it.
  node.connect(ctx.destination);
}

function pcm16() {
  const out = new Uint8Array(frames * 4);
  const v = new DataView(out.buffer);
  let o = 0;
  for (let c = 0; c < left.length; c++) {
    const L = left[c], R = right[c];
    for (let i = 0; i < L.length; i++) {
      v.setInt16(o, Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), true);
      v.setInt16(o + 2, Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), true);
      o += 4;
    }
  }
  return out;
}

async function stop({ title }) {
  const sampleRate = ctx.sampleRate;
  stream.getTracks().forEach((t) => t.stop());
  node.port.onmessage = null;
  await ctx.close();
  if (frames < 1) throw new Error("nothing was recorded");
  const wav = rcySdk.encodeWav({ channels: 2, sampleRate, bitsPerSample: 16, data: pcm16() });
  await rcyDb.put({ title, recordedAt: Date.now(), wav: new Blob([wav], { type: "audio/wav" }) });
  left = []; right = []; frames = 0; buckets = [];
  ctx = null; stream = null; node = null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.target !== "offscreen") return false;
  (async () => {
    try {
      if (msg.type === "start") { await start(msg); sendResponse({ ok: true }); }
      else if (msg.type === "stop") { await stop(msg); sendResponse({ ok: true }); }
      else if (msg.type === "wave") {
        sendResponse({ ok: true, buckets: buckets.slice(msg.since), total: buckets.length, frames, sampleRate: ctx ? ctx.sampleRate : 44100 });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message ? e.message : e) });
    }
  })();
  return true;
});
