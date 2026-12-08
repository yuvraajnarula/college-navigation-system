import axios from "axios";

const API_BASE =
  process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// ---------- Token storage helpers ----------
const TOKEN_KEY = "auth_token";
const REFRESH_TOKEN_KEY = "refresh_token";

const tokenManager = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token) => localStorage.setItem(TOKEN_KEY, token),
  clearToken: () => localStorage.removeItem(TOKEN_KEY),
  hasToken: () => !!localStorage.getItem(TOKEN_KEY),

  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setRefreshToken: (token) => localStorage.setItem(REFRESH_TOKEN_KEY, token),
  clearRefreshToken: () => localStorage.removeItem(REFRESH_TOKEN_KEY),

  clearAll: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

// ---------- Request interceptor ----------
api.interceptors.request.use(
  (config) => {
    if (config.url?.includes("/session/refresh")) {
      return config;
    }
    const token = tokenManager.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ---------- Response interceptor ----------
let isRefreshing = false;
let subscribers = [];

const onRefreshed = () => {
  subscribers.forEach((cb) => cb(null));
  subscribers = [];
};

const onRefreshFailed = (error) => {
  subscribers.forEach((cb) => cb(error));
  subscribers = [];
};

const addSubscriber = (cb) => {
  subscribers.push(cb);
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      originalRequest.url.includes("/session/refresh") ||
      originalRequest.url.includes("/session/login") ||
      originalRequest.url.includes("/session/register")
    ) {
      console.warn("Auth endpoint failed → not retrying.");
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (!isRefreshing) {
        isRefreshing = true;

        try {
          console.log("Token expired, attempting refresh...");
          const refreshToken = tokenManager.getRefreshToken();

          // 👇 DIAGNOSTIC LOG 👇
          console.warn(
            "🔍 DEBUG: Refresh token from localStorage is:",
            refreshToken,
          );

          if (!refreshToken) {
            console.error(
              "🔍 DEBUG: No refresh token found in storage! Check your /session/login response.",
            );
          }

          // 👇 CATCH-ALL: Send it in EVERY possible way 👇
          const payload = {};
          const config = { headers: {} };

          if (refreshToken) {
            // 1. In JSON body (try both common key names)
            payload.refresh_token = refreshToken;
            payload.refreshToken = refreshToken;

            // 2. In Authorization header
            config.headers.Authorization = `Bearer ${refreshToken}`;
          }

          console.log(
            "🔍 DEBUG: Sending to /session/refresh -> Payload:",
            payload,
            "Headers:",
            config.headers,
          );

          // The browser will automatically send HttpOnly cookies because of withCredentials: true
          const response = await api.post("/session/refresh", payload, config);

          const newAccessToken = response.data?.access_token;
          const newRefreshToken =
            response.data?.refresh_token || response.data?.refreshToken;

          if (newAccessToken) {
            tokenManager.setToken(newAccessToken);
            if (newRefreshToken) {
              tokenManager.setRefreshToken(newRefreshToken);
            }
            console.log("✅ Token refresh successful");
          } else {
            throw new Error("No access token in refresh response");
          }

          isRefreshing = false;
          onRefreshed();
        } catch (refreshError) {
          console.error("❌ Token refresh failed:", refreshError);
          isRefreshing = false;

          onRefreshFailed(refreshError);
          tokenManager.clearAll();

          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("auth:refresh-failed"));
          }
          return Promise.reject(refreshError);
        }
      }

      return new Promise((resolve, reject) => {
        addSubscriber((error) => {
          if (error) reject(error);
          else resolve(api(originalRequest));
        });
      });
    }

    return Promise.reject(error);
  },
);

// ---------- API Functions (Unchanged) ----------
function health() {
  return api.get("/health").then((r) => r.data);
}
function getQR(locationId) {
  return api
    .get(`/qr/${encodeURIComponent(locationId)}`, { responseType: "blob" })
    .then((r) => r.data);
}

function login(payload) {
  return api
    .post("/session/login", payload)
    .then((r) => {
      const data = r.data;
      if (data?.access_token) {
        tokenManager.setToken(data.access_token);
        const rt = data.refresh_token || data.refreshToken;
        if (rt) tokenManager.setRefreshToken(rt);
        console.log("Auth tokens stored");
      }
      return data;
    })
    .catch((error) => {
      console.error("Login failed:", error.response?.data);
      throw error;
    });
}

function register(payload) {
  return api
    .post("/session/register", payload)
    .then((r) => {
      const data = r.data;
      if (data?.access_token) {
        tokenManager.setToken(data.access_token);
        const rt = data.refresh_token || data.refreshToken;
        if (rt) tokenManager.setRefreshToken(rt);
      }
      return data;
    })
    .catch((error) => {
      console.error("Registration failed:", error.response?.data);
      throw error;
    });
}

function logout() {
  return api
    .post("/session/logout")
    .then((r) => {
      tokenManager.clearAll();
      return r.data;
    })
    .catch((error) => {
      tokenManager.clearAll();
      throw error;
    });
}

function me() {
  return api
    .get("/session/me")
    .then((r) => r.data)
    .catch((error) => {
      throw error;
    });
}
function updateLocation(coords) {
  return api
    .put("/session/location", coords)
    .then((r) => r.data)
    .catch((error) => {
      throw error;
    });
}

async function findPath(from, to, role = "visitor") {
  try {
    const response = await api.post("/locations/findPath", {
      start: from,
      end: to,
    });
    return response.data;
  } catch (error) {
    if (error.response?.data) return error.response.data;
    return {
      success: false,
      message: error.message || "Failed to find path",
      error: error.message,
    };
  }
}

async function liveLocationUpdate(payload) {
  try {
    const response = await api.post("/locations/live-location-update", payload);
    return response.data;
  } catch (error) {
    throw error;
  }
}

async function graphRoute(start, end) {
  try {
    const response = await api.post("/graph/route", { start, end });
    return response.data;
  } catch (error) {
    if (error.response?.data) return error.response.data;
    return { success: false, message: error.message || "Failed to find path", error: error.message };
  }
}

async function rerouteGraph(lat, lon, destination) {
  try {
    const response = await api.post("/graph/reroute", {
      latitude: lat,
      longitude: lon,
      destination,
    });
    return response.data;
  } catch (error) {
    if (error.response?.data) return error.response.data;
    return { success: false, message: error.message || "Failed to reroute", error: error.message };
  }
}

async function getGraphStats() {
  return (await api.get("/graph/stats")).data;
}

async function updateEdgeWeight(edgeId, weightModifier) {
  try {
    const response = await api.post("/graph/edge/update", {
      edge_id: edgeId,
      weight_modifier: weightModifier,
    });
    return response.data;
  } catch (error) {
    throw error;
  }
}

async function getCachedRoute(startLat, startLon, endLat, endLon, mode = "walk") {
  try {
    const response = await api.get("/cache/route", {
      params: { start_lat: startLat, start_lon: startLon, end_lat: endLat, end_lon: endLon, mode },
    });
    return response.data;
  } catch (error) {
    throw error;
  }
}

async function invalidateCache(lat, lon, bufferMeters = 50) {
  try {
    const response = await api.post("/cache/invalidate", {
      latitude: lat,
      longitude: lon,
      buffer_meters: bufferMeters,
    });
    return response.data;
  } catch (error) {
    throw error;
  }
}

async function listBeacons() {
  return (await api.get("/beacons")).data;
}

async function createBeacon(beacon) {
  return (await api.post("/beacons", beacon)).data;
}

async function nearbyBeacons(lat, lon, radiusMeters = 50) {
  return (
    await api.get("/beacons/nearby", {
      params: { lat, lon, radius_meters: radiusMeters },
    })
  ).data;
}

async function getNavigationTrend(days = 7) {
  return (await api.get(`/dashboard/analytics/navigation-trend?days=${days}`))
    .data;
}
async function getQrTrend(days = 7) {
  return (await api.get(`/dashboard/analytics/qr-trend?days=${days}`)).data;
}
async function getPopularDestinations(days = 7) {
  return (
    await api.get(`/dashboard/analytics/popular-destinations?days=${days}`)
  ).data;
}
async function getTrafficDistribution(days = 7) {
  return (
    await api.get(`/dashboard/analytics/traffic-distribution?days=${days}`)
  ).data;
}

// ---------- Exports ----------
export default api;
export {
  findPath, graphRoute, rerouteGraph, getGraphStats, updateEdgeWeight, getCachedRoute, invalidateCache, listBeacons, createBeacon, nearbyBeacons, getNavigationTrend, getPopularDestinations, getQR, getQrTrend, getTrafficDistribution, health, liveLocationUpdate, login,
  logout,
  me,
  register, tokenManager, updateLocation
};

if (typeof window !== "undefined") {
  window.addEventListener("auth:refresh-failed", () => {
    console.log("Authentication failed, redirecting to login...");
  });
}
