# Development log (prompts → work)

Entries are chronological. Newest at the bottom.

---

**Usage guide (Documentation)**

> "please create a md file that goes over how to use this app both as a user and a dev"

Added [docs/USAGE.md](./USAGE.md) with end-user flow (form, checkpoints, attribution, free-tier notes), developer setup (`npm install`, `.env`, `npm run dev`, tests, build), `POST /trip` contract, repo layout, and troubleshooting.

---

**Planned departure (UI)**

> "I would like to be able to select the time/date I am planning on taking off on my trip."

Added `datetime-local` **Planned departure** to [`client/src/App.tsx`](../client/src/App.tsx) (default: current local time), converting to ISO for `POST /trip`. Route summary shows `trip.meta.departureTime`. Updated [docs/USAGE.md](./USAGE.md) flow and behaviour notes.

---

**Location context at samples (Routing / Geocoding)**

> "I'm wondering if we need to add a part where it says the closest major city … OR what are my other options"

Implemented two complementary signals: **nearRoad** from ORS route step timelines ([`server/src/routeLabels.js`](../server/src/routeLabels.js), no extra calls) and **nearPlace** via ORS **reverse geocode** with TTL cache ([`server/src/openRouteService.js`](../server/src/openRouteService.js), [`server/src/buildTrip.js`](../server/src/buildTrip.js)). Samples now include **metersAlongRoute** for “mi from start.” UI shows place, road, distance, then coordinates ([`client/src/App.tsx`](../client/src/App.tsx)). Added tests in `routeLabels.test.js`. Documented tradeoffs (no “~5 mi to city boundary”) in [docs/USAGE.md](./USAGE.md).

---

**GitHub publish (Repository)**

> "I'd like to get this up on github... I created a repo here https://github.com/NoneTheWeisser/roadtrip"

Initialized git on `main`, added `origin` for [NoneTheWeisser/roadtrip](https://github.com/NoneTheWeisser/roadtrip), pushed initial commit. Tweaked [.gitignore](../.gitignore): stop ignoring `docs/` so USAGE/PROMPTS ship with the repo; ignore `.cursor/` locally.

---

**Stretch roadmap (Documentation)**

> "lets put it in it's own stretch.md doc"

Added [docs/STRETCH.md](./STRETCH.md): phased stretch goals (Tier A–D) for richer alerts and forecast fields on top of Open-Meteo, with pointers to `alerts.js` / `openMeteo.js` and a suggested implementation order.

---

**HeiGIT API migration (Routing / Geocoding)**

> "oh so should we update the code so we dont use the legacy api?"

Moved routing and geocoding off retired hosts. Directions now call `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson` (legacy `api.openrouteservice.org` returns HTTP 410). Geocoding uses HeiGIT **Photon** (`/photon/v1/api` and `/photon/v1/reverse`) because Pelias is deprecated (offline 2027-03-31). Photon properties are mapped to comma-separated labels so existing `simplifyPlaceLabel` still yields city/state. Same `ORS_API_KEY`. Mocked URL/mapping tests in `openRouteService.test.js`. Updated [docs/USAGE.md](./USAGE.md).

---

**HeiGIT migration notes (Documentation)**

> "okay, make sure we are documenting what we had and what we are trying"

Added [docs/API_MIGRATION.md](./API_MIGRATION.md): legacy `api.openrouteservice.org` endpoints and Pelias params, the Minneapolis–Duluth **410** failure, why Pelias-on-HeiGIT was not the target, current Photon + HeiGIT directions URLs, label-mapping decision, and the live trip check. Linked from [docs/USAGE.md](./USAGE.md). Noted the separate Open-Meteo km/h vs m/s alert mismatch as out of scope.

---

**Wind gusts in mph (Weather / UI)**

> "yes please, any other measurement is basically useless for me as a casual"

Open-Meteo requests now set `wind_speed_unit=mph`. Mapped fields are `windSpeedMph` / `windGustsMph`. Gust alerts fire at **31 mph** (same strength as the old 14 m/s bar) and the message reads “Wind gusts around N mph.” Updated alert/Open-Meteo tests, [docs/USAGE.md](./USAGE.md), and [docs/STRETCH.md](./STRETCH.md).

---

**OpenFreeMap trip map (UI / Weather)**

> "lets start building"

After **Plan trip**, the UI shows the route summary, then a MapLibre map on **OpenFreeMap Liberty**, then **Along the way**. Start and destination pins are distinct; checkpoint pins sit on the route. Hovering a list row highlights the matching pin. Pins and segments color by Alerts (default), precip chance, gusts mph, or snow/ice code, using the same bars as [`server/src/alerts.js`](../server/src/alerts.js) (45%, 31 mph, WMO ≥ 71). Segment color is the worse of the two endpoints. Added client tests for color thresholds and polyline slicing. Attribution includes OpenFreeMap / OpenMapTiles / OSM.

---

**Checkpoint weather bubble (UI)**

> "I think I would want it on click"

Clicking a map pin opens a slightly transparent rounded MapLibre popup with miles from start, place, ETA, precip chance, gusts, and any alerts. Clicking the same pin, the map, or the close control dismisses it. Hover still highlights the pin without opening the bubble.

---

**List click returns to the map (UI)**

> "now if we click on along the way marker in the list can it navigate us back to the map?"

Clicking an **Along the way** checkpoint scrolls the map into view, eases the camera to that pin, and opens the weather bubble. Hover still only highlights.

---

**Map recenter control (UI)**

> "on the map, is it possible to add like a recenter button or something that will refocus us on our trip. in my testing it's easy to get away from my area"

Added a **Recenter** button on the map that fits the camera back to the full route bounds (same padding and max zoom as the initial trip view).

---

**Nearest major town stretch (Documentation)**

> "stretch idea: right now we are showing mile markers, which is helpful, but I wonder if we could also lis like the nearest major town. like for example in we were on i94 in minnesota and near mile marker 90 we'd havee something like (ten miles from Alexandria, MN)"

Captured in [docs/STRETCH.md](./STRETCH.md) Tier C: Photon reverse with `osm_tag=place:city` and `place:town`, skip villages, haversine miles to the town center, extra cached HeiGIT call per checkpoint. Live I-94 probe west of Alexandria returned Alexandria at 8.5 mi. Left unimplemented pending a later increment.

---

**Fly.io deploy prep (Documentation / Deploy)**

> "I would like to map out a plan to deploy this app. to start out I'm just going to use git pages. I have been using these instrutions on previous apps when i deploy so I want to keep that the same."

Made the app Fly-ready while keeping the usual `fly.toml` + `Dockerfile` + `fly launch --ha=false` flow. Express serves `client/dist` in production on the same origin as `POST /trip`; root `npm start` runs `server/src/index.js` and still honors `PORT`. Added a workspace-aware Dockerfile (Node 20.19+, `npm ci --include=dev`, always `npm run build`), 256MB `fly.toml`, and `.dockerignore` so `.env` never enters the image. Documented secrets (`ORS_API_KEY`), one-machine cost rules, and the command list in [docs/DEPLOY.md](./DEPLOY.md). The first host is Fly.io so Express can keep `ORS_API_KEY` on the server and serve the React UI.

---

**Fly Linux Rolldown build (Deploy)**

> "okay, please help"

`fly launch` for `nonetheweisser-roadtrip` failed at `npm run build` because Vite 8 / Rolldown could not find `@rolldown/binding-linux-x64-gnu`. The lockfile was generated on macOS and only recorded Darwin native optional packages (Rolldown, lightningcss, Tailwind oxide). The Dockerfile now explicitly installs the matching linux/amd64 binaries after `npm ci` and before the client build.

---

**Use my location for Start (UI / Geocoding)**

> "lets do it"

Added a **Use my location** outline button beside the Start field. The browser Geolocation API reads coordinates; the client posts them to `POST /reverse-geocode`, which reverse-geocodes with HeiGIT Photon, simplifies to a city/state label, and caches by rounded lat/lon. Start stays editable. Permission, timeout, and lookup errors show under Start. Tests cover coordinate validation, cache hits, and client error copy; [docs/USAGE.md](./USAGE.md) documents the new endpoint.

---

**Favicon (UI)**

> "I have a roadtrip.svg saved in the public folder"

Pointed [`client/index.html`](../client/index.html) at `/roadtrip.svg`. Vite serves [`client/public/roadtrip.svg`](../client/public/roadtrip.svg) at the site root in dev and copies it into `client/dist` for production.

---

**Header logo (UI)**

> "can we find a way to use this as a logo now for the app"

Placed the same `/roadtrip.svg` pin in the [`App.tsx`](../client/src/App.tsx) header beside **Road trip weather**. The image is decorative (`alt=""`) because the heading already names the app.

---

**Logo accent color (UI)**

> "lets use the logo color (5b1a8e) as an accent. button for sure"

Added Tailwind theme token `--color-accent: #5b1a8e` in [`client/src/index.css`](../client/src/index.css). Primary and selected buttons use that fill; secondary buttons use it for label text. Matching chrome: selected checkpoint rows, hot-pin outline, and the start-pin color. Updated [`roadtrip.svg`](../client/public/roadtrip.svg) fill from `#5b2c89` to the same `#5b1a8e`. Snow/ice map encoding stays indigo so weather colors remain distinct from brand chrome.

---

**Heimdall's Highway (UI)**

> "Heimdall's on first line, highway smaller then the pin next to it"

Renamed the app header in [`App.tsx`](../client/src/App.tsx) to a stacked title: **Heimdall's** on the first line, **Highway** smaller underneath, with the existing pin beside the stack. Set the browser tab title in [`index.html`](../client/index.html) to **Heimdall's Highway**.

---

**Centered wordmark (UI)**

> "we can strip any formatting that's already there if its getting in the way... I want this to read more as a logo with text centered on page, Heimdall much bigger, highway slight smaller, then logo to the right"

Restyled the [`App.tsx`](../client/src/App.tsx) header as a centered lockup: large **Heimdall's**, **Highway** one step smaller, pin on the right. Dropped the previous left-aligned header sizing and the empty subtitle line.

---

**Pin on the left (UI)**

> "lets put the logo to the left"

Moved the header pin in [`App.tsx`](../client/src/App.tsx) to the left of the **Heimdall's Highway** wordmark. The lockup stays centered on the page.
