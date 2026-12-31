import axios from "axios";

const DEFAULT_API_URL = "https://api.kingcreativestudio.my.id/viper-pos/api";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || DEFAULT_API_URL,
  timeout: 20000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("vipers_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.includes("/login")) {
      localStorage.removeItem("vipers_token");
      localStorage.removeItem("vipers_user");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);
