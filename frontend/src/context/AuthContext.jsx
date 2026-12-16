import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  adminApi,
  api,
  getAdminToken,
  getCustomerToken,
  setAdminToken,
  setCustomerToken,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [loadingUser, setLoadingUser] = useState(() => Boolean(getCustomerToken()));
  const [loadingAdmin, setLoadingAdmin] = useState(() => Boolean(getAdminToken()));

  const refreshUser = useCallback(async () => {
    if (!getCustomerToken()) {
      setUser(null);
      setLoadingUser(false);
      return;
    }
    try {
      const res = await api.get('/api/auth/me');
      setUser(res.data.user);
    } catch {
      setCustomerToken(null);
      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  }, []);

  const refreshAdmin = useCallback(async () => {
    if (!getAdminToken()) {
      setAdmin(null);
      setLoadingAdmin(false);
      return;
    }
    try {
      const res = await adminApi.get('/api/admin/auth/me');
      setAdmin(res.data.admin);
    } catch {
      setAdminToken(null);
      setAdmin(null);
    } finally {
      setLoadingAdmin(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    refreshAdmin();
  }, [refreshUser, refreshAdmin]);

  const loginCustomer = async (email, password) => {
    const res = await api.post('/api/auth/login', { email, password }, { token: null });
    setCustomerToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const registerCustomer = async (payload) => {
    const res = await api.post('/api/auth/register', payload, { token: null });
    setCustomerToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logoutCustomer = () => {
    api.post('/api/auth/logout', {}).catch(() => {});
    setCustomerToken(null);
    setUser(null);
  };

  const loginAdmin = async (email, password) => {
    const res = await adminApi.post('/api/admin/auth/login', { email, password });
    setAdminToken(res.data.token);
    setAdmin(res.data.admin);
    return res.data.admin;
  };

  const logoutAdmin = () => {
    setAdminToken(null);
    setAdmin(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loadingUser,
        loginCustomer,
        registerCustomer,
        logoutCustomer,
        refreshUser,
        admin,
        setAdmin,
        loadingAdmin,
        loginAdmin,
        logoutAdmin,
        refreshAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
