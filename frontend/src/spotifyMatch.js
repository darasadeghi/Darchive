// Matching helpers shared by the Spotify Netlify function (album lookup) and
// the record card (song lookup). Discogs and Spotify spell the same release
// differently ("Daryl Hall / John Oates" vs "Daryl Hall & John Oates",
// "Abbey Road" vs "Abbey Road (Remastered 2009)"), so everything is compared
// after normalizing.

// Words that tag a version of a title rather than name it.
const VERSION_WORDS =
  /\b(remaster(ed)?|deluxe|expanded|anniversary|edition|version|mono|stereo|bonus|reissue|live|mix|remix|single|edit)\b/i

// Drop trailing "(Remastered 2011)", "[Deluxe]" and " - 2011 Remaster" parts
// when they only describe the version.
function stripVersion(s) {
  let out = s
  for (;;) {
    const next = out
      .replace(/\s*[([][^)\]]*[)\]]\s*$/, (m) => (VERSION_WORDS.test(m) ? '' : m))
      .replace(/\s+-\s+[^-]*$/, (m) => (VERSION_WORDS.test(m) ? '' : m))
    if (next === out) return out
    out = next
  }
}

// Lowercase, no accents, no punctuation, "&"/"and" and a leading "the" removed.
export function norm(s, { keepVersion = false } = {}) {
  let t = String(s || '')
  if (!keepVersion) t = stripVersion(t)
  return t
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/&/g, ' ')
    .replace(/\band\b/g, ' ')
    .replace(/^\s*the\s+/, '')
    .replace(/[^a-z0-9Ѐ-ӿ֐-ۿ぀-鿿]+/g, '')
}

// Discogs credits several artists in one string: "Graffman*, Szell*,
// Cleveland Orchestra*" or "Daryl Hall / John Oates". Return the parts.
export function artistParts(artist) {
  const raw = String(artist || '').replace(/\*/g, '')
  const parts = raw
    .split(/\s*(?:,|\/|;|\bfeat\.?|\bwith\b|\bconducting\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)
  return parts.length ? parts : [raw.trim()]
}

const tokens = (s) =>
  new Set(
    String(s || '')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w && w !== 'the' && w !== 'and')
  )

function overlap(a, b) {
  const A = tokens(a)
  const B = tokens(b)
  if (!A.size || !B.size) return 0
  let n = 0
  for (const w of A) if (B.has(w)) n++
  return n / Math.max(A.size, B.size)
}

// 3 = same title, 2 = one contains the other, 1 = mostly the same words.
export function titleScore(discogsTitle, spotifyTitle) {
  const a = norm(discogsTitle)
  const b = norm(spotifyTitle)
  if (!a || !b) return 0
  if (a === b) return 3
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return 2
  return overlap(stripVersion(discogsTitle), stripVersion(spotifyTitle)) >= 0.6 ? 1 : 0
}

// 2 = an artist matches exactly, 1 = one name contains the other.
export function artistScore(discogsArtist, spotifyArtists) {
  const ours = [norm(discogsArtist), ...artistParts(discogsArtist).map((p) => norm(p))].filter(
    Boolean
  )
  const theirs = (spotifyArtists || []).map((a) => norm(a.name || a)).filter(Boolean)
  // Spotify sometimes lists "Daryl Hall & John Oates" as one artist.
  if (theirs.length > 1) theirs.push(theirs.join(''))
  let best = 0
  for (const o of ours) {
    for (const t of theirs) {
      if (o === t) return 2
      if (o.length >= 3 && t.length >= 3 && (o.includes(t) || t.includes(o))) best = 1
    }
  }
  return best
}

// Pick the Spotify album that best matches a record, or null.
// `albums` are Spotify album objects (name, artists, album_type, total_tracks).
export function pickAlbum(rec, albums) {
  let best = null
  for (const album of albums || []) {
    if (!album) continue
    const t = titleScore(rec.title, album.name)
    const a = artistScore(rec.artist, album.artists)
    if (t === 0 || a === 0) continue
    const score =
      t * 10 +
      a * 4 +
      (album.album_type === 'album' ? 1 : 0) +
      // Prefer the plain release over a padded deluxe one.
      (norm(album.name, { keepVersion: true }) === norm(rec.title, { keepVersion: true }) ? 1 : 0)
    if (!best || score > best.score) best = { album, score }
  }
  return best ? best.album : null
}

// For each Discogs track, the Spotify track with the same title, or null.
// Same-title ties go to the one in the same position on the album.
export function matchTracks(discogsTracks, spotifyTracks) {
  const pool = (spotifyTracks || []).map((t, i) => ({ t, i, used: false }))
  let index = -1
  return (discogsTracks || []).map((d) => {
    if (d.type_ === 'heading') return null
    index++
    let best = null
    for (const p of pool) {
      if (p.used) continue
      const s = titleScore(d.title, p.t.name)
      if (s < 2) continue
      const rank = s * 100 - Math.abs(p.i - index)
      if (!best || rank > best.rank) best = { p, rank }
    }
    if (!best) return null
    best.p.used = true
    return best.p.t
  })
}

// Fallback links when there's no exact match: Spotify's own search page.
export const spotifySearchUrl = (...terms) =>
  `https://open.spotify.com/search/${encodeURIComponent(
    terms
      .map((t) => String(t || '').replace(/\*/g, '').trim())
      .filter(Boolean)
      .join(' ')
  )}`
