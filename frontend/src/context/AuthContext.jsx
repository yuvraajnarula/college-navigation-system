import { createContext, useContext, useEffect, useState, useRef } from 'react';

import api from '../api'; 

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const login = async (credentials = {}) => {
    try {
      const response = await api.post('/session/login', credentials);
      setUser(response.data.user);
      startRefresh();
      return response.data;
    } catch (error) {
      throw error;
    }
  };

  const adminLogin = async (credentials = {}) => {
    try {
      const response = await api.post('/session/admin-login', credentials);
      setUser(response.data.user);
      startRefresh();
      return response.data;
    } catch (error) {
      throw error;
    }
  };

  const register = async (userData) => {
    try {
      // 👇 Removed '/api/v1'
      const response = await api.post('/session/register', userData);
      setUser(response.data.user);
      return response.data;
    } catch (error) {
      throw error;
    }
  };

  const logout = async () => {
    try {
      // 👇 Removed '/api/v1'
      await api.post('/session/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      stopRefresh();
      setUser(null);
    }
  };

  const checkAuth = async () => {
    try {
      const response = await api.get('/session/me');
      setUser(response.data);
    } catch (error) {
      if (error?.response?.status === 401) {
        setUser(null);
      } else {
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
    return () => stopRefresh();
  }, []);

  const refreshIntervalRef = useRef(null);

  const stopRefresh = () => {
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }
  };

  const startRefresh = () => {
    stopRefresh();
    // refresh every 25 minutes to avoid session expiry (SESSION_EXPIRE_SECONDS=3600)
    refreshIntervalRef.current = setInterval(async () => {
      try {
        await api.post('/session/refresh');
      } catch (err) {
        console.warn('Session refresh failed', err);
        stopRefresh();
        setUser(null);
      }
    }, 25 * 60 * 1000);
  };

  const value = {
    user,
    adminLogin,
    login,
    register,
    logout,
    checkAuth,
    isLoading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}