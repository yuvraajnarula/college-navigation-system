import axios from 'axios';
const API_BASE = "/api/v1";


const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

export default api;