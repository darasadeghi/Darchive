// Spotify lookup for a record: finds the matching album and returns its
// tracks, so the record card can link straight to them.
// Keeps SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET server-side (client
// credentials flow, no user sign-in). Returns { configured, album, tracks, error }.
// Without the two keys it returns configured: false and the card falls back to
// Spotify search links.

import { artistParts, pickAlbum } from '../../src/spotifyMatch.js'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API = 'https://api.spotify.com/v1'

// Reused across warm invocations.
let cachedToken = null

async function getToken(id, secret) {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value
  const resp = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })
  if (!resp.ok) throw new Error(`Spotify rejected the app keys (${resp.status}).`)
  const data = await resp.json()
  cachedToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 }
  return cachedToken.value
}

async function spotify(path, token) {
  const resp = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  if (resp.status === 429) throw new Error('Spotify rate limit hit. Try again shortly.')
  if (!resp.ok) throw new Error(`Spotify returned HTTP ${resp.status}.`)
  return resp.json()
}

const searchAlbums = async (q, token, market) => {
  const params = new URLSearchParams({ q, type: 'album', limit: '10', market })
  const data = await spotify(`/search?${params}`, token)
  return (data.albums && data.albums.items) || []
}

const quote = (s) => String(s || '').replace(/"/g, '').trim()

// Try the barcode first (exact when the vinyl shares the digital UPC), then a
// fielded search, then a loose one. Each candidate set is checked by pickAlbum,
// so a wrong barcode hit is ignored.
async function findAlbum(rec, token, market) {
  const primary = artistParts(rec.artist)[0] || rec.artist
  const digits = String(rec.barcode || '').replace(/\D/g, '')
  const attempts = []
  if (digits.length >= 11) attempts.push(`upc:${digits}`)
  attempts.push(`album:"${quote(rec.title)}" artist:"${quote(primary)}"`)
  attempts.push(`${quote(rec.title)} ${quote(primary)}`)
  for (const q of attempts) {
    const album = pickAlbum(rec, await searchAlbums(q, token, market))
    if (album) return album
  }
  return null
}

async function albumTracks(album, token, market) {
  const tracks = []
  let path = `/albums/${album.id}/tracks?limit=50&market=${market}`
  while (path && tracks.length < 200) {
    const page = await spotify(path, token)
    tracks.push(...(page.items || []))
    path = page.next ? page.next.replace(API, '') : null
  }
  return tracks.map((t) => ({
    id: t.id,
    name: t.name,
    url: (t.external_urls && t.external_urls.spotify) || `https://open.spotify.com/track/${t.id}`,
    disc_number: t.disc_number,
    track_number: t.track_number,
  }))
}

export const handler = async (event) => {
  const p = event.queryStringParameters || {}
  const json = (body, cache = false) => ({
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      // Matches rarely change; let the browser and CDN reuse them for a day.
      ...(cache ? { 'Cache-Control': 'public, max-age=86400' } : {}),
    },
    body: JSON.stringify(body),
  })

  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) {
    return json({ configured: false, album: null, tracks: [], error: null })
  }
  if (!p.title || !p.artist) {
    return json({ configured: true, album: null, tracks: [], error: 'Need an artist and title.' })
  }

  const market = /^[A-Z]{2}$/.test(process.env.SPOTIFY_MARKET || '') ? process.env.SPOTIFY_MARKET : 'US'
  try {
    const token = await getToken(id, secret)
    const album = await findAlbum({ artist: p.artist, title: p.title, barcode: p.barcode }, token, market)
    if (!album) return json({ configured: true, album: null, tracks: [], error: null }, true)
    const tracks = await albumTracks(album, token, market)
    return json(
      {
        configured: true,
        album: {
          id: album.id,
          name: album.name,
          artist: (album.artists || []).map((a) => a.name).join(', '),
          url: (album.external_urls && album.external_urls.spotify) || `https://open.spotify.com/album/${album.id}`,
        },
        tracks,
        error: null,
      },
      true
    )
  } catch (e) {
    return json({ configured: true, album: null, tracks: [], error: String(e.message || e) })
  }
}
