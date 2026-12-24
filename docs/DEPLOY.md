# Deploying Road Trip Weather to Fly.io

This app is a Vite React client plus an Express API. Fly runs **one** Node process that serves `client/dist` and `POST /trip` on the same origin. `ORS_API_KEY` stays on the server.

These steps follow the usual classroom Fly flow (`fly.toml`, `Dockerfile`, `fly launch --ha=false`, one 256MB machine, then `fly deploy`). A few details differ because this repo uses npm workspaces, Vite, and a HeiGIT key.

The React UI and Express API ship together on Fly so `ORS_API_KEY` stays on the server.

---

## Cost and machine rules

Keep the same habits as the original notes:

- Deploy **one** machine (`fly launch --ha=false`, then `fly scale count 1` if needed). Fly otherwise starts **two** machines per app.
- Use a **shared-cpu, 256MB** VM (`[[vm]]` in [`fly.toml`](../fly.toml)).
- Leave autostop / autostart on and `min_machines_running = 0` so the machine can stop when idle.

Fly’s current Free plan is a **monthly usage credit** after you add a card, not the older “3 machines always $0” wording. One 256MB machine with autostop is still the right way to stay small. Check [Fly pricing](https://fly.io/docs/about/pricing) and your dashboard so you do not leave extra machines running.

A temporary **builder** machine may appear during deploy. It is free and removes itself after a few minutes.

Open-Meteo’s free API is for **non-commercial** use. HeiGIT / OpenRouteService free plans have quotas. This server caches geocode and directions in memory; a stopped machine clears that cache.

---

## Step 0: Initial account setup

1. [Create an account on fly.io](https://fly.io/app/sign-up).
2. Add a credit card if Fly asks for one. Stay on the Free plan unless you choose to upgrade.
3. Install `flyctl` with [Fly’s install docs](https://fly.io/docs/hands-on/install-flyctl/).
4. Log in: `fly auth login`, then `fly auth whoami`.

This project has **no database**.

---

## Step 1: App is already deploy-ready

You should not need to invent these pieces; they are in the repo:

| Piece | Where |
|--------|--------|
| `PORT` from the environment | [`server/src/index.js`](../server/src/index.js) (`process.env.PORT`, default `3001` locally) |
| `npm start` | Root [`package.json`](../package.json) → `node server/src/index.js` |
| Production static UI | Express serves [`client/dist`](../client/dist) when `NODE_ENV=production` |
| Fly VM / port config | [`fly.toml`](../fly.toml) (`PORT=8080`, `internal_port=8080`) |
| Image build | [`Dockerfile`](../Dockerfile) (Node 20.19+, workspace `npm ci`, `npm run build`, `npm start`) |

Local `npm run dev` is unchanged: API on **3001**, Vite on **5173**.

---

## Step 2: Cloud project setup

### Set the Fly app name

Edit line 5 of [`fly.toml`](../fly.toml). The name must be unique on Fly and becomes `https://your-app-name.fly.dev`.

```toml
app = "nonetheweisser-roadtrip"
```

Leave `primary_region = "ord"`, `PORT = "8080"`, and `memory_mb = 256` unless you have a reason to change them.

### Confirm `Dockerfile` and `.dockerignore`

Do not replace [`Dockerfile`](../Dockerfile) with the generic classroom file. That sample only builds React when `src/index.js` exists, copies a single `package.json`, and uses Node 20.6.0. This repo needs workspace manifests, a real `npm run build`, and Node 20.19+ for Vite 8.

[`.dockerignore`](../.dockerignore) keeps `node_modules`, `.env`, and `client/dist` out of the image. The key must **never** be baked into the image or committed.

### Create the Fly app

From the repo root:

```bash
# Answer 'Y' to copying the configuration into the new app
# Answer 'N' to needing to tweak the settings
# Answer 'Y' to creating a .dockerignore file (keep the repo copy if Fly asks)
fly launch --ha=false
```

If `fly launch` rewrites `fly.toml` or the `Dockerfile`, restore:

- `internal_port = 8080` and `[env] PORT = "8080"`
- `memory_mb = 256`
- one machine (`--ha=false`)
- this repo’s workspace `Dockerfile`

`fly launch` may deploy once. The first boot will fail trip planning until the API key is set (next step).

### Set the HeiGIT key as a Fly secret

`.env` is gitignored and dockerignored. On Fly, set:

```bash
fly secrets set ORS_API_KEY=your_heigit_key
```

Use the same key as local `.env`. Do not put the key in `fly.toml` `[env]`.

Optional: `fly secrets set CORS_ORIGINS=https://your-app-name.fly.dev` is unnecessary when the UI and API share that origin.

### Confirm one machine

```bash
fly scale count 1
fly machines list
```

Dashboard: this app should show **one** 256MB machine.

---

## Step 3: How to deploy again

```bash
fly deploy
fly scale count 1
```

Then:

```bash
fly open
fly logs
```

Check:

1. `https://your-app-name.fly.dev/health` returns `{ "ok": true, "hasOrsKey": true }`.
2. The home page loads (not a blank Express 404).
3. Plan a short trip and confirm the map and checkpoints appear.

---

## If something goes wrong

- **App listens on the wrong port:** `fly.toml` must set `PORT = "8080"` and `internal_port = 8080`. The server already reads `process.env.PORT`.
- **`hasOrsKey: false` or trip `503`:** run `fly secrets list` and set `ORS_API_KEY` again, then `fly deploy` if the machine did not restart.
- **Blank page / missing JS:** the Docker build must run `npm run build` so `client/dist` exists. Check `fly logs` for a missing `index.html`.
- **Docker build fails on Vite / `tsc`:** the image must use Node 20.19+ and `npm ci --include=dev` so TypeScript and Vite install.
- **`Cannot find module '@rolldown/binding-linux-x64-gnu'` or `lightningcss.linux-x64-gnu.node`:** the Mac lockfile omitted Linux native optional packages. The Dockerfile explicitly installs the linux/amd64 Rolldown, lightningcss, and Tailwind oxide binaries after `npm ci`.
- **Two machines:** `fly scale count 1`.
- **`fly launch` replaced the Dockerfile:** restore [`Dockerfile`](../Dockerfile) from git and deploy again.

Local production check (uses your machine’s `.env`, not Fly):

```bash
npm run build
NODE_ENV=production PORT=8080 npm start
```

Open `http://localhost:8080`. Stop the process when you are done so it does not collide with `npm run dev`.
