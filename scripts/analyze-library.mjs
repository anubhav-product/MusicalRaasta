// Measures tempo, key, loudness and phrase energy for every song in the library, once, so the
// AI DJ can rank the WHOLE crate by compatibility instantly instead of sampling a few at random.
// Runs the same analysis code the app uses, inside headless Chrome (it needs Web Audio's decoder).
//   npm run dev   (port 5188)   then   node scripts/analyze-library.mjs
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const BASE = process.env.BASE ?? 'http://localhost:5188'
const OUT = fileURLToPath(new URL('../src/data/dj-analysis.json', import.meta.url)) // fileURLToPath keeps spaces in the path intact
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--no-sandbox'] })
const p = await b.newPage()
p.on('pageerror', (e) => console.error('page error', e))
p.on('console', (m) => console.log(m.text()))
await p.goto(BASE + '/dj')
const result = await p.evaluate(async () => {
  const { LIBRARY } = await import('/src/dj/library.js')
  const { analyze } = await import('/src/dj/analyze.js')
  const ctx = new OfflineAudioContext(1, 44100, 44100)
  const out = {}, failed = []
  let done = 0
  const work = async (t) => {
    try {
      const buf = await ctx.decodeAudioData(await (await fetch(t.previewUrl)).arrayBuffer())
      const i = analyze(buf)
      out[t.trackId] = { b: i.bpm, f: +i.firstBeat.toFixed(3), r: +i.rms.toFixed(4), d: +i.duration.toFixed(2),
        k: { c: i.key.camelot, n: i.key.num, m: i.key.minor, q: +i.key.confidence.toFixed(2) }, e: i.phraseE.map((v) => +v.toFixed(4)), h: i.hookIdx }
    } catch (err) { failed.push(t.trackId) }
    done++; if (done % 25 === 0) console.log(`analysed ${done}/${LIBRARY.length}`)
  }
  const queue = [...LIBRARY]
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await work(queue.shift()) }))
  return { out, failed, total: LIBRARY.length }
})
fs.writeFileSync(OUT, JSON.stringify(result.out))
console.log(`done: ${Object.keys(result.out).length}/${result.total} analysed, ${result.failed.length} failed -> ${OUT}`)
await b.close()
