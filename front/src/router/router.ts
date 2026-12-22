import {
  createRouter as _createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  type RouteRecordRaw,
} from 'vue-router'
import { parityEnabled } from '../config/features'
import { useAuthStore } from '@/modules/auth/store'
import { can } from '@/modules/auth/permissions'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

// A parity page carries `meta: { parity: true }`: hidden until the parity release (P00).
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('../views/PageHome.vue'),
  },
  {
    path: '/privacy',
    component: () => import('../views/PagePrivacy.vue'),
  },
  {
    path: '/eco-conception',
    component: () => import('../views/PageEcoDesign.vue'),
  },
  {
    path: '/aide',
    component: () => import('../views/PageHelp.vue'),
  },
  {
    path: '/network',
    component: () => import('../modules/network/views/PageNetwork.vue'),
  },
  {
    path: '/carte',
    component: () => import('../modules/network/views/PageNetworkMap.vue'),
  },
  {
    path: '/network/:id',
    component: () => import('../modules/network/views/PageNetworkDetail.vue'),
  },
  {
    path: '/network/:id/edit',
    component: () => import('../modules/network/views/PageNetworkUpdate.vue'),
    meta: { permission: 'editNetwork' },
  },
  {
    path: '/network/:id/sous-groupes',
    component: () => import('../modules/network/views/PageSubgroups.vue'),
    meta: { parity: true, permission: 'editNetwork' },
  },
  {
    path: '/network/:id/membres',
    component: () => import('../modules/network/views/PageMembers.vue'),
    meta: { parity: true, permission: 'editNetwork' },
  },
  {
    path: '/network/:id/annuaire',
    component: () => import('../modules/network/views/PageDirectory.vue'),
    meta: { title: 'Annuaire du réseau', parity: true, permission: 'session' },
  },
  {
    path: '/network/create',
    component: () => import('../modules/network/views/PageNetworkCreate.vue'),
    meta: { permission: 'createNetwork' },
  },
  {
    path: '/candidatures',
    component: () => import('../modules/network/views/PageCandidacies.vue'),
    meta: { title: 'Candidatures en attente', parity: true, permission: 'answerCandidacies' },
  },
  {
    path: '/comptes',
    component: () => import('../modules/user/views/PageUsers.vue'),
    meta: { permission: 'manageUsers' },
  },
  {
    path: '/comptes/nouveau',
    component: () => import('../modules/user/views/PageUserForm.vue'),
    meta: { permission: 'manageUsers' },
  },
  {
    path: '/comptes/:id(\\d+)',
    component: () => import('../modules/user/views/PageUserForm.vue'),
    meta: { permission: 'manageUsers' },
  },
  {
    path: '/journal',
    component: () => import('../modules/journal/views/PageJournal.vue'),
    meta: { parity: true, permission: 'readJournal' },
  },
  {
    path: '/connexion',
    component: () => import('../modules/auth/views/PageLogin.vue'),
  },
  {
    path: '/mot-de-passe',
    component: () => import('../modules/auth/views/PagePassword.vue'),
    meta: { permission: 'session' },
  },
  {
    path: '/interdit',
    component: () => import('../views/PageForbidden.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

/** Without the flag, parity pages are not registered: their URL falls back to the home page. */
export function visibleRoutes(all: RouteRecordRaw[], parity: boolean): RouteRecordRaw[] {
  return all
    .filter((route) => parity || !route.meta?.parity)
    .map((route) =>
      route.children ? { ...route, children: visibleRoutes(route.children, parity) } : route,
    )
}

/** Where to send a visitor who may not open `to`; undefined when the page opens. */
export function checkAccess(
  to: RouteLocationNormalized,
  user: AuthMeDto | null,
): RouteLocationRaw | undefined {
  // A temporary password must be changed before anything else.
  if (user?.mustChangePassword && !['/mot-de-passe', '/connexion'].includes(to.path))
    return '/mot-de-passe'
  const permission = to.meta.permission
  if (!permission) return undefined
  // After the login, the login page sends back to the page asked for.
  if (!user) return { path: '/connexion', query: { redirect: to.fullPath } }
  if (!can(user, permission, Number(to.params.id))) return '/interdit'
  return undefined
}

export function createRouter() {
  const router = _createRouter({
    history: createWebHistory(),
    routes: visibleRoutes(routes, parityEnabled),
  })

  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    if (!auth.isLoaded) await auth.fetchMe()
    return checkAccess(to, auth.user)
  })

  return router
}
