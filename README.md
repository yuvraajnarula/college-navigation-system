# College Navigation System

A campus navigation platform that connects a React frontend with a Python FastAPI backend, powered by a campus map graph, location search, QR scanning, voice-assisted routing, and access-aware pathfinding.

---

## 1. App Flow

The application is built as a mobile-first web experience.

### User journey

- User opens the app on the landing page.
- Guest users can start immediately via `/login` using guest login.
- Admin users can sign in using `/login` and are redirected to `/admin`.
- Authenticated users reach `/dashboard`, where they can:
  - scan campus QR codes
  - open the location search modal
  - select quick destinations
  - search destinations by voice
  - start navigation
- The `/navigation` page shows the current route, map view, live location tracking, and voice guidance.
- The `/navigation` page also provides haptic feedback on turns and arrival, plus an optional AR mode that renders a floating 3D direction arrow.
- QR scans navigate the user to `/dashboard?source=<location>` and pre-fill the origin.

### Frontend pages

- `frontend/src/pages/Landing.jsx` — home entry point and guest/login redirect logic.
- `frontend/src/pages/Login.jsx` — handles guest login and admin login.
- `frontend/src/pages/Dashboard.jsx` — main user dashboard with event lists, QR integration, and quick links.
- `frontend/src/pages/Navigation.jsx` — map-based navigation experience with route rendering and voice directions.
- `frontend/src/pages/AdminDashboard.jsx` — admin analytics and controls.

### UI components

- `frontend/src/components/SearchModal.jsx` — location search, fuzzy ranking, voice input, point selection, and route launch.
- `frontend/src/components/QRScannerModal.jsx` — camera-based QR scanning, URL parsing, and dashboard navigation.
- `frontend/src/components/ArNavigationOverlay.jsx` — WebXR AR overlay with a device-heading-aware 3D direction arrow.
- `frontend/src/components/MobileWrapper.jsx` — mobile layout wrapper used on landing and dashboard.

### Session management

- Auth state is managed by `frontend/src/context/AuthContext.jsx`.
- Theme state is managed by `frontend/src/context/ThemeContext.jsx`.
- Frontend stores access/refresh tokens locally and sends cookies with requests.
- Session refresh occurs periodically every 25 minutes.

---

## 2. Design Flow

The UI is designed for campus users with a simplified mobile interaction model.

### Key design principles

- mobile-first, full-screen experience
- map-centric navigation for wayfinding
- quick destination shortcuts for common campus locations
- QR scanning to jump directly to campus anchors
- voice guidance derived from bearing changes and route geometry

### Navigation UI

- Route selection is triggered from the dashboard search modal or quick links.
- The navigation page displays:
  - a Mapbox map
  - route geometry
  - current user location marker
  - start / stop navigation controls
  - a list of turn-by-turn instructions
  - voice prompts for direction changes and arrival

### UX behavior

- Guest login lets users access navigation without registration.
- QR scan success transitions into dashboard routing quickly.
- Live location monitoring is used for navigation and off-route detection.
- The app handles missing geolocation gracefully by still allowing route planning.

---

## 3. Navigation Flow

Navigation depends on a graph built from campus map data and the user-selected origin/destination.

### Route creation

- User selects a `from` and `to` location in `SearchModal.jsx`.
- The app fetches `/locations/routing-points/` to populate searchable campus points.
- When the route is requested, the frontend calls `findPath(from, to, role)`.
- The backend resolves the names and computes the path using the cached campus graph.

### Live updates and rerouting

- The navigation page monitors geolocation and updates the user marker in real time.
- On navigation start, the app requests route data from the backend.
- The voice and instruction list are generated from route coordinates and bearing deltas.
- Off-route detection is performed by comparing current GPS location to the route coordinates.
- If the user is off-route, the backend can compute a new path from the nearest graph node.

### Voice guidance algorithm

- Navigation uses `calculateBearing` and `getDistanceFromLatLonInMeters` in `Navigation.jsx`.
- It computes angle changes between consecutive path segments.
- Turns are classified as:
  - slight left / right
  - turn left / right
  - sharp left / right
- Arrival is announced once the user reaches the destination node.

### Spoken guidance (TTS)

- Prompts are spoken with the browser `window.speechSynthesis` API.
- Voice output is only used when speech synthesis is available and the user has voice guidance enabled.
- iOS Safari blocks speech before any user gesture, so a silent utterance is spoken on the first button press to unlock it.
- Speech is cancelled when navigation stops or the page unmounts.

### Haptic feedback

- Turn and arrival cues are paired with `navigator.vibrate` patterns.
- The vibration guard is feature-detected (`navigator.vibrate`) and wrapped in a `try`/`catch`, because most iOS browsers do not implement the Vibration API.
- Haptic-only mode works even when voice synthesis is unavailable.

### Voice input for search

- `SearchModal.jsx` uses `SpeechRecognition` / `webkitSpeechRecognition` (browser-native, no backend call).
- Transcripts feed the same `from` / `to` fields as typed input, so they run through the identical fuzzy matcher.
- The microphone button is hidden when the API is unsupported, and permission-denied errors surface an inline message.

### AR navigation mode

- `ArNavigationOverlay.jsx` renders a full-screen WebXR layer using `@react-three/fiber` and `@react-three/xr`.
- It reads the same `pathResult.coordinates` and `liveLocation` state as the map — no new data flow.
- The next un-passed waypoint is selected with the same 15 m threshold used by the voice engine.
- Bearing to the next waypoint is computed with `calculateBearing`, then compared against the live device compass heading from `deviceorientationabsolute` / `deviceorientation` events (`webkitCompassHeading` on iOS, inverted `alpha` on Android).
- The heading delta drives the rotation of a floating 3D cone arrow so it always points toward the next waypoint.
- iOS requires `DeviceOrientationEvent.requestPermission()`, which is triggered from the "Start AR Navigation" button gesture.
- If `navigator.xr` is missing or `immersive-ar` is unsupported, the overlay renders an explanatory fallback instead of the AR canvas.

---

## 4. API Flow

The backend is a FastAPI application exposing campus navigation services under `/api/v1`.

### Base URL

- Default: `http://localhost:8000/api/v1`
- Configurable via `REACT_APP_API_URL` in the frontend.

### Core endpoint groups

- `/api/v1/` — root health/status.
- `/api/v1/health` — Redis + MongoDB readiness check.
- `/api/v1/session` — session creation, refresh, current user, logout.
- `/api/v1/locations` — campus locations, routing points, search, route finding.
- `/api/v1/qr` — QR code generation, listing, deletion, regeneration, scan logging.
- `/api/v1/events` — event CRUD support for dashboard content.
- `/api/v1/activity` — admin activity log feed.
- `/api/v1/dashboard` — analytics and navigation stats.

### Session endpoints

- `POST /api/v1/session/login` — guest login. Creates a guest session and returns user metadata.
- `POST /api/v1/session/admin-login` — admin login using email/password.
- `POST /api/v1/session/logout` — clear session cookie.
- `GET /api/v1/session/me` — get current authenticated user.
- `POST /api/v1/session/refresh` — refresh session expiration.
- `PUT /api/v1/session/location` — update user coordinates.
- `GET /api/v1/session/profile` — fetch profile details.
- `GET /api/v1/session/status` — session validity check.
- `POST /api/v1/session/register` — returns `410 Gone`; registration is disabled.

### Rate limiting

- Guest login is limited to 5 requests/minute, counted per client IP.
- Limits live in Redis with a sliding-window counter that expires after the window (`rate_limit:<endpoint>:<id>:<window>`).
- Role multipliers scale the base limits (`ADMIN` 10x, `FACULTY`/`STAFF` 5x, `HOSTELLER` 2x, `STUDENT` 1.5x, `VISITOR` 1x).
- Exceeding a limit returns `429 Too Many Requests`.

### Location endpoints

- `GET /api/v1/locations` — all points and lines from CSV.
- `GET /api/v1/locations/points` — point-only location list.
- `GET /api/v1/locations/lines` — line-only path geometry.
- `GET /api/v1/locations/search/{name}` — fuzzy search for a location name.
- `GET /api/v1/locations/routing-points` — route search points used by the frontend.
- `POST /api/v1/locations/findPath` — compute a path between two named campus locations.
- `POST /api/v1/locations/live-location-update` — snap live GPS to the graph and determine if rerouting is needed.

### QR endpoints

- `GET /api/v1/qr` — list all QR codes.
- `POST /api/v1/qr` — create a new QR entry.
- `GET /api/v1/qr/{location_id}` — generate QR image for a campus location.
- `POST /api/v1/qr/{qr_id}/scan` — record a QR scan event.
- `PUT /api/v1/qr/{qr_id}/regenerate` — regenerate an existing QR.
- `DELETE /api/v1/qr/{qr_id}` — delete a QR.

### Dashboard analytics endpoints

- `GET /api/v1/dashboard/stats`
- `GET /api/v1/dashboard/navigation-test`
- `GET /api/v1/dashboard/popular-destinations`
- `GET /api/v1/dashboard/navigation-trend`
- `GET /api/v1/dashboard/analytics/navigation-trend`
- `GET /api/v1/dashboard/analytics/qr-trend`
- `GET /api/v1/dashboard/analytics/popular-destinations`
- `GET /api/v1/dashboard/analytics/traffic-distribution`
- `GET /api/v1/dashboard/debug/tables`
- `GET /api/v1/dashboard/debug/scanlogs`

### Activity endpoints

- `GET /api/v1/activity` — recent admin activity log entries.

---

## 5. Routing & Algorithm Flow

Routing is built on a campus graph generated from `Main_Map_csv.csv`.

### Graph construction

- `backend/app/api/graph.py` reads the CSV and extracts:
  - `POINT` features as named campus nodes
  - `LINESTRING` features as path edges
- Nodes include:
  - named campus locations (e.g. `Block 1`, `Two Wheeler Parking`)
  - coordinate-only nodes when no name is present
- An undirected `networkx.Graph` is created with:
  - node attributes: `pos`, `zone`, `access_level`, `is_restricted`
  - edge weights measured by haversine distance

### Access-aware routing

- `AccessController` defines campus access restrictions by location.
- Some locations use `TIME_BASED` access windows, others are `ALWAYS_OPEN`.
- The graph is augmented with a `zone` penalty for back-region edges.
- During pathfinding, the route is selected using the shortest weighted path.
- When a destination is restricted by time, `destination_status` is returned.

### Pathfinding implementation

- The production route endpoint uses `networkx.shortest_path` with `weight="weight"`.
- The edge weight is the geographic distance multiplied by a zone penalty when applicable.
- A secondary A* implementation is present in `backend/app/api/graph.py` for experimentation.
- If a destination or start cannot be resolved, the API returns a location-not-found error.

### Live location snap & reroute

- `POST /locations/live-location-update`:
  - snaps raw GPS to the nearest graph node
  - computes distance to the current route
  - flags off-route when distance exceeds ~20 meters
  - optionally recalculates a new path from the nearest node

---

## 6. System Architecture

The overall system consists of three major layers.

### Frontend

- React app in `frontend/src`
- Uses `react-router-dom` for page routing
- Uses `axios` in `frontend/src/api.js` for API communication
- Maintains user session state via `AuthContext`
- Renders map and navigation using `mapbox-gl`
- Renders the AR overlay with `three`, `@react-three/fiber`, and `@react-three/xr`
- Scans QR codes with `jsqr` / `html5-qrcode` in `QRScannerModal.jsx`

### Backend

- FastAPI app in `backend/app/main.py`
- API routers registered under `/api/v1`
- CSV-driven campus graph built in `backend/app/api/graph.py`
- Routing logic exposed through `backend/app/api/routes/path.py`
- Session authentication stored with MongoDB and HTTP-only cookies
- Redis connection available through `backend/app/core/redis.py`
- Password hashing with Argon2 (`passlib`) and JWT signing with `python-jose` in `backend/app/core/security.py`
- Settings and secrets are resolved through `pydantic-settings` in `backend/app/core/config.py`
- Per-IP/per-role Redis rate limiting in `backend/app/services/ratelimiter.py`

### Data & storage

- Campus geometry: `Main_Map_csv.csv`
- User & session data: MongoDB via `backend/app/db/connection.py`
- QR and event data persisted in Mongo collections
- Analytics and logs served through dashboard endpoints
- DuckDB → MongoDB migration utility in `backend/app/db/migrate.py`

### Deployment considerations

- CORS is configured in `backend/app/main.py` to allow the frontend origin plus localhost, with a regex for Vercel preview deployments.
- `FRONTEND` and `REACT_APP_API_URL` should match the deployed frontend URL.
- `DB_URI` is required for MongoDB access.
- `REDIS_URL` is optional for Redis connectivity (rate limiting degrades if it is unreachable).
- `SESSION_SECRET_KEY` is required for JWT signing.

---

## Getting Started

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file with:

```env
DB_URI=mongodb://localhost:27017
mongodb_db=campus_navigation
FRONTEND=http://localhost:3000
REDIS_URL=redis://localhost:6379
SESSION_SECRET_KEY=your_jwt_signing_secret
SESSION_EXPIRE_SECONDS=3600
RATE_LIMIT_PER_MINUTE=60
RATE_LIMIT_PER_HOUR=1000
```

Run the backend:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm start
```

Set the frontend environment variables in `.env` or your shell:

```env
REACT_APP_API_URL=http://localhost:8000/api/v1
REACT_APP_MAPBOX_TOKEN=your_mapbox_token
```

---

## Docker (Recommended)

The entire stack (backend, PostgreSQL + PostGIS, Redis, MongoDB) can be run
with a single command:

```bash
docker compose up -d
```

This starts:
- `campus-nav-db` — PostgreSQL 15 + PostGIS (port 5432)
- `campus-nav-redis` — Redis 7 (port 6379)
- `campus-nav-mongo` — MongoDB 7 (port 27017)
- `campus-nav-backend` — FastAPI backend (port 8000)

The Postgres container initialises the campus navigation schema automatically
from `backend/init-scripts/01-init.sql` (`graph_nodes`, `graph_edges` with a
generated `current_weight` column, and `cached_routes` with GIST spatial indexes).

### Environment

Copy `backend/.env.example` to `backend/.env` and adjust values for your
deployment. In Docker, credentials are set via `docker-compose.yml` and must
match the `.env` values used by the backend service.

### Commands

```bash
# Build and start everything
docker compose up -d

# Follow logs
docker compose logs -f backend

# Stop and remove containers
docker compose down

# Rebuild backend after code changes
docker compose up -d --build backend
```

The optional React frontend service is commented out in `docker-compose.yml`;
uncomment it to run the full stack locally.

---

## Dynamic Graph & A* Routing

Routing is now computed dynamically over an in-memory adjacency list instead of
fetching pre-computed static geometries.

### Schema

`graph_nodes(id, latitude, longitude, ...)` and
`graph_edges(id, source_node_id, target_node_id, base_weight,
weight_modifier, current_weight)`. `current_weight` is a generated column
`base_weight * weight_modifier`. Foreign keys and GIST/B-Tree indexes support
fast hydration and lookups.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/graph/nodes` | List graph nodes |
| GET | `/api/v1/graph/edges` | List graph edges with current weights |
| POST | `/api/v1/graph/edge/update` | Hot-swap an edge weight modifier (DB + memory) |
| POST | `/api/v1/graph/route` | A* route between two locations → GeoJSON Polyline |
| GET | `/api/v1/graph/stats` | Node/edge counts and graph source |

Setting `weight_modifier` to `-1` or `Infinity` closes an edge; subsequent
routing requests detour around it, or return `404 Route Not Found` when the
destination is trapped. Weight changes reflect immediately without a reboot.

The graph hydrates on startup from Postgres (falling back to the campus CSV)
and supports real-time weight updates via a thread-safe lock that never pauses
the routing engine.

---

## Multi-Tier Caching

Raw GPS coordinates are snapped to a discrete grid (Uber H3 resolution 11,
falling back to a 4-decimal grid key). Cache keys are deterministic:
`route:{transport_mode}:{start_h3}:{end_h3}`.

Two tiers:
1. **Redis** — immediate lookups, 2-hour TTL.
2. **PostGIS** — spatial buffer cache; `ST_DWithin` within 10 meters of
   requested start/end points.

Cache misses fall back to the external API, then asynchronously write through
to both Redis and PostGIS.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/cache/route` | Redis → PostGIS → compute → store (read-through) |
| POST | `/api/v1/cache/invalidate` | Purge cache entries touching a campus sector |

Invalidating a sector forces a recalculation on the next request passing
through that zone.

## Accessibility Awareness (Issue #29)

An optional, screen-reader-first awareness feature helps blind and low-vision
users understand nearby surroundings while navigating campus. It complements —
never replaces — a cane, guide dog, or established orientation and mobility
practices.

### Architecture

Two decoupled awareness pipelines run entirely on-device:

1. **Pipeline A — Location & POI Context (BLE beacons).** Maps BLE beacon
   UUIDs (Eddystone/iBeacon) to campus graph nodes via the
   `beacon_registry` table. Provides zone/landmark context (e.g. "Approaching
   Block C ramp") and explicitly never claims obstacle clearance.
2. **Pipeline B — Obstacle Proximity (strictly opt-in).** Connects to external
   wearable/cane-mounted ultrasonic sensors (BLE/USB-C) or native ToF/LiDAR
   depth sensors on high-end tiers. Bluetooth alone cannot measure distance
   or provide sonar-like obstacle detection.

### Device tiering & battery safeguards

At startup the service probes device capability and assigns one of three
runtime profiles (Tier 1 low-end / Tier 2 mid-range / Tier 3 high-end),
scaling BLE scan duty cycles and signal smoothing accordingly. Scanning is
motion-gated via the accelerometer: stationary drops to opportunistic
scanning, walking steps up to balanced scanning. Battery below 20% triggers
graceful degradation to Tier 1 duty cycles and announces the change.

### Uncertainty & privacy

A sensor health state machine tracks `ACTIVE`, `DEGRADED_WEAK_SIGNAL`,
`SENSOR_OFFLINE`, and `PAUSED`. Weak or absent beacon coverage is
communicated as uncertainty ("No beacon coverage detected") rather than
implying guaranteed detection.

- **Zero server-side location logs:** beacon sightings live in volatile RAM
  and are discarded on zone exit; no background GPS polling is required.
- **Consent required:** users must explicitly enable awareness before any
  beacon scanning or audio/haptic cues begin. Consent is stored locally and
  can be revoked at any time.
- **Screen-reader first:** a persistent, high-contrast Pause / Mute toggle
  (VoiceOver / TalkBack accessible) plus a hardware volume-button shortcut to
  silence cues immediately.
- Adjustable alert modes and sensitivity; clear way to pause or stop alerts.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/beacons` | List registered POI-to-beacon mappings |
| POST | `/api/v1/beacons` | Register a new beacon |
| GET | `/api/v1/beacons/nearby` | Beacons within a radius of (lat, lon) |
| DELETE | `/api/v1/beacons/{id}` | Remove a beacon registration |

### Frontend

- `frontend/src/services/awarenessService.js` — tiering, BLE abstraction,
  motion-gated duty cycling, sensor-health state machine.
- `frontend/src/services/announcer.js` — TTS, synthetic earcons, haptics,
  cooldown-guarded announcements, uncertainty cues.
- `frontend/src/components/AwarenessToggle.jsx` — screen-reader accessible
  Pause / Mute awareness control.
- Wired into `frontend/src/pages/Navigation.jsx` with a consent banner and
  nearby-beacon lookup during live navigation.

- Registration is disabled on the backend; guest login is the primary onboarding path.
- Map geometry and routing come from the campus CSV, not a third-party map provider.
- Graph caching is enabled in the backend so the campus graph loads once per process.
- The system can be extended with additional access rules, richer route scoring, or alternate route options.
- Voice search and spoken guidance run entirely in the browser — no speech service is hosted by the backend.
- Vibration feedback silently degrades on iOS, which does not implement the Vibration API.
- AR mode currently requires a WebXR-capable browser (Chrome on Android); other browsers show a fallback notice.
- Session cookies are `secure` + `SameSite=None`, so HTTPS is required in production.

---

## Important files

- `frontend/src/pages/Navigation.jsx`
- `frontend/src/components/SearchModal.jsx`
- `frontend/src/components/QRScannerModal.jsx`
- `frontend/src/components/ArNavigationOverlay.jsx`
- `backend/app/api/graph.py`
- `backend/app/api/routes/path.py`
- `backend/app/api/routes/session.py`
- `backend/app/api/routes/qr.py`
- `backend/app/db/connection.py`
- `backend/app/main.py`

---

## 7. Development Timeline

How the project was built, from the first graph prototype to the current WebXR AR navigation overlay. Dates are taken from the repository commit history.

### Phase 1 — Graph prototype (Apr 2025 – Nov 2025)

| Date | Milestone |
| --- | --- |
| 2025-04-25 | Initial commit — project scaffolded |
| 2025-04-30 | Python data scripts started, Dockerfile added, repo baseline set up |
| 2025-05-01 | QR code generation and initial database layer created |
| 2025-07-19 | First prototype of the campus **outer graph** |
| 2025-07-21 | Main map geometry imported |
| 2025-08-19 | Shortest path found with a first A* prototype |
| 2025-08-19 | Graph connectivity bugs fixed via close-point snapping |
| 2025-08-20 | Graph tested and validated; **role-based node access** added |
| 2025-11-08 | Map API introduced |

During this phase the core research question — *can a walkable graph be built from the exported campus map?* — was answered. The main struggles were disconnected graph components caused by manual map data, solved by snapping nearby points together, and early access control to nodes.

### Phase 2 — Backend foundation (Nov 2025)

| Date | Milestone |
| --- | --- |
| 2025-11-15 | Backend base established |
| 2025-11-16 | FastAPI base setup |
| 2025-11-16 | QR code generator API endpoint created |
| 2025-11-16 | Pathfinding endpoint fixes (two passes) |
| 2025-11-18 | Services restructured without DB initialization |
| 2025-11-19 | Runnable entrypoint added |
| 2025-11-19 | Auth service and Redis wired up |
| 2025-11-20 | Redis fully connected to the backend |
| 2025-11-21 | Routing engine onboarded |
| 2025-11-21 | Absolute-import bug fixed |
| 2025-11-21 | Location service onboarded |
| 2025-11-21 | Search service onboarded |
| 2025-11-24 | Backend up and running; base frontend completed |
| 2025-11-25 | CORS issue surfaced; requirements pinned |

This phase moved the standalone graph scripts into a real service layer (routing, location, search, auth) backed by Redis sessions, and produced the first working backend run.

### Phase 3 — Frontend & map integration (May 2026)

| Date | Milestone |
| --- | --- |
| 2026-05-14 | Dependencies added; `.gitignore` cleaned; generated files untracked |
| 2026-05-15 | Mapbox campus map rendering integrated |
| 2026-05-16 | Working map integration before routing cleanup |
| 2026-05-16 | Access-control fix in the routing engine |
| 2026-05-16 | Duplicate routing logic refactored |
| 2026-05-16 | Login persistence fixed |
| 2026-05-16 | Haversine-based nearest-node snapping implemented |
| 2026-05-16 | Navigation engine merged (PR #6) |
| 2026-05-17 | Semantic route instructions + nearest-node snapping (PR #7) |
| 2026-05-18 | Live route deviation detection infrastructure added |
| 2026-05-19 | Backend live-location service implemented |
| 2026-05-19 | Live location integrated into the frontend |
| 2026-05-19 | Live navigation merged (PR #8) |

The app became a real navigator: Mapbox rendering, GPS snapping onto the graph, instruction generation, and live off-route detection.

### Phase 4 — Routing intelligence (May – Jun 2026)

| Date | Milestone |
| --- | --- |
| 2026-05-20 | Behavior-aware routing with weighted back-region traversal |
| 2026-05-21 | Access model revamped; routing preserved across restricted zones; back-region pathfinding stabilized (PR #9) |
| 2026-05-26 | UI 2.0 refresh; live location endpoint restored; rerouting implemented |
| 2026-05-26 | Stable system milestone reached (PRs #11–#12) |
| 2026-05-29 | Live navigation lifecycle and rerouting flow stabilized (PR #13) |
| 2026-05-30 | Graph caching added (graph loads once per process) |
| 2026-05-30 | Input normalization for location names (PR #14) |
| 2026-06-04 | Dashboard minimap with live user location; quick-navigate shortcuts (PR #15) |
| 2026-06-04 | Instruction engine fixes (PR #16) |
| 2026-06-09 | Arrival detection added (PR #17) |
| 2026-06-09 | QR-based source autofill with login and session persistence |
| 2026-06-10 | QR scanning frontend v1 completed (PR #18) |

The routing engine gained its defining trait: paths avoid restricted regions by default, but a weighted back-region penalty allows crossing them when it is the only option — while still reporting `destination_status` for time-restricted places.

### Phase 5 — Admin portal & analytics (Jun 2026)

| Date | Milestone |
| --- | --- |
| 2026-06-11 | Admin dashboard v1 UI with placeholders |
| 2026-06-11 | Event management added (create/delete, then edit/view) |
| 2026-06-11 | Locations tab removed from the admin dashboard |
| 2026-06-11 | QR code CRUD implemented (PRs #19–#20) |
| 2026-06-12 | Admin activity logs added |
| 2026-06-12 | Overview placeholders replaced with real data |
| 2026-06-12 | Hardcoded events made dynamic — user dashboard now pulls them from the admin dashboard, with navigation from event cards |
| 2026-06-14 | DuckDB dashboard access serialized to prevent query race conditions (PR #21) |
| 2026-06-14 | Analytics page wired to real data (PR #22) |
| 2026-06-16 | Graceful "Route Not Found" failure handling (PR #23) |

The admin side evolved from a static UI mock into a live console managing events, QR codes, activity logs, and analytics charts.

### Phase 6 — Deployment & auth rework (Jul 2026)

| Date | Milestone |
| --- | --- |
| 2026-07-09 | Build fixes, Vercel deployment fix, backend CSV inclusion |
| 2026-07-09 | Transition to **Upstash Redis**; Redis timeouts added; axios fixes |
| 2026-07-09 | Proxy and Mapbox configuration for production |
| 2026-07-13 | **Guest login introduced**; registration scraped; admin login separated |
| 2026-07-21 | Login fixes; landing page error state; ambiguous search handling |
| 2026-07-22 | Connection, location, and path updates; graph state reverted to a known-good version |

This phase was dominated by deployment friction — CORS, cookie `SameSite` settings, serverless Redis timeouts — and ended with the guest-first onboarding model the app uses today.

### Phase 7 — Feedback & AR (Aug – Sep 2026)

| Date | Milestone |
| --- | --- |
| 2026-08-06 | MongoDB hardening, dependency updates, **text-to-speech guidance** added |
| 2026-08-07 | Debugging; **haptics support** added |
| 2026-08-11 | iOS haptic fallbacks (the Vibration API does not exist on iOS) |
| 2026-09-02 | **Voice-based search** and **AR navigation support** |

The most recent phase focused on multimodal guidance: spoken turn-by-turn instructions, haptic pulses, microphone-driven search, and a WebXR AR overlay that renders a compass-aware 3D direction arrow in front of the user.

### Current state

- The graph and routing engine are stable, cached, and access-aware, with rerouting and arrival detection.
- The frontend offers map navigation plus voice search, TTS, haptics, and an experimental AR mode.
- The backend serves sessions, rate limiting, QR CRUD, events, and admin analytics on FastAPI + Redis + MongoDB.
- The frontend deploys to Vercel; the backend is portable via the pinned `requirements.txt`.
