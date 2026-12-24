# Stretch goals — richer weather along the route

This doc captures **optional enhancements** beyond the current MVP thresholds (precipitation probability, wind gusts, snow/ice–style WMO codes — see [`server/src/alerts.js`](../server/src/alerts.js)). Items are ordered by payoff vs. effort and assume we keep **Open-Meteo** for grid forecasts and respect [their terms](https://open-meteo.com/en/terms) and attribution.

---

## Tier A — Same hourly request, more signal

These use fields already requested and mapped in [`server/src/openMeteo.js`](../server/src/openMeteo.js): `rainMm`, `precipitationMm`, `snowfallCm`, `windSpeedMph`, `weatherCode`, etc.

| Direction | Why it helps drivers | Implementation notes |
|-----------|----------------------|----------------------|
| **Rain / snow intensity** | Wet roads, traction, plowing | Thresholds on mm/h (rain/precip) and cm/h (snow); tune by region/season. |
| **Sustained wind** | Crosswinds, high-profile vehicles, bridges | Separate alert from gusts; typically a lower bar than peak gusts. |
| **Finer WMO buckets** | Fog, thunderstorms, freezing precip | Small allowlists on `weatherCode` (e.g. fog 45/48; thunder 95/96/99; freezing drizzle/rain bands in the standard WMO table Open-Meteo uses), instead of only “snow_ice ≥ 71”. |

**Polish:** If multiple rules fire for one phenomenon (e.g. high precip probability *and* heavy `rainMm`), consider deduplicating or merging messages so checkpoints stay readable.

---

## Tier B — Extra Open-Meteo hourly variables

Extend the `hourly=` list and `HourlyForecastSlice` in [`server/src/openMeteo.js`](../server/src/openMeteo.js), then thread through [`server/src/alerts.js`](../server/src/alerts.js) with tests in [`server/src/alerts.test.js`](../server/src/alerts.test.js).

| Variable | Why |
|----------|-----|
| **Visibility** | Direct link to fog / low-visibility driving; complements WMO fog codes. |
| **Temperature (and optionally dewpoint)** | Bands around freezing for ice risk context; extreme heat/cold for long hauls. |

Larger hourly payloads are usually acceptable if checkpoint fetches stay **cached** server-side.

---

## Tier C — UX / trip narrative (no new weather provider)

- **Severity or grouping** — e.g. distinguish watch vs. warning, or group alerts (visibility, traction, wind, convection).
- **Time context in copy** — Clarify that the alert applies to the **forecast hour nearest the checkpoint ETA** (and optionally how many minutes off that slot is).
- **Along-route summary** — Highlight worst segment or max rain/snow between checkpoints using existing per-sample data only.
- **Nearest major town + distance** — Checkpoint copy today uses reverse geocode at the pin, which on rural interstate stretches often returns a township or street (`Oak Township`, `Baker Road Southwest`). Drivers can place a stop more easily with a nearby town and miles, e.g. **about 9 mi from Alexandria, MN**.

  **Decision:** count OSM **`place=town`** and **`place=city`** only. Skip villages and townships so a pin west of Alexandria labels Alexandria rather than Holmes City or Garfield.

  **Implementation notes:** HeiGIT Photon reverse already supports this with the same `ORS_API_KEY`: `radius` (km), `limit`, and repeated `osm_tag=place:city` / `osm_tag=place:town`. Results include town coordinates, so miles are haversine from the checkpoint to the town center (straight-line, not driving miles). Cache by rounded lat/lon like today’s reverse geocode. This is one extra Photon call per uncached checkpoint and counts toward the HeiGIT free-tier quota. Keep existing **nearRoad** and **miles from start**; those miles are distance along the route from the origin, not interstate mileposts.

  Live check (public Photon and HeiGIT, Dec 2026): I-94 west of Alexandria (`-95.55, 45.90`) → Alexandria **8.5 mi**.

### Map leftovers (after the first OpenFreeMap build)

The trip map already colors pins and route segments from current sample alerts, precip chance, gusts, and snow/ice codes. Later map work can stay optional:

- **Positron toggle** — quieter basemap if Liberty’s road colors compete with the weather line.
- **Intensity layers** — color by `rainMm` / `snowfallCm` once Tier A intensity alerts exist.
- **Visibility / temperature** — after those fields land in Tier B.
- **Radar / official warnings** — Tier D; different cadence and geometry than checkpoint samples.

---

## Tier D — Larger integrations (later phase)

- **Official warning products** (e.g. national/agency feeds with polygons and event types) — different licensing, refresh behavior, and geometry (point-in-polygon vs. grid cell).
- **Radar / nowcasts** — Different cadence and user expectations than hourly ensemble-style forecasts.

---

## Suggested order

1. Tier A (intensity + sustained wind + WMO buckets) and solid threshold tests.  
2. Tier B if low-visibility and near-freezing conditions still feel under-specified.  
3. Tier C once the alert list grows enough that scanning checkpoints gets noisy.  
4. Tier D when the product needs parity with “warnings as issued,” not only forecast thresholds.
