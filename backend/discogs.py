"""Thin Discogs API client.

Only what we need: search the Discogs database by free text, artist, title,
and/or barcode, and normalize the hits into the shape our app uses.

Auth: a personal access token read from the DISCOGS_TOKEN env var. Discogs
requires the token for cover images and a usable rate limit (60/min vs 25/min),
and also requires a descriptive User-Agent header.
"""

import os
import re

import httpx

SEARCH_URL = "https://api.discogs.com/database/search"
DEFAULT_USER_AGENT = "RecordCollection/0.1 +https://localhost"


def is_configured() -> bool:
    return bool(os.getenv("DISCOGS_TOKEN"))


def _headers() -> dict:
    token = os.getenv("DISCOGS_TOKEN", "")
    user_agent = os.getenv("DISCOGS_USER_AGENT", DEFAULT_USER_AGENT)
    headers = {"User-Agent": user_agent}
    if token:
        headers["Authorization"] = f"Discogs token={token}"
    return headers


_DISAMBIG = re.compile(r"\s*\(\d+\)\s*$")  # Discogs "(2)" duplicate-name suffix


def _has_non_ascii(s: str) -> bool:
    return any(ord(c) > 127 for c in s)


def _clean_name(name: str) -> str:
    """Strip Discogs' localized-alias annotations and disambiguation marks.

    Discogs pressings often embed a localized name, e.g.
      "Radiohead = レディオヘッド*"  or  "Radiohead, レディオヘッド*"
    and disambiguate duplicate names with "*" / "(2)". We only drop an alias
    when it actually contains non-ASCII text, so multi-artist strings like
    "Ludwig van Beethoven, Herbert von Karajan" are left intact.
    """
    s = name.strip()
    if " = " in s:
        head, alias = s.split(" = ", 1)
        if _has_non_ascii(alias):
            s = head
    if ", " in s:
        head, tail = s.rsplit(", ", 1)
        if _has_non_ascii(tail):
            s = head
    s = _DISAMBIG.sub("", s).rstrip("*").strip()
    return s or name.strip()


def _split_title(combined: str) -> tuple[str, str]:
    """Discogs returns 'Artist - Album'; split on the first ' - ' and clean both."""
    if " - " in combined:
        artist, title = combined.split(" - ", 1)
        return _clean_name(artist), _clean_name(title)
    return "", _clean_name(combined)


def _normalize(hit: dict) -> dict:
    genres = hit.get("genre") or []
    artist, title = _split_title(hit.get("title", ""))
    year = hit.get("year")
    try:
        year = int(year) if year else None
    except (TypeError, ValueError):
        year = None
    barcodes = hit.get("barcode") or []
    catno = hit.get("catno")
    if not catno or str(catno).strip().lower() == "none":
        catno = None
    formats = hit.get("format") or []
    return {
        "discogs_id": hit.get("id"),
        "artist": artist,
        "title": title,
        "year": year,
        "cover_image": hit.get("cover_image"),
        "thumb": hit.get("thumb"),
        "genres": genres,
        "barcode": barcodes[0] if barcodes else None,
        "catno": catno,
        "format": ", ".join(formats) if formats else None,
        "country": hit.get("country") or None,
        "suggested_section": "classical" if "Classical" in genres else "main",
    }


def _completeness(result: dict) -> int:
    """Rank fuller results first — ones with a year and cover art are more
    useful to pick from than bare stubs."""
    return (1 if result["year"] else 0) + (1 if result["cover_image"] else 0)


def search(q=None, artist=None, title=None, barcode=None, catno=None, format=None) -> dict:
    """Search Discogs. Returns {configured, results, error}.

    Any subset of q/artist/title/barcode/catno/format may be provided. Returns an
    empty result set (with a message) when no token is configured or nothing matches.
    `format` narrows to a pressing type (e.g. "LP", "CD"); it filters but does not
    on its own constitute a searchable term.
    """
    if not is_configured():
        return {
            "configured": False,
            "results": [],
            "error": "No Discogs token configured. Add DISCOGS_TOKEN to backend/.env.",
        }

    params = {"type": "release", "per_page": 20}
    if q:
        params["q"] = q
    if artist:
        params["artist"] = artist
    if title:
        params["release_title"] = title
    if barcode:
        params["barcode"] = barcode
    if catno:
        params["catno"] = catno

    # A format on its own isn't a search term — only a filter on real criteria.
    searchable = len(params) > 2
    if format:
        params["format"] = format

    if not searchable:
        return {"configured": True, "results": [], "error": "Enter a search term."}

    try:
        resp = httpx.get(SEARCH_URL, params=params, headers=_headers(), timeout=15)
    except httpx.RequestError as exc:
        return {"configured": True, "results": [], "error": f"Discogs request failed: {exc}"}

    if resp.status_code == 429:
        return {"configured": True, "results": [],
                "error": "Discogs rate limit hit (60/min). Wait a moment and retry."}
    if resp.status_code == 401:
        return {"configured": True, "results": [],
                "error": "Discogs rejected the token (401). Check DISCOGS_TOKEN."}
    if resp.status_code != 200:
        return {"configured": True, "results": [],
                "error": f"Discogs returned HTTP {resp.status_code}."}

    hits = resp.json().get("results", [])
    # Stable sort keeps Discogs' relevance order within equal completeness.
    results = sorted((_normalize(h) for h in hits), key=_completeness, reverse=True)
    return {"configured": True, "results": results, "error": None}
