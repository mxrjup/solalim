import axios from 'axios'
import type { Router } from 'vue-router'
import api from '@/config/axios'
import { useAuthStore } from '../store'

/**
 * Keeps the store in step with the session on every API answer (ADR 0005):
 * a 401 means the session is over; PASSWORD_CHANGE_REQUIRED sends to the password page.
 */
export function onSessionError(router: Router) {
  return (error: unknown) => {
    const auth = useAuthStore()
    if (axios.isAxiosError<{ code?: string }>(error) && auth.user) {
      if (error.response?.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
        auth.user.mustChangePassword = true
        void router.push('/mot-de-passe')
      } else if (error.response?.status === 401) {
        auth.user = null
      }
    }
    return Promise.reject(error)
  }
}

export function watchSession(router: Router) {
  api.interceptors.response.use(undefined, onSessionError(router))
}
