import axios from 'axios';

const api = axios.create({
  baseURL: '/api/simulator',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const key = sessionStorage.getItem('sim_api_key');
  if (key) {
    config.headers['x-simulator-key'] = key;
  }
  return config;
});

export default api;
