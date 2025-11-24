import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000/api/v1';

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

export async function health() {
  return api.get('/health').then(r => r.data);
}

export async function getQR(locationId) {
  // returns blob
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

export async function updateLocation(coords) {
  return api.put('/session/location', coords).then(r => r.data);
}

export async function findPath(start, end, role = 'visitor') {
  // Backend path endpoint may not exist yet — handle error gracefully
  return api.post('/path', { start, end, role }).then(r => r.data);
}

export default api;
