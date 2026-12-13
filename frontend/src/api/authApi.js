import apiClient from './client'

export const authApi = {
  register: (payload) => apiClient.post('/auth/register/', payload).then((res) => res.data),
  registerOrganizer: (payload) =>
    apiClient.post('/auth/organizer/register/', payload).then((res) => res.data),
  login: (payload) => apiClient.post('/auth/login/', payload).then((res) => res.data),
  loginPortal: (portal, payload) =>
    apiClient.post(`/auth/${portal}/login/`, payload).then((res) => res.data),
  logout: (refresh) => apiClient.post('/auth/logout/', { refresh }).then((res) => res.data),
  getProfile: () => apiClient.get('/auth/profile/').then((res) => res.data),
  updateProfile: (payload) => apiClient.patch('/auth/profile/', payload).then((res) => res.data),
  changePassword: (payload) =>
    apiClient.post('/auth/change-password/', payload).then((res) => res.data),
}
