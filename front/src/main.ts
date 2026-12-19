import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { createRouter } from './router/router'
import { watchSession } from './modules/auth/services/session'

import './assets/variable.css'
import './assets/main.css'

const router = createRouter()
createApp(App).use(createPinia()).use(router).mount('#app')
watchSession(router)
