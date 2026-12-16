/**
 * "Describe your set" parser. The idea (type what you want in plain English and get a
 * setlist) comes from the open-source AI-DJ-Mixing-System; this version is a small
 * client-side parser, so it needs no API key and nothing leaves the browser.
 *
 *   "start with Kun Faya Kun, then Tum Hi Ho, finally something for a late drive"
 *
 * Chunks that match a song in the library become the queue, in order. Mood words steer the
 * AI toward the matching stops.
 */
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

const MOODS = [
  [/\b(sad|heartbreak|heartbroken|breakup|cry|longing|miss(ing)?|lonely)\b/, 'heartbreak-longing'],
  [/\b(ghazal|ghazals|soul|poetry|poetic|late night|midnight)\b/, 'ghazals-soul'],
  [/\b(romantic|romance|love|date|sweet|crush)\b/, 'sweet-romantic'],
  [/\b(old|retro|classic|classics|nostalgia|nostalgic|90s|80s|throwback)\b/, 'nostalgic-classics'],
  [/\b(celebrat\w*|wedding|peppy|happy|cheerful|festive)\b/, 'peppy-celebratory'],
  [/\b(earphones?|commute|together|sharing)\b/, 'shared-earphones'],
  [/\b(dance|dancing|party|bollywood|club|dance floor)\b/, 'bollywood-dance-anthems'],
  [/\b(punjabi|hip hop|hiphop|trap|rap)\b/, 'punjabi-hip-hop-trap'],
  [/\b(haryanvi|desi|bass)\b/, 'haryanvi-desi-bass'],
  [/\b(international|english|global|western)\b/, 'international-bangers'],
  [/\b(edm|electronic|drop|drops|rave|techno|festival)\b/, 'bass-drops-electronic'],
  [/\b(drive|driving|road|cruise|cruising|sunset|chill)\b/, 'open-road-cruise'],
]

const SPLIT = /\s*(?:,|;|->|→|\band then\b|\bthen\b|\bafter that\b|\bfollowed by\b|\bfinally\b|\bnext\b|\bstart with\b|\bbegin with\b|\bopen with\b|\bend with\b|\bplay\b)\s*/i

export function parseSet(text, library) {
  const index = library.map((t) => ({ t, key: norm(`${t.title} ${t.artist}`), title: norm(t.title) }))
  const tracks = [], unmatched = [], slugs = new Set(), seen = new Set()
  for (const raw of text.split(SPLIT)) {
    const c = norm(raw)
    if (c.length < 2) continue
    const words = c.split(' ').filter((w) => w.length > 1)
    let best = null
    for (const e of index) {
      let score = 0
      if (e.title === c) score = 3
      else if (c.length >= 4 && e.title.includes(c)) score = 1.6 + c.length / e.title.length
      else if (c.length >= 6 && c.includes(e.title) && e.title.length >= 4) score = 1.4 + e.title.length / c.length
      else if (words.length) { const ks = new Set(e.key.split(' ')); score = words.filter((w) => ks.has(w)).length / words.length }
      if (score >= 0.8 && (!best || score > best.score)) best = { e, score }
    }
    if (best && !seen.has(best.e.t.trackId)) { seen.add(best.e.t.trackId); tracks.push(best.e.t) }
    else if (!best) {
      let moody = false
      for (const [re, slug] of MOODS) if (re.test(c)) { slugs.add(slug); moody = true }
      if (!moody) unmatched.push(raw.trim())
    }
  }
  // mood words can also sit inside a matched chunk's neighbours, e.g. "energetic party songs"
  for (const [re, slug] of MOODS) if (re.test(norm(text)) && !tracks.length) slugs.add(slug)
  return { tracks, slugs: [...slugs], unmatched }
}
