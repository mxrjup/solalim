import { describe, it, expect } from 'vitest'

import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import App from '../App.vue'
import { createRouter } from '../router/router'

describe('App', () => {
  it('renders the layout (header, main, footer) with the router', async () => {
    const router = createRouter()
    await router.push('/privacy')
    await router.isReady()

    const wrapper = mount(App, {
      global: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        plugins: [router, createPinia() as any],
      },
    })
    await flushPromises()

    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('main').exists()).toBe(true)
    expect(wrapper.find('footer').exists()).toBe(true)
  })
})
