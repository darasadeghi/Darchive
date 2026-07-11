import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import { SECTIONS, sectionLabel } from './sections'

const EMPTY = {
  artist: '',
  title: '',
  section: 'main',
  year: null,
  cover_image: null,
  thumb: null,
  barcode: '',
  catno: '',
  format: null,
  country: null,
  discogs_id: null,
  genres: [],
}

const EMPTY_QUERY = { artist: '', title: '', barcode: '', catno: '', format: 'LP' }

// Format filter options for the search box. Empty value = no filter.
const FORMATS = ['All formats', 'LP', 'Vinyl', '7"', '12"', 'CD', 'Cassette', 'Box Set']

const norm = (s) => (s || '').trim().toLowerCase()

// Is the record being composed already in the collection?
// - "exact": same album AND same catalog number -> the same pressing.
// - "album": same artist+title, different/absent catno -> possibly another pressing.
function findDuplicate(rec, allRecords) {
  const artist = norm(rec.artist)
  const title = norm(rec.title)
  const catno = norm(rec.catno)
  if (!artist || !title) return null
  let album = null
  for (const r of allRecords) {
    if (norm(r.artist) === artist && norm(r.title) === title) {
      if (catno && norm(r.catno) === catno) return { rec: r, kind: 'exact' }
      if (!album) album = r
    }
  }
  return album ? { rec: album, kind: 'album' } : null
}

export default function AddAlbum({ records, onAdded }) {
  // The search box fields (independent of the record being built).
  const [query, setQuery] = useState(EMPTY_QUERY)
  const [results, setResults] = useState([])
  const [activeIndex, setActiveIndex] = useState(-1)
  const [searchError, setSearchError] = useState('')
  const [searching, setSearching] = useState(false)

  // The record currently being composed.
  const [record, setRecord] = useState(EMPTY)
  const [placement, setPlacement] = useState(null)
  const [saved, setSaved] = useState(false)

  // Last few adds, for one-click undo during a long entry session.
  const [recent, setRecent] = useState([])

  const artistRef = useRef(null)
  const addBtnRef = useRef(null)
  const activeResultRef = useRef(null)
  const resultsRef = useRef(null)

  const allRecords = useMemo(
    () => [...(records?.main || []), ...(records?.best || []), ...(records?.classical || [])],
    [records]
  )
  const duplicate = useMemo(
    () => findDuplicate(record, allRecords),
    [record.artist, record.title, record.catno, allRecords]
  )

  // Only ever apply the newest search's results — stale in-flight requests
  // (from earlier keystrokes) are ignored, so autocomplete can't flicker.
  const reqId = useRef(0)

  const searchNow = useCallback(async () => {
    const id = ++reqId.current
    setSearching(true)
    setSearchError('')
    try {
      const data = await api.searchDiscogs(query)
      if (id !== reqId.current) return // a newer search superseded this one
      setResults(data.results || [])
      if (!data.configured) {
        setSearchError('Discogs token not configured — you can still add albums manually below.')
      } else if (data.error) {
        setSearchError(data.error)
      } else if ((data.results || []).length === 0) {
        setSearchError('No matches found.')
      } else {
        setSearchError('')
      }
    } catch (err) {
      if (id === reqId.current) setSearchError(String(err.message || err))
    } finally {
      if (id === reqId.current) setSearching(false)
    }
  }, [query])

  function runSearch(e) {
    e && e.preventDefault()
    searchNow()
  }

  // Debounced autocomplete: fire ~450ms after typing stops, and only once a
  // field has enough characters to be worth a Discogs call. Keeps us well
  // under the 60 req/min authenticated rate limit for normal typing.
  useEffect(() => {
    const artist = query.artist.trim()
    const title = query.title.trim()
    const barcode = query.barcode.trim()
    const catno = query.catno.trim()
    const enough =
      artist.length >= 2 || title.length >= 2 || barcode.length >= 6 || catno.length >= 2
    if (!enough) {
      setResults([])
      setSearchError('')
      return
    }
    const timer = setTimeout(searchNow, 450)
    return () => clearTimeout(timer)
  }, [query.artist, query.title, query.barcode, query.catno, query.format, searchNow])

  // Reset the keyboard highlight whenever the result set changes.
  useEffect(() => setActiveIndex(-1), [results])

  // Keep the highlighted result scrolled into view.
  useEffect(() => {
    activeResultRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  function chooseResult(r) {
    setSaved(false)
    setRecord({
      artist: r.artist || '',
      title: r.title || '',
      section: r.suggested_section || 'main',
      year: r.year ?? null,
      cover_image: r.cover_image ?? null,
      thumb: r.thumb ?? null,
      barcode: r.barcode ?? query.barcode ?? '',
      catno: r.catno ?? query.catno ?? '',
      format: r.format ?? null,
      country: r.country ?? null,
      discogs_id: r.discogs_id ?? null,
      genres: r.genres || [],
    })
    // Jump focus to the add button so a second Enter confirms the add.
    setTimeout(() => addBtnRef.current?.focus(), 0)
  }

  // How many result cards currently sit in a row (the grid is responsive, so
  // read it from the DOM: count the items sharing the first row's top edge).
  function gridCols() {
    const el = resultsRef.current
    if (!el) return 1
    const items = el.querySelectorAll('.result')
    if (items.length < 2) return 1
    const top0 = items[0].offsetTop
    let cols = 1
    for (let k = 1; k < items.length; k++) {
      if (Math.abs(items[k].offsetTop - top0) < 2) cols++
      else break
    }
    return cols
  }

  // Keyboard-first flow: all four arrows move naturally through the 2-D grid
  // of results; Enter picks the highlighted one (else submits a search).
  function onSearchKeyDown(e) {
    if (!results.length) return
    if (e.key === 'Enter') {
      if (activeIndex >= 0) {
        e.preventDefault()
        chooseResult(results[activeIndex])
      }
      return
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    const n = results.length
    const cols = gridCols()
    setActiveIndex((i) => {
      if (i < 0) return 0
      switch (e.key) {
        case 'ArrowRight':
          return Math.min(i + 1, n - 1)
        case 'ArrowLeft':
          return Math.max(i - 1, 0)
        case 'ArrowDown':
          return Math.min(i + cols, n - 1)
        case 'ArrowUp':
          return i - cols >= 0 ? i - cols : i
        default:
          return i
      }
    })
  }

  function startManual() {
    setSaved(false)
    setRecord({ ...EMPTY, ...query })
  }

  // Live placement: whenever artist/title/section change, ask the backend
  // which two records this one would sit between.
  useEffect(() => {
    if (!record.artist.trim()) {
      setPlacement(null)
      return
    }
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const p = await api.placement({
          artist: record.artist,
          title: record.title,
          section: record.section,
        })
        if (!cancelled) setPlacement(p)
      } catch {
        if (!cancelled) setPlacement(null)
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [record.artist, record.title, record.section])

  async function save(e) {
    e.preventDefault()
    const created = await api.addRecord({
      artist: record.artist.trim(),
      title: record.title.trim(),
      section: record.section,
      year: record.year,
      cover_image: record.cover_image,
      thumb: record.thumb,
      barcode: record.barcode || null,
      catno: record.catno || null,
      format: record.format || null,
      country: record.country || null,
      discogs_id: record.discogs_id,
      genres: record.genres,
    })
    setRecent((prev) => [created, ...prev].slice(0, 5))
    setSaved(true)
    setRecord(EMPTY)
    setPlacement(null)
    setResults([])
    setQuery(EMPTY_QUERY)
    onAdded && onAdded()
    // Ready for the next record without touching the mouse.
    setTimeout(() => artistRef.current?.focus(), 0)
  }

  async function undo(id) {
    await api.deleteRecord(id)
    setRecent((prev) => prev.filter((r) => r.id !== id))
    onAdded && onAdded()
  }

  const composing = record.artist || record.title
  const cover = record.cover_image || record.thumb

  return (
    <div className="add">
      <div className="page-head">
        <h1>Add a record</h1>
      </div>
      <section className="panel">
        <h2>Search Discogs</h2>
        <form className="search-form" onSubmit={runSearch} onKeyDown={onSearchKeyDown}>
          <input
            ref={artistRef}
            placeholder="Artist"
            autoFocus
            value={query.artist}
            onChange={(e) => setQuery({ ...query, artist: e.target.value })}
          />
          <input
            placeholder="Album"
            value={query.title}
            onChange={(e) => setQuery({ ...query, title: e.target.value })}
          />
          <input
            placeholder="Barcode / code"
            value={query.barcode}
            onChange={(e) => setQuery({ ...query, barcode: e.target.value })}
          />
          <input
            placeholder="Catalog no."
            value={query.catno}
            onChange={(e) => setQuery({ ...query, catno: e.target.value })}
          />
          <select
            className="fmt"
            title="Filter by format"
            value={query.format}
            onChange={(e) => setQuery({ ...query, format: e.target.value })}
          >
            {FORMATS.map((f) => (
              <option key={f} value={f === 'All formats' ? '' : f}>
                {f}
              </option>
            ))}
          </select>
          <button type="submit" disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </button>
          <button type="button" className="ghost" onClick={startManual}>
            Enter manually
          </button>
        </form>
        {searchError && <p className="hint">{searchError}</p>}
        {results.length > 0 && (
          <p className="kbd-hint">↑ ↓ ← → to navigate · Enter to choose</p>
        )}

        <div className="results" ref={resultsRef}>
          {results.map((r, idx) => (
            <button
              key={`${r.discogs_id}-${idx}`}
              ref={idx === activeIndex ? activeResultRef : null}
              className={`result${idx === activeIndex ? ' active' : ''}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => chooseResult(r)}
            >
              {r.thumb ? <img src={r.thumb} alt="" /> : <div className="noart">♪</div>}
              <div className="result-meta">
                <strong>{r.artist || '—'}</strong>
                <span>{r.title}</span>
                <small>
                  {[r.year || 'year ?', r.format, r.country, r.catno]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
            </button>
          ))}
        </div>
      </section>

      {composing && (
        <section className="panel compose">
          <h2>Add to collection</h2>
          <form className="compose-form" onSubmit={save}>
            <div className="compose-top">
              {cover ? (
                <img className="cover" src={cover} alt="" />
              ) : (
                <div className="cover noart">♪</div>
              )}
              <div className="fields">
                <label>
                  Artist
                  <input
                    value={record.artist}
                    onChange={(e) => setRecord({ ...record, artist: e.target.value })}
                    required
                  />
                </label>
                <label>
                  Album
                  <input
                    value={record.title}
                    onChange={(e) => setRecord({ ...record, title: e.target.value })}
                    required
                  />
                </label>
                <div className="row">
                  <label>
                    Year
                    <input
                      type="number"
                      value={record.year ?? ''}
                      onChange={(e) =>
                        setRecord({
                          ...record,
                          year: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </label>
                  <label>
                    Shelf
                    <select
                      value={record.section}
                      onChange={(e) => setRecord({ ...record, section: e.target.value })}
                    >
                      {SECTIONS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="row">
                  <label>
                    Barcode
                    <input
                      value={record.barcode ?? ''}
                      onChange={(e) => setRecord({ ...record, barcode: e.target.value })}
                    />
                  </label>
                  <label>
                    Catalog no.
                    <input
                      value={record.catno ?? ''}
                      onChange={(e) => setRecord({ ...record, catno: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            </div>

            {duplicate && (
              <div className="dup-warn">
                {duplicate.kind === 'exact'
                  ? '⚠ This exact pressing is already in your collection'
                  : '⚠ You already have this album (possibly a different pressing)'}
                {' — on the '}
                <strong>{sectionLabel(duplicate.rec.section)}</strong> shelf
                {duplicate.rec.catno ? ` (catno ${duplicate.rec.catno})` : ''}.
              </div>
            )}

            {placement && (
              <div className="placement">
                <span className="letter">{placement.filing_letter}</span>
                <div>
                  <div className="placement-title">
                    Shelve in <strong>{sectionLabel(record.section)}</strong>
                    {record.section === 'main' && <> under <strong>{placement.filing_letter}</strong></>}
                  </div>
                  <div className="between">
                    <em>after:</em>{' '}
                    {placement.previous
                      ? `${placement.previous.artist} — ${placement.previous.title}`
                      : '— (start of shelf)'}
                  </div>
                  <div className="between">
                    <em>before:</em>{' '}
                    {placement.next
                      ? `${placement.next.artist} — ${placement.next.title}`
                      : '— (end of shelf)'}
                  </div>
                </div>
              </div>
            )}

            <button ref={addBtnRef} type="submit">
              Add record
            </button>
          </form>
        </section>
      )}

      {saved && !composing && <p className="saved">✓ Added. Search for the next one.</p>}

      {recent.length > 0 && (
        <section className="panel recent">
          <h2>Recently added</h2>
          <ul className="recent-list">
            {recent.map((r) => (
              <li key={r.id}>
                <span>
                  {r.artist} — {r.title}
                  {r.catno ? ` (${r.catno})` : ''}
                </span>
                <button className="ghost" onClick={() => undo(r.id)}>
                  Undo
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
