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

export const api = {
  searchDiscogs: ({ q, artist, title, barcode, catno, format }) =>
    req(`${DISCOGS_ENDPOINT}?${qs({ q, artist, title, barcode, catno, format })}`),
}
