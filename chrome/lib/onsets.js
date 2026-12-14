// Built by chrome/build.cjs from window/main.js (Split by Transients, W12); don't edit.
const rcyOnsets = (() => {
    // dB of rise needed at sensitivity 0 and at 99; geometric in between.
    const RISE_AT_0 = 24;
    const RISE_AT_99 = 1.5;
    // The largest strength an onset without a located attack gets: the
    // threshold at sensitivity 75, so such onsets appear only above it.
    const IMPRECISE_RISE = RISE_AT_0 * Math.pow(RISE_AT_99 / RISE_AT_0, 75 / 99);
    function thresholdFor(sens) {
      const s = Math.min(99, Math.max(0, sens));
      return RISE_AT_0 * Math.pow(RISE_AT_99 / RISE_AT_0, s / 99);
    }

    function ensureCandidates() {
      if (!candidates) candidates = detectOnsets(f32, sr, N);
      return candidates;
    }

    // ---- detect begin
    function detectOnsets(chans, rate, frames, trace) {
      const nc = chans.length;
      const LSB = 1 / 32768;
      const ms = (x) => Math.max(1, Math.round((x * rate) / 1000));
      const mono = new Float32Array(frames);
      for (let c = 0; c < nc; c++) {
        const x = chans[c];
        for (let i = 0; i < frames; i++) mono[i] += x[i] / nc;
      }
      const absAt = (i) => {
        let m = 0;
        for (let c = 0; c < nc; c++) { const v = Math.abs(chans[c][i]); if (v > m) m = v; }
        return m;
      };

      function biquad(type, f0, q) {
        const w0 = (2 * Math.PI * Math.min(f0, rate * 0.45)) / rate;
        const cw = Math.cos(w0);
        const alpha = Math.sin(w0) / (2 * q);
        let b0, b1, b2;
        if (type === "lp") { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; }
        else if (type === "hp") { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; }
        else { b0 = alpha; b1 = 0; b2 = -alpha; }
        const a0 = 1 + alpha;
        return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cw) / a0, a2: (1 - alpha) / a0 };
      }
      // cascaded biquads; each stage reads the previous stage's output in place
      function filter(x, cs) {
        const y = new Float32Array(x.length);
        for (let st = 0; st < cs.length; st++) {
          const k = cs[st];
          let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
          const src = st === 0 ? x : y;
          for (let i = 0; i < x.length; i++) {
            const xi = src[i];
            let yi = k.b0 * xi + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2;
            if (Math.abs(yi) < 1e-25) yi = 0; // no denormal tails
            x2 = x1; x1 = xi; y2 = y1; y1 = yi;
            y[i] = yi;
          }
        }
        return y;
      }

      const hop = Math.max(8, Math.round(rate * 0.0007));
      const nb = Math.ceil(frames / hop);
      const bands = [
        { cs: [biquad("hp", 150, Math.SQRT1_2)], A: 6, B: 10, keep: false },
        { cs: [biquad("lp", 160, Math.SQRT1_2), biquad("lp", 160, Math.SQRT1_2)], A: 16, B: 30, quad: 2 * Math.PI * 80, keep: false },
        { cs: [biquad("bp", 1200, 0.8)], A: 8, B: 12, keep: true },
        { cs: [biquad("hp", 5000, Math.SQRT1_2)], A: 3, B: 8, keep: true },
      ];
      const kept = [];
      const peaks = []; // [hop, rise in dB] from every band
      let maxA = 0;
      for (const band of bands) {
        const y = filter(mono, band.cs);
        const P = new Float64Array(nb + 1);
        for (let j = 0; j < nb; j++) {
          const i0 = j * hop;
          const i1 = Math.min(frames, i0 + hop);
          let s = 0;
          if (band.quad) {
            const g = rate / band.quad;
            for (let i = i0; i < i1; i++) { const d = (y[i] - (i > 0 ? y[i - 1] : 0)) * g; s += y[i] * y[i] + d * d; }
            s *= 0.5;
          } else {
            for (let i = i0; i < i1; i++) s += y[i] * y[i];
          }
          P[j + 1] = P[j] + s;
        }
        const A = Math.max(1, Math.round(ms(band.A) / hop));
        const B = Math.max(1, Math.round(ms(band.B) / hop));
        maxA = Math.max(maxA, A * hop);
        const ea = new Float64Array(nb);
        let emax = 0;
        for (let j = 0; j < nb; j++) {
          ea[j] = (P[Math.min(nb, j + A)] - P[j]) / (A * hop);
          if (ea[j] > emax) emax = ea[j];
        }
        // floor: a low percentile of the band's energy, or far below its loudest moment
        const sample = [];
        const stride = Math.max(1, Math.floor(nb / 20000));
        for (let j = 0; j < nb; j += stride) sample.push(ea[j]);
        sample.sort((p, q) => p - q);
        const pct = sample.length ? sample[Math.floor(sample.length * 0.1)] : 0;
        const eps = Math.max(2 * pct, emax * 1e-7, 4 * LSB * LSB);
        const rise = new Float32Array(nb);
        for (let j = 0; j < nb; j++) {
          const eb = (P[j] - P[Math.max(0, j - B)]) / (B * hop);
          rise[j] = 10 * Math.log10((ea[j] + eps) / (eb + eps));
        }
        // peak picking per band: local maxima within the band's own window
        const M = Math.max(2, A);
        for (let j = 1; j < nb; j++) {
          const v = rise[j];
          if (v < RISE_AT_99) continue;
          let isPeak = true;
          for (let k = 1; k <= M && isPeak; k++) {
            if (j - k >= 0 && rise[j - k] >= v) isPeak = false;
            if (j + k < nb && rise[j + k] > v) isPeak = false;
          }
          if (isPeak) peaks.push([j, v]);
        }
        if (band.keep) kept.push(y);
      }

      // loudness after each hop: broadband mono energy over 10 ms
      const PL = new Float64Array(nb + 1);
      for (let j = 0; j < nb; j++) {
        let s = 0;
        for (let i = j * hop, e = Math.min(frames, j * hop + hop); i < e; i++) s += mono[i] * mono[i];
        PL[j + 1] = PL[j] + s;
      }
      const LW = Math.max(1, Math.round(ms(10) / hop));

      const back = ms(12);
      const floorWin = ms(15);
      const fwd = maxA + ms(12);
      const walkLimit = ms(2);
      const jw = ms(1);
      const sw = ms(2);
      const lw = ms(5);
      const out = [];
      for (const [j, rise] of peaks) {
        const t = j * hop;
        const start = Math.max(0, t - back);
        const end = Math.min(frames, t + fwd);
        const f0 = Math.max(0, start - floorWin);
        // The attack's first frame: the first frame that is more than twice
        // as loud as everything in the millisecond before it (any non-zero
        // frame after digital silence). Looked for in the signal itself and
        // in the mid and high bands, which can jump under a louder
        // low-frequency tail; the earliest wins.
        // `jumpAt` returns the frame with the strongest sustained jump in
        // [from, to) and its strength: a frame more than twice as loud as the
        // millisecond before it (or any sound after digital silence) whose
        // next 2 ms climb to at least four times that level. The strength is
        // that climb's ratio; the real attack outranks noise and flicker.
        const jumpAt = (get, from, to) => {
          const dq = new Int32Array(jw + 2); // running maximum of the preceding jw frames
          let h0 = 0, h1 = 0;
          const base = Math.max(0, from - jw);
          const vals = new Float32Array(Math.max(0, to - base));
          for (let i = base; i < to; i++) vals[i - base] = get(i);
          let zeros = 0;
          let bestI = -1, bestR = 0;
          for (let i = base; i < to; i++) {
            const v = vals[i - base];
            if (i >= from) {
              while (h1 > h0 && dq[h0 % dq.length] < i - jw) h0++;
              const m = zeros >= 3 ? 0 : h1 > h0 ? vals[dq[h0 % dq.length] - base] : 0;
              if (v > 2 * m && v > 0.5 * LSB) {
                let fwdMax = 0;
                for (let k = i, e = Math.min(frames, i + sw); k < e; k++) { const u = get(k); if (u > fwdMax) fwdMax = u; }
                if (fwdMax >= 4 * m && fwdMax >= 2 * LSB) {
                  const r = fwdMax / (m + 0.5 * LSB);
                  if (r > bestR * 1.05) { bestR = r; bestI = i; }
                }
              }
            }
            zeros = v === 0 ? zeros + 1 : 0;
            while (h1 > h0 && vals[dq[(h1 - 1) % dq.length] - base] <= v) h1--;
            dq[h1 % dq.length] = i;
            h1++;
          }
          return [bestI, bestR];
        };
        let [n, nr] = jumpAt(absAt, start, end);
        for (const y of kept) {
          // a band can show an attack hidden under a louder low-frequency tail
          const [m, mr] = jumpAt((i) => Math.abs(y[i]), start, n >= 0 ? n : end);
          if (m >= 0 && mr >= 8 && absAt(m) > 0.5 * LSB && (n < 0 || nr < 8 || m < n)) { n = m; nr = mr; }
        }
        // No sustained jump: a swell, a soft note under a louder tail, or a
        // sound stopping. Kept at its energy rise, but only for the highest
        // sensitivities (see the cap below).
        const precise = n >= 0;
        if (n < 0) n = Math.min(frames - 1, t);
        // walk back to the start of this half-cycle
        let ch = 0;
        let best = -1;
        for (let c = 0; c < nc; c++) { const v = Math.abs(chans[c][n]); if (v > best) { best = v; ch = c; } }
        const x = chans[ch];
        let a = n;
        const lim = Math.max(1, n - walkLimit, f0);
        while (a > lim) {
          const p = x[a - 1];
          const q = x[a];
          if (p === 0 || (p > 0) !== (q > 0) || Math.abs(p) >= Math.abs(q)) break;
          a--;
        }
        const frame = a - 1;
        if (frame < 0) continue;

        // A hit makes the level climb: the 5 ms after the attack must be
        // louder than the millisecond before it, in the signal or in a band. This
        // drops peaks caused by a sound stopping abruptly, and flicker.
        const levelRatio = (get) => {
          let pre = 0, post = 0;
          for (let i = Math.max(0, a - jw); i < a; i++) { const v = get(i); if (v > pre) pre = v; }
          for (let i = a, e = Math.min(frames, a + lw); i < e; i++) { const v = get(i); if (v > post) post = v; }
          return post < 2 * LSB ? 0 : post / (pre + 0.5 * LSB);
        };
        let grows = levelRatio(absAt) >= 1.5;
        if (!grows) {
          // a band may grow under a louder tail, but the sound as a whole
          // must not be stopping (an abrupt end makes the bands ring)
          let e0 = 0, e1 = 0;
          for (let i = Math.max(0, a - lw); i < a; i++) e0 += mono[i] * mono[i];
          for (let i = a, e = Math.min(frames, a + lw); i < e; i++) e1 += mono[i] * mono[i];
          if (e1 >= 0.5 * e0) for (const y of kept) if (!grows && levelRatio((i) => Math.abs(y[i])) >= 2) grows = true;
        }
        if (trace) trace({ t, start, end, n, nr, a, rise, grows });
        if (!grows) continue;
        const jl = Math.min(nb - 1, Math.floor(a / hop));
        const le = (PL[Math.min(nb, jl + LW)] - PL[jl]) / (LW * hop);
        out.push({ frame, odf: rise, loud: 10 * Math.log10(le + 1e-20), precise });
      }
      // Sound after digital silence (frames of exact zero in every channel)
      // is an onset. A long silence (5 ms or more) counts whatever came
      // before it; a short one only if the sound after it is at least twice
      // as loud as the 2 ms before the silence, since a quiet low tone has
      // short runs of zero samples at its zero crossings. The strength is
      // how far the next 5 ms rise above one step of the source.
      let zrun = 0;
      const longSilence = ms(5);
      const ctx = ms(2);
      for (let i = 0; i < frames; i++) {
        const v = absAt(i);
        if (v === 0) { zrun++; continue; }
        if (zrun >= 3 && i >= 1) {
          let post = 0;
          for (let k = i, e = Math.min(frames, i + lw); k < e; k++) { const u = absAt(k); if (u > post) post = u; }
          let before = 0;
          if (zrun < longSilence) {
            for (let k = Math.max(0, i - zrun - ctx); k < i - zrun; k++) { const u = absAt(k); if (u > before) before = u; }
          }
          if (post >= 8 * LSB && post >= 2 * before) {
            const jl = Math.min(nb - 1, Math.floor(i / hop));
            const le = (PL[Math.min(nb, jl + LW)] - PL[jl]) / (LW * hop);
            out.push({ frame: i - 1, odf: Math.min(60, 20 * Math.log10(post / LSB)), loud: 10 * Math.log10(le + 1e-20), precise: true });
          }
        }
        zrun = 0;
      }
      out.sort((p, q) => p.frame - q.frame);
      // One hit seen by several peaks: keep one candidate, at the earliest
      // precisely located frame (or the earliest frame if none is precise).
      const merged = [];
      const mergeGap = ms(1.5);
      for (const c of out) {
        const last = merged[merged.length - 1];
        if (last && c.frame - last.end < mergeGap) {
          last.odf = Math.max(last.odf, c.odf);
          last.loud = Math.max(last.loud, c.loud);
          last.end = c.frame;
          if (c.precise && !last.precise) { last.frame = c.frame; last.precise = true; }
        } else {
          merged.push({ frame: c.frame, end: c.frame, odf: c.odf, loud: c.loud, precise: c.precise });
        }
      }
      // An onset without a located attack counts only far from located ones
      // (not within 25 ms after or 5 ms before one), and only from the
      // sensitivity where the threshold falls to IMPRECISE_RISE.
      const located = merged.filter((c) => c.precise).map((c) => c.frame);
      const after = ms(25);
      const before = ms(5);
      const result = [];
      let li = 0;
      for (const c of merged) {
        if (!c.precise) {
          while (li < located.length && located[li] < c.frame - after) li++;
          if (li < located.length && located[li] <= c.frame + before) continue;
        }
        if (result.length && c.frame <= result[result.length - 1].frame) continue;
        result.push({ frame: c.frame, odf: c.precise ? c.odf : Math.min(c.odf, IMPRECISE_RISE), loud: c.loud });
      }
      return result;
    }
    return { detectOnsets, thresholdFor };
})();
