import { createRouter as _createRouter, createWebHistory } from 'vue-router'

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

export function createRouter() {
  return _createRouter({
    history: createWebHistory(),
    routes,
  })
}
