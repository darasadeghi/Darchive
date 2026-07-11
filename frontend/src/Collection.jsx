import { useCallback, useEffect, useState } from 'react'
import AddAlbum from './AddAlbum'
import Browse from './Browse'
import SharePanel from './SharePanel'
import { useAuth } from './auth'
import { fetchGrouped } from './db'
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

function ShareIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="18" cy="5" r="2.4" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="6" cy="12" r="2.4" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18" cy="19" r="2.4" stroke="currentColor" strokeWidth="1.8" />
      <path d="m8.1 10.9 7.8-4.6M8.1 13.1l7.8 4.6" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

export default function Collection() {
  const { user, signOut } = useAuth()
  const [tab, setTab] = useState('add')
  const [data, setData] = useState({ main: [], best: [], classical: [] })

  const reload = useCallback(async () => {
    if (!user) return
    try {
      setData(await fetchGrouped(user.id))
    } catch (err) {
      console.error('Failed to load records', err)
    }
  }, [user])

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
          <span className="brand-name">Darchive</span>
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
          <button className={tab === 'share' ? 'active' : ''} onClick={() => setTab('share')}>
            <ShareIcon />
            Share
          </button>
        </nav>
        <div className="side-footer">
          <span className="side-count">{total} records</span>
          <span className="side-user" title={user?.email}>
            {user?.email}
          </span>
          <button className="side-signout" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="content">
        {tab === 'add' && <AddAlbum records={data} onAdded={reload} />}
        {tab === 'browse' && <Browse data={data} reload={reload} />}
        {tab === 'share' && <SharePanel />}
      </main>
    </div>
  )
}
