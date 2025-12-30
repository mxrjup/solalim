import { createRouter as _createRouter, createMemoryHistory, createWebHistory } from 'vue-router'

const routes = [
  { 
    path: '/', 
    component: () => import('../views/Home.vue') 
  },
  { 
    path: '/about', 
    component: () => import('../views/About.vue') 
  },
  {
    path: '/login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/register',
    component: () => import('../views/Register.vue')
  },
  {
    path: '/contact',
    component: () => import('../views/Contact.vue')
  },
  {
    path: '/privacy',
    component: () => import('../views/Privacy.vue')
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

export function createRouter() {
  return _createRouter({
    // On utilise createMemoryHistory sur le serveur et createWebHistory sur le client
    history: import.meta.env.SSR ? createMemoryHistory() : createWebHistory(),
    routes
  })
}