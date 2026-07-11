# Mobile Input System — Design & Implementation Plan

Status: **planned, not started** (deferred; laptop entry in use for now)

## Goal

Let the user add records from a **phone** by scanning a barcode with the phone camera,
reusing the existing Discogs search + placement flow. The phone is the right tool because
you can hold the record up to it; laptop webcams are ergonomically poor for scanning.

## Why this is mostly *infrastructure*, not code

The scanning logic is small. The effort/time is dominated by two things AI speed does **not**
compress:
1. **One-time setup only the user can do** — install/auth Tailscale, grant camera permission.
2. **The iOS-Safari camera debugging loop** — runs through the user (ship → test on phone →
   report → fix), gated by physical-device testing, not typing speed.

So sequence the work: build + verify everything locally first, *then* hand the user a short
phone-test checklist so back-and-forth only starts once the code is known-good.

## Architecture

```
 iPhone (Safari)  ──HTTPS──▶  Vite dev/preview (Mac)  ──proxy──▶  FastAPI backend (Mac)
        │                          served over Tailscale hostname
        └── camera → ZXing decode → barcode → existing /discogs/search?barcode=…
```

- **Transport: Tailscale, not raw LAN.** `tailscale serve` provides a real, trusted HTTPS
  hostname for the Mac, reachable only by the user's own devices. This solves the
  `getUserMedia` secure-context requirement *and* avoids exposing an unauthenticated API to
  shared Wi-Fi. Preferred over `mkcert` + `0.0.0.0` (which throws cert warnings and exposes
  the app to the whole LAN).

## Work items

### 1. Frontend — barcode scanner (`frontend/src/BarcodeScanner.jsx`)
- Dependency: **`@zxing/browser`** (ZXing) — reads UPC/EAN reliably across browsers. Optionally
  use the native `BarcodeDetector` API when present, with ZXing as fallback.
- A **"Scan" button** next to the Barcode field in `AddAlbum.jsx` opens a camera view
  (modal/overlay). On a successful decode: stop the stream, fill `query.barcode`, and let the
  existing debounced autocomplete fire the Discogs search.
- **Camera lifecycle**: request `getUserMedia({ video: { facingMode: 'environment' } })` (rear
  camera), attach to a `<video>`, run the ZXing decode loop, and **fully stop all tracks** on
  success/close/unmount to release the camera.
- **iOS Safari specifics** (the risky part): `<video playsinline muted autoplay>`, start only
  from a user gesture (the button tap), and handle the case where Safari returns no devices
  until permission is granted. Graceful fallbacks for denied/no-camera → keep manual entry.

### 2. Frontend — responsive layout
- The current layout is desktop-oriented. For phone widths:
  - Stack the search form fields vertically; enlarge tap targets (min ~44px height).
  - Compose panel: cover above fields; full-width inputs.
  - Results: single column.
  - Add a viewport-based CSS breakpoint (~600px). No framework needed — plain media queries.

### 3. Backend — network + auth
- Add a run mode binding to `0.0.0.0` (Tailscale serve proxies to it), keeping `127.0.0.1` the
  default for laptop-only use.
- **Add a shared secret** before any non-localhost exposure: a simple `X-Access-Token` header
  (or `?token=`) checked by a FastAPI dependency; value from `.env`. Without this, anyone on the
  network can read/wipe the collection.
- **Tighten CORS** from `*` to the Tailscale origin once known.

### 4. Infra — Tailscale
- User installs Tailscale on Mac + phone (same tailnet).
- `tailscale serve https / http://127.0.0.1:5173` (or serve the built frontend) → stable HTTPS
  URL for the phone. Document the exact command in the README.

## Dependencies
- `@zxing/browser` (frontend). No new backend deps beyond the auth check.

## Testing / verification
Locally verifiable (no phone):
- Component compiles; servers bind; Tailscale HTTPS URL responds (curl); auth header enforced.
Requires the user's phone (unavoidable):
- Camera permission prompt appears; rear camera opens; a real barcode decodes and populates the
  field; search returns the right pressing; add → appears in Browse. Camera stream stops after.

## Risks
- **iOS Safari camera quirks** — the main unknown; budget 1–3 device round-trips.
- **Barcode coverage** — much older vinyl has no barcode; catalog-number entry remains the
  fallback for those (already supported).
- **Tailscale dependency** — if the user won't install it, fall back to `mkcert` + LAN bind,
  accepting cert warnings and adding the shared-secret auth as non-optional.

## Rollout order
1. Build scanner + responsive CSS + backend bind/auth; verify everything locally.
2. User sets up Tailscale (one-time), following README steps.
3. Short guided phone-test loop to shake out iOS issues.
