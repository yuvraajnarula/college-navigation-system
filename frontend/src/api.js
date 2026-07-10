import axios from "axios";

const API_BASE =
  process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,  // required if using cookies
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

// ---------- Request interceptor: attach access token ----------
api.interceptors.request.use(
  (config) => {
    // 👇 FIX 1: Skip adding the expired access token to the refresh request
    if (config.url?.includes("/session/refresh")) {
      return config;
    }

    const token = tokenManager.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ---------- Response interceptor: handle 401 and refresh ----------
let isRefreshing = false;
let subscribers = [];

const onRefreshed = () => {
  subscribers.forEach((cb) => cb(null));
  subscribers = [];
};

// 👇 FIX 2: Helper to reject queued requests if refresh fails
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

    // Don't retry refresh on auth endpoints (avoid infinite loops)
    if (
      originalRequest.url.includes("/session/refresh") ||
      originalRequest.url.includes("/session/login") ||
      originalRequest.url.includes("/session/register")
    ) {
      console.warn("Auth endpoint failed → not retrying.");
      return Promise.reject(error);
    }

    // Only handle 401 and only once per request
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (!isRefreshing) {
        isRefreshing = true;

        try {
          console.log("Token expired, attempting refresh...");
          const refreshToken = tokenManager.getRefreshToken();

          if (!refreshToken) {
            throw new Error("No refresh token available in storage");
          }

          const payload = { refresh_token: refreshToken };

          // Because we updated the request interceptor, this will NOT 
          // send the expired access token in the headers
          const response = await api.post("/session/refresh", payload);

          const newAccessToken = response.data?.access_token;
          const newRefreshToken = response.data?.refresh_token;

          if (newAccessToken) {
            tokenManager.setToken(newAccessToken);
            if (newRefreshToken) {
              tokenManager.setRefreshToken(newRefreshToken);
            }
            console.log("Token refresh successful");
          } else {
            throw new Error("No access token in refresh response");
          }

          isRefreshing = false;
          onRefreshed();
        } catch (refreshError) {
          console.error("Token refresh failed:", refreshError);
          isRefreshing = false;
          
          // 👇 FIX 2: Reject all queued requests if refresh fails so they don't hang
          onRefreshFailed(refreshError);

          tokenManager.clearAll();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("auth:refresh-failed"));
          }
          return Promise.reject(refreshError);
        }
      }

      // Queue the original request and retry with new token
      return new Promise((resolve, reject) => {
        addSubscriber((error) => {
          if (error) reject(error);
          else resolve(api(originalRequest));
        });
      });
    }

    return Promise.reject(error);
  }
);

// ---------- API Functions ----------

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
        if (data.refresh_token) {
          tokenManager.setRefreshToken(data.refresh_token);
        }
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
        if (data.refresh_token) {
          tokenManager.setRefreshToken(data.refresh_token);
        }
        console.log("Auth tokens stored after registration");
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
      console.log("Auth tokens cleared");
      return r.data;
    })
    .catch((error) => {
      tokenManager.clearAll();
      console.error(
        "Logout request failed, but tokens cleared:",
        error.response?.data
      );
      throw error;
    });
}

function me() {
  return api
    .get("/session/me")
    .then((r) => r.data)
    .catch((error) => {
      console.error(
        "Session me error:",
        error.response?.status,
        error.response?.data
      );
      throw error;
    });
}

function updateLocation(coords) {
  return api
    .put("/session/location", coords)
    .then((r) => r.data)
    .catch((error) => {
      console.error("Update location error:", error.response?.data);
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
    console.error("Error finding path:", error);
    if (error.response?.data) {
      return error.response.data;
    }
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
    console.error(
      "Live location update failed:",
      error.response?.data || error.message
    );
    throw error;
  }
}

// Dashboard analytics functions
async function getNavigationTrend(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/navigation-trend?days=${days}`
  );
  return response.data;
}

async function getQrTrend(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/qr-trend?days=${days}`
  );
  return response.data;
}

async function getPopularDestinations(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/popular-destinations?days=${days}`
  );
  return response.data;
}

async function getTrafficDistribution(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/traffic-distribution?days=${days}`
  );
  return response.data;
}

// ---------- Exports ----------
export default api;

export {
  findPath,
  getQR,
  health,
  login,
  logout,
  me,
  register,
  updateLocation,
  liveLocationUpdate,
  getNavigationTrend,
  getQrTrend,
  getPopularDestinations,
  getTrafficDistribution,
  tokenManager,
};

// Optional: add global auth event listener for redirect
if (typeof window !== "undefined") {
  window.addEventListener("auth:refresh-failed", () => {
    console.log("Authentication failed, redirecting to login...");
    // Uncomment the line below to redirect automatically
    // window.location.href = '/login';
  });

  window.api = {
    login,
    register,
    logout,
    me,
    updateLocation,
    findPath,
    health,
    getQR,
    tokenManager,
  };
}