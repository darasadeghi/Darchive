import { useMemo, useState } from 'react'
import { api } from './api'
import { SECTIONS, sectionLabel } from './sections'

function matches(rec, q) {
  if (!q) return true
  const hay = `${rec.artist} ${rec.title} ${rec.barcode || ''} ${rec.catno || ''}`.toLowerCase()
  return hay.includes(q.toLowerCase())
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="m20 20-3.2-3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function StarButton({ rec, onStar }) {
  const on = rec.section === 'best'
  return (
    <button
      className={`star${on ? ' on' : ''}`}
      title={on ? 'Remove from Greatest Albums' : 'Mark as a Greatest Album'}
      onClick={() => onStar(rec)}
    >
      {on ? '★' : '☆'}
    </button>
  )
}

function EditForm({ rec, onSave, onCancel }) {
  const [f, setF] = useState({
    artist: rec.artist,
    title: rec.title,
    year: rec.year ?? '',
    catno: rec.catno ?? '',
    barcode: rec.barcode ?? '',
    section: rec.section,
  })
  function submit(e) {
    e.preventDefault()
    onSave(rec.id, {
      artist: f.artist.trim(),
      title: f.title.trim(),
      year: f.year === '' ? null : Number(f.year),
      catno: f.catno || null,
      barcode: f.barcode || null,
      section: f.section,
    })
  }
  return (
    <form className="edit-form" onSubmit={submit}>
      <input
        value={f.artist}
        onChange={(e) => setF({ ...f, artist: e.target.value })}
        placeholder="Artist"
        required
      />
      <input
        value={f.title}
        onChange={(e) => setF({ ...f, title: e.target.value })}
        placeholder="Album"
        required
      />
      <div className="edit-row">
        <input
          type="number"
          value={f.year}
          onChange={(e) => setF({ ...f, year: e.target.value })}
          placeholder="Year"
        />
        <input
          value={f.catno}
          onChange={(e) => setF({ ...f, catno: e.target.value })}
          placeholder="Catalog no."
        />
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })}>
          {SECTIONS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="edit-actions">
        <button type="submit">Save</button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function RecordRow({ rec, editing, h }) {
  const cover = rec.thumb || rec.cover_image
  if (editing) {
    return (
      <div className="row editing">
        {cover ? <img className="art" src={cover} alt="" /> : <div className="art noart">♪</div>}
        <EditForm rec={rec} onSave={h.saveEdit} onCancel={() => h.setEditingId(null)} />
      </div>
    )
  }
  return (
    <div className="row">
      {cover ? <img className="art" src={cover} alt="" /> : <div className="art noart">♪</div>}
      <div className="cell-name">
        <strong>{rec.title}</strong>
        <span>{rec.artist}</span>
      </div>
      <div className="cell col-year">{rec.year || '—'}</div>
      <div className="cell col-format">{rec.format || '—'}</div>
      <div className="cell col-catno">{rec.catno || '—'}</div>
      <div className="cell-actions">
        <StarButton rec={rec} onStar={h.star} />
        <button className="icon-btn" title="Edit" onClick={() => h.setEditingId(rec.id)}>
          ✎
        </button>
        <select
          value={rec.section}
          title="Move to shelf"
          onChange={(e) => h.move(rec.id, e.target.value)}
        >
          {SECTIONS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <button className="icon-btn" title="Delete" onClick={() => h.remove(rec.id)}>
          ✕
        </button>
      </div>
    </div>
  )
}

function RowHead() {
  return (
    <div className="rowhead">
      <div />
      <div>Name</div>
      <div className="col-year">Year</div>
      <div className="col-format">Format</div>
      <div className="col-catno">Catalog no.</div>
      <div />
    </div>
  )
}

function Tile({ rec, h }) {
  const cover = rec.cover_image || rec.thumb
  return (
    <div className="tile">
      <div className="tile-art">
        {cover ? <img src={cover} alt="" /> : <div className="noart tilenoart">♪</div>}
        <StarButton rec={rec} onStar={h.star} />
      </div>
      <div className="tile-cap">
        <strong>{rec.title}</strong>
        <span>{rec.artist}</span>
      </div>
    </div>
  )
}

export default function Browse({ data, reload }) {
  const [filter, setFilter] = useState('')
  const [view, setView] = useState('list')
  const [editingId, setEditingId] = useState(null)

  const h = useMemo(
    () => ({
      setEditingId,
      move: async (id, section) => {
        await api.updateRecord(id, { section })
        reload()
      },
      remove: async (id) => {
        await api.deleteRecord(id)
        reload()
      },
      star: async (rec) => {
        await api.updateRecord(rec.id, { section: rec.section === 'best' ? 'main' : 'best' })
        reload()
      },
      saveEdit: async (id, changes) => {
        await api.updateRecord(id, changes)
        setEditingId(null)
        reload()
      },
    }),
    [reload]
  )

  const all = useMemo(() => SECTIONS.flatMap((s) => data[s.key] || []), [data])
  const total = all.length
  const decades = useMemo(() => {
    const m = {}
    for (const r of all) {
      if (r.year) {
        const d = Math.floor(r.year / 10) * 10
        m[d] = (m[d] || 0) + 1
      }
    }
    return Object.entries(m).sort((a, b) => a[0] - b[0])
  }, [all])

  return (
    <div className="browse">
      <div className="page-head">
        <h1>My Collection</h1>
        <div className="page-actions">
          <div className="searchbox">
            <SearchIcon />
            <input
              className="filter"
              placeholder="Search collection"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="view-toggle">
            <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>
              List
            </button>
            <button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')}>
              Grid
            </button>
          </div>
        </div>
      </div>

      {total > 0 && (
        <div className="stats">
          <span className="count strong">{total} records</span>
          {SECTIONS.map((s) => (
            <span key={s.key} className="count">
              {sectionLabel(s.key)}: {(data[s.key] || []).length}
            </span>
          ))}
          {decades.length > 0 && (
            <span className="count">{decades.map(([d, n]) => `${d}s: ${n}`).join(' · ')}</span>
          )}
        </div>
      )}

      {SECTIONS.map((section) => {
        const items = (data[section.key] || []).filter((r) => matches(r, filter))
        return (
          <section key={section.key} className="shelf">
            <h2>
              {sectionLabel(section.key)} <span className="count">({items.length})</span>
            </h2>
            {items.length === 0 && <p className="hint">Nothing here yet.</p>}

            {view === 'grid' ? (
              <div className="tiles">
                {items.map((r) => (
                  <Tile key={r.id} rec={r} h={h} />
                ))}
              </div>
            ) : items.length > 0 ? (
              <div className="rows">
                <RowHead />
                {section.key === 'main'
                  ? renderGrouped(items, h, editingId)
                  : items.map((r) => (
                      <RecordRow key={r.id} rec={r} editing={editingId === r.id} h={h} />
                    ))}
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}

// Main shelf (list view): insert A–Z divider headers using filing_letter.
function renderGrouped(items, h, editingId) {
  const out = []
  let currentLetter = null
  for (const r of items) {
    if (r.filing_letter !== currentLetter) {
      currentLetter = r.filing_letter
      out.push(
        <div key={`h-${currentLetter}`} className="divider">
          {currentLetter}
        </div>
      )
    }
    out.push(<RecordRow key={r.id} rec={r} editing={editingId === r.id} h={h} />)
  }
  return out
}
