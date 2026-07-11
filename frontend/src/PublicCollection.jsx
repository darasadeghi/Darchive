import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Browse from './Browse'
import { getPublicCollection } from './db'
import './App.css'

function Brand() {
  return (
    <Link to="/" className="brand">
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#191817" />
        <circle cx="12" cy="12" r="4.2" fill="#fff" />
        <circle cx="12" cy="12" r="1.3" fill="#191817" />
      </svg>
      <span className="brand-name">Darchive</span>
    </Link>
  )
}

export default function PublicCollection() {
  const { slug } = useParams()
  const [state, setState] = useState({ loading: true, data: null })

  useEffect(() => {
    let alive = true
    getPublicCollection(slug)
      .then((res) => alive && setState({ loading: false, data: res }))
      .catch(() => alive && setState({ loading: false, data: null }))
    return () => {
      alive = false
    }
  }, [slug])

  if (state.loading) {
    return (
      <div className="public">
        <div className="public-bar">
          <Brand />
        </div>
        <p className="hint pad">Loading…</p>
      </div>
    )
  }

  if (!state.data) {
    return (
      <div className="public">
        <div className="public-bar">
          <Brand />
        </div>
        <div className="empty-public">
          <h1>Collection not found</h1>
          <p className="hint">This collection is private or doesn’t exist.</p>
          <Link to="/" className="ghost">
            Go to Darchive
          </Link>
        </div>
      </div>
    )
  }

  const { profile, grouped } = state.data
  const name = profile.username ? `${profile.username}’s Collection` : 'Shared Collection'

  return (
    <div className="public">
      <div className="public-bar">
        <Brand />
        <Link to="/" className="ghost">
          Make your own
        </Link>
      </div>
      <div className="content public-content">
        <Browse data={grouped} reload={() => {}} readOnly heading={name} />
      </div>
    </div>
  )
}
