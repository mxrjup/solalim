import { createRouter as _createRouter, createMemoryHistory, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    component: () => import('../views/PageHome.vue'),
  },
  {
    path: '/about',
    component: () => import('../views/PageAbout.vue'),
  },
  {
    path: '/login',
    component: () => import('../views/PageLogin.vue'),
  },
  {
    path: '/register',
    component: () => import('../views/PageRegister.vue'),
  },
  {
    path: '/contact',
    component: () => import('../views/PageContact.vue'),
  },
  {
    path: '/privacy',
    component: () => import('../views/PagePrivacy.vue'),
  },
  {
    path: '/map-network',
    component: () => import('../views/PageMapNetwork.vue'),
  },
  {
    path: '/found-network',
    component: () => import('../modules/network/views/PageNetwork.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

export function createRouter() {
  return _createRouter({
    // On utilise createMemoryHistory sur le serveur et createWebHistory sur le client
    history: import.meta.env.SSR ? createMemoryHistory() : createWebHistory(),
    routes,
  })
}
