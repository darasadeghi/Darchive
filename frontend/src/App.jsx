import { useCallback, useEffect, useState } from 'react'
import AddAlbum from './AddAlbum'
import Browse from './Browse'
import { api } from './api'
import './App.css'

function VinylMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#191817" />
      <circle cx="12" cy="12" r="4.2" fill="#fff" />
      <circle cx="12" cy="12" r="1.3" fill="#191817" />
    </svg>
  )
}

function AddIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8.5v7M8.5 12h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function BrowseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="13.5" y="4.5" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="3.5" y="14.5" width="7" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="13.5" y="14.5" width="7" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

export default function App() {
  const [tab, setTab] = useState('add')
  const [data, setData] = useState({ main: [], best: [], classical: [] })

  const reload = useCallback(async () => {
    try {
      setData(await api.listRecords())
    } catch {
      /* backend not up yet; ignore */
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const total =
    (data.main?.length || 0) + (data.best?.length || 0) + (data.classical?.length || 0)

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <VinylMark />
          <span className="brand-name">Crate</span>
        </div>
        <nav className="side-nav">
          <button className={tab === 'add' ? 'active' : ''} onClick={() => setTab('add')}>
            <AddIcon />
            Add
          </button>
          <button className={tab === 'browse' ? 'active' : ''} onClick={() => setTab('browse')}>
            <BrowseIcon />
            Browse
          </button>
        </nav>
        <div className="side-footer">
          <span className="side-count">{total} records</span>
        </div>
      </aside>

      <main className="content">
        {tab === 'add' ? (
          <AddAlbum records={data} onAdded={reload} />
        ) : (
          <Browse data={data} reload={reload} />
        )}
      </main>
    </div>
  )
}
