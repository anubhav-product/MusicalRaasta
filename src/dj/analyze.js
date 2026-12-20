/**
 * Audio analysis for a decoded clip: tempo, first-beat offset, loudness and a waveform
 * for drawing. All of it runs in the browser on the decoded PCM — nothing is uploaded.
 */
export function analyze(buffer) {
  const ch = buffer.getChannelData(0)
  const sr = buffer.sampleRate

  // Waveform peaks (for the deck display) and overall energy.
  const PEAKS = 600
  const per = Math.floor(ch.length / PEAKS)
  const peaks = new Float32Array(PEAKS)
  let sumSq = 0
  for (let i = 0; i < PEAKS; i++) {
    let m = 0
    for (let j = i * per; j < (i + 1) * per; j++) {
      const v = Math.abs(ch[j]); if (v > m) m = v
      sumSq += ch[j] * ch[j]
    }
    peaks[i] = m
  }
  const rms = Math.sqrt(sumSq / (PEAKS * per))

  // Onset envelope: low-passed energy per ~11.6ms hop, positive differences only.
  const hop = Math.round(sr * 0.0116)
  const frames = Math.floor(ch.length / hop)
  const env = new Float32Array(frames)
  let lp = 0
  for (let f = 0; f < frames; f++) {
    let e = 0
    for (let j = f * hop; j < (f + 1) * hop; j++) {
      lp += 0.06 * (ch[j] - lp) // one-pole low-pass keeps kick and bass, drops hats
      e += lp * lp
    }
    env[f] = Math.sqrt(e / hop)
  }
  const onset = new Float32Array(frames)
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, env[f] - env[f - 1])

  const fps = sr / hop
  const scoreAt = (bpm) => {
    const lag = (60 / bpm) * fps
    let score = 0
    for (let k = 0; k < 40; k++) {
      const idx = k * lag
      if (idx >= frames - 1) break
      const a = Math.floor(idx), t = idx - a
      score += onset[a] * (1 - t) + onset[a + 1] * t
    }
    return score
  }
  // Score every candidate once, then judge each tempo together with its half and double
  // time: the true tempo is the one whose harmonics all agree, which fixes the classic 2x / 0.5x errors.
  const table = new Map()
  for (let bpm = 36; bpm <= 320; bpm += 0.5) table.set(bpm, scoreAt(bpm))
  const at = (b) => table.get(Math.round(b * 2) / 2) ?? 0
  let best = { score: -1, bpm: 120, lag: 0 }
  for (let bpm = 72; bpm <= 160; bpm += 0.5) {
    let score = at(bpm) + 0.5 * at(bpm * 2) + 0.5 * at(bpm / 2)
    score *= bpm >= 85 && bpm <= 135 ? 1.08 : 1 // most songs sit here
    if (score > best.score) best = { score, bpm, lag: (60 / bpm) * fps }
  }

  // Refine the tempo to 0.05 BPM around the coarse winner. At 0.5 BPM resolution a 16-beat
  // grid drifts by ~7% of a beat; at 0.05 it is under 1%, which is what keeps two "locked" tracks
  // from slowly sliding apart during a long blend.
  let fine = { score: -1, bpm: best.bpm }
  for (let bpm = best.bpm - 0.75; bpm <= best.bpm + 0.75; bpm += 0.05) {
    const sc = scoreAt(bpm)
    if (sc > fine.score) fine = { score: sc, bpm }
  }
  best = { score: fine.score, bpm: fine.bpm, lag: (60 / fine.bpm) * fps }
  const onsetAt = (x) => { const a = Math.floor(x); if (a < 0 || a >= frames - 1) return 0; const t = x - a; return onset[a] * (1 - t) + onset[a + 1] * t }

  // Phase: where within one beat the grid should start so it lands on the onsets (sub-frame).
  let phase = 0, phaseScore = -1
  for (let p = 0; p < best.lag; p += 0.1) {
    let sc = 0
    for (let idx = p; idx < frames - 1; idx += best.lag) sc += onsetAt(idx)
    if (sc > phaseScore) { phaseScore = sc; phase = p }
  }

  // Energy of every 8-beat phrase, so the DJ can find the quiet breakdown to exit on.
  const firstBeat = phase / fps, plen = (60 / best.bpm) * 8, phraseE = []
  for (let t = firstBeat; t + plen <= buffer.duration - 0.05; t += plen) {
    let e = 0, n = 0
    for (let i = Math.floor(t * sr); i < Math.floor((t + plen) * sr); i += 4) { e += ch[i] * ch[i]; n++ }
    phraseE.push(Math.sqrt(e / Math.max(1, n)))
  }
  // The hook ("famous lines"): the fullest sustained phrase of the clip, which in a song is the
  // chorus. A phrase counts together with the one after it so a single loud hit doesn't win, and
  // the last phrase is ignored so there is always something left to play after the hook starts.
  let hookIdx = 0, hookScore = -1
  const usable = Math.max(1, phraseE.length - 1)
  for (let k = 0; k < usable; k++) {
    if (buffer.duration - (firstBeat + k * plen) < 10 && k > 0) break // leave at least ~10 s of music after the hook
    const sc = phraseE[k] + 0.7 * (phraseE[k + 1] ?? phraseE[k])
    if (sc > hookScore) { hookScore = sc; hookIdx = k }
  }
  const hookStart = firstBeat + hookIdx * plen
  return { bpm: Math.round(best.bpm * 100) / 100, firstBeat, rms, peaks, duration: buffer.duration, key: detectKey(ch, sr), phraseE, hookIdx, hookStart }
}

// Krumhansl–Schmuckler key profiles (major / minor), index 0 = tonic.
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
// Camelot wheel: number for each pitch class, for major (B) and minor (A).
const CAM_MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1]
const CAM_MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10]
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

/** Estimate musical key from a pitch-class energy profile (Goertzel over note frequencies). */
function detectKey(ch, sr) {
  const N = 8192, frames = 28, chroma = new Float64Array(12)
  const hop = Math.max(N, Math.floor((ch.length - N) / frames))
  for (let f = 0; f < frames; f++) {
    const off = f * hop
    if (off + N > ch.length) break
    for (let midi = 36; midi < 84; midi++) { // C2..B5
      const freq = 440 * Math.pow(2, (midi - 69) / 12)
      const w = 2 * Math.PI * freq / sr, c = 2 * Math.cos(w)
      let s1 = 0, s2 = 0
      for (let i = 0; i < N; i += 2) { // every other sample is plenty below 1 kHz
        const win = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)
        const s0 = ch[off + i] * win + c * s1 - s2
        s2 = s1; s1 = s0
      }
      chroma[midi % 12] += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2))
    }
  }
  const corr = (prof, shift) => {
    let ma = 0, mb = 0
    for (let i = 0; i < 12; i++) { ma += chroma[(i + shift) % 12]; mb += prof[i] }
    ma /= 12; mb /= 12
    let n = 0, da = 0, db = 0
    for (let i = 0; i < 12; i++) {
      const x = chroma[(i + shift) % 12] - ma, y = prof[i] - mb
      n += x * y; da += x * x; db += y * y
    }
    return n / Math.sqrt(da * db || 1)
  }
  let best = { r: -2, tonic: 0, minor: false }
  for (let t = 0; t < 12; t++) {
    const a = corr(MAJ, t), b = corr(MIN, t)
    if (a > best.r) best = { r: a, tonic: t, minor: false }
    if (b > best.r) best = { r: b, tonic: t, minor: true }
  }
  const num = best.minor ? CAM_MIN[best.tonic] : CAM_MAJ[best.tonic]
  return { name: `${NAMES[best.tonic]}${best.minor ? 'm' : ''}`, camelot: `${num}${best.minor ? 'A' : 'B'}`, num, minor: best.minor, confidence: best.r }
}

/** Tonic pitch class (0 = C) for a Camelot position, so ambience can sit in the playing track's key. */
export function tonicFromCamelot(num, minor) {
  const table = minor ? CAM_MIN : CAM_MAJ
  const i = table.indexOf(num)
  return i < 0 ? 0 : i
}

/** Harmonic-mixing distance on the Camelot wheel: 0 = same, ~0.2 = neighbour/relative, 1 = clash. */
export function keyClash(a, b) {
  if (!a || !b) return 0.5
  if (a.num === b.num && a.minor === b.minor) return 0
  if (a.num === b.num) return 0.15 // relative major/minor
  const d = Math.min((a.num - b.num + 12) % 12, (b.num - a.num + 12) % 12)
  if (d === 1 && a.minor === b.minor) return 0.2
  if (d === 2 && a.minor === b.minor) return 0.5
  return 1
}
