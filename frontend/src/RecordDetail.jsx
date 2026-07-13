import { useEffect, useState } from 'react'
import { getRelease } from './api'

// Read-only modal showing a record's genre + tracklist (with durations).
// Genre comes from the stored record and renders immediately; the tracklist
// is fetched on demand from Discogs via the release id (cached per session).
export default function RecordDetail({ rec, onClose }) {
  const [release, setRelease] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Close on Escape.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Fetch the tracklist for this release.
  useEffect(() => {
    let cancelled = false
    if (!rec.discogs_id) return
    setLoading(true)
    setError(null)
    getRelease(rec.discogs_id)
      .then((data) => {
        if (cancelled) return
        if (data.error) setError(data.error)
        else setRelease(data.release)
      })
      .catch((e) => !cancelled && setError(String(e.message || e)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [rec.discogs_id])

  const cover = rec.cover_image || rec.thumb
  const meta = [rec.year, rec.format, rec.country, rec.catno].filter(Boolean).join(' · ')
  // Prefer the record's stored genres; fall back to / merge styles from the fetch.
  const tags = [...(rec.genres || []), ...((release && release.styles) || [])]
  const tracklist = release ? release.tracklist : []

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${rec.title} by ${rec.artist}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" title="Close" onClick={onClose}>
          ✕
        </button>

        <div className="detail-head">
          {cover ? (
            <img className="detail-art" src={cover} alt="" />
          ) : (
            <div className="detail-art noart">♪</div>
          )}
          <div className="detail-meta">
            <h2>{rec.title}</h2>
            <p className="detail-artist">{rec.artist}</p>
            {meta && <p className="detail-sub">{meta}</p>}
            {tags.length > 0 && (
              <div className="genre-chips">
                {tags.map((g) => (
                  <span key={g} className="genre-chip">
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="detail-tracks">
          {loading && <p className="hint">Loading tracklist…</p>}
          {!loading && (error || !rec.discogs_id) && (
            <p className="hint">Tracklist unavailable.</p>
          )}
          {!loading && !error && rec.discogs_id && tracklist.length === 0 && (
            <p className="hint">No tracklist listed.</p>
          )}
          {tracklist.length > 0 && (
            <>
              <ol className="tracklist">
                {tracklist.map((t, i) =>
                  t.type_ === 'heading' ? (
                    <li key={i} className="track-heading">
                      {t.title}
                    </li>
                  ) : (
                    <li key={i} className="track">
                      <span className="track-pos">{t.position || '·'}</span>
                      <span className="track-title">{t.title}</span>
                      <span className="track-dur">{t.duration || ''}</span>
                    </li>
                  )
                )}
              </ol>
              {release.total_duration && (
                <div className="track-total">
                  Total <span>{release.total_duration}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
