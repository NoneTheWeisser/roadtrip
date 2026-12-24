# HeiGIT / OpenRouteService API migration

This note records **what the app used**, **what broke**, and **what we switched to**. Implementation lives in [`server/src/openRouteService.js`](../server/src/openRouteService.js). The trip object and client contract did not change.

---

## What we had

Until this change, every routing and geocoding call went to the legacy host `https://api.openrouteservice.org` with the same `ORS_API_KEY` in the `Authorization` header.

| Purpose | Legacy request | Query / body |
|---------|----------------|--------------|
| Forward geocode | `GET /geocode/search` | `text`, `size=1` |
| Reverse geocode | `GET /geocode/reverse` | `point.lon`, `point.lat`, `size=1` |
| Driving route | `POST /v2/directions/driving-car/geojson` | `coordinates`, `units=m` |

Geocode responses were Pelias GeoJSON. The client read `features[0].geometry.coordinates` and `properties.label` (falling back to `properties.name`). Reverse labels looked like `Fergus Falls, Otter Tail County, Minnesota, United States`, which [`simplifyPlaceLabel`](../server/src/routeLabels.js) shortens to city + state.

Weather stayed on Open-Meteo (`https://api.open-meteo.com/v1/forecast`) and was not part of this migration.

---

## What broke

A test trip (**Minneapolis, MN → Duluth, MN**) failed at geocoding. The UI and `POST /trip` both returned:

```text
ORS geocode 410: … Deprecated HeiGIT API URL
```

`https://api.openrouteservice.org` now answers **HTTP 410 Gone**. HeiGIT deprecated that host on 2026-04-28 and removed it on **2026-11-24**. Retrying the old URL cannot succeed.

Official notes:

- [Deprecating api.openrouteservice.org](https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912)
- [URL api.openrouteservice.org removed](https://ask.openrouteservice.org/t/url-api-openrouteservice-org-removed/8189)

A host-only swap was not enough for geocoding. HeiGIT first mapped `/geocode` to Pelias at `https://api.heigit.org/pelias/v1`. That Pelias instance still answers, but it has been **deprecated since 2026-12-18** and is scheduled to go offline **2027-03-31**. Live Pelias responses included: `HeiGITs Pelias instance has been deprecated`.

- [Deprecating Pelias in favour of Photon](https://ask.openrouteservice.org/t/deprecating-geocoding-service-pelias-in-favour-of-photon/8276)

---

## What we are using now

Same `ORS_API_KEY`. New HeiGIT URLs and Photon query parameters:

| Purpose | Current request | Query / body |
|---------|-----------------|--------------|
| Forward geocode | `GET https://api.heigit.org/photon/v1/api` | `q`, `limit=1`, `lang=en` |
| Reverse geocode | `GET https://api.heigit.org/photon/v1/reverse` | `lon`, `lat`, `limit=1`, `lang=en` |
| Driving route | `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson` | unchanged: `coordinates`, `units=m` |

Photon still returns GeoJSON points, so coordinates mapping is the same. Photon properties do **not** include Pelias `label`. [`photonPlaceLabel`](../server/src/openRouteService.js) builds a comma-separated string from city/name, county, state, and country so existing `simplifyPlaceLabel` still yields **City, State** in the checkpoint list.

Unchanged on purpose:

- Trip pipeline: geocode → directions → time-based samples → Open-Meteo → alerts
- In-memory TTL caches for geocode and directions
- `POST /trip` request/response shape
- Free-tier / quota caution: Photon and directions still count against the HeiGIT key

---

## How we checked it

- Mocked unit tests in [`server/src/openRouteService.test.js`](../server/src/openRouteService.test.js) assert the new URLs, Photon params, and label mapping. External APIs are not called in tests.
- Live `POST /trip` and the UI both completed **Minneapolis, MN → Duluth, MN** after the switch: about 2.6 hours, 154 miles, checkpoints at Minneapolis, North Branch, Sandstone, Twin Lakes Township, and Duluth.

---

## Out of scope for this migration

Wind units were a separate follow-up: Open-Meteo defaults to km/h, and alerts had been labeling those values as m/s. The app now requests `wind_speed_unit=mph` and shows gusts in mph.
