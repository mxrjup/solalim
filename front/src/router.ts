import { createRouter as _createRouter, createMemoryHistory, createWebHistory } from 'vue-router'

// Définissez vos routes ici
const routes = [
  { 
    path: '/', 
    component: () => import('./views/Home.vue') 
  },
  { 
    path: '/about', 
    component: () => import('./views/About.vue') 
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