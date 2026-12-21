# Nurse Rachel Client Kiosk (`apps/client-web`)

Deployable kiosk surface for clients, families, PCWs and RNs. It is a Vite +
React SPA that talks to the pca-os `clinical-core` FastAPI backend.

## Environment variables

| Variable | Used at | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | build time | Absolute base URL of the pca-os backend, e.g. `https://personal-care-agency-os.onrender.com`. Leave empty when the SPA is served from the same origin as the API. |
| `API_PROXY_TARGET` (or `VITE_API_PROXY_TARGET`) | dev only | Target for the Vite `/api` proxy. Defaults to `http://127.0.0.1:7005`. |

Copy `.env.example` to `.env.local` for local development. `VITE_*` values are
baked into the bundle at build time, so set them in the Render static-site
environment before deploying.

## Data source and offline fallback

The roster and active-client details are loaded from the clinical-core API
(`/api/ehr`, `/api/evv`, `/api/field/pcw`, `/api/field/rn`, `/api/client`). The
header always shows the provenance of the data on screen:

- **LIVE API** – fetched from the backend this session.
- **CACHED** – last successful API snapshot stored in `localStorage`.
- **OFFLINE** – bundled fallback roster from `src/data/clients.ts`.

Writes (vitals, EVV punches, care-team messages) are attempted against the
backend with an idempotency key. When the API is unreachable they are held in
the offline queue instead of being reported as saved.

## Offline mutation queue

`src/services/offlineQueueCore.ts` implements a FIFO queue persisted in
`localStorage` (`pca_client_web_mutation_queue_v1`):

- every entry carries an `Idempotency-Key` that is reused on replay;
- entries are `PENDING` until the API accepts them, then `SYNCED`;
- 4xx responses (including `409` conflicts) become `FAILED`, keep the server
  message and stay visible until the user retries or dismisses them;
- network errors / 5xx leave entries `PENDING` and stop the replay so later
  punches cannot jump ahead of an earlier one;
- replay runs FIFO on reconnect or on the explicit Retry button.

The UI panel (`src/components/OfflineQueuePanel.tsx`) and the write controls
never label a queued write as synced.

## Caregiver identity

`GET /api/auth/me` resolves the signed-in user from the HttpOnly session cookie.
The kiosk shows that identity and uses it for PCW EVV punches and field shifts.
If the user is unauthenticated or has no kiosk role (PCW, RN Supervisor or
Agency Admin), a blocked state is shown instead of a demo persona. No token is
read from or written to `localStorage`.

## Tests

Queue semantics are covered by Node's built-in test runner (Node >= 22.18,
which strips TypeScript types), so no extra dependency is required:

```bash
npm test
```


## Nurse Rachel copilot

The copilot calls the real backend contract in
`packages/clinical-core/clinical_core/api/routers/nurse_rachel_ai.py`:

- `POST /api/nurse-rachel/chat` – `{ message, module_context, session_id, user_id, agent_id, client_scope }`
- `GET /api/nurse-rachel/status` – harness health for the online/offline badge

## Build and deploy

```bash
npm install
npm run build
```

`render.yaml` deploys this directory as a Render static site
(`npm ci && npm run build`, publish `dist`, SPA rewrite to `index.html`).

## Authentication

The API is session-cookie based (`pca_session`, HttpOnly) and `PCA_REQUIRE_AUTH`
is true in production. Requests send credentials (`credentials: 'include'`), so:

- **Same origin** (SPA served by the FastAPI container): cookies work as-is.
- **Separate static site**: set `VITE_API_BASE_URL` to the backend origin, add the
  kiosk origin to `PCA_CORS_ORIGINS`, and set `PCA_COOKIE_SAMESITE=none` on the
  backend (which forces `Secure`). Without that the browser drops the cookie.

The kiosk never stores a bearer token in `localStorage`.
