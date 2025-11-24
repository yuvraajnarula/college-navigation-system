import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000/api/v1';

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});


// ---------- AUTO SESSION REFRESH ----------
api.interceptors.response.use(
  res => res,
  async (error) => {
    if (error.response?.status === 401) {
      try {
        await api.post('/session/refresh');
        return api(error.config); // retry request
      } catch {
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);


// ---------- ENDPOINT WRAPPERS ----------

export async function health() {
  return api.get('/health').then(r => r.data);
}

export async function getQR(locationId) {
  const res = await api.get(`/qr/${encodeURIComponent(locationId)}`, { responseType: 'blob' });
  return res.data;
}

export async function login(payload) {
  return api.post('/session/login', payload).then(r => r.data);
}

export async function register(payload) {
  return api.post('/session/register', payload).then(r => r.data);
}

export async function logout() {
  return api.post('/session/logout').then(r => r.data);
}

export async function me() {
  return api.get('/session/me').then(r => r.data);
}

// Must send array: [lat, lon]
export async function updateLocation(coords) {
  return api.put('/session/location', coords).then(r => r.data);
}


// --------- FINAL FIXED FUNCTION ---------
// Backend expects ONLY: { start, end }
export async function findPath(start, end) {
  return api.post('/path/', { start, end }).then(r => r.data);
}



// expose for console debugging (nice to have)
window.api = { login, register, logout, me, updateLocation, findPath };

export default api;
