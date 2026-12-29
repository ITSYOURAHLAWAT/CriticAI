import axios from 'axios'
import { API_BASE } from './config'

let token = ''

export function setAdminToken(value) {
  token = value.trim()
}

export function hasAdminToken() {
  return Boolean(token)
}

export const adminApi = axios.create({ baseURL: API_BASE })

adminApi.interceptors.request.use(config => {
  if (token) config.headers.set('ADMIN_TOKEN', token)
  return config
})

export function adminError(error, fallback) {
  switch (error.response?.status) {
    case 403: return 'Enter a valid admin token in Settings.'
    case 503: return 'Admin actions are disabled on the server.'
    default: return fallback
  }
}
