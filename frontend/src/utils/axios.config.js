import axios from 'axios';

// Create axios instance with base URL
const api = axios.create({
  baseURL: 'http://localhost:8000', // Your FastAPI backend URL
  withCredentials: true, // Important for cookies
});

export default api;