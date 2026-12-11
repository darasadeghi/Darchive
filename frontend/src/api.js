// Discogs search endpoint.
// - Local dev: defaults to `/discogs/search`, which Vite proxies to the local
//   FastAPI backend (which holds the token) — see vite.config.js.
// - Production: set VITE_DISCOGS_ENDPOINT=/.netlify/functions/discogs so it hits
//   the serverless function instead. Both return the same { configured, results,
//   error } shape.
//
// Records + placement now live in db.js / sorting.js (Supabase), not here.

const DISCOGS_ENDPOINT = import.meta.env.VITE_DISCOGS_ENDPOINT || '/discogs/search'

async function req(path) {
  const res = await fetch(path)
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${detail ? ': ' + detail : ''}`)
  }
  return res.json()
}

const qs = (params) => {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  )
  return new URLSearchParams(clean).toString()
}

// Per-session cache of release detail (tracklist) keyed by discogs_id, so
// reopening a record's detail is instant and doesn't re-hit Discogs.
const releaseCache = new Map()

export async function getRelease(discogsId) {
  if (releaseCache.has(discogsId)) return releaseCache.get(discogsId)
  const data = await req(`${DISCOGS_ENDPOINT}?${qs({ release: discogsId })}`)
  releaseCache.set(discogsId, data)
  return data
}

// Spotify lookup (album + its tracks) via the Netlify function. Cached per
// session by artist/title so reopening a card doesn't call Spotify again.
const SPOTIFY_ENDPOINT = import.meta.env.VITE_SPOTIFY_ENDPOINT || '/.netlify/functions/spotify'
const spotifyCache = new Map()

export function getSpotify({ artist, title, barcode }) {
  const key = `${artist}\u0000${title}`
  if (!spotifyCache.has(key)) {
    const p = req(`${SPOTIFY_ENDPOINT}?${qs({ artist, title, barcode })}`).catch((e) => {
      spotifyCache.delete(key)
      throw e
    })
    spotifyCache.set(key, p)
  }
  return spotifyCache.get(key)
}

export const api = {
  searchDiscogs: ({ q, artist, title, barcode, catno, format }) =>
    req(`${DISCOGS_ENDPOINT}?${qs({ q, artist, title, barcode, catno, format })}`),
  getRelease,
  getSpotify,
}
