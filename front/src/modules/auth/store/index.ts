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

  // login, register, logout, impersonate, stopImpersonation and changePassword throw an Error with a readable message: the caller shows it.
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
            'Adresse e-mail : un compte existe déjà avec cette adresse. Connectez-vous, ou utilisez « Mot de passe oublié ? » sur la page de connexion.',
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

  // The account changes here: the caller loads the whole site again, so no data of the other account stays.
  async function impersonate(userId: number) {
    try {
      await authApi.impersonate(userId)
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, "Impossible d'ouvrir la session de support. Réessayez.", {
          ACCOUNT_DISABLED: 'Ce compte est désactivé.',
          PASSWORD_CHANGE_PENDING:
            "Cette personne doit d'abord changer son mot de passe temporaire.",
        }),
      )
    }
  }

  async function stopImpersonation() {
    try {
      await authApi.stopImpersonation()
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de revenir à votre compte. Réessayez.', {
          NOT_IMPERSONATING: 'Cette session est finie. Rechargez la page.',
        }),
      )
    }
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    try {
      await authApi.changePassword(currentPassword, newPassword)
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de changer le mot de passe.', {
          CONCURRENT_CHANGE:
            'Votre mot de passe a été changé entre-temps, par vous ou par un admin. Reconnectez-vous avec le nouveau.',
        }),
      )
    }
    if (user.value) user.value.mustChangePassword = false
  }

  return {
    user,
    isLoaded,
    fetchMe,
    login,
    register,
    logout,
    impersonate,
    stopImpersonation,
    changePassword,
  }
})
