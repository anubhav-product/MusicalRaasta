import { analyze } from './analyze.js'

/** Glide a parameter to a value instead of stepping it, so per-frame moves never click. */
const glide = (ctx, param, v, tc = 0.04) => param.setTargetAtTime(v, ctx.currentTime, tc)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
function bq(ctx, type, f, q = 1) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n }
function an(ctx, n) { const a = ctx.createAnalyser(); a.fftSize = n; return a }
const db = (x) => Math.pow(10, x / 20)

/** Counters for QA: how many loop-hops the DJ has made (should stay 0 in a normal AI set). */
export const STATS = { hops: 0 }

/** Decoded audio + analysis for recently used tracks, so a repeat load is instant. */
const CACHE = new Map()
const CACHE_MAX = 10 // each entry holds a decoded 30 s stereo buffer (~11 MB)

/** Fetch + decode + analyse a track once; concurrent callers for the same track share one job. */
const PENDING = new Map()
async function getAnalyzed(ctx, track) {
  const hit = CACHE.get(track.trackId)
  if (hit && hit.ctx === ctx) { CACHE.delete(track.trackId); CACHE.set(track.trackId, hit); return hit }
  const key = `${track.trackId}`
  if (PENDING.has(key)) return PENDING.get(key)
  const job = (async () => {
    const res = await fetch(track.previewUrl)
    const data = await res.arrayBuffer()
    const buffer = await ctx.decodeAudioData(data)
    await new Promise((r) => setTimeout(r, 0)) // let queued ramps/UI run before the heavy analysis
    const entry = { ctx, buffer, info: analyze(buffer) }
    CACHE.set(track.trackId, entry)
    if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value)
    return entry
  })().finally(() => PENDING.delete(key))
  PENDING.set(key, job)
  return job
}

/** One turntable: source → trim → 3-band EQ → DJ filter → echo → channel fader → crossfader gain. */
class Deck {
  constructor(ctx, out, name) {
    this.ctx = ctx
    this.name = name
    this.track = null
    this.info = null
    this.buffer = null
    this.rate = 1
    this.offset = 0 // position (s) when paused / when started
    this.startedAt = 0
    this.playing = false
    this.loop = null // {start, end}
    this.cue = 0

    this.trim = ctx.createGain()
    this.low = bq(ctx, 'lowshelf', 200)
    this.mid = bq(ctx, 'peaking', 1200, 0.7)
    this.high = bq(ctx, 'highshelf', 4500)
    this.filter = bq(ctx, 'allpass', 1000, 0.8)
    this.fader = ctx.createGain()
    this.xf = ctx.createGain()
    this.analyser = an(ctx, 256)

    // Echo send (tempo-synced delay with feedback), returned before the fader.
    this.delay = ctx.createDelay(2)
    this.fb = ctx.createGain(); this.fb.gain.value = 0.45
    this.wet = ctx.createGain(); this.wet.gain.value = 0
    this.delay.connect(this.fb).connect(this.delay)
    this.delay.connect(this.wet)

    this.trim.connect(this.low).connect(this.mid).connect(this.high).connect(this.filter)
    this.filter.connect(this.fader)
    this.filter.connect(this.delay)
    this.wet.connect(this.fader)
    this.fader.connect(this.analyser)
    this.fader.connect(this.xf).connect(out)
    this.eq = { low: 0, mid: 0, high: 0 }
    this.kill = { low: false, mid: false, high: false }
    this.duck = { low: false, mid: false, high: false }
    this.filterPos = 0.5
    this.faderVal = 1
  }

  get bpm() { return this.info ? this.info.bpm * this.rate : 0 }
  get duration() { return this.buffer?.duration ?? 0 }
  get position() {
    if (!this.buffer) return 0
    if (!this.playing) return this.offset
    let p = this.offset + Math.max(0, this.ctx.currentTime - this.startedAt) * this.rate
    if (this.loop && p >= this.loop.end) {
      const len = this.loop.end - this.loop.start
      p = this.loop.start + ((p - this.loop.start) % len)
    }
    return Math.min(p, this.duration)
  }

  async load(track, entry) {
    this.stop()
    this.track = track
    this.buffer = null
    this.info = null
    const tok = (this._tok = (this._tok ?? 0) + 1)
    const got = entry ?? (await getAnalyzed(this.ctx, track))
    if (tok !== this._tok) return null // a newer load superseded this one — never put the wrong track on the deck
    this.buffer = got.buffer; this.info = got.info
    this.cue = this.info.firstBeat
    // loudness-match every track to the same level so nothing jumps in volume on a swap
    this.trim.gain.value = clamp(0.2 / Math.max(this.info.rms, 0.02), 0.5, 2.2)
    this.offset = this.cue
    this.loop = null
    this.rate = 1
    this.setDelayTime()
    return this.info
  }

  setDelayTime() {
    if (this.bpm) glide(this.ctx, this.delay.delayTime, clamp((60 / this.bpm) * 0.75, 0.05, 1.9), 0.08) // dotted eighth; glided so a running echo never warbles
  }

  play(from, when) {
    if (!this.buffer || this.playing) return
    if (from != null) this.offset = from
    if (this.offset >= this.duration - 0.05) this.offset = this.cue
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffer
    src.playbackRate.value = this.rate
    src.loop = !!this.loop
    if (this.loop) { src.loopStart = this.loop.start; src.loopEnd = this.loop.end }
    const sg = this.ctx.createGain()
    src.connect(sg).connect(this.trim)
    this.sg = sg
    src.onended = () => {
      if (this.src === src && this.playing && this.position >= this.duration - 0.1) {
        this.playing = false; this.offset = this.duration
      }
    }
    const at = when != null ? Math.max(when, this.ctx.currentTime) : this.ctx.currentTime
    sg.gain.setValueAtTime(0, at); sg.gain.linearRampToValueAtTime(1, at + 0.012) // no start click
    src.start(at, this.offset)
    this.src = src
    this.startedAt = at
    this.playing = true
  }

  pause() {
    if (!this.playing) return
    this.offset = this.position
    this.playing = false
    try { this.src.onended = null; this.src.stop() } catch { /* already stopped */ }
    try { this.prev?.stop() } catch { /* already stopped */ }
  }
  stop() { this.pause(); this.offset = this.cue }

  seek(t) {
    const was = this.playing
    if (was) this.pause()
    this.offset = clamp(t, 0, this.duration)
    if (was) this.play()
  }

  /** Cue: jump back to the cue point and hold there (CDJ-style). */
  cuePress() { const was = this.playing; this.pause(); this.offset = this.cue; if (was) this.play() }
  setCue() { this.cue = this.position }

  setRate(r, lim = 0.08) {
    r = clamp(r, 1 - lim, 1 + lim)
    if (this.playing) { this.offset = this.position; this.startedAt = this.ctx.currentTime }
    this.rate = r
    if (this.src) this.src.playbackRate.value = r
    this.setDelayTime()
  }

  /**
   * Match this deck's tempo to a target BPM, folding half/double time. Speed changes are
   * capped (default ±5%, under one semitone) because changing speed also changes pitch — beyond a few percent
   * vocals start to sound chipmunk-high or sluggish-low. Returns false if the gap is too
   * wide to lock, in which case the track keeps its own speed.
   */
  syncTo(targetBpm, lim = 0.05) {
    if (!this.info) return false
    let best = null
    for (const m of [0.5, 1, 2]) {
      const r = targetBpm / (this.info.bpm * m)
      if (Math.abs(r - 1) <= lim && (!best || Math.abs(r - 1) < Math.abs(best - 1))) best = r
    }
    if (best == null) { this.setRate(1); return false }
    this.setRate(best, lim)
    return true
  }

  beatLen() { return this.info ? 60 / this.info.bpm : 0.5 } // in clip time

  /** Loop N beats starting at the next beat boundary; calling again releases it. */
  toggleLoop(beats) {
    if (!this.info) return
    if (this.loop) { this.releaseLoop(); return }
    const bl = this.beatLen()
    const pos = this.position
    const start = this.info.firstBeat + Math.round((pos - this.info.firstBeat) / bl) * bl
    const s = clamp(start, 0, this.duration - bl * beats)
    this.loopBeats = beats
    const was = this.playing
    if (was) { this.offset = this.position; this.pause() }
    this.loop = { start: s, end: s + bl * beats }
    if (was) { this.offset = s; this.play() }
  }
  /**
   * Jump the loop to another phrase at an exact audio time, sample-accurately: the new
   * source starts at `at` while the old one is stopped at the same instant, so there is
   * no gap and no click. This is how the AI roams a short clip like a DJ using hot cues.
   */
  hop(start, beats, at) {
    if (!this.buffer || !this.playing) return
    STATS.hops++
    const len = this.beatLen() * beats
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffer
    src.playbackRate.value = this.rate
    // No native looping: every pass is its own source, joined to the last by a 15 ms
    // crossfade, so a loop point can never click even when it lands mid-waveform.
    const g = this.ctx.createGain()
    src.connect(g).connect(this.trim)
    const FADE = 0.015
    const old = this.src, oldG = this.sg
    if (old) {
      old.onended = null
      if (oldG) { oldG.gain.setValueAtTime(1, at); oldG.gain.linearRampToValueAtTime(0, at + FADE) }
      try { old.stop(at + FADE + 0.01) } catch { /* ended */ }
    }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + FADE)
    src.start(at, start)
    this.prev = old
    this.src = src; this.sg = g
    this.offset = start
    this.startedAt = at
    this.loop = { start, end: start + len }
    this.loopBeats = beats
  }

  /** Bar-aligned phrase starts (every `beats` beats) that fit inside the clip. */
  phrases(beats = 8) {
    if (!this.info) return []
    const bl = this.beatLen(), len = bl * beats, out = []
    for (let t = this.info.firstBeat; t + len <= this.duration - 0.05; t += len) out.push(t)
    return out
  }

  releaseLoop() {
    if (!this.loop) return
    const pos = this.position
    const was = this.playing
    if (was) this.pause()
    this.loop = null
    this.offset = pos
    if (was) this.play()
  }

  nudge(sec) { if (this.playing) { this.offset += sec } else this.offset = clamp(this.offset + sec, 0, this.duration) ; if (this.playing) this.seek(this.position) }

  applyEq() {
    const g = (band) => (this.kill[band] ? -48 : this.duck[band] ? -15 : this.eq[band])
    glide(this.ctx, this.low.gain, g('low'), 0.18); glide(this.ctx, this.mid.gain, g('mid'), 0.18); glide(this.ctx, this.high.gain, g('high'), 0.18)
  }
  setEq(band, v) { this.eq[band] = v; this.applyEq() }
  setKill(band, on) { this.kill[band] = on; this.applyEq() }
  /** A softer bass-swap (-15 dB) for the AI: keeps the level up while two basslines never fight. */
  setDuck(band, on) { this.duck[band] = on; this.applyEq() }

  /** One knob: left of centre is a low-pass sweeping down, right is a high-pass sweeping up. */
  setFilter(pos) {
    this.filterPos = pos
    const f = this.filter
    if (Math.abs(pos - 0.5) < 0.03) { f.type = 'allpass'; return }
    const type = pos < 0.5 ? 'lowpass' : 'highpass'
    if (f.type !== type) { f.type = type; f.frequency.value = type === 'lowpass' ? 20000 : 20 } // enter from the open end
    glide(this.ctx, f.frequency, pos < 0.5 ? 80 * Math.pow(250, pos * 2) : 20 * Math.pow(250, (pos - 0.5) * 2), 0.06)
    f.Q.value = 1.0
  }
  setEcho(v) { this.echo = v; glide(this.ctx, this.wet.gain, v * 0.9, 0.08); glide(this.ctx, this.fb.gain, 0.25 + v * 0.45, 0.08) }
  setFader(v) { this.faderVal = v; glide(this.ctx, this.fader.gain, v, 0.03) }
  setTrim(v) { this.trim.gain.value = v }
}


/**
 * The booth's ambience: a synthesised bed that the DJ conducts. A pad sits in the key of the
 * track that is playing (so it never clashes), a breath of filtered noise gives it air, and both
 * go through a generated reverb. The AI moves it with the set — thin and dark in the warm-up,
 * opening and brightening through the build, ducking out for the drop and blooming back after,
 * then swelling wide in the breakdown. Everything glides, so it is felt more than heard.
 */
class Ambience {
  constructor(ctx, out) {
    this.ctx = ctx
    this.root = 0
    this.on = true
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(out)
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.Q.value = 0.5
    this.padGain = ctx.createGain(); this.padGain.gain.value = 0
    this.lp.connect(this.padGain)

    // a soft 4-voice pad: root, fifth, third, octave — two slightly detuned oscillators each
    this.voices = []
    const intervals = [0, 7, 4, 12]
    for (const iv of intervals) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det
      const g = ctx.createGain(); g.gain.value = iv === 0 ? 0.2 : iv === 12 ? 0.08 : 0.12
      o.connect(g).connect(this.lp); o.start(); this.voices.push({ o, g, iv })
    }
    // slow movement so the pad breathes
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07
    const lfoG = ctx.createGain(); lfoG.gain.value = 180
    lfo.connect(lfoG).connect(this.lp.frequency); lfo.start()

    // air: band-passed noise
    this.airGain = ctx.createGain(); this.airGain.gain.value = 0
    this.air = ctx.createBufferSource(); this.air.buffer = makeNoise(ctx, 4); this.air.loop = true
    this.airBp = ctx.createBiquadFilter(); this.airBp.type = 'bandpass'; this.airBp.frequency.value = 1800; this.airBp.Q.value = 0.6
    this.air.connect(this.airBp).connect(this.airGain); this.air.start()

    // reverb (generated impulse: decaying noise), shared by the pad and the air
    this.verb = ctx.createConvolver(); this.verb.buffer = makeImpulse(ctx, 3.2, 2.4)
    this.wet = ctx.createGain(); this.wet.gain.value = 0.55
    this.dry = ctx.createGain(); this.dry.gain.value = 0.6
    this.padGain.connect(this.dry); this.airGain.connect(this.dry)
    this.padGain.connect(this.verb); this.airGain.connect(this.verb)
    this.verb.connect(this.wet)
    this.dry.connect(this.out); this.wet.connect(this.out)
    this.setKey(0, false, true)
  }

  /** Move the pad into the key of the music (glides, so a key change is a slow slide not a jump). */
  setKey(tonic, minor, instant = false) {
    this.root = tonic
    const base = 440 * Math.pow(2, (48 + tonic - 69) / 12) // C3..B3
    for (const v of this.voices) {
      const third = v.iv === 4 && minor ? 3 : v.iv
      const f = base * Math.pow(2, third / 12)
      if (instant) v.o.frequency.value = f
      else v.o.frequency.setTargetAtTime(f, this.ctx.currentTime, 1.6)
    }
  }

  /**
   * mood: { level 0..1 overall, bright 0..1 filter, air 0..1 noise, wet 0..1 reverb }.
   * tc is how fast to travel there, in seconds — long for a build, short for a drop.
   */
  setMood({ level, bright, air, wet }, tc = 2.5) {
    const t = this.ctx.currentTime, k = this.on ? 1 : 0
    this.padGain.gain.setTargetAtTime(0.5 * level * k, t, tc)
    this.out.gain.setTargetAtTime(0.5 * k, t, 0.4)
    this.lp.frequency.setTargetAtTime(260 + bright * bright * 5200, t, tc)
    this.airGain.gain.setTargetAtTime(0.35 * air * k, t, tc)
    this.airBp.frequency.setTargetAtTime(700 + bright * 4200, t, tc)
    this.wet.gain.setTargetAtTime(0.25 + 0.75 * wet, t, tc)
  }
  /** Sudden cut for the drop: the bed vanishes for a beat so the impact lands in clean air. */
  duck(ms = 700) {
    const t = this.ctx.currentTime
    this.out.gain.cancelScheduledValues(t)
    this.out.gain.setTargetAtTime(0.0, t, 0.03)
    this.out.gain.setTargetAtTime(this.on ? 0.5 : 0, t + ms / 1000, 0.5)
  }
  enable(on) { this.on = on; this.out.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.4) }
  silence() { this.setMood({ level: 0, bright: 0.2, air: 0, wet: 0.3 }, 0.6) }
}

function makeNoise(ctx, secs) {
  const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}
function makeImpulse(ctx, secs, decay) {
  const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) }
  return b
}

/**
 * Two decks, a crossfader and a master chain, plus a tiny task runner (`ramp`) that
 * drives parameter moves frame by frame so AutoMix and the UI share one source of truth.
 */
export class DJEngine {
  constructor() {
    const Ctx = window.AudioContext || window.webkitAudioContext
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.masterVal = 0.85 // headroom: a loud blend of two tracks must not hit the ceiling
    this.master.gain.value = this.masterVal
    this.limiter = this.ctx.createDynamicsCompressor()
    const L = this.limiter
    L.threshold.value = -8; L.knee.value = 6; L.ratio.value = 12; L.attack.value = 0.004; L.release.value = 0.2
    this.meter = an(this.ctx, 512)
    // gentle "glue" leveller ahead of the limiter: two loud tracks overlapping in a blend get
    // pulled back, and a thin moment gets no more than its own level, so blends don't surge or dip
    const glue = this.ctx.createDynamicsCompressor()
    glue.threshold.value = -20; glue.knee.value = 14; glue.ratio.value = 2.5; glue.attack.value = 0.02; glue.release.value = 0.25
    this.master.connect(glue).connect(this.limiter).connect(this.meter).connect(this.ctx.destination)
    this.decks = [new Deck(this.ctx, this.master, 'A'), new Deck(this.ctx, this.master, 'B')]
    this.amb = new Ambience(this.ctx, this.master)
    if (typeof window !== 'undefined') window.__djStats = STATS // QA only
    this.noise = makeNoise(this.ctx, 2)
    this.cross = 0.5
    this.tasks = []
    this.setCross(0.5)
    this._timer = setInterval(() => this._tick(performance.now()), 40)
  }

  /** Rising white-noise sweep (the classic DJ riser) from `at` for `dur` seconds. */
  riser(at, dur, level = 0.22) {
    const c = this.ctx, src = c.createBufferSource()
    src.buffer = this.noise; src.loop = true
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3
    bp.frequency.setValueAtTime(300, at); bp.frequency.exponentialRampToValueAtTime(8500, at + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + dur * 0.94); g.gain.linearRampToValueAtTime(0, at + dur + 0.04)
    src.connect(bp).connect(g).connect(this.master)
    src.start(at); src.stop(at + dur + 0.1)
  }
  /** The drop's hit: a falling sub-bass thump plus a short noise burst. */
  impact(at) {
    const c = this.ctx
    const o = c.createOscillator(); o.type = 'sine'
    o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.38)
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.7, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.0)
    o.connect(g).connect(this.master); o.start(at); o.stop(at + 1.1)
    const n = c.createBufferSource(); n.buffer = this.noise
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5000, at); lp.frequency.exponentialRampToValueAtTime(400, at + 0.5)
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, at); ng.gain.exponentialRampToValueAtTime(0.28, at + 0.006); ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.55)
    n.connect(lp).connect(ng).connect(this.master); n.start(at); n.stop(at + 0.7)
  }

  /** Load and analyse a track without putting it on a deck (used to scout candidates in parallel). */
  analyze(track) { return getAnalyzed(this.ctx, track) }

  _tick = (now) => {
    this.tasks = this.tasks.filter((t) => {
      const k = clamp((now - t.t0) / t.ms, 0, 1)
      try { t.fn(t.ease ? t.ease(k) : k, k); if (k >= 1) t.done?.() } catch (err) { console.error('DJ ramp failed', err); return false } // one bad task must not stop the rest
      return k < 1
    })
  }
  /** Run fn(easedProgress) every frame for `ms`. */
  ramp(ms, fn, { ease, done, delay = 0 } = {}) { this.tasks.push({ t0: performance.now() + delay, ms, fn, ease, done }) }
  clearTasks() { this.tasks = [] }

  /** Equal-power crossfade: constant perceived loudness across the whole travel. */
  setCross(x) {
    this.cross = clamp(x, 0, 1)
    glide(this.ctx, this.decks[0].xf.gain, Math.cos(this.cross * Math.PI / 2), 0.03)
    glide(this.ctx, this.decks[1].xf.gain, Math.cos((1 - this.cross) * Math.PI / 2), 0.03)
  }
  setMaster(v) { this.masterVal = v; glide(this.ctx, this.master.gain, v, 0.02) }
  async resume() { if (this.ctx.state !== 'running') await this.ctx.resume() }

  level() {
    const a = (this._lv ??= new Uint8Array(this.meter.fftSize))
    this.meter.getByteTimeDomainData(a)
    let m = 0
    for (const v of a) m = Math.max(m, Math.abs(v - 128))
    return m / 128
  }
  destroy() {
    clearInterval(this._timer)
    this.decks.forEach((d) => d.pause())
    this.amb.silence()
    for (const [k, v] of CACHE) if (v.ctx === this.ctx) CACHE.delete(k) // free this session's decoded audio
    this.ctx.close()
  }
}

export { db, clamp }
