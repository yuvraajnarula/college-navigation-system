import axios from "axios";

const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api/v1";

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { "Content-Type": "application/json" }
});

let isRefreshing = false;
let subscribers = [];

const onRefreshed = () => {
  subscribers.forEach(cb => cb());
  subscribers = [];
};

const addSubscriber = (cb) => {
  subscribers.push(cb);
};

api.interceptors.response.use(
  res => res,
  async error => {
    const originalRequest = error.config;

    // Don't retry refresh on these endpoints
    if (
      originalRequest.url.includes("/session/refresh") ||
      originalRequest.url.includes("/session/login") ||
      originalRequest.url.includes("/session/register") ||
            originalRequest.url.includes("/session/me") 
    ) {
      console.warn("Auth endpoint failed → not retrying.");
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      if (!isRefreshing) {
        isRefreshing = true;
        try {
          await api.post("/session/refresh");
          isRefreshing = false;
          onRefreshed();
        } catch (err) {
          isRefreshing = false;
          subscribers = [];
          return Promise.reject(err);
        }
      }

      return new Promise(resolve => {
        addSubscriber(() => resolve(api(originalRequest)));
      });
    }

    return Promise.reject(error);
  }
);


// ---------- WRAPPER FUNCTIONS ----------

function health() {
  return api.get("/health").then(r => r.data);
}

function getQR(locationId) {
  return api.get(`/qr/${encodeURIComponent(locationId)}`, { responseType: "blob" })
           .then(r => r.data);
}

function login(payload) {
  return api.post("/session/login", payload).then(r => r.data);
}

function register(payload) {
  return api.post("/session/register", payload).then(r => r.data);
}

function logout() {
  return api.post("/session/logout").then(r => r.data);
}

function me() {
  return api.get("/session/me").then(r => r.data);
}

function updateLocation(coords) {
  return api.put("/session/location", coords).then(r => r.data);
}

function findPath(start, end) {
  return api.post("/path/", { start, end }).then(r => r.data);
}


if (typeof window !== "undefined") {
  window.api = { login, register, logout, me, updateLocation, findPath };
}

export default api;
export { findPath, getQR, health, login, logout, me, register, updateLocation };

