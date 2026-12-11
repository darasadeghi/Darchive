// Discogs search proxy — ported from the old backend `discogs.py`.
// Keeps DISCOGS_TOKEN server-side. Returns { configured, results, error }.
// With ?release=<id> it fetches one release's tracklist instead of searching.

const SEARCH_URL = 'https://api.discogs.com/database/search'
const RELEASE_URL = 'https://api.discogs.com/releases'
const DEFAULT_UA = 'Darchive/0.1 +https://localhost'

const hasNonAscii = (s) => /[^\x00-\x7F]/.test(s)

// Strip Discogs localized aliases ("Radiohead = レディオヘッド*") and
// disambiguation marks ("(2)", trailing "*"), leaving a plain name.
function cleanName(name) {
  let s = (name || '').trim()
  if (s.includes(' = ')) {
    const [head, alias] = s.split(/ = (.+)/s)
    if (hasNonAscii(alias || '')) s = head
  }
  if (s.includes(', ')) {
    const idx = s.lastIndexOf(', ')
    const tail = s.slice(idx + 2)
    if (hasNonAscii(tail)) s = s.slice(0, idx)
  }
  s = s.replace(/\s*\(\d+\)\s*$/, '').replace(/\*+$/, '').trim()
  return s || (name || '').trim()
}

function splitTitle(combined) {
  const i = (combined || '').indexOf(' - ')
  if (i >= 0) return [cleanName(combined.slice(0, i)), cleanName(combined.slice(i + 3))]
  return ['', cleanName(combined || '')]
}

function normalize(hit) {
  const genres = hit.genre || []
  const [artist, title] = splitTitle(hit.title || '')
  let year = parseInt(hit.year, 10)
  if (!Number.isFinite(year)) year = null
  const barcodes = hit.barcode || []
  let catno = hit.catno
  if (!catno || String(catno).trim().toLowerCase() === 'none') catno = null
  const formats = hit.format || []
  return {
    discogs_id: hit.id,
    artist,
    title,
    year,
    cover_image: hit.cover_image || null,
    thumb: hit.thumb || null,
    genres,
    barcode: barcodes.length ? barcodes[0] : null,
    catno,
    format: formats.length ? formats.join(', ') : null,
    country: hit.country || null,
    suggested_section: genres.includes('Classical') ? 'classical' : 'main',
  }
}

const completeness = (r) => (r.year ? 1 : 0) + (r.cover_image ? 1 : 0)

// "3:45" / "1:02:03" -> seconds; blank/invalid -> 0.
function parseDuration(d) {
  const parts = String(d || '').trim().split(':').map((n) => parseInt(n, 10))
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return 0
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

// seconds -> "m:ss" or "h:mm:ss".
function formatDuration(total) {
  if (!total) return ''
  const s = total % 60
  const m = Math.floor(total / 60) % 60
  const h = Math.floor(total / 3600)
  const pad = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

function normalizeRelease(data) {
  const tracklist = (data.tracklist || []).map((t) => ({
    position: t.position || '',
    title: t.title || '',
    duration: t.duration || '',
    type_: t.type_ || 'track',
  }))
  const total = tracklist.reduce((acc, t) => acc + parseDuration(t.duration), 0)
  return {
    tracklist,
    genres: data.genres || [],
    styles: data.styles || [],
    total_duration: formatDuration(total),
  }
}

export const handler = async (event) => {
  const p = event.queryStringParameters || {}
  const json = (body) => ({
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const token = process.env.DISCOGS_TOKEN
  if (!token) {
    return json({
      configured: false,
      results: [],
      error: 'No Discogs token configured. Set DISCOGS_TOKEN.',
    })
  }

  const headers = {
    Authorization: `Discogs token=${token}`,
    'User-Agent': process.env.DISCOGS_USER_AGENT || DEFAULT_UA,
  }

  // Release-detail mode: fetch one release's tracklist by id.
  if (p.release) {
    let resp
    try {
      resp = await fetch(`${RELEASE_URL}/${encodeURIComponent(p.release)}`, { headers })
    } catch (e) {
      return json({ configured: true, release: null, error: `Discogs request failed: ${e}` })
    }
    if (resp.status === 429)
      return json({ configured: true, release: null, error: 'Discogs rate limit hit. Retry shortly.' })
    if (resp.status === 401)
      return json({ configured: true, release: null, error: 'Discogs rejected the token (401).' })
    if (resp.status === 404)
      return json({ configured: true, release: null, error: 'Release not found on Discogs.' })
    if (!resp.ok)
      return json({ configured: true, release: null, error: `Discogs returned HTTP ${resp.status}.` })
    const data = await resp.json()
    return json({ configured: true, release: normalizeRelease(data), error: null })
  }

  const params = new URLSearchParams({ type: 'release', per_page: '20' })
  let searchable = false
  if (p.q) { params.set('q', p.q); searchable = true }
  if (p.artist) { params.set('artist', p.artist); searchable = true }
  if (p.title) { params.set('release_title', p.title); searchable = true }
  if (p.barcode) { params.set('barcode', p.barcode); searchable = true }
  if (p.catno) { params.set('catno', p.catno); searchable = true }
  if (p.format) params.set('format', p.format) // filter only, not a search term

  if (!searchable) return json({ configured: true, results: [], error: 'Enter a search term.' })

  let resp
  try {
    resp = await fetch(`${SEARCH_URL}?${params.toString()}`, { headers })
  } catch (e) {
    return json({ configured: true, results: [], error: `Discogs request failed: ${e}` })
  }

  if (resp.status === 429)
    return json({ configured: true, results: [], error: 'Discogs rate limit hit. Retry shortly.' })
  if (resp.status === 401)
    return json({ configured: true, results: [], error: 'Discogs rejected the token (401).' })
  if (!resp.ok)
    return json({ configured: true, results: [], error: `Discogs returned HTTP ${resp.status}.` })

  const data = await resp.json()
  const results = (data.results || [])
    .map(normalize)
    .sort((a, b) => completeness(b) - completeness(a)) // stable-ish: fuller first
  return json({ configured: true, results, error: null })
}
