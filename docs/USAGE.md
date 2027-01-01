# Road trip weather — user and developer guide

This document explains how to run and use the app in the browser, and how to work on the codebase.

---

## Using the app (end user)

### What you need

- The app running locally (see [Development setup](#development-setup) below) or deployed on Fly.io (see [DEPLOY.md](./DEPLOY.md)).
- An **OpenRouteService / HeiGIT** API key configured on the server (routing and geocoding). Weather uses **Open-Meteo’s public API** (no key). Routing uses `api.heigit.org/openrouteservice`; place search uses HeiGIT **Photon** (`api.heigit.org/photon/v1`). The retired host `api.openrouteservice.org` is documented in [API_MIGRATION.md](./API_MIGRATION.md).

### Free tier and use

- **OpenRouteService** has daily and per-minute limits on free plans; repeated trips and autocomplete-style searches can add up—this project uses short in-memory caching to reduce repeat calls.
- **Open-Meteo’s** free API is intended for **non‑commercial** use. Follow their [terms](https://open-meteo.com/en/terms) and keep **[attribution](https://open-meteo.com/en/license)** visible where you show forecasts (the UI lists attribution on the results page).
- **OpenFreeMap** public tiles need no API key. Keep the map attribution visible (OpenFreeMap, OpenMapTiles, OpenStreetMap). Do not point the app at `tile.openstreetmap.org`; those volunteer servers are not a tile CDN.

### Typical flow

1. Start the development servers (`npm run dev` from the repository root) so the **API** is on port **3001** and the **web UI** is on **5173** (Vite default).
2. Open the URL Vite prints (usually `http://localhost:5173`). The page sits on a rainbow gradient. A white panel holds the **Heimdall's Highway** logo, a short left-aligned note that the app plans the drive and the weather along the way, named for the watchman who kept lookout, and the trip form. Under the panel, the footer shows `@nonetheweisser 2026` and version `1.0.0`.
3. Enter a **start** and **destination** as plain text (city, address, or place name—same ideas as other map apps). Next to **Start**, **Use my location** asks the browser for permission, reverse-geocodes your coordinates, and fills the field with a city/state label you can still edit.
4. Choose **planned departure** with the date and time picker (your **device’s local timezone**). The client sends that instant to the server as ISO 8601 so each route checkpoint gets the right forecast hour.
5. Set **sample every (minutes)** to control how often checkpoints are placed along the drive (for example 45 minutes). The server uses **drive time**, not distance, between checkpoints (see [`server/src/sampler.js`](../server/src/sampler.js)).
6. Click **Plan trip & weather**. Wait for the route and forecast checkpoints to load.
7. Read the **Route** summary (including the departure time you chose), then the **Map**: OpenFreeMap Liberty with start, checkpoint, and destination pins, plus a weather-colored route. Switch the map layer among Alerts, Precip chance, Gusts, and Snow / ice. Hover a checkpoint in **Along the way** to highlight its pin. Click a pin to open a small bubble with miles from start, place, ETA, and weather. Use **Recenter** on the map to fit the whole trip again after panning or zooming away.
8. Read **Along the way**: each row is a checkpoint time, **human location context** (see below), and any **alerts** when simple thresholds are exceeded (precipitation probability, wind gusts in **mph**, snow/ice–style weather codes). Click a row to scroll back to the map, center that checkpoint, and open its weather bubble.

### Behaviour details

- **Checkpoint location text:** Each sample includes **miles from the start** of the route, a **road or instruction line** from OpenRouteService turn-by-turn data (no extra API call), and a **short place label** (city/state-style) from ORS **reverse geocoding** at the sample point (counts toward your ORS quota; results are cached by rounded coordinates). Raw latitude/longitude stay in small monospace type for debugging or maps. Distances like “~5 mi to Fergus Falls” are **not** computed—you get the name of the area ORS associates with that point, not distance to a city boundary.
- **Departure time:** The UI sets a default of “now” and lets you change it. The API still accepts optional `departureTime` (ISO 8601); if omitted (e.g. direct API calls), the server uses **now**.
- **Current location:** **Use my location** uses the browser Geolocation API (HTTPS or `localhost` only). The client sends latitude/longitude to `POST /reverse-geocode`; the server reverse-geocodes with HeiGIT Photon and returns a short label such as `Minneapolis, Minnesota`. Results are cached by rounded coordinates. If permission is denied or the lookup fails, Start stays a normal text field.
- **Errors:** If the server returns an error (missing API key, bad address, upstream failure), the message appears under the form. Location errors appear under the Start field.
- **Maps:** After a trip loads, MapLibre draws the route on OpenFreeMap Liberty. Start and destination pins stay accent purple and teal; checkpoint pins and the line between them follow the selected weather layer. Default **Alerts** colors a pin amber when that sample has any current threshold alert. Segment color uses the worse of the two endpoint checkpoints. Click a pin to open a rounded weather bubble; click the map or the close control to dismiss it. Clicking an **Along the way** row scrolls to the map, centers that pin, and opens the same bubble. **Recenter** fits the camera back to the full route. If tiles fail, the checkpoint list still works.

---

## Development setup

### Prerequisites

- **Node.js** 18+ recommended (uses global `fetch` on the server).
- **npm** (workspaces are used at the repo root).

### First-time install

From the repository root (`roadtrip/`, one level above this `docs/` folder):

```bash
npm install
```

Copy environment template and add your ORS key:

```bash
cp .env.example .env
```

Edit `.env` and set `ORS_API_KEY`. Optional: `PORT` (default `3001`), `CORS_ORIGINS` (comma-separated allowlist; leave empty in local dev to allow all origins).

### Run everything (API + UI)

```bash
npm run dev
```

- **Server:** `http://localhost:3001` — `GET /health`, `POST /trip`, `POST /reverse-geocode`
- **Client:** Vite dev server (typically `http://localhost:5173`) proxies `/trip`, `/health`, and `/reverse-geocode` to the API (see [`client/vite.config.ts`](../client/vite.config.ts)).

### Run API or UI alone

```bash
npm run dev -w server
npm run dev -w client
```

If you run the client alone, ensure the server is already running so proxied requests succeed.

### Tests

```bash
npm test
```

Runs **Vitest** in `server` (sampler, Open-Meteo mapping, alert thresholds, HeiGIT/Photon URL mapping, city/state geocode candidate picking, current-location reverse lookup) and `client` (map color thresholds, polyline slicing, location error copy and reverse-geocode fetch). External APIs are not called in these tests.

### Production build and Fly.io

The root `build` script builds the **client** static assets into `client/dist`:

```bash
npm run build
```

In production (`NODE_ENV=production`), Express serves `client/dist` and still handles `GET /health`, `POST /trip`, and `POST /reverse-geocode` on the same origin. Root `npm start` runs `node server/src/index.js`. Fly sets `PORT=8080` and `NODE_ENV=production`; set `ORS_API_KEY` with `fly secrets`, not in the image. Full steps: [DEPLOY.md](./DEPLOY.md).

Local production check:

```bash
npm run build
NODE_ENV=production PORT=8080 npm start
```

---

## API reference (developers)

### `GET /health`

Returns JSON such as `{ "ok": true, "hasOrsKey": true }` so you can verify the process and configuration.

### `POST /reverse-geocode`

**Headers:** `Content-Type: application/json`

**Body:** `{ "lat": number, "lon": number }` — device coordinates from the browser.

**Success (200):** `{ "label": "Minneapolis, Minnesota" }` — short place name for the Start field.

**Errors:** `400` invalid coordinates, `503` missing `ORS_API_KEY`, `502` upstream failure with `{ "error": "message" }`. Cached by rounded lat/lon.

### `POST /trip`

**Headers:** `Content-Type: application/json`

**Body:**

| Field | Type | Required | Notes |
|--------|------|----------|--------|
| `origin` | string | yes | Start label for geocoding |
| `destination` | string | yes | End label for geocoding |
| `departureTime` | string (ISO 8601) | no | Defaults to current time on the server |
| `sampleIntervalMinutes` | number | no | Default **45**; valid values depend on client validation (UI uses 15–120 step 15) |

**Success (200):** `{ "trip": { ... } }` — shape includes `meta`, `route` (duration, distance, coordinates, resolved labels), and `samples[]` with `etaISO`, `position`, `weather`, and `alerts`.

**Errors:** `400` validation, `503` missing `ORS_API_KEY`, `502` upstream or internal failure with `{ "error": "message" }`.

---

## Project layout (developers)

| Path | Role |
|------|------|
| [`client/`](../client/) | Vite + React + TypeScript + Tailwind + Zustand UI |
| [`client/src/TripMap.tsx`](../client/src/TripMap.tsx) | MapLibre map, OpenFreeMap Liberty, pins, weather-colored segments |
| [`client/src/sampleMapColor.ts`](../client/src/sampleMapColor.ts) | Pin/segment colors using the same alert bars as the server |
| [`server/src/index.js`](../server/src/index.js) | Express app, routes, CORS, env; in production also serves `client/dist` |
| [`server/src/reverseLookup.js`](../server/src/reverseLookup.js) | Cached Photon reverse geocode for **Use my location** |
| [`client/src/currentLocation.ts`](../client/src/currentLocation.ts) | Browser geolocation + `/reverse-geocode` client |
| [`Dockerfile`](../Dockerfile) / [`fly.toml`](../fly.toml) | Fly.io image and one 256MB machine (see [DEPLOY.md](./DEPLOY.md)) |
| [`server/src/buildTrip.js`](../server/src/buildTrip.js) | Orchestrates geocode → directions → sampling → Open-Meteo |
| [`server/src/openRouteService.js`](../server/src/openRouteService.js) | HeiGIT Photon geocode + ORS driving GeoJSON |
| [`docs/API_MIGRATION.md`](./API_MIGRATION.md) | Legacy ORS URLs, the 410 failure, and the current HeiGIT/Photon endpoints |
| [`server/src/openMeteo.js`](../server/src/openMeteo.js) | Open-Meteo hourly fetch + mapping |
| [`server/src/sampler.js`](../server/src/sampler.js) | Time-based samples along polyline |
| [`server/src/alerts.js`](../server/src/alerts.js) | Threshold rules for UI alerts |
| [`server/src/cache.js`](../server/src/cache.js) | In-memory TTL cache for ORS calls |
| [`.cursor/rules/road-trip-weather-mvp.mdc`](../.cursor/rules/road-trip-weather-mvp.mdc) | Project conventions for incremental work, tests, and `docs/PROMPTS.md` checkpoints |

---

## Troubleshooting

- **`503` missing ORS_API_KEY:** Create `.env` at the **repo root** (same level as `package.json`). The server loads `../../.env` relative to `server/src`, which resolves to that root file. On Fly, use `fly secrets set ORS_API_KEY=…` ([DEPLOY.md](./DEPLOY.md)).
- **CORS errors in the browser:** If you deploy with a strict `CORS_ORIGINS`, include the exact origin of your frontend (scheme + host + port).
- **Geocode or directions failures:** Check the error message body; verify the ORS key quota and that place names are specific enough. HTTP **410** from `api.openrouteservice.org` means the retired host is still in use; this app calls `api.heigit.org`. See [API_MIGRATION.md](./API_MIGRATION.md). Queries like `big sky, MT` expand the state abbreviation, then pick a same-name town/city from several Photon hits so routing starts on a road rather than a locality centroid.

When you change behaviour that affects routing, sampling, or forecasts, append a chronological entry to `docs/PROMPTS.md` per the project rule (Title, Quote, Summary).
