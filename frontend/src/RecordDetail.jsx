import { useEffect, useMemo, useState } from 'react'
import { getRelease, getSpotify } from './api'
import { artistParts, matchTracks, spotifySearchUrl } from './spotifyMatch'

const NO_TRACKS = []

// Spotify's mark, sized by the surrounding font.
function SpotifyIcon() {
  return (
    <svg className="spotify-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.52 17.34c-.24.36-.66.48-1.02.24-2.82-1.74-6.36-2.1-10.56-1.14-.42.12-.78-.18-.9-.54-.12-.42.18-.78.54-.9 4.56-1.02 8.52-.6 11.64 1.32.42.18.48.66.3 1.02zm1.44-3.3c-.3.42-.84.6-1.26.3-3.24-1.98-8.16-2.58-11.94-1.38-.48.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14C9.6 9.9 15 10.56 18.72 12.84c.36.18.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.3c-.6.18-1.2-.18-1.38-.72-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.72 1.62.54.3.72 1.02.42 1.56-.3.42-1.02.6-1.56.3z"
      />
    </svg>
  )
}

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

  // Look the record up on Spotify. Until (or unless) that finds the album,
  // the links go to Spotify's search page instead.
  const [spotify, setSpotify] = useState(null)
  useEffect(() => {
    let cancelled = false
    setSpotify(null)
    getSpotify({ artist: rec.artist, title: rec.title, barcode: rec.barcode })
      .then((data) => !cancelled && setSpotify(data))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [rec.artist, rec.title, rec.barcode])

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
  const tracklist = release ? release.tracklist : NO_TRACKS
  const album = spotify && spotify.album
  const primaryArtist = artistParts(rec.artist)[0]
  const albumUrl = album ? album.url : spotifySearchUrl(primaryArtist, rec.title)
  const trackMatches = useMemo(
    () => matchTracks(tracklist, spotify ? spotify.tracks : NO_TRACKS),
    [tracklist, spotify]
  )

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

        <div className="detail-actions">
          <a
            className={`spotify-link${album ? '' : ' is-search'}`}
            href={albumUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={album ? `${album.name} on Spotify` : 'Search Spotify for this album'}
          >
            <SpotifyIcon />
            {album ? 'Open in Spotify' : 'Find on Spotify'}
          </a>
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
                      <a
                        className={`track-spotify${trackMatches[i] ? '' : ' is-search'}`}
                        href={
                          trackMatches[i]
                            ? trackMatches[i].url
                            : spotifySearchUrl(t.title, primaryArtist)
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        title={
                          trackMatches[i]
                            ? `Play ${t.title} on Spotify`
                            : `Search Spotify for ${t.title}`
                        }
                        aria-label={
                          trackMatches[i]
                            ? `Play ${t.title} on Spotify`
                            : `Search Spotify for ${t.title}`
                        }
                      >
                        <SpotifyIcon />
                      </a>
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
