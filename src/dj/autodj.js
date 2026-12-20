import { clamp } from './engine.js'
import { keyClash, tonicFromCamelot } from './analyze.js'
import ANALYSIS from '../data/dj-analysis.json' // measured tempo / key / loudness for every song

/**
 * AutoMix — the "AI DJ".
 *
 * A rule-based mixing brain (not a language model, and not trained on anyone's sets). It encodes
 * mixing practice that DJs describe publicly, and it decides by measuring: every song in the
 * library has been analysed for tempo, key, loudness and phrase energy ahead of time.
 *
 * What it does, in the order a DJ thinks:
 *   1. Plays a SET, not a shuffle. Each night is cycles of eight tracks with a shape:
 *        warm-up → warm-up → build → build → build → DROP → peak → breakdown
 *      so the room is taken somewhere and brought back.
 *   2. Stays in one WORLD (the slow road or the loud road) for a whole cycle, so the vibe holds.
 *   3. Digs the whole crate for the next track: it must lock on tempo (within a few percent, or
 *      half/double time), sit in a neighbouring key, and land on the energy the shape calls for.
 *   4. Mixes on the phrase. The incoming track enters exactly where an 8-beat phrase of the
 *      outgoing one begins, on the beat grid, bass swapped so two basslines never fight.
 *   5. Builds and drops for real: a noise riser and a high-pass sweep into a hard cut, a sub
 *      impact on the downbeat, and the ambience bed ducking out for the hit.
 *   6. Never loops a bar to fill time. Every track plays forward; the blend is the only overlap.
 */
export const STYLES = {
  emotive: { label: 'Emotive bloom', inspired: 'Fred again.. — long, vocal-led layering; echo tails; a filter that opens on the incoming hook', beats: 12 },
  club: { label: 'Club blend', inspired: 'House/techno blending — phrase-matched, bass-swap at the midpoint, EQ doing the work', beats: 8 },
  drop: { label: 'Build & drop', inspired: 'Festival-style tension — a riser and high-pass sweep, a hard cut, and a sub impact on the downbeat', beats: 8 },
  fade: { label: 'Long fade', inspired: 'Radio-style fade — the old track sinks under a closing filter while the new one rises', beats: 12 },
  echo: { label: 'Echo-out cut', inspired: 'When two tempos will not lock, echo the old track out and bring the new one in clean instead of fighting drums', beats: 4 },
  blend: { label: 'Smooth blend', inspired: 'Open-format blending — tempo-matched equal-power crossfade with a bass swap', beats: 8 },
}

// The shape of a night. `e` is the energy the next track should have, as a rank (0 = calmest,
// 1 = most intense) within the current world; `into` is how the transition INTO it should feel.
const CYCLE = [
  { name: 'Warm-up', e: 0.15, into: 'soft' },
  { name: 'Warm-up', e: 0.3, into: 'soft' },
  { name: 'Build', e: 0.45, into: 'mix' },
  { name: 'Build', e: 0.62, into: 'mix' },
  { name: 'Build', e: 0.78, into: 'mix' },
  { name: 'Drop', e: 0.97, into: 'drop' },
  { name: 'Peak', e: 0.9, into: 'mix' },
  { name: 'Breakdown', e: 0.4, into: 'soft' },
]

// Ambience for each phase. level/bright/air/wet are 0..1; tc is how slowly it travels there.
const MOOD = {
  'Warm-up': { level: 0.35, bright: 0.18, air: 0.12, wet: 0.5 },
  Build: { level: 0.5, bright: 0.55, air: 0.4, wet: 0.35 },
  Drop: { level: 0.7, bright: 0.85, air: 0.25, wet: 0.2 },
  Peak: { level: 0.55, bright: 0.7, air: 0.2, wet: 0.2 },
  Breakdown: { level: 0.9, bright: 0.3, air: 0.1, wet: 0.95 },
}

const raw = (m) => m.pb * 0.5 + m.pr * 0.5

// Energy is judged against the library (a percentile), then ranked inside each world, because
// nearly every modern master is "loud" and only a relative measure can tell calm from driving.
const BPMS = Object.values(ANALYSIS).map((m) => m.b).sort((a, b) => a - b)
const RMSS = Object.values(ANALYSIS).map((m) => m.r).sort((a, b) => a - b)
const pct = (v, arr) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < v) lo = mid + 1; else hi = mid } return arr.length ? lo / arr.length : 0.5 }
export function energyOf(info) {
  if (!info) return 0.5
  if (BPMS.length > 100) return 0.5 * pct(info.bpm, BPMS) + 0.5 * pct(info.rms, RMSS)
  return clamp((info.bpm - 70) / 80, 0, 1) * 0.5 + clamp(info.rms / 0.22, 0, 1) * 0.5
}

function tempoGap(a, b) {
  let best = Infinity
  for (const m of [0.5, 1, 2]) best = Math.min(best, Math.abs(b * m - a) / a)
  return best
}

export class AutoDJ {
  constructor(engine, library, onEvent) {
    this.e = engine
    this.lib = library
    this.log = onEvent
    this.live = 0
    this.step = 0 // index of the track currently playing within the night
    this.on = false
    this.busy = false
    this.style = 'auto'
    this.played = new Set()
    this.next = null
    this.taste = (() => { try { return JSON.parse(localStorage.getItem('raasta-dj-taste') || '{}') } catch { return {} } })()
    this.segment = null // chapter slugs the human chose; null = the AI chooses the world
    this.world = null // 'within-you' | 'for-fun'
    this.vibe = null // chapter of the track now playing (for display)
    this.recentArtists = []
    this.queue = []
    this.force = null
    this.dirty = false
    this.retryAt = 0
    this.transitioning = false
    this.cur = null
    this.eta = null
    this.planStyle = null
    this.phaseName = 'Warm-up'
    this.rankCache = new Map()
    this.buildRanks()
  }

  get liveDeck() { return this.e.decks[this.live] }
  get idleDeck() { return this.e.decks[1 - this.live] }
  phaseOf(i) { return CYCLE[((i % CYCLE.length) + CYCLE.length) % CYCLE.length] }

  /** Rank every track 0..1 by energy within its own road (and within a chosen segment). */
  buildRanks() {
    const groups = new Map()
    for (const t of this.lib) {
      const m = ANALYSIS[t.trackId]; if (!m) continue
      const k = t.roadId
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push({ id: t.trackId, v: raw({ pb: pct(m.b, BPMS), pr: pct(m.r, RMSS) }) })
    }
    this.roadRank = new Map()
    for (const arr of groups.values()) { arr.sort((a, b) => a.v - b.v); arr.forEach((x, i) => this.roadRank.set(x.id, arr.length > 1 ? i / (arr.length - 1) : 0.5)) }
  }
  eRank(t) {
    if (!this.segment) return this.roadRank.get(t.trackId) ?? 0.5
    const key = [...this.segment].sort().join('|')
    let map = this.rankCache.get(key)
    if (!map) {
      const arr = this.lib.filter((x) => this.segment.has(x.chapterSlug) && ANALYSIS[x.trackId]).map((x) => ({ id: x.trackId, v: raw({ pb: pct(ANALYSIS[x.trackId].b, BPMS), pr: pct(ANALYSIS[x.trackId].r, RMSS) }) })).sort((a, b) => a.v - b.v)
      map = new Map(arr.map((x, i) => [x.id, arr.length > 1 ? i / (arr.length - 1) : 0.5])); this.rankCache.set(key, map)
    }
    return map.get(t.trackId) ?? 0.5
  }

  /**
   * Where to bring a track in. Many songs open on a quiet intro; entering there while the old track
   * leaves makes the room dip. So the cue is the first 8-beat phrase that is at least 80% as full as
   * the song's typical phrase (leaving 12 s or more of music after it), on the song's own beat grid.
   */
  cueOf(info) {
    const e = info.phraseE
    if (!e?.length) return info.firstBeat
    const med = [...e].sort((a, b) => a - b)[e.length >> 1]
    const len = 8 * 60 / info.bpm
    let k = 0
    while (k < e.length - 1 && e[k] < 0.8 * med && info.duration - (info.firstBeat + (k + 1) * len) >= 12) k++
    return info.firstBeat + k * len
  }

  async start(style = 'auto', seed) {
    await this.e.resume()
    clearInterval(this.timer)
    this.style = style
    this.on = true
    this.step = 0
    this.next = null
    this.transitioning = false
    this.played.clear()
    this.recentArtists = []
    this.chooseWorld(true)
    const d = this.e.decks[this.live]
    this.e.setCross(this.live)
    const opener = seed ?? this.rank(null, -1)[0]?.t ?? this.lib[0]
    this.say('Starting the set', `Opening the night in ${this.world === 'for-fun' ? 'the loud road' : 'the slow road'} with ${opener.title}.`)
    await d.load(opener)
    d.play(this.cueOf(d.info))
    this.played.add(opener.trackId)
    this.noteLive(opener)
    this.timer = setInterval(() => this.tick(), 250)
    this.prepare()
  }

  stop({ silence = false } = {}) {
    this.on = false
    clearInterval(this.timer)
    this.e.clearTasks()
    this.e.amb.silence()
    if (silence) {
      this.e.decks.forEach((d) => d.setFader(0))
      setTimeout(() => this.e.decks.forEach((d) => { d.pause(); d.loop = null; d.setFader(1); d.setEcho(0); d.setFilter(0.5) }), 350)
    }
  }

  say(title, detail) { this.log?.({ title, detail, t: Date.now() }) }

  /** The AI picks the world for a cycle: quiet for the small hours, livelier as the evening goes on. */
  chooseWorld(first = false) {
    if (this.segment) {
      const roads = new Set(this.lib.filter((t) => this.segment.has(t.chapterSlug)).map((t) => t.roadId))
      this.world = roads.size === 1 ? [...roads][0] : this.world ?? [...roads][0]
      return
    }
    const h = new Date().getHours()
    const pSlow = h >= 22 || h < 5 ? 0.8 : h < 11 ? 0.6 : h < 17 ? 0.45 : 0.3
    let w = Math.random() < pSlow ? 'within-you' : 'for-fun'
    if (!first && w === this.world && Math.random() < 0.45) w = w === 'within-you' ? 'for-fun' : 'within-you' // a night should travel
    this.world = w
    this.say('A new chapter of the night', `${w === 'within-you' ? 'Slow road' : 'Loud road'} for the next eight tracks — ${first ? (h >= 22 || h < 5 ? 'it suits the late hour' : 'it suits the time of day') : 'changing the mood after the breakdown'}.`)
  }

  noteLive(track) {
    this.vibe = track.chapterSlug
    const info = this.liveDeck.info, ph = this.phaseOf(this.step)
    this.phaseName = ph.name
    if (info?.key) this.e.amb.setKey(tonicFromCamelot(info.key.num, info.key.minor), info.key.minor)
    const mood = MOOD[ph.name]
    // a build keeps climbing for the whole of its tracks; the others settle in
    const lift = ph.name === 'Build' ? 0.15 : 0
    this.e.amb.setMood({ ...mood, bright: clamp(mood.bright + lift, 0, 1), level: clamp(mood.level + lift * 0.5, 0, 1) }, ph.name === 'Build' ? 8 : 3)
  }

  /** The AI learns from what you do. */
  learn(track, delta, why) {
    if (!track) return
    for (const k of [`c:${track.chapterSlug}`, `a:${track.artist}`]) this.taste[k] = clamp((this.taste[k] ?? 0) + delta, -4, 4)
    try { localStorage.setItem('raasta-dj-taste', JSON.stringify(this.taste)) } catch { /* private mode */ }
    this.say('Learning your taste', `${why} “${track.title}” — I’ll ${delta > 0 ? 'lean toward' : 'ease off'} ${track.chapterName} and ${track.artist}.`)
  }
  tasteOf(t) { return (this.taste[`c:${t.chapterSlug}`] ?? 0) * 0.5 + (this.taste[`a:${t.artist}`] ?? 0) * 0.35 }

  /** The human narrows the AI to chosen stops (empty = the AI chooses). */
  setSegment(slugs) {
    this.segment = slugs && slugs.length ? new Set(slugs) : null
    this.rankCache.clear()
    if (this.on) this.chooseWorld(true)
    this.say('Vibe changed', this.segment ? `You chose ${this.segment.size} stop${this.segment.size > 1 ? 's' : ''}; I’ll stay inside ${this.segment.size > 1 ? 'them' : 'it'}.` : 'Over to me — I’ll choose the world and shape the night.')
    this.refresh()
  }
  vibeName(slug) { return this.lib.find((t) => t.chapterSlug === slug)?.chapterName ?? slug }

  enqueue(track, learn = true) {
    if (this.queue.some((t) => t.trackId === track.trackId)) return
    this.queue.push(track)
    if (learn) this.learn(track, 0.6, 'You queued')
    this.refresh()
  }
  dequeue(id) { this.queue = this.queue.filter((t) => t.trackId !== id); this.refresh() }
  moveUp(id) { const i = this.queue.findIndex((t) => t.trackId === id); if (i > 0) { [this.queue[i - 1], this.queue[i]] = [this.queue[i], this.queue[i - 1]]; this.refresh() } }
  refresh() {
    if (!this.on || this.transitioning) return
    if (this.busy) { this.dirty = true; return }
    this.next = null
    this.prepare()
  }
  forceNow(style, skipped = false) {
    this.force = { style }
    if (skipped) this.learn(this.liveDeck.track, -0.8, 'You skipped')
  }

  /**
   * Crate digging: rank every song against what is playing now. Tempo first (can the drums lock?),
   * then key, then the energy the shape of the night calls for, then the world, then manners
   * (no artist twice in a row, similar loudness, the listener's taste).
   */
  rank(cur, offset) {
    const idx = this.step + 1 + offset
    const ph = this.phaseOf(idx)
    const drop = ph.into === 'drop'
    const curBpm = cur?.bpm ?? 0
    const curKey = cur?.info?.key
    const recent = new Set(this.recentArtists)
    const out = []
    for (const t of this.lib) {
      const m = ANALYSIS[t.trackId]
      if (!m || this.played.has(t.trackId) || m.r < 0.02) continue
      if (this.segment ? !this.segment.has(t.chapterSlug) : t.roadId !== this.world) continue
      let s = Math.abs(this.eRank(t) - ph.e) * 4
      let gap = 0, lockable = true, clash = 0
      if (cur) {
        gap = tempoGap(curBpm, m.b)
        lockable = gap <= 0.05
        const tempoCost = lockable ? gap * 10 : gap < 0.08 ? 1.2 + gap * 8 : 2.5 + Math.min(gap, 0.5) * 6
        clash = m.k.q < 0.25 ? 0.5 : keyClash(curKey, { num: m.k.n, minor: m.k.m })
        s += tempoCost * (drop ? 0.35 : 1.6) + clash * 1.8 * (drop ? 0.5 : 1)
        s += Math.min(Math.abs(Math.log((cur.info?.rms || 0.1) / m.r)), 1.2) * 0.4
        if (t.chapterSlug === cur.track?.chapterSlug) s -= 0.2
        if (t.artist === cur.track?.artist) s += 0.6
      }
      if (recent.has(t.artist)) s += 3
      s -= this.tasteOf(t) * 0.5
      s += Math.random() * 0.08
      out.push({ t, score: s, gap, e: this.eRank(t), clash, lockable })
    }
    return out.sort((a, b) => a.score - b.score)
  }

  async prepare() {
    if (this.busy || !this.on) return
    this.busy = true
    try {
      const cur = this.liveDeck
      const picked = this.queue[0]
      if (this.step % CYCLE.length === CYCLE.length - 1 && !this.segment && !picked && this.worldStep !== this.step) { this.worldStep = this.step; this.chooseWorld() } // the next track opens a new cycle (decided once)
      if (this.played.size > 0 && this.rank(cur, 0).length < 8) { // heard most of this world: start the rotation again, never stop
        this.played.clear(); if (cur.track) this.played.add(cur.track.trackId)
      }
      let best = null
      if (picked) {
        best = { t: picked, en: await this.e.analyze(picked), e: this.eRank(picked), clash: 0, fromQueue: true }
        const cm = keyClash(cur.info?.key, best.en.info.key); best.clash = cm
      } else {
        for (const r of this.rank(cur, 0).slice(0, 4)) {
          try { best = { ...r, en: await this.e.analyze(r.t) }; break } catch { /* try the next best */ }
        }
      }
      if (!best) throw new Error('nothing in the crate could be loaded')
      const idle = this.idleDeck
      if (idle.track !== best.t || !idle.info) await idle.load(best.t, best.en)
      if (!idle.info) throw new Error('the chosen track was superseded')
      const locked = idle.syncTo(cur.bpm)
      const ph = this.phaseOf(this.step + 1)
      this.next = { ...best, info: idle.info, fromQueue: !!picked, locked, phase: ph }
      this.say(
        `${picked ? 'Your pick' : 'Next'}: ${best.t.title}`,
        `${ph.name} · ${best.t.artist} · ${Math.round(idle.info.bpm)} BPM → ${locked ? `locked to ${Math.round(cur.bpm)} (pitch-safe)` : 'tempo too far to lock, so it will be cut in clean'}; key ${cur.info?.key?.camelot ?? '?'} → ${idle.info.key?.camelot ?? '?'} (${best.clash <= 0.2 ? 'harmonic match' : 'key change'}).`,
      )
    } catch (err) {
      this.say('Could not load a track', String(err?.message ?? err))
      this.next = null
      this.retryAt = Date.now() + 2500
      if (this.queue.length) this.queue.shift()
    } finally {
      this.busy = false
      if (this.dirty) { this.dirty = false; this.next = null; this.prepare() }
    }
  }

  chooseStyle(n, locked) {
    if (this.style !== 'auto') return this.style
    const into = n.phase.into
    if (into === 'drop') return 'drop'
    if (!locked) return 'echo'
    if (into === 'soft') return n.phase.name === 'Breakdown' ? 'fade' : this.world === 'within-you' ? 'emotive' : 'blend'
    return n.phase.name === 'Peak' || this.world === 'for-fun' ? 'club' : 'blend'
  }

  /** Where, in real time, the next blend should begin — always on an 8-beat phrase boundary. */
  plan(style, forced) {
    const out = this.liveDeck, now = this.e.ctx.currentTime
    const r = out.rate, bl = out.beatLen(), pos = out.position, dur = out.duration
    const len = 8 * bl
    const bounds = out.phrases(8)
    if (bounds.length) bounds.push(bounds[bounds.length - 1] + len)
    const real = (clip) => (clip - pos) / r
    if (style === 'drop') {
      const riserClip = 8 * bl
      const ok = bounds.filter((B) => B - riserClip >= pos + 0.4 && dur - B >= 2.0 * r)
      let D = forced ? bounds.find((B) => B > pos + 0.8 && dur - B >= 1.2 * r) : ok[ok.length - 1]
      if (D == null) D = bounds.find((B) => B > pos + 0.8) ?? pos + 1.2
      const riser = clamp(Math.min(riserClip, D - pos - 0.3) / r, 0.5, 8 * bl / r)
      return { style, when: now + real(D), riser, riseAt: now + real(D) - riser, T: 2.2, lead: real(D) - riser }
    }
    let T = Math.min(STYLES[style].beats * bl / r, 7)
    const ok = bounds.filter((B) => B > pos + (forced ? 0.2 : 0.6) && dur - B >= (T + 0.3) * r)
    let B = forced ? ok[0] : ok[ok.length - 1]
    if (B == null) B = bounds.find((b) => b > pos + 0.4) ?? pos + 0.4
    T = clamp(Math.min(T, (dur - B) / r - 0.2), 1.5, 7)
    return { style, when: now + real(B), T, lead: real(B) }
  }

  tick() {
    if (!this.on) return
    const out = this.liveDeck
    const now = this.e.ctx.currentTime
    if (this.transitioning) {
      if (this.cur && now - this.cur.t0 > this.cur.span + 6) { this.e.clearTasks(); this.finish(this.cur.out, this.cur.inn) }
      return
    }
    if (!this.next) { if (!this.busy && Date.now() >= this.retryAt) this.prepare(); return }
    if (!out.playing) { const p = this.plan('echo', true); p.when = now + 0.1; p.lead = 0.1; this.transition(p); return } // the live track ended: go straight in
    const forced = !!this.force
    const style = forced && this.force.style !== 'auto' ? this.force.style : this.chooseStyle(this.next, this.next.locked)
    const p = this.plan(style, forced)
    this.eta = Math.max(0, p.lead - 0.8)
    this.planStyle = style
    if (forced || p.lead <= 1.1) this.transition(p)
  }

  transition(p) {
    const e = this.e, out = this.liveDeck, inn = this.idleDeck, n = this.next
    let { style, when, T } = p
    const forced = !!(this.force?.style && this.force.style !== 'auto')
    this.transitioning = true
    this.force = null
    if (n.fromQueue) this.queue.shift()
    this.next = null

    const lockedNow = inn.syncTo(out.bpm) // re-check against the tempo the live deck has right now
    if (!lockedNow && !forced && style !== 'echo' && style !== 'drop') { style = 'echo'; T = Math.min(T, 4 * out.beatLen() / out.rate) }
    const now = e.ctx.currentTime
    const span = style === 'drop' ? p.lead + 2.4 : p.lead + T
    this.cur = { out, inn, t0: now, T, span }
    inn.setFader(1); inn.setEq('low', 0); inn.setEq('mid', 0); inn.setEq('high', 0)
    const from = this.live
    const x = (k) => (from === 0 ? k : 1 - k)
    const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10) // smootherstep
    const delayMs = Math.max(0, (when - now) * 1000)
    this.say(STYLES[style].label, `${n.phase.name} · ${STYLES[style].inspired}. ${style === 'drop' ? `Riser ${Math.round(p.riser)}s into the cut` : `${T.toFixed(1)}s overlap`} across ${Math.round(out.bpm)} BPM.`)

    inn.play(this.cueOf(inn.info), when)
    const done = () => this.finish(out, inn)

    if (style === 'drop') {
      // build: a riser and a closing-in high-pass sweep on the outgoing track, ambience opening up
      const riseMs = p.riser * 1000, riseDelay = Math.max(0, (p.riseAt - now) * 1000)
      e.riser(Math.max(p.riseAt, now), p.riser)
      inn.setDuck('low', true)
      e.ramp(riseMs, (k) => { out.setFilter(0.5 + 0.42 * k); out.setEcho(0.15 + 0.7 * k * k) }, { delay: riseDelay })
      e.amb.setMood({ level: 0.75, bright: 1, air: 0.7, wet: 0.2 }, Math.max(0.4, p.riser * 0.5))
      // the hit: ambience ducks out, sub impact, hard cut to the new track
      setTimeout(() => e.amb.duck(900), Math.max(0, delayMs - 60))
      e.impact(Math.max(when, now))
      e.ramp(2200, (k) => {
        e.setCross(x(clamp(k * 18, 0, 1))) // ~120 ms hard swap
        out.setEcho(0.85 * (1 - k)); out.setFilter(0.92)
        if (k > 0.25) inn.setDuck('low', false)
      }, { delay: delayMs, done })
      return
    }

    if (style === 'echo') {
      // unlocked tempos: never let two drum patterns run together — echo the old one out, bring the new one in clean
      inn.setDuck('low', true); inn.setFilter(0.55)
      e.ramp(T * 1000, (k) => {
        e.setCross(x(ease(clamp(k * 1.4, 0, 1))))
        out.setEcho(clamp(k / 0.4, 0, 1) * 0.85); out.setFilter(0.5 + 0.3 * k)
        inn.setFilter(0.55 - 0.05 * clamp(k / 0.5, 0, 1))
        if (k > 0.3) inn.setDuck('low', false)
      }, { delay: delayMs, done })
      return
    }

    // locked styles: equal-power crossfade with a bass swap (one low end at a time)
    inn.setDuck('low', true)
    if (style === 'emotive') inn.setFilter(0.8)
    e.ramp(T * 1000, (k) => {
      e.setCross(x(ease(k)))
      if (k >= 0.5) { inn.setDuck('low', false); out.setDuck('low', true) }
      if (style === 'emotive') { out.setEcho(clamp((k - 0.3) / 0.7, 0, 1) * 0.7); out.setFilter(0.5 - 0.2 * clamp((k - 0.4) / 0.6, 0, 1)); inn.setFilter(0.8 - 0.3 * clamp(k / 0.7, 0, 1)) }
      else if (style === 'fade') { out.setFilter(0.5 - 0.3 * k); out.setEcho(0.5 * k) }
      else if (style === 'club') out.setEq('high', -10 * k)
      else { out.setEq('mid', -7 * k); inn.setEq('mid', -7 * (1 - k)) }
    }, { delay: delayMs, done })
  }

  finish(out, inn) {
    out.loop = null; out.pause(); out.setFilter(0.5); out.setEcho(0)
    ;['low', 'mid', 'high'].forEach((b) => { out.setKill(b, false); out.setDuck(b, false); out.setEq(b, 0) })
    inn.setFilter(0.5); inn.setDuck('low', false)
    this.live = inn === this.e.decks[0] ? 0 : 1
    this.e.setCross(this.live)
    this.played.add(inn.track.trackId)
    this.recentArtists = [inn.track.artist, ...this.recentArtists].slice(0, 4)
    this.step++
    this.transitioning = false
    this.cur = null
    this.noteLive(inn.track)
    this.prepare()
  }
}
