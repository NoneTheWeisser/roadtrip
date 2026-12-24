OpenFreeMap trip map

Goal

Put the route on a real map in the app, using the OpenFreeMap look already previewed. Weather colors stay a stretch: first the map, pins, and list-to-map linking; color encoding later.

The current UI is a form plus a checkpoint list in [client/src/App.tsx](client/src/App.tsx). The header still says “MapLibre UI next.” The trip object already has what a map needs:





trip.route.coordinates — ORS polyline as [lon, lat][]



trip.samples[].position — { lon, lat }



trip.samples[].alerts and weather — enough for later coloring, no new forecast fetch

flowchart LR
  tripApi["POST /trip"] --> tripObj[Trip object]
  tripObj --> routeLine[Route polyline]
  tripObj --> pins[Checkpoint pins]
  tripObj --> list[Along the way list]
  list -->|"click checkpoint"| pins
  pins --> mapLibre[MapLibre plus OpenFreeMap]
  routeLine --> mapLibre

Defaults





Library: MapLibre GL JS, already named in the project docs.



Tiles: OpenFreeMap Liberty, https://tiles.openfreemap.org/styles/liberty. No API key. Keep MapLibre attribution visible: OpenFreeMap, OpenMapTiles, OpenStreetMap.



Do not use tile.openstreetmap.org as the app tile source.



Layout: keep the current single column. Map sits under the Route summary and above Along the way, full width of the existing max-w-3xl shell, about 320–400px tall.



Basemap for v1: Liberty, because that is the street-map look that was liked. Switch the stretch color work to Positron so overlay colors stay readable.

Increment 1 — Map with route and checkpoints

Smallest working map:





Add maplibre-gl to [client/package.json](client/package.json).



New [client/src/TripMap.tsx](client/src/TripMap.tsx): create the map, set the OpenFreeMap Liberty style, draw trip.route.coordinates as a line, fit bounds to the route, drop start / checkpoint / end markers.



Vite worker setup from OpenFreeMap’s MapLibre notes (setWorkerUrl).



Replace the placeholder attribution line in [server/src/buildTrip.js](server/src/buildTrip.js) with the real OpenFreeMap / OpenMapTiles / OSM credit, and show it in the existing footer.



Update [docs/USAGE.md](docs/USAGE.md): maps are in the app; free-tier / attribution notes.

No weather colors in this increment. Markers stay one neutral color.

Increment 2 — List and map stay in sync

This is the original “where is this mile marker?” need, solved in-app:





Make each checkpoint row, or the “mi from start” text, focus that sample on the map: pan/zoom and open a short popup (place, ETA, alerts).



Optional outbound link on the coordinates: OpenStreetMap at that lat/lon, for Street-level browsing outside the app. No Google Maps dependency.

Increment 3 — Docs checkpoint

After the map works, append [docs/PROMPTS.md](docs/PROMPTS.md) and add a Maps section to [docs/STRETCH.md](docs/STRETCH.md) for the color work below.

Stretch — weather colors on the map

Document this in STRETCH.md; do not build it in the first map increments.

Why: a driver can scan the corridor and see where the trip gets wet, windy, or icy, without reading every checkpoint card.

Basemap: Positron. Liberty’s orange roads compete with warning colors.

Data: use fields already on each sample. No new provider.

Suggested encoding, in order:





Alert state on pins — no alert: slate; any current MVP alert: amber. Matches today’s list.



Route segments between checkpoints — color the line by the worse of the two endpoint samples, so the corridor reads as a strip, not only dots.



One weather layer at a time — a small control: Alerts / Precip chance / Gusts / Snow-ice code.





Precip probability: dry slate → light blue → deep blue, with the existing 45% alert bar marked.



Gusts: calm slate → amber near 31 mph → stronger amber/red above that.



Snow/ice: highlight samples whose weatherCode is already in the MVP snow band (>= 71).



Legend under the map, same units as the list (%, mph).



Later, only if still useful: rain/snow intensity (rainMm, snowfallCm) from Stretch Tier A, then visibility/temperature from Tier B.

Keep out of the first color pass: radar, official warning polygons, animated time slider. Those are Stretch Tier D.

Tests when colors land: extract a pure sampleMapColor(sample, mode) helper and unit-test the thresholds against the same bars as [server/src/alerts.js](server/src/alerts.js). Mock nothing geographic; this is mapping logic only.

Out of scope for the first map





Turn-by-turn navigation



Live GPS / “you are here”



Offline tiles



Google Maps JS API or Mapbox



Recoloring the route by weather

Verify





Plan Minneapolis → Duluth and confirm the Liberty map fits the route, shows I-35, and pins start, checkpoints, and Duluth.



Click a checkpoint and confirm the map focuses that point.



Confirm attribution is visible.



Confirm a trip still works if tiles fail: list, ETAs, and alerts remain usable.

