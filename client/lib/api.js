import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 30000 });

export const uploadFile = async (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return (await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
};
export const listDatasets = async () => (await api.get('/datasets')).data;
export const loadDataset = async (id) => (await api.get(`/datasets/${id}`)).data;
export const removeDataset = async (id) => (await api.delete(`/datasets/${id}`)).data;
export const getDatasetData = async (id, page = 1, limit = 100) =>
  (await api.get(`/upload/${id}/data`, { params: { page, limit } })).data;
export const deleteDataset = async (id) => (await api.delete(`/upload/${id}`)).data;
export const getAnalysis = async (id) => (await api.get(`/analysis/${id}`)).data;
export const getRecommendations = async (id) => (await api.get(`/analysis/${id}/recommendations`)).data;
export const getChartData = async (id, spec) => (await api.post(`/analysis/${id}/chart-data`, spec)).data;
export const queryNLP = async (id, query) => (await api.post(`/nlp/${id}/query`, { query })).data;
export const getSuggestions = async (id) => (await api.get(`/nlp/${id}/suggestions`)).data;
export const getDashboard = async (id) => (await api.get(`/dashboard/${id}`)).data;
export const getIssues = async (id) => (await api.get(`/cleaning/${id}/issues`)).data;
export const applyClean = async (id, action, column, params) =>
  (await api.post(`/cleaning/${id}/apply`, { action, column, params })).data;
export const autoClean = async (id) => (await api.post(`/cleaning/${id}/auto-clean`)).data;
export const getDownloadUrl = (id) => `/api/cleaning/${id}/download`;
export const reviewChart = async (datasetId, spec, chartData) =>
  (await api.post('/chart-review', { datasetId, spec, chartData })).data;

export default api;
