import { createRouter as _createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/modules/auth/store'

const routes = [
  {
    path: '/',
    component: () => import('../views/PageHome.vue'),
  },
  {
    path: '/privacy',
    component: () => import('../views/PagePrivacy.vue'),
  },
  {
    path: '/network',
    component: () => import('../modules/network/views/PageNetwork.vue'),
  },
  {
    path: '/network/:id',
    component: () => import('../modules/network/views/PageNetworkDetail.vue'),
  },
  {
    path: '/network/:id/edit',
    component: () => import('../modules/network/views/PageNetworkUpdate.vue'),
  },
  {
    path: '/network/create',
    component: () => import('../modules/network/views/PageNetworkCreate.vue'),
  },
  {
    path: '/connexion',
    component: () => import('../modules/auth/views/PageLogin.vue'),
  },
  {
    path: '/mot-de-passe',
    component: () => import('../modules/auth/views/PagePassword.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

export function createRouter() {
  const router = _createRouter({
    history: createWebHistory(),
    routes,
  })

  // shortcut: only the forced password change is guarded here; T19 (#110) adds the guards by role.
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    if (!auth.isLoaded) await auth.fetchMe()
    if (to.path === '/mot-de-passe' && !auth.user)
      return { path: '/connexion', query: { redirect: to.fullPath } }
    // A temporary password must be changed before anything else.
    if (auth.user?.mustChangePassword && !['/mot-de-passe', '/connexion'].includes(to.path))
      return '/mot-de-passe'
  })

  return router
}
