import withinYou from '../data/within-you-songs.json'
import forFun from '../data/for-fun-songs.json'

// A rough prior for how energetic each road/stop is, used only to shortlist candidates
// before a track is actually measured; the real tempo and loudness decide after loading.
const CHAPTER_ENERGY = {
  'nostalgic-classics': 0.3, 'ghazals-soul': 0.2, 'heartbreak-longing': 0.3,
  'sweet-romantic': 0.4, 'peppy-celebratory': 0.7, 'shared-earphones': 0.35,
  'bollywood-dance-anthems': 0.75, 'punjabi-hip-hop-trap': 0.8, 'haryanvi-desi-bass': 0.85,
  'international-bangers': 0.85, 'bass-drops-electronic': 0.95, 'open-road-cruise': 0.5,
}

export const LIBRARY = [withinYou, forFun].flatMap((road) => {
  const roadId = road === withinYou ? 'within-you' : 'for-fun'
  return road.chapters.flatMap((ch) =>
    ch.songs.filter((s) => s.previewUrl).map((s) => ({
      ...s,
      roadId,
      chapterSlug: ch.slug,
      chapterName: ch.name,
      moodEnergy: CHAPTER_ENERGY[ch.slug] ?? (roadId === 'for-fun' ? 0.8 : 0.35),
    })),
  )
})
