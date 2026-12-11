import axios, { AxiosError } from 'axios';
import { config } from '../config/apiConfig';
import { getStoredToken, getStoredActiveCompanyId } from '../utils/storage';

const axiosInstance = axios.create({
  baseURL: config.apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

function isNgrokFreeHost(url: string): boolean {
  return /ngrok-free\.app|ngrok-free\.dev|ngrok\.io|ngrok\.app/i.test(url);
}

axiosInstance.interceptors.request.use(async (reqConfig) => {
  const [token, companyId] = await Promise.all([getStoredToken(), getStoredActiveCompanyId()]);
  if (token) {
    reqConfig.headers.Authorization = `Bearer ${token}`;
  }
  if (companyId) {
    reqConfig.headers['X-Company-Id'] = companyId;
  }
  const base = reqConfig.baseURL ?? config.apiBaseUrl;
  if (typeof base === 'string' && isNgrokFreeHost(base)) {
    reqConfig.headers['ngrok-skip-browser-warning'] = 'true';
  }
  return reqConfig;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Web: reload to return to the auth screen.
      const webGlobal = globalThis as typeof globalThis & {
        location?: { reload?: () => void };
      };
      if (typeof webGlobal.location?.reload === 'function') {
        try {
          webGlobal.location.reload();
        } catch {
          // no-op
        }
      }
      // Mobile: let the individual request fail naturally.
      // Do NOT clear auth storage — the token stays valid; one 401 on a
      // background request should not end the user's session.
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
