import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { request } from "@/utils/request";
import { API_ENDPOINTS } from "@/utils/endpoints";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("vipers_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    const token = localStorage.getItem("vipers_token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await request.get(API_ENDPOINTS.AUTH.PROFILE);
      if (res.data) {
        setUser(res.data);
        localStorage.setItem("vipers_user", JSON.stringify(res.data));
      }
    } catch {
      localStorage.removeItem("vipers_token");
      localStorage.removeItem("vipers_user");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const login = async (credentials) => {
    const res = await request.post(API_ENDPOINTS.AUTH.LOGIN, credentials);
    localStorage.setItem("vipers_token", res.data.token);
    localStorage.setItem("vipers_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await request.post(API_ENDPOINTS.AUTH.REGISTER, payload);
    localStorage.setItem("vipers_token", res.data.token);
    localStorage.setItem("vipers_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem("vipers_token");
    localStorage.removeItem("vipers_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile: fetchProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
