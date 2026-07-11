"""Record collection backend.

A small FastAPI app that ingests records and returns them sorted into three
sections:
  - "main"      : the alphabetized A-Z collection (by artist, then album)
  - "best"      : the Greatest Albums shelf
  - "classical" : classical music, kept on its own side

Records can be enriched from Discogs (cover image, release year, barcode).

Run it:
    cd record_collection/backend
    pip install -r ../requirements.txt
    uvicorn main:app --reload
"""

import uuid
from enum import Enum
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()  # read backend/.env before anything reads DISCOGS_TOKEN

import discogs  # noqa: E402  (import after load_dotenv)
import storage  # noqa: E402
from sorting import filing_letter, record_sort_key, sort_key  # noqa: E402

app = FastAPI(title="Record Collection")

# Allow the React dev server (any localhost port) to talk to us.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class Section(str, Enum):
    main = "main"
    best = "best"
    classical = "classical"


class RecordIn(BaseModel):
    title: str
    artist: str
    section: Section = Section.main
    year: Optional[int] = None
    cover_image: Optional[str] = None
    thumb: Optional[str] = None
    barcode: Optional[str] = None
    catno: Optional[str] = None
    format: Optional[str] = None
    country: Optional[str] = None
    discogs_id: Optional[int] = None
    genres: List[str] = []


class RecordUpdate(BaseModel):
    title: Optional[str] = None
    artist: Optional[str] = None
    section: Optional[Section] = None
    year: Optional[int] = None
    cover_image: Optional[str] = None
    thumb: Optional[str] = None
    barcode: Optional[str] = None
    catno: Optional[str] = None
    format: Optional[str] = None
    country: Optional[str] = None
    discogs_id: Optional[int] = None
    genres: Optional[List[str]] = None


class Record(RecordIn):
    id: str


def _find(records: list, record_id: str) -> dict:
    for r in records:
        if r["id"] == record_id:
            return r
    raise HTTPException(status_code=404, detail="Record not found")


@app.get("/records")
def list_records():
    """Return every record, grouped by section and sorted within each."""
    records = storage.load()
    grouped = {s.value: [] for s in Section}
    for r in records:
        grouped.setdefault(r.get("section", "main"), []).append(r)

    result = {}
    for section, items in grouped.items():
        items.sort(key=record_sort_key)
        for item in items:  # annotate for easy display
            item["filing_letter"] = filing_letter(item["artist"])
        result[section] = items
    return result


@app.post("/records", response_model=Record, status_code=201)
def add_record(record: RecordIn):
    records = storage.load()
    new = record.model_dump()
    new["section"] = record.section.value
    new["id"] = uuid.uuid4().hex
    records.append(new)
    storage.save(records)
    return new


@app.put("/records/{record_id}", response_model=Record)
def update_record(record_id: str, update: RecordUpdate):
    records = storage.load()
    record = _find(records, record_id)
    data = update.model_dump(exclude_none=True)
    if isinstance(data.get("section"), Section):
        data["section"] = data["section"].value
    record.update(data)
    storage.save(records)
    return record


@app.delete("/records/{record_id}", status_code=204)
def delete_record(record_id: str):
    records = storage.load()
    _find(records, record_id)  # 404 if missing
    records = [r for r in records if r["id"] != record_id]
    storage.save(records)


@app.get("/records/placement")
def placement(artist: str, title: str = "", section: Section = Section.main):
    """Where would this album sit in its section? Return the neighbors so the
    user knows between which two records to physically shelve the new one.
    """
    records = [r for r in storage.load() if r.get("section", "main") == section.value]
    records.sort(key=record_sort_key)

    candidate_key = (sort_key(artist), sort_key(title))

    def neighbor(r):
        return {"artist": r["artist"], "title": r["title"], "year": r.get("year")}

    previous = None
    following = None
    for r in records:
        if record_sort_key(r) <= candidate_key:
            previous = r
        else:
            following = r
            break

    return {
        "section": section.value,
        "filing_letter": filing_letter(artist),
        "previous": neighbor(previous) if previous else None,
        "next": neighbor(following) if following else None,
    }


@app.get("/discogs/search")
def discogs_search(
    q: str = "",
    artist: str = "",
    title: str = "",
    barcode: str = "",
    catno: str = "",
    format: str = "",
):
    """Search Discogs by any of: free text, artist, title, barcode, catalog no.,
    optionally filtered by format (e.g. LP, CD)."""
    return discogs.search(
        q=q or None,
        artist=artist or None,
        title=title or None,
        barcode=barcode or None,
        catno=catno or None,
        format=format or None,
    )


@app.get("/health")
def health():
    return {"status": "ok", "discogs_configured": discogs.is_configured()}
