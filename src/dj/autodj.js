import { clamp } from './engine.js'
import { keyClash } from './analyze.js'

/**
 * AutoMix — the "AI DJ".
 *
 * This is a rule-based mixing brain, not a language model and not something trained on
 * recordings of any DJ. It encodes mixing practices that top DJs have described publicly
 * and that are the standard craft of the trade, and it makes those decisions by actually
 * measuring the two tracks (tempo, phase, loudness) in your browser:
 *
 *   • Pick by tempo + energy, not by genre. Stay within a few percent of the current BPM
 *     (or half/double time) and follow an energy arc: warm-up → build → peak → release.
 *   • Mix on the beat grid. The incoming track is started on the outgoing track's next
 *     beat with its tempo matched, so drums lock instead of flamming.
 *   • Never let two basslines fight. Bass-swap: one low end at a time.
 *   • Use the transition the moment calls for — a long emotional bloom, a club blend, or
 *     a build-and-drop — rather than one crossfade for everything.
 */
export const STYLES = {
  emotive: {
    label: 'Emotive bloom',
    inspired: 'Fred again.. — long, vocal-led layering; echo tails; a filter that opens on the incoming hook',
    beats: 16,
  },
  club: {
    label: 'Club blend',
    inspired: 'House/techno blending — phrase-matched, bass-swap at the midpoint, EQ doing the work',
    beats: 12,
  },
  drop: {
    label: 'Build & drop',
    inspired: 'Festival-style tension — high-pass the outgoing track, echo it out, hit the new one on the downbeat',
    beats: 8,
  },
  fade: {
    label: 'Long fade',
    inspired: 'Radio-style fade — the old track sinks under a closing filter while the new one rises',
    beats: 16,
  },
  echo: {
    label: 'Echo-out cut',
    inspired: 'When two tempos will not lock, a DJ echoes the old track out and drops the new one on a clean beat instead of fighting drums',
    beats: 8,
  },
  blend: {
    label: 'Smooth blend',
    inspired: 'Open-format blending — tempo-matched equal-power crossfade with a mid carve',
    beats: 8,
  },
}

// Genre rules: each stop has a house style for being mixed into, the way a DJ changes
// approach between a ghazal, a Bollywood floor-filler and a bass drop.
const GENRE_STYLE = {
  'ghazals-soul': 'emotive', 'heartbreak-longing': 'emotive', 'nostalgic-classics': 'fade',
  'sweet-romantic': 'blend', 'shared-earphones': 'blend', 'open-road-cruise': 'blend',
  'peppy-celebratory': 'club', 'bollywood-dance-anthems': 'club', 'international-bangers': 'club',
  'punjabi-hip-hop-trap': 'drop', 'haryanvi-desi-bass': 'drop', 'bass-drops-electronic': 'drop',
}

const ARC = [0.35, 0.5, 0.65, 0.8, 0.92, 0.8, 0.55]

export function energyOf(info) {
  if (!info) return 0.5
  const tempo = clamp((info.bpm - 70) / 80, 0, 1)
  const loud = clamp(info.rms / 0.22, 0, 1)
  return tempo * 0.5 + loud * 0.5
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
    this.step = 0
    this.on = false
    this.busy = false
    this.style = 'auto'
    this.played = new Set()
    this.next = null
    this.taste = (() => { try { return JSON.parse(localStorage.getItem('raasta-dj-taste') || '{}') } catch { return {} } })()
    this.segment = null // Set of chapter slugs the human chose; null = the AI chooses the vibe
    this.vibe = null // the stop the AI is currently focused on (AI-chosen mode)
    this.vibeTracks = 0 // how many tracks it has stayed on this vibe
    this.recentArtists = []
    this.energyOf = (() => { const m = new Map(), c = new Map(); for (const t of this.lib) { m.set(t.chapterSlug, (m.get(t.chapterSlug) ?? 0) + (t.moodEnergy ?? 0.5)); c.set(t.chapterSlug, (c.get(t.chapterSlug) ?? 0) + 1) } return new Map([...m].map(([k, v]) => [k, v / c.get(k)])) })()
    this.queue = [] // tracks the human has chosen to play next, in order
    this.force = null // {style} when the human presses Blend/Drop now
    this.dirty = false
    this.retryAt = 0
    this.loopsDone = 0
    this.phrase = 0
    this.lastHopAt = 0
    this.cur = null
    this.exitPhrase = null
    this.eta = null
    this.planStyle = null
    this.transitioning = false
    this.setLength = 0 // seconds each track is allowed to run before the blend begins
    this.liveSince = 0
  }

  get liveDeck() { return this.e.decks[this.live] }
  get idleDeck() { return this.e.decks[1 - this.live] }

  async start(style = 'auto', seed) {
    await this.e.resume()
    clearInterval(this.timer)
    this.style = style
    this.on = true
    this.step = 0
    this.next = null
    this.transitioning = false
    this.played.clear()
    const d = this.e.decks[this.live]
    this.e.setCross(this.live)
    this.say('Starting the set', seed ? `Opening with ${seed.title}.` : 'Choosing an opener from the warm-up end of the library.')
    if (!d.track || d.track !== seed) await d.load(seed ?? this.pick(null, ARC[0], 1)[0])
    d.play(d.info.hookStart ?? d.info.firstBeat)
    this.liveSince = this.e.ctx.currentTime
    this.played.add(d.track.trackId)
    this.timer = setInterval(() => this.tick(), 250)
    this.prepare()
  }

  /** Stop mixing. With `silence`, fade both decks out and pause them (the Stop button); without, the music carries on under manual control. */
  stop({ silence = false } = {}) {
    this.on = false
    clearInterval(this.timer)
    this.e.clearTasks()
    if (silence) {
      this.e.decks.forEach((d) => d.setFader(0))
      setTimeout(() => this.e.decks.forEach((d) => { d.pause(); d.loop = null; d.setFader(1); d.setEcho(0); d.setFilter(0.5) }), 350)
    }
  }

  /** The AI learns from what you do: skips count against a stop and an artist, queued picks for them. */
  learn(track, delta, why) {
    if (!track) return
    for (const k of [`c:${track.chapterSlug}`, `a:${track.artist}`]) this.taste[k] = clamp((this.taste[k] ?? 0) + delta, -4, 4)
    try { localStorage.setItem('raasta-dj-taste', JSON.stringify(this.taste)) } catch { /* private mode */ }
    this.say('Learning your taste', `${why} “${track.title}” — I’ll ${delta > 0 ? 'lean toward' : 'ease off'} ${track.chapterName} and ${track.artist}.`)
  }
  tasteOf(t) { return (this.taste[`c:${t.chapterSlug}`] ?? 0) * 0.5 + (this.taste[`a:${t.artist}`] ?? 0) * 0.35 }

  /** Choose the vibe: the chapter slugs the AI draws from (empty/null = everything). */
  setSegment(slugs) {
    this.segment = slugs && slugs.length ? new Set(slugs) : null
    this.vibe = null; this.vibeTracks = 0
    this.say('Vibe changed', this.segment ? `You chose ${this.segment.size} stop${this.segment.size > 1 ? 's' : ''}; I’ll stay inside ${this.segment.size > 1 ? 'them' : 'it'}.` : 'Over to me — I’ll choose the vibe and move it as the night builds.')
    this.refresh()
  }

  vibeName(slug) { return this.lib.find((t) => t.chapterSlug === slug)?.chapterName ?? slug }

  /**
   * AI-chosen vibe. It opens on the mood that suits the hour (late night → quiet, evening →
   * lively), then moves to the stop whose energy fits where the night is going, staying a few
   * tracks on each so the music stays coherent instead of hopping around.
   */
  steerVibe(target) {
    const slugs = [...this.energyOf.keys()]
    const nearest = (e, skip) => slugs.filter((x) => x !== skip).sort((a, b) => Math.abs(this.energyOf.get(a) - e) - Math.abs(this.energyOf.get(b) - e))[0]
    if (!this.vibe) {
      const h = new Date().getHours()
      const start = h >= 22 || h < 5 ? 0.25 : h < 11 ? 0.5 : h < 17 ? 0.55 : 0.7
      this.vibe = nearest(start + (Math.random() - 0.5) * 0.12)
      this.vibeTracks = 0
      this.say(`Vibe: ${this.vibeName(this.vibe)}`, `Opening on ${this.vibeName(this.vibe)} — it suits ${h >= 22 || h < 5 ? 'the late hour' : h < 11 ? 'the morning' : h < 17 ? 'the afternoon' : 'the evening'}.`)
    } else if (this.vibeTracks >= 3 && Math.abs(this.energyOf.get(this.vibe) - target) > 0.15) {
      const nx = nearest(target, this.vibe)
      this.say(`Vibe: ${this.vibeName(nx)}`, `The night is ${target > this.energyOf.get(this.vibe) ? 'building' : 'settling'}, so I’m moving from ${this.vibeName(this.vibe)} to ${this.vibeName(nx)}.`)
      this.vibe = nx; this.vibeTracks = 0
    }
    // draw from the chosen vibe plus its closest neighbour in energy, for variety without whiplash
    const pool = new Set([this.vibe, nearest(this.energyOf.get(this.vibe), this.vibe)])
    return pool
  }

  enqueue(track, learn = true) {
    if (this.queue.some((t) => t.trackId === track.trackId)) return
    this.queue.push(track)
    if (learn) this.learn(track, 0.6, 'You queued')
    this.refresh()
  }
  dequeue(id) { this.queue = this.queue.filter((t) => t.trackId !== id); this.refresh() }
  moveUp(id) {
    const i = this.queue.findIndex((t) => t.trackId === id)
    if (i > 0) { [this.queue[i - 1], this.queue[i]] = [this.queue[i], this.queue[i - 1]]; this.refresh() }
  }
  /** The human's pick always beats the DJ's: re-plan the next track if the queue changed. */
  refresh() {
    if (!this.on || this.transitioning) return
    if (this.busy) { this.dirty = true; return }
    this.next = null
    this.prepare()
  }
  /** Human override: start the blend right now, optionally in a specific style. */
  forceNow(style, skipped = false) {
    this.force = { style }
    if (skipped) this.learn(this.liveDeck.track, -0.8, 'You skipped')
  }

  say(title, detail) { this.log?.({ title, detail, t: Date.now() }) }

  pick(cur, target, n = 6) {
    const vibePool = this.segment ? null : this.steerVibe(target)
    const inSeg = (t) => (this.segment ? this.segment.has(t.chapterSlug) : vibePool.has(t.chapterSlug))
    let pool = this.lib.filter((t) => inSeg(t) && !this.played.has(t.trackId))
    if (pool.length < 4) { // heard most of this vibe: start the rotation again, never stop
      this.played.clear(); if (this.liveDeck.track) this.played.add(this.liveDeck.track.trackId)
      pool = this.lib.filter((t) => inSeg(t) && !this.played.has(t.trackId))
    }
    if (!pool.length) pool = this.lib.filter((t) => !this.played.has(t.trackId))
    const recent = new Set(this.recentArtists)
    const scored = pool.map((t) => {
      let s = Math.random() * 0.35 // a human has taste; ties shouldn't be deterministic
      if (cur) {
        if (t.artist === cur.artist) s += 3
        if (t.roadId !== cur.roadId) s += 0.25 // gentle pull to stay in one world
        if (t.chapterSlug === cur.chapterSlug) s -= 0.2
      }
      s += Math.abs((t.moodEnergy ?? 0.5) - target) * 1.2
      if (recent.has(t.artist)) s += 2 // no artist twice inside a few tracks
      if (!this.segment && t.chapterSlug === this.vibe) s -= 0.4 // stay with the chosen vibe
      s -= this.tasteOf(t) * 0.6
      return { t, s }
    })
    return scored.sort((a, b) => a.s - b.s).slice(0, n).map((x) => x.t)
  }

  /** Load the best next track onto the idle deck, measured rather than guessed. */
  async prepare() {
    if (this.busy || !this.on) return
    this.busy = true
    try {
      const cur = this.liveDeck
      const target = ARC[(this.step + 1) % ARC.length]
      const picked = this.queue[0]
      const cands = picked ? [picked] : this.pick(cur.track, target, 8)
      // Scout every candidate at once (fetch and decode run in parallel), then judge them from the
      // analysis. Doing this one by one took longer than a short clip lasts and could leave silence.
      const scouted = (await Promise.allSettled(cands.map((t) => this.e.analyze(t).then((en) => ({ t, info: en.info, en }))))).filter((r) => r.status === 'fulfilled').map((r) => r.value)
      if (!scouted.length) throw new Error('none of the candidates could be loaded')
      let best = null
      for (const { t, info, en } of scouted) {
        const gap = tempoGap(cur.bpm, info.bpm)
        const e = energyOf(info)
        const clash = keyClash(cur.info?.key, info.key)
        const loud = Math.abs(Math.log((cur.info?.rms || 0.1) / Math.max(info.rms, 0.01))) // very different loudness = a different mastering era
        const score = gap * 14 + Math.abs(e - target) * 1.5 + clash * 1.4 + Math.min(loud, 1.2) * 0.5 + (info.rms < 0.03 ? 2 : 0)
        if (!best || score < best.score) best = { t, score, gap, e, clash, en }
      }
      const idle = this.idleDeck
      if (idle.track !== best.t || !idle.info) await idle.load(best.t, best.en)
      if (!idle.info) throw new Error('the chosen track was superseded')
      const locked = idle.syncTo(cur.bpm)
      this.next = { ...best, info: idle.info, curE: energyOf(cur.info), fromQueue: !!picked, locked }
      this.say(
        `${picked ? 'Your pick' : 'Next'}: ${best.t.title}`,
        `${best.t.artist} · ${Math.round(idle.info.bpm)} BPM · hook at ${Math.floor(idle.info.hookStart / 60)}:${String(Math.floor(idle.info.hookStart % 60)).padStart(2, '0')} → ${locked ? `locked to ${Math.round(cur.bpm)} (pitch-safe)` : 'too far to lock without chipmunk-ing the vocals, so it will be blended by ear'}; key ${cur.info?.key?.camelot ?? '?'} → ${idle.info.key?.camelot ?? '?'} (${best.clash <= 0.2 ? 'harmonic match' : 'key change'}); energy ${(best.e * 100).toFixed(0)}% vs target ${(target * 100).toFixed(0)}%.`,
      )
    } catch (err) {
      this.say('Could not load a track', String(err?.message ?? err))
      this.next = null
      this.retryAt = Date.now() + 2500
      if (this.queue.length) this.queue.shift() // a pick that will not decode must not wedge the set
    } finally {
      this.busy = false
      if (this.dirty) { this.dirty = false; this.next = null; this.prepare() }
    }
  }

  chooseStyle(n) {
    if (this.style !== 'auto') return this.style
    if (!n.locked) return 'echo' // no beat lock: never overlap clashing drums — echo out, then enter clean
    const rise = n.e - n.curE
    if (rise > 0.18) return 'drop'
    const g = GENRE_STYLE[n.t.chapterSlug]
    if (g) return g
    if (n.curE > 0.65 && n.e > 0.65) return 'club'
    if (n.curE < 0.5 && n.e < 0.55) return 'emotive'
    return 'blend'
  }

  tick() {
    if (!this.on) return
    const out = this.liveDeck
    const now = this.e.ctx.currentTime

    // Watchdog: a blend that has overrun its time (e.g. a throttled background tab) is finished.
    if (this.transitioning) {
      if (this.cur && now - this.cur.t0 > this.cur.T + 6) { this.e.clearTasks(); this.finish(this.cur.out, this.cur.inn) }
      return
    }
    if (!this.next) {
      // The next track is not ready yet and this one is nearly out: hold on its last phrase
      // (crossfaded) rather than let the music stop. The blend starts the moment the next is ready.
      if (out.playing && !out.loop) {
        const rem = (out.duration - out.position) / out.rate, w = out.phrases(8)
        if (rem < 7 && rem > 1.2 && w.length) {
          const pos = out.position
          let k = w.findIndex((x) => x > pos + 0.4)
          const idx = k < 0 ? w.length - 1 : k
          const at = k < 0 ? now + 0.1 : now + Math.max(0.05, (w[idx] - pos) / out.rate)
          out.hop(w[idx], 8, at); this.phrase = idx; this.loopsDone = 0; this.lastHopAt = at
          this.say('Holding the groove', 'The next track is still being lined up, so I’m holding this phrase for a moment rather than letting the music stop.')
        }
      }
      // already holding: keep re-joining the same phrase at each boundary (crossfaded) until the next is ready
      if (out.playing && out.loop) {
        const left = (out.loop.end - out.position) / out.rate
        if (left < 0.4 && left > 0.03 && now > this.lastHopAt + 0.5) { const at = now + left; this.lastHopAt = at; out.hop(out.loop.start, 8, at) }
      }
      if (!this.busy && Date.now() >= this.retryAt) this.prepare()
      return
    }

    // The live track ran out (or never started): go straight to the next one.
    if (!out.playing) { this.transition('blend', 4); return }

    const style = this.force?.style && this.force.style !== 'auto' ? this.force.style : this.chooseStyle(this.next)
    const spec = STYLES[style]
    const beatSec = 60 / out.bpm
    const remaining = (out.duration - out.position) / out.rate
    const T = out.loop ? clamp(spec.beats * beatSec, 8, 18) : clamp(Math.min(spec.beats * beatSec, remaining - 0.8), 4, 14)
    const elapsed = now - this.liveSince

    // A 30-second clip is stretched the way a DJ stretches a short loop: lock a phrase,
    // ride it, then hop to the next phrase of the song every couple of bars so the set keeps
    // moving instead of repeating one bar. The loop stays on through the blend.
    const wins = out.phrases(8)
    if (!out.loop && wins.length && this.setLength > out.duration / out.rate && remaining < 14 && remaining > 3) {
      const pos = out.position
      let k = wins.findIndex((w) => w > pos + 0.4)
      if (k < 0) k = wins.length - 1
      const at = now + Math.max(0.05, (wins[k] - pos) / out.rate)
      if (at - now < remaining - 0.6 || k === wins.length - 1) {
        out.hop(wins[k], 8, at)
        this.phrase = k; this.loopsDone = 0; this.lastHopAt = at
        this.say('Riding the groove', `Locked an 8-beat phrase and will keep moving through the track for about ${Math.round(this.setLength / 60 * 10) / 10} min.`)
      }
    }
    if (out.loop && wins.length > 1) {
      const left = (out.loop.end - out.position) / out.rate
      if (left < 0.4 && left > 0.03 && now > this.lastHopAt + 0.5) {
        this.loopsDone++
        const at = now + left
        this.lastHopAt = at
        const change = this.loopsDone % 2 === 0
        if (change) this.phrase = this.exitPhrase != null && this.exitPhrase < wins.length ? this.exitPhrase : (this.phrase + 1) % wins.length
        out.hop(wins[this.phrase], 8, at) // either the next phrase, or this one again — always crossfaded
        if (change) {
          // a short echo throw on each phrase change, like a hand on the effects knob
          out.setEcho(0.55)
          this.e.ramp(1400, (k) => out.setEcho(0.55 * (1 - k)))
        }
      }
    }
    // Breakdown exit: a DJ leaves a track on a quiet phrase, not mid-peak. A little before the
    // blend is due, pick the quietest phrase of the clip and head for it.
    const pe = out.info.phraseE
    if (out.loop && pe && pe.length > 1 && this.exitPhrase == null && elapsed >= this.setLength - T - 16) {
      this.exitPhrase = pe.indexOf(Math.min(...pe))
      this.say('Lining up the exit', 'Heading for the quietest phrase of this track — the breakdown — to blend out of.')
    }
    // tension build as the set length runs down
    if (out.loop) out.setFilter(Math.min(0.62, 0.5 + Math.max(0, elapsed - 25) * 0.0012))

    this.eta = out.loop ? Math.max(0, this.setLength - T - elapsed) : Math.max(0, remaining - T - 1.2)
    this.planStyle = style
    const atExit = this.exitPhrase == null || this.phrase === this.exitPhrase || elapsed >= this.setLength - T + 14
    const due = this.force || (out.loop ? elapsed >= this.setLength - T && atExit : remaining <= T + 1.2)
    if (due) this.transition(style, T)
  }

  transition(style, T) {
    const e = this.e
    const out = this.liveDeck
    const inn = this.idleDeck
    const n = this.next
    const forced = !!(this.force?.style && this.force.style !== 'auto')
    this.transitioning = true
    this.force = null
    if (n.fromQueue) this.queue.shift()
    this.next = null

    // Lock the grids: start the incoming track on the outgoing track's next beat.
    const bl = out.beatLen()
    const pos = out.position
    const toBeat = (Math.ceil((pos - out.info.firstBeat) / bl) * bl + out.info.firstBeat - pos) / out.rate
    const lead = style === 'drop' ? Math.max(0.5, T - 0.3) : 0.12
    let when = e.ctx.currentTime + lead + toBeat
    if (style === 'drop') { // land on a beat near the end of the build
      const beatReal = bl / out.rate
      when = e.ctx.currentTime + toBeat + Math.floor((T - toBeat) / beatReal) * beatReal
    }
    if (out.loop) { // phrase-aligned: the new track enters exactly where the current phrase restarts
      const phraseReal = (out.loop.end - out.loop.start) / out.rate
      const left = Math.max(0.1, (out.loop.end - out.position) / out.rate)
      when = e.ctx.currentTime + left + (style === 'drop' ? Math.max(0, Math.floor((T - left) / phraseReal)) * phraseReal : 0)
    }
    this.exitPhrase = null
    // re-check the beat lock against the tempo the live deck has right now (it may still be easing home)
    const lockedNow = inn.syncTo(out.bpm)
    if (!lockedNow && !forced && style !== 'echo' && style !== 'fade') { style = 'echo'; T = clamp(STYLES.echo.beats * (60 / out.bpm), 4, 14) }
    this.cur = { out, inn, t0: this.e.ctx.currentTime, T }
    inn.setFader(1); inn.setEq('low', 0); inn.setEq('mid', 0); inn.setEq('high', 0)
    const from = this.live
    const x = (k) => (from === 0 ? k : 1 - k)
    const ms = T * 1000

    this.say(`${STYLES[style].label}`, `${STYLES[style].inspired}. ${Math.round(T)}s across ${Math.round(out.bpm)} BPM.`)

    const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10) // smootherstep: no kink at either end
    if (style === 'emotive') {
      inn.setFilter(0.85); inn.setDuck('low', true)
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        e.setCross(x(ease(k)))
        out.setEcho(clamp((k - 0.3) / 0.7, 0, 1) * 0.8)
        out.setFilter(0.5 - clamp((k - 0.45) / 0.55, 0, 1) * 0.25)
        inn.setFilter(0.85 - 0.35 * clamp(k / 0.7, 0, 1))
        if (k > 0.55) { inn.setDuck('low', false); out.setDuck('low', true) }
      }, { done: () => this.finish(out, inn) })
    } else if (style === 'club') {
      inn.setDuck('low', true)
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        e.setCross(x(ease(k)))
        if (k >= 0.5) { inn.setDuck('low', false); out.setDuck('low', true) }
        out.setEq('high', -10 * k)
      }, { done: () => this.finish(out, inn) })
    } else if (style === 'drop') {
      e.setCross(x(0)); inn.setDuck('low', true)
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        out.setFilter(0.5 + 0.45 * k)
        out.setEcho(0.25 + 0.6 * k)
        if (k > 0.94) { e.setCross(x(1)); inn.setDuck('low', false) }
      }, { done: () => this.finish(out, inn) })
    } else if (style === 'echo') {
      // out: echo tail + closing filter underneath; in: enters on the beat at near-full level with
      // only a soft bass duck that lifts early, so the level never sags through the handoff
      inn.setDuck('low', true); inn.setFilter(0.55)
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        e.setCross(x(ease(clamp(k * 1.5, 0, 1))))
        out.setEcho(clamp(k / 0.5, 0, 1) * 0.85)
        out.setFilter(0.5 - 0.18 * k)
        inn.setFilter(0.55 - 0.05 * clamp(k / 0.5, 0, 1))
        if (k > 0.3) inn.setDuck('low', false)
      }, { done: () => this.finish(out, inn) })
    } else if (style === 'fade') {
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        e.setCross(x(ease(k)))
        out.setFilter(0.5 - 0.3 * k)
        out.setEcho(0.5 * k)
      }, { done: () => this.finish(out, inn) })
    } else {
      inn.play(inn.info.hookStart ?? inn.info.firstBeat, when)
      e.ramp(ms, (k) => {
        e.setCross(x(ease(k)))
        out.setEq('mid', -8 * k); inn.setEq('mid', -8 * (1 - k))
      }, { done: () => this.finish(out, inn) })
    }
  }

  finish(out, inn) {
    out.loop = null; out.pause(); out.setFilter(0.5); out.setEcho(0)
    ;['low', 'mid', 'high'].forEach((b) => { out.setKill(b, false); out.setDuck(b, false); out.setEq(b, 0) })
    inn.setFilter(0.5); inn.setDuck('low', false)
    this.live = inn === this.e.decks[0] ? 0 : 1
    this.e.setCross(this.live)
    this.played.add(inn.track.trackId)
    this.recentArtists = [inn.track.artist, ...this.recentArtists].slice(0, 4)
    if (!this.segment) this.vibeTracks++
    this.step++
    this.transitioning = false
    this.cur = null
    // Gradual tempo return: the incoming track was nudged to match, so ease it back to its
    // natural speed (and natural pitch) over the next while, the way a DJ rides the pitch fader home.
    const r0 = inn.rate
    if (Math.abs(r0 - 1) > 0.002) this.e.ramp(22000, (k) => { if (inn.playing) inn.setRate(r0 + (1 - r0) * k, 0.1) })
    this.loopsDone = 0; this.phrase = 0
    this.liveSince = this.e.ctx.currentTime
    this.prepare()
  }
}
