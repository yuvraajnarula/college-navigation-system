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
  - start navigation
- The `/navigation` page shows the current route, map view, live location tracking, and voice guidance.
- QR scans navigate the user to `/dashboard?source=<location>` and pre-fill the origin.

### Frontend pages

- `frontend/src/pages/Landing.jsx` — home entry point and guest/login redirect logic.
- `frontend/src/pages/Login.jsx` — handles guest login and admin login.
- `frontend/src/pages/Dashboard.jsx` — main user dashboard with event lists, QR integration, and quick links.
- `frontend/src/pages/Navigation.jsx` — map-based navigation experience with route rendering and voice directions.
- `frontend/src/pages/AdminDashboard.jsx` — admin analytics and controls.

### UI components

- `frontend/src/components/SearchModal.jsx` — location search, fuzzy ranking, point selection, and route launch.
- `frontend/src/components/QRScannerModal.jsx` — camera-based QR scanning, URL parsing, and dashboard navigation.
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
- Leverages QR scanning in `QRScannerModal.jsx`

### Backend

- FastAPI app in `backend/app/main.py`
- API routers registered under `/api/v1`
- CSV-driven campus graph built in `backend/app/api/graph.py`
- Routing logic exposed through `backend/app/api/routes/path.py`
- Session authentication stored with MongoDB and HTTP-only cookies
- Redis connection available through `backend/app/core/redis.py`

### Data & storage

- Campus geometry: `Main_Map_csv.csv`
- User & session data: MongoDB via `backend/app/db/connection.py`
- QR and event data persisted in Mongo collections
- Analytics and logs served through dashboard endpoints

### Deployment considerations

- CORS is configured in `backend/app/main.py` to allow the frontend origin plus localhost.
- `FRONTEND` and `REACT_APP_API_URL` should match the deployed frontend URL.
- `DB_URI` is required for MongoDB access.
- `REDIS_URL` is optional for Redis connectivity.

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

## Notes

- Registration is disabled on the backend; guest login is the primary onboarding path.
- Map geometry and routing come from the campus CSV, not a third-party map provider.
- Graph caching is enabled in the backend so the campus graph loads once per process.
- The system can be extended with additional access rules, richer route scoring, or alternate route options.

---

## Important files

- `frontend/src/pages/Navigation.jsx`
- `frontend/src/components/SearchModal.jsx`
- `frontend/src/components/QRScannerModal.jsx`
- `backend/app/api/graph.py`
- `backend/app/api/routes/path.py`
- `backend/app/api/routes/session.py`
- `backend/app/api/routes/qr.py`
- `backend/app/db/connection.py`
- `backend/app/main.py`
