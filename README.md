# Darchive

A hosted, multi-user record-collection manager. Sign in, catalog your vinyl with
album art and details pulled from [Discogs](https://www.discogs.com), browse it
sorted by **artist → album** across three shelves, and share a read-only public
link (with QR code) to your collection.

- **main** — the alphabetized A–Z collection
- **best** — the Greatest Albums shelf
- **classical** — classical music, kept on its own side

## Features

- **Accounts** — email/password login; each user has their own private collection.
- **Search Discogs** by artist, album, barcode, and/or catalog number; pick a match to
  auto-fill cover art, year, format, country, genre, and catalog number.
- **Fast entry** — autocomplete as you type; ↑/↓/←/→ + Enter to pick a result; "Recently
  added" strip with one-click undo; duplicate detection (by album or exact pressing).
- **Placement helper** — shows which two records a new one belongs between.
- **Browse** — filter, List/Grid views, A–Z dividers, per-decade stats; **★** to shelve as a
  Greatest Album, inline edit, move, delete.
- **Sharing** — a stable public URL (`/c/<name>`) with a privacy toggle; shareable by link or
  **QR code**. Visitors get a read-only view, no login required.

## Sorting rules

- Leading articles are ignored: *The Beatles* files under **B**.
- Full names sort by first name: *Bob Dylan* files under **B** (Bob).
- Within an artist, albums are alphabetized.

## Architecture

- **Frontend** — React + Vite (`frontend/`). Auth, data, and sorting run client-side.
- **Auth + database** — [Supabase](https://supabase.com) (Postgres + email/password auth).
  Row-Level Security enforces per-user isolation and public-read sharing —
  see [`supabase/schema.sql`](supabase/schema.sql).
- **Discogs proxy** — a Netlify serverless function ([`frontend/netlify/functions/discogs.js`](frontend/netlify/functions/discogs.js))
  keeps the Discogs token server-side.
- **Hosting** — Netlify (static site + function); config in [`netlify.toml`](netlify.toml).

The original FastAPI backend (`backend/`) is kept only as a reference / for local Discogs
during dev; production uses the function.

## Local development

1. **Supabase**: create a project, run `supabase/schema.sql`, disable email confirmation
   (Auth → Email) for instant signup.
2. **Frontend env**: `cp frontend/.env.example frontend/.env` and fill:
   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```
3. **Discogs (dev)**: the frontend defaults to `/discogs/search`, proxied to the local FastAPI
   backend (which holds `DISCOGS_TOKEN` in `backend/.env`). Start it:
   ```
   cd backend && python3 -m venv .venv && source .venv/bin/activate
   pip install -r ../requirements.txt && uvicorn main:app --reload
   ```
4. **Run the app**:
   ```
   cd frontend && npm install && npm run dev     # http://127.0.0.1:5173
   ```

## Deploy (Netlify)

Connect the repo to Netlify. Env vars:
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — build-time (client).
- `VITE_DISCOGS_ENDPOINT=/.netlify/functions/discogs` — build-time.
- `DISCOGS_TOKEN` — function only (server-side).
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` — optional, function only. From an
  app at developer.spotify.com. With them, the record card links straight to the
  album and its songs on Spotify; without them it links to Spotify search.
  `SPOTIFY_MARKET` (two-letter country, default `US`) picks the catalogue.

## Migrating existing data

To import an old `backend/records.json` into a user's account (from `frontend/`):
```
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... IMPORT_USER_EMAIL=you@example.com \
  node scripts/import_records.mjs
```

## Data model

Records: `artist`, `title`, `section` (`main`/`best`/`classical`), plus optional `year`,
`cover_image`, `thumb`, `barcode`, `catno`, `format`, `country`, `discogs_id`, `genres`.
