import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { chapterThumbs, getRoad, hindiFor, typeFor } from '../lib/roads.js'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

const rise = (reduced, i = 0) => ({
  initial: reduced ? { opacity: 0 } : { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-6% 0px' },
  transition: { delay: i * 0.07, duration: 0.7, ease: [0.22, 1, 0.36, 1] },
})

/** The map of one road: a hero, then every stop as a card you can walk straight into. */
export default function RoadIndex({ roadId }) {
  const road = getRoad(roadId)
  const reduced = usePrefersReducedMotion()
  const type = typeFor(roadId)
  const total = road.chapters.reduce((n, c) => n + c.songs.length, 0)
  const first = road.chapters[0]
  const fan = road.chapters.slice(0, 3).map((c) => chapterThumbs(roadId, c.slug)[1] ?? chapterThumbs(roadId, c.slug)[0])

  return (
    <main className="relative min-h-svh bg-ink pb-24 text-paper">
      <section className="relative overflow-hidden pb-16 pt-6 sm:pb-24">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-[34rem] w-[34rem] rounded-full bg-gold/[0.08] blur-3xl" />
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <Link to="/" state={{ direction: 'back' }} className="inline-flex rounded-full border border-white/15 px-4 py-2 text-[12px] text-paper/75 transition hover:bg-white/10">← Musical Raasta</Link>
          <div className="mt-14 grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <motion.p {...rise(reduced)} className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em]">
                {road.tagline} <span className="h-1 w-8 rounded-full bg-gold" />
              </motion.p>
              <motion.h1 {...rise(reduced, 1)} className={`mt-5 text-[clamp(3.2rem,9vw,7rem)] ${type.heading}`}>
                {road.title}<span className="text-gold">.</span>
              </motion.h1>
              {road.id === 'within-you' && <motion.p {...rise(reduced, 2)} lang="hi" className="mt-3 font-deva text-3xl text-gold">अपने भीतर</motion.p>}
              <motion.p {...rise(reduced, 3)} className="mt-6 max-w-xl text-lg leading-relaxed text-paper/65">{road.blurb}</motion.p>
              <motion.div {...rise(reduced, 4)} className="mt-9 flex flex-wrap items-center gap-6">
                <Link to={`${road.base}/${first.slug}`} state={{ direction: 'forward' }} className="inline-flex items-center gap-2 rounded-full bg-gold px-7 py-3.5 text-sm font-semibold text-ink transition hover:-translate-y-0.5">Start the drive →</Link>
                <p className="text-sm text-paper/50"><b className="text-paper">{road.chapters.length}</b> stops · <b className="text-paper">{total}</b> songs</p>
              </motion.div>
            </div>
            <motion.div {...rise(reduced, 2)} className="relative mx-auto h-[22rem] w-full max-w-md sm:h-[26rem]" aria-hidden>
              {fan.map((src, i) => (
                <img key={src} src={src} alt="" className="absolute h-[78%] w-[62%] rounded-[2rem] object-cover shadow-2xl ring-1 ring-white/10"
                  style={{ left: `${i * 18}%`, top: `${[6, 14, 2][i]}%`, transform: `rotate(${[-7, 4, 11][i]}deg)`, zIndex: i }} />
              ))}
              <span className="absolute -bottom-2 right-0 z-10 grid h-24 w-24 rotate-12 place-items-center rounded-full bg-gold text-center text-[10px] font-extrabold uppercase leading-tight tracking-wider text-ink">Take<br />the<br />road</span>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 sm:px-8">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">The stops</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {road.chapters.map((c, i) => {
            const img = chapterThumbs(roadId, c.slug)
            const wide = i % 3 === 0
            return (
              <motion.li key={c.slug} {...rise(reduced, (i % 3) * 0.5)} className={wide ? 'lg:col-span-4' : 'lg:col-span-2'}>
                <Link to={`${road.base}/${c.slug}`} state={{ direction: 'forward' }}
                  className={`group relative block overflow-hidden rounded-[2rem] ${wide ? 'aspect-[16/9] sm:aspect-[2/1]' : 'aspect-[4/5] sm:aspect-[4/3] lg:aspect-[4/5]'}`}>
                  <img src={img[wide ? 2 : 0] ?? img[0]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-transparent" />
                  <span className="absolute left-5 top-5 font-sans-bold text-sm font-extrabold text-gold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="absolute right-5 top-5 rounded-full bg-ink/60 px-3 py-1 text-[11px] text-paper/80 backdrop-blur">{c.songs.length} songs</span>
                  <div className="absolute inset-x-6 bottom-6">
                    {hindiFor(c.slug) && <p lang="hi" className="font-deva text-lg text-gold">{hindiFor(c.slug)}</p>}
                    <h3 className={`text-3xl sm:text-4xl ${type.heading}`}>{c.name}</h3>
                    <p className="mt-2 line-clamp-2 max-w-md text-sm leading-relaxed text-paper/60">{c.description}</p>
                    <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-[12px] font-semibold text-ink opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">Enter →</span>
                  </div>
                </Link>
              </motion.li>
            )
          })}
        </ol>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8 text-sm text-paper/50">
          <span>Skip ahead?</span>
          <Link to={`${road.base}/end`} className="rounded-full border border-white/15 px-5 py-2.5 text-paper transition hover:bg-white/10">Go to the end of the road →</Link>
        </div>
      </section>
    </main>
  )
}
