import { api } from "./api";

const extractErrorMessage = (err) => {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
    return "Tidak dapat terhubung ke server. Periksa jaringan atau pastikan server backend berjalan.";
  }
  return err?.message || "Terjadi kesalahan jaringan";
};

export const request = {
  async get(url, params = {}) {
    try {
      const res = await api.get(url, { params });
      return res.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async post(url, data = {}, config = {}) {
    try {
      const res = await api.post(url, data, config);
      return res.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async put(url, data = {}, config = {}) {
    try {
      const res = await api.put(url, data, config);
      return res.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async del(url) {
    try {
      const res = await api.delete(url);
      return res.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
