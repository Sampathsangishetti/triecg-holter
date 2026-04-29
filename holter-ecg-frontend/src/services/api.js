import axios from 'axios';

const API_BASE = '';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Add JWT token to all requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ---- Auth APIs ----
export const authAPI = {
  login:         (data) => api.post('/api/users/auth/login', data),
  register:      (data) => api.post('/api/users/auth/register', data),
  resetPassword: (data) => api.post('/api/users/auth/reset-password', data),
};

// ---- ECG APIs ----
export const ecgAPI = {
  upload: (file, userId = 1, sampleRate = 500, deviceNumber, patientFirstName, patientLastName, patientDob, age, gender, phoneNumber, medicalHistory) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('userId', userId);
    formData.append('sampleRate', sampleRate);
    if (deviceNumber) formData.append('deviceNumber', deviceNumber);
    if (patientFirstName) formData.append('patientFirstName', patientFirstName);
    if (patientLastName) formData.append('patientLastName', patientLastName);
    if (patientDob)   formData.append('patientDob',   patientDob);
    if (age)          formData.append('age',          age);
    if (gender)       formData.append('gender',       gender);
    if (phoneNumber)  formData.append('phoneNumber',  phoneNumber);
    if (medicalHistory) formData.append('medicalHistory', medicalHistory);
    return api.post('/api/ecg/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  getAnalysis:    (recordId)              => api.get(`/api/ecg/analysis/${recordId}`),
  getSignalData:  (recordId, maxPoints)   => api.get(`/api/ecg/signal/${recordId}?maxPoints=${maxPoints || 10000}`),
  getUserRecords: (userId)                => api.get(`/api/ecg/records/${userId}`),
  editBeat:       (recordId, beatData)    => api.post(`/api/ecg/${recordId}/edit-beat`, beatData),
  patientTrigger: (recordId, triggerData) => api.post(`/api/ecg/${recordId}/patient-trigger`, triggerData),
  deleteRecord:   (recordId)              => api.post(`/api/ecg/delete/${recordId}`, {}),
};

// ---- Report APIs ----
export const reportAPI = {
  // Generate PDF report by posting analysis data to report-service
  generatePdf: (analysisData) =>
    api.post('/api/reports/generate', analysisData),
  createReport:      (data)      => api.post('/api/reports', data),
  getUserReports:    (userId)    => api.get(`/api/reports/user/${userId}`),
  getReport:         (id)        => api.get(`/api/reports/${id}`),
  getReportByRecord: (recordId)  => api.get(`/api/reports/record/${recordId}`),
};

export default api;
