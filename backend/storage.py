"""Tiny JSON-file storage. Keeps things simple: one file, load/save whole list."""

import json
import threading
from pathlib import Path

DATA_FILE = Path(__file__).parent / "records.json"
_lock = threading.Lock()


def load() -> list[dict]:
    if not DATA_FILE.exists():
        return []
    with DATA_FILE.open("r", encoding="utf-8") as f:
        return json.load(f)


def save(records: list[dict]) -> None:
    with _lock:
        with DATA_FILE.open("w", encoding="utf-8") as f:
            json.dump(records, f, indent=2, ensure_ascii=False)
