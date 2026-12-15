import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { createRouter } from './router/router'

import './assets/variable.css'
import './assets/main.css'

createApp(App).use(createPinia()).use(createRouter()).mount('#app')
