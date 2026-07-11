import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { getMyProfile, updateMyProfile } from './db'

export default function SharePanel() {
  const [profile, setProfile] = useState(null)
  const [slugDraft, setSlugDraft] = useState('')
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setProfile(p)
        setSlugDraft(p?.share_slug || '')
      })
      .catch((e) => setLoadError(String(e.message || e)))
  }, [])

  const url = profile ? `${window.location.origin}/c/${profile.share_slug}` : ''

  useEffect(() => {
    if (url && profile?.is_public) {
      QRCode.toDataURL(url, { margin: 1, width: 220 }).then(setQr).catch(() => setQr(''))
    } else {
      setQr('')
    }
  }, [url, profile?.is_public])

  async function togglePublic() {
    try {
      setProfile(await updateMyProfile({ is_public: !profile.is_public }))
    } catch (e) {
      setError(String(e.message || e))
    }
  }

  async function saveSlug() {
    setError('')
    const clean = slugDraft
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (!clean) {
      setError('Link name can’t be empty.')
      return
    }
    try {
      const updated = await updateMyProfile({ share_slug: clean })
      setProfile(updated)
      setSlugDraft(updated.share_slug)
    } catch (e) {
      const msg = String(e.message || e)
      setError(/duplicate|unique/i.test(msg) ? 'That link name is already taken.' : msg)
    }
  }

  function copy() {
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (loadError) {
    return (
      <div className="share">
        <div className="page-head">
          <h1>Share</h1>
        </div>
        <p className="hint">{loadError}</p>
      </div>
    )
  }
  if (!profile) {
    return (
      <div className="share">
        <div className="page-head">
          <h1>Share</h1>
        </div>
        <p className="hint">Loading…</p>
      </div>
    )
  }

  return (
    <div className="share">
      <div className="page-head">
        <h1>Share</h1>
      </div>

      <section className="panel">
        <div className="share-toggle">
          <div>
            <strong>Public collection</strong>
            <p className="hint">
              {profile.is_public
                ? 'Anyone with the link can view your collection (read-only).'
                : 'Your collection is private. Turn this on to share it.'}
            </p>
          </div>
          <button
            className={`switch${profile.is_public ? ' on' : ''}`}
            role="switch"
            aria-checked={profile.is_public}
            onClick={togglePublic}
          >
            <span />
          </button>
        </div>

        <label className="slug-row">
          Link name
          <div className="slug-edit">
            <span className="slug-prefix">/c/</span>
            <input value={slugDraft} onChange={(e) => setSlugDraft(e.target.value)} />
            <button type="button" className="ghost" onClick={saveSlug}>
              Save
            </button>
          </div>
        </label>
        {error && <p className="hint">{error}</p>}

        {profile.is_public && (
          <>
            <div className="share-link">
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
              <button type="button" onClick={copy}>
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            {qr && (
              <div className="qr">
                <img src={qr} alt="QR code linking to your collection" />
                <p className="hint">Scan to open the collection.</p>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
