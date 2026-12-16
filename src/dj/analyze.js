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
  let best = { score: -1, bpm: 120, lag: 0 }
  for (let bpm = 70; bpm <= 170; bpm += 0.5) {
    const lag = (60 / bpm) * fps
    let score = 0
    for (let k = 0; k < 40; k++) {
      const idx = k * lag
      if (idx >= frames - 1) break
      const a = Math.floor(idx), t = idx - a
      score += onset[a] * (1 - t) + onset[a + 1] * t
    }
    // Mild prior toward the 90–140 range where most songs sit, to resolve half/double ambiguity.
    const prior = bpm >= 90 && bpm <= 140 ? 1.06 : 1
    score *= prior
    if (score > best.score) best = { score, bpm, lag }
  }

  // Phase: where within one beat the grid should start so it lands on the onsets.
  let phase = 0, phaseScore = -1
  for (let p = 0; p < best.lag; p += 0.5) {
    let s = 0
    for (let idx = p; idx < frames - 1; idx += best.lag) s += onset[Math.floor(idx)]
    if (s > phaseScore) { phaseScore = s; phase = p }
  }

  return { bpm: Math.round(best.bpm * 10) / 10, firstBeat: phase / fps, rms, peaks, duration: buffer.duration }
}
