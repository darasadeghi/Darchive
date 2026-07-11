"""Sorting logic for the record collection.

Rules:
- Sort by artist first, then by album title.
- Ignore a leading article ("the", "a", "an") when comparing, so
  "The Beatles" files under B.
- Full names sort by their first name, so "Bob Dylan" files under B(ob).
  We get this for free by sorting on the whole artist string (minus any
  leading article) rather than trying to detect a surname.
"""

LEADING_ARTICLES = ("the ", "a ", "an ")


def sort_key(value: str) -> str:
    """Normalize a string for alphabetical comparison.

    Lowercases, strips surrounding whitespace, and drops a single leading
    article so "The Beatles" -> "beatles".
    """
    normalized = value.strip().lower()
    for article in LEADING_ARTICLES:
        if normalized.startswith(article):
            return normalized[len(article):].strip()
    return normalized


def record_sort_key(record: dict) -> tuple[str, str]:
    """Sort key for a record: by artist, then album title."""
    return (sort_key(record.get("artist", "")), sort_key(record.get("title", "")))


def filing_letter(artist: str) -> str:
    """The letter/section this artist files under (for display)."""
    key = sort_key(artist)
    if not key:
        return "#"
    first = key[0]
    return first.upper() if first.isalpha() else "#"
