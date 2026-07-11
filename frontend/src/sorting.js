// Filing/sort logic — ported from the old backend `sorting.py` so grouping,
// A–Z dividers, and the "shelve between" placement all run client-side.
//
// Rules: sort by artist then title; ignore a leading article ("the"/"a"/"an");
// full names file by first name (falls out of sorting the whole artist string).

const LEADING_ARTICLES = ['the ', 'a ', 'an ']

export function sortKey(value) {
  const n = (value || '').trim().toLowerCase()
  for (const a of LEADING_ARTICLES) {
    if (n.startsWith(a)) return n.slice(a.length).trim()
  }
  return n
}

export function recordSortKey(rec) {
  return [sortKey(rec.artist), sortKey(rec.title)]
}

// Compare two [artist, title] keys.
function cmpKey(a, b) {
  if (a[0] < b[0]) return -1
  if (a[0] > b[0]) return 1
  if (a[1] < b[1]) return -1
  if (a[1] > b[1]) return 1
  return 0
}

export function compareRecords(a, b) {
  return cmpKey(recordSortKey(a), recordSortKey(b))
}

export function filingLetter(artist) {
  const key = sortKey(artist)
  if (!key) return '#'
  const first = key[0]
  return /[a-z]/i.test(first) ? first.toUpperCase() : '#'
}

// Sort a list and annotate each with its filing letter (for divider headers).
export function sortedWithLetters(records) {
  return [...records].sort(compareRecords).map((r) => ({ ...r, filing_letter: filingLetter(r.artist) }))
}

const SECTIONS = ['main', 'best', 'classical']

// Group a flat record list into the three sorted shelves.
export function groupBySection(records) {
  const grouped = { main: [], best: [], classical: [] }
  for (const r of records || []) {
    const s = SECTIONS.includes(r.section) ? r.section : 'main'
    grouped[s].push(r)
  }
  for (const k of SECTIONS) grouped[k] = sortedWithLetters(grouped[k])
  return grouped
}

// Where would { artist, title } sit within `sectionRecords`? Returns the
// neighbors so the user knows between which two records to shelve the new one.
export function computePlacement(sectionRecords, { artist, title = '' }) {
  const sorted = [...(sectionRecords || [])].sort(compareRecords)
  const candKey = [sortKey(artist), sortKey(title)]
  let previous = null
  let next = null
  for (const r of sorted) {
    if (cmpKey(recordSortKey(r), candKey) <= 0) previous = r
    else {
      next = r
      break
    }
  }
  const neighbor = (r) => (r ? { artist: r.artist, title: r.title, year: r.year } : null)
  return {
    filing_letter: filingLetter(artist),
    previous: neighbor(previous),
    next: neighbor(next),
  }
}
