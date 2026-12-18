import { createRouter as _createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { parityEnabled } from '../config/features'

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
    path: '/aide',
    component: () => import('../views/PageHelp.vue'),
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

export function createRouter() {
  return _createRouter({
    history: createWebHistory(),
    routes: visibleRoutes(routes, parityEnabled),
  })
}
