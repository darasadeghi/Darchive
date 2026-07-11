# Record Collection

Sort and browse a record collection by **artist**, then **album title**, across three shelves,
with album art and release year pulled from [Discogs](https://www.discogs.com).

- **main** — the alphabetized A–Z collection
- **best** — the Greatest Albums shelf
- **classical** — classical music, kept on its own side

## Sorting rules

- Leading articles are ignored: *The Beatles* files under **B**.
- Full names sort by first name: *Bob Dylan* files under **B** (Bob).
- Within an artist, albums are alphabetized (articles ignored too).

## Features

- **Search Discogs** by artist, album, barcode, and/or catalog number; pick a match to
  auto-fill cover art, year, genre, and catalog number. Searching by catalog number is the
  reliable way to pin down a specific pressing when covers or track lists differ.
- **Cleaned names** — Discogs' localized-pressing annotations (e.g. `Radiohead = レディオヘッド*`)
  are stripped down to plain `Radiohead`.
- **Placement helper** — when adding a record, the app shows which two records it belongs
  between so you know exactly where to shelve it.
- **Auto-classify** — albums with a Classical genre pre-select the Classical shelf.
- **Fast entry** — search autocompletes as you type; ↑/↓ + Enter pick a result without the
  mouse; a "Recently added" strip offers one-click undo.
- **Duplicate detection** — warns when an album (or exact pressing, by catalog number) is
  already in the collection.
- **Result disambiguation** — each Discogs result shows year, format, country, and catalog
  number, and fuller results (with year + cover) are ranked first.
- **Browse** — filter by artist/album/barcode/catalog no.; toggle a **List** or cover **Grid**
  view; a stats bar shows totals per shelf and by decade. Per record: **★** to send it to
  Greatest Albums, inline **edit**, move between shelves, or delete. The main shelf is
  grouped A–Z with dividers.

## 1. Backend (FastAPI)

```bash
cd record_collection/backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r ../requirements.txt

# Discogs token (free): https://www.discogs.com/settings/developers
cp .env.example .env      # then paste your token into DISCOGS_TOKEN

uvicorn main:app --reload   # serves http://127.0.0.1:8000
```

Interactive API docs: http://127.0.0.1:8000/docs

Without a token the app still runs — you just add records manually (no Discogs lookup).

## 2. Frontend (React + Vite)

```bash
cd record_collection/frontend
npm install
npm run dev                 # serves http://127.0.0.1:5173
```

The dev server proxies `/records`, `/discogs`, and `/health` to the backend on port 8000,
so start the backend first.

## API

| Method | Path                        | Purpose                                       |
|--------|-----------------------------|-----------------------------------------------|
| GET    | `/records`                  | All records, grouped by section & sorted      |
| POST   | `/records`                  | Add a record                                  |
| PUT    | `/records/{id}`             | Update a record (e.g. move sections)          |
| DELETE | `/records/{id}`             | Remove a record                               |
| GET    | `/records/placement`        | Prev/next neighbors for `artist,title,section`|
| GET    | `/discogs/search`           | Search Discogs by `q,artist,title,barcode,catno`, filter by `format` |
| GET    | `/health`                   | Status + whether a Discogs token is set       |

Records carry: `artist`, `title`, `section` (`main`/`best`/`classical`), plus optional
`year`, `cover_image`, `thumb`, `barcode`, `catno`, `format`, `country`, `discogs_id`,
`genres`.

Data is stored in `backend/records.json`.
