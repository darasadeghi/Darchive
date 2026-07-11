// Tiny fetch wrapper around the FastAPI backend.
// Paths are relative; Vite proxies them to http://127.0.0.1:8000 in dev.

async function req(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${detail ? ': ' + detail : ''}`)
  }
  return res.status === 204 ? null : res.json()
}

const qs = (params) => {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  )
  return new URLSearchParams(clean).toString()
}

export const api = {
  listRecords: () => req('/records'),

  addRecord: (record) =>
    req('/records', { method: 'POST', body: JSON.stringify(record) }),

  updateRecord: (id, changes) =>
    req(`/records/${id}`, { method: 'PUT', body: JSON.stringify(changes) }),

  deleteRecord: (id) => req(`/records/${id}`, { method: 'DELETE' }),

  placement: ({ artist, title, section }) =>
    req(`/records/placement?${qs({ artist, title, section })}`),

  searchDiscogs: ({ q, artist, title, barcode, catno, format }) =>
    req(`/discogs/search?${qs({ q, artist, title, barcode, catno, format })}`),

  health: () => req('/health'),
}
