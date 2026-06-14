import axios from "axios";

const API_BASE =
  process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

let isRefreshing = false;
let subscribers = [];

const onRefreshed = () => {
  subscribers.forEach((cb) => cb());
  subscribers = [];
};

const addSubscriber = (cb) => {
  subscribers.push(cb);
};

// Request interceptor to attach auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("auth_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;

    // Don't retry refresh on these endpoints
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
          await api.post("/session/refresh");
          console.log("Token refresh successful");
          isRefreshing = false;
          onRefreshed();
        } catch (refreshError) {
          console.error("Token refresh failed:", refreshError);
          isRefreshing = false;
          subscribers = [];
          // Clear stored token on refresh failure
          localStorage.removeItem("auth_token");
          // Redirect to login or handle auth failure
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("auth:refresh-failed"));
          }
          return Promise.reject(refreshError);
        }
      }

      return new Promise((resolve) => {
        addSubscriber(() => resolve(api(originalRequest)));
      });
    }

    return Promise.reject(error);
  },
);

// ---------- WRAPPER FUNCTIONS ----------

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
      // Store token if returned in response
      if (r.data && r.data.token) {
        localStorage.setItem("auth_token", r.data.token);
        console.log("Auth token stored");
      }
      return r.data;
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
      // Store token if returned in response
      if (r.data && r.data.token) {
        localStorage.setItem("auth_token", r.data.token);
        console.log("Auth token stored after registration");
      }
      return r.data;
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
      // Clear stored token
      localStorage.removeItem("auth_token");
      console.log("Auth token cleared");
      return r.data;
    })
    .catch((error) => {
      // Still clear token even if logout request fails
      localStorage.removeItem("auth_token");
      console.error(
        "Logout request failed, but token cleared:",
        error.response?.data,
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
        error.response?.data,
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

// asyfunction findPath(start, end) {

//     try {
//     setLoading(true);
//     const response = await api.post("/api/v1/locations/findPath", {
//       start: from,
//       end: to
//     });

//     if (response.data.success) {
//       // Pass the route data to the parent component
//       onNavigate(response.data);
//       onClose();
//     } else {
//       setError(response.data.message || "No path found");
//     }
//   } catch (err) {
//     setError("Failed to find path");
//     console.error("Error finding path:", err);
//   } finally {
//     setLoading(false);
//   }
// }
async function findPath(from, to, role = "visitor") {
  try {
    const response = await api.post("/locations/findPath", {
      start: from,
      end: to,
    });

    // Return the data from the response
    return response.data;
  } catch (error) {
    console.error("Error finding path:", error);

    // Return error response in expected format
    if (error.response?.data) {
      return error.response.data;
    }

    // Fallback error response
    return {
      success: false,
      message: error.message || "Failed to find path",
      error: error.message,
    };
  }
}

// Optional: Add token management helpers
export const tokenManager = {
  getToken: () => localStorage.getItem("auth_token"),
  setToken: (token) => localStorage.setItem("auth_token", token),
  clearToken: () => localStorage.removeItem("auth_token"),
  hasToken: () => !!localStorage.getItem("auth_token"),
};

// Optional: Add auth event listeners for global handling
if (typeof window !== "undefined") {
  // Listen for auth failures to redirect to login
  window.addEventListener("auth:refresh-failed", () => {
    console.log("Authentication failed, redirecting to login...");
    // You can add redirect logic here
    // window.location.href = '/login';
  });

  // Expose API for debugging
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

export default api;
export { findPath, getQR, health, login, logout, me, register, updateLocation };

export async function liveLocationUpdate(payload) {
  try {
    const response = await api.post("/locations/live-location-update", payload);

    return response.data;
  } catch (error) {
    console.error(
      "Live location update failed:",
      error.response?.data || error.message,
    );
    throw error;
  }
}

export async function getNavigationTrend(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/navigation-trend?days=${days}`,
  );
  return response.data;
}

export async function getQrTrend(days = 7) {
  const response = await api.get(`/dashboard/analytics/qr-trend?days=${days}`);
  return response.data;
}

export async function getPopularDestinations(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/popular-destinations?days=${days}`,
  );
  return response.data;
}

export async function getTrafficDistribution(days = 7) {
  const response = await api.get(
    `/dashboard/analytics/traffic-distribution?days=${days}`,
  );
  return response.data;
}
