import { defineStore } from 'pinia'
import { ref } from 'vue'
import axios from 'axios'
import { apiErrorMessage } from '@/config/axios'
import { authApi, type RegisterRequest } from '../services/auth.api'
import type { AuthMeDto } from '../types/AuthMeDto'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthMeDto | null>(null)
  /** True once GET /auth/me has answered: the session state is known. */
  const isLoaded = ref(false)

  let pending: Promise<void> | null = null

  /** One call at a time. Server down: the visitor is logged out for now, and the next page asks again. */
  function fetchMe(): Promise<void> {
    pending ??= authApi
      .me()
      .then((me) => {
        user.value = me
        isLoaded.value = true
      })
      .catch((e) => {
        user.value = null
        if (axios.isAxiosError(e) && e.response?.status === 401) isLoaded.value = true
      })
      .finally(() => {
        pending = null
      })
    return pending
  }

  // login, register, logout and changePassword throw an Error with a readable message: the caller shows it.
  async function login(email: string, password: string): Promise<AuthMeDto> {
    try {
      user.value = await authApi.login(email, password)
      isLoaded.value = true
      return user.value
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de vous connecter.', {
          401: 'Adresse e-mail ou mot de passe incorrect.',
          TEMP_PASSWORD_EXPIRED:
            'Votre mot de passe temporaire a expiré. Demandez-en un nouveau à un administrateur.',
        }),
      )
    }
  }

  async function register(account: RegisterRequest) {
    try {
      user.value = await authApi.register(account)
      isLoaded.value = true
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de créer le compte.', {
          EMAIL_TAKEN:
            'Adresse e-mail : un compte existe déjà avec cette adresse. Connectez-vous, ou demandez un nouveau mot de passe à un administrateur.',
        }),
      )
    }
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch (e) {
      throw new Error(apiErrorMessage(e, 'Impossible de vous déconnecter.'))
    }
    user.value = null
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    try {
      await authApi.changePassword(currentPassword, newPassword)
    } catch (e) {
      throw new Error(apiErrorMessage(e, 'Impossible de changer le mot de passe.'))
    }
    if (user.value) user.value.mustChangePassword = false
  }

  return { user, isLoaded, fetchMe, login, register, logout, changePassword }
})
