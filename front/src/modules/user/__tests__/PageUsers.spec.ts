import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { userApi } from '../services/user.api'
import PageUsers from '../views/PageUsers.vue'
import { user } from '@/modules/auth/__tests__/fixtures'

vi.mock('../services/user.api', () => ({ userApi: { getPage: vi.fn() } }))

const account = (id: number, extra = {}) => ({
  ...user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]),
  id,
  active: true,
  createdAt: '2026-12-18T00:00:00.000Z',
  lastLoginAt: null,
  temporaryPasswordExpiresAt: null,
  ...extra,
})

describe('PageUsers', () => {
  it('shows a page of the perimeter as a table and moves to the next page', async () => {
    vi.mocked(userApi.getPage)
      .mockResolvedValueOnce({
        items: [
          account(1),
          account(2, { active: false }),
          {
            ...account(3, { temporaryPasswordExpiresAt: '2026-12-25T00:00:00.000Z' }),
            globalRole: 'REGIONAL_ADMIN',
            regions: [{ id: 5, code: '76', name: 'Occitanie', open: true, openedAt: null }],
          },
        ],
        total: 13,
        pageSize: 10,
      })
      .mockResolvedValueOnce({ items: [account(11)], total: 13, pageSize: 10 })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
    })
    const wrapper = mount(PageUsers, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.find('[role=status]').text()).toBe('13 comptes, page 1')
    const rows = wrapper.findAll('tbody tr').map((r) => r.findAll('th, td').map((c) => c.text()))
    expect(rows).toEqual([
      ['Ana Martin', 'a@example.org', 'Référent', 'Réseau 3', 'Actif'],
      ['Ana Martin', 'a@example.org', 'Référent', 'Réseau 3', 'Désactivé'],
      ['Ana Martin', 'a@example.org', 'Admin régional', 'Occitanie', 'Mot de passe temporaire'],
    ])

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Suivant')!
      .trigger('click')
    await flushPromises()
    expect(userApi.getPage).toHaveBeenLastCalledWith(2)
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })

  it('says so when the list does not load', async () => {
    vi.mocked(userApi.getPage).mockRejectedValue(new Error('500'))
    const wrapper = mount(PageUsers, {
      global: {
        plugins: [
          createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] }),
        ],
      },
    })
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe('Erreur lors du chargement des comptes.')
  })
})
