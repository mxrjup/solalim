import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { journalApi } from '../services/journal.api'
import PageJournal from '../views/PageJournal.vue'
import type { JournalEntryDto } from '../types'

vi.mock('../services/journal.api', () => ({ journalApi: { latest: vi.fn() } }))

const author = { id: 7, firstName: 'Ana', lastName: 'Martin' }
const entry = (id: number, createdAt: string, extra: Partial<JournalEntryDto> = {}) => ({
  id,
  createdAt,
  action: 'NETWORK_UPDATED',
  author,
  targetType: 'Network',
  targetId: 3,
  details: null,
  ...extra,
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
  })
  const wrapper = mount(PageJournal, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('PageJournal', () => {
  it('groups the actions by day and links the targets and the authors', async () => {
    vi.mocked(journalApi.latest).mockResolvedValue([
      entry(4, '2026-12-19T14:30:00Z'),
      // 23:30 UTC on the 18th is already the 19th in Paris.
      entry(3, '2026-12-18T23:30:00Z', { action: 'NETWORK_DELETED', targetId: 8 }),
      entry(2, '2026-12-18T09:00:00Z', { action: 'USER_CREATED', targetType: 'User', targetId: 9 }),
      entry(1, '2026-12-18T07:00:00Z', {
        action: 'LOGIN_FAILED',
        author: null,
        targetType: 'User',
        targetId: 9,
      }),
      entry(0, '2026-12-17T07:00:00Z', { action: 'NEW_ACTION', targetType: null, targetId: null }),
    ])
    const wrapper = await mountPage()

    expect(wrapper.find('[role=status]').text()).toBe('5 actions')
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'samedi 19 décembre 2026',
      'vendredi 18 décembre 2026',
      'jeudi 17 décembre 2026',
    ])
    const items = wrapper.findAll('li').map((li) => li.text().replace(/\s+/g, ' '))
    expect(items).toEqual([
      '15:30, Réseau modifié : réseau n° 3. Auteur : Ana Martin.',
      '00:30, Réseau supprimé : réseau n° 8. Auteur : Ana Martin.',
      '10:00, Compte créé : compte n° 9. Auteur : Ana Martin.',
      '08:00, Connexion refusée : compte n° 9. Auteur : compte supprimé ou inconnu.',
      '08:00, NEW_ACTION. Auteur : Ana Martin.',
    ])
    const links = wrapper.findAll('li a').map((a) => [a.text(), a.attributes('href')])
    expect(links).toEqual([
      ['réseau n° 3', '/network/3'],
      ['Ana Martin', '/comptes/7'],
      // A deleted network has no page: its id is text only.
      ['Ana Martin', '/comptes/7'],
      ['compte n° 9', '/comptes/9'],
      ['Ana Martin', '/comptes/7'],
      ['compte n° 9', '/comptes/9'],
      ['Ana Martin', '/comptes/7'],
    ])
  })

  it('says what was downloaded or written, with a link to the order or to the producer', async () => {
    vi.mocked(journalApi.latest).mockResolvedValue([
      entry(3, '2026-12-19T14:30:00Z', {
        action: 'EXPORT_DOWNLOADED',
        targetType: 'Delivery',
        targetId: 5,
        details: { file: 'summary.xlsx' },
      }),
      entry(2, '2026-12-19T14:20:00Z', {
        action: 'EXPORT_DOWNLOADED',
        targetType: 'Network',
        targetId: 2,
        details: { file: 'crosstab.pdf' },
      }),
      entry(1, '2026-12-19T14:10:00Z', {
        action: 'PRODUCER_PROFILE_UPDATED',
        targetType: 'User',
        targetId: 9,
        details: { changed: ['description', 'position'] },
      }),
    ])
    const wrapper = await mountPage()
    const items = wrapper.findAll('li').map((li) => li.text().replace(/\s+/g, ' '))
    expect(items).toEqual([
      '15:30, Fichier téléchargé : commande n° 5 (récapitulatif Excel). Auteur : Ana Martin.',
      '15:20, Fichier téléchargé : réseau n° 2 (tableau croisé PDF). Auteur : Ana Martin.',
      "15:10, Fiche d'un producteur modifiée : producteur n° 9 (texte, position). Auteur : Ana Martin.",
    ])
    const links = wrapper.findAll('li a').map((a) => a.attributes('href'))
    expect(links).toEqual([
      '/commandes/5',
      '/comptes/7',
      '/network/2',
      '/comptes/7',
      '/producteurs/9',
      '/comptes/7',
    ])
  })

  it('says when the log is empty', async () => {
    vi.mocked(journalApi.latest).mockResolvedValue([])
    const wrapper = await mountPage()
    expect(wrapper.find('[role=status]').text()).toBe('Aucune action')
    expect(wrapper.findAll('h2')).toHaveLength(0)
  })

  it('shows an error when the log does not load', async () => {
    vi.mocked(journalApi.latest).mockRejectedValue(new Error('403'))
    const wrapper = await mountPage()
    expect(wrapper.find('[role=alert]').text()).toBe('Erreur lors du chargement du journal.')
    expect(wrapper.find('[role=status]').text()).toBe('')
    expect(wrapper.findAll('li')).toHaveLength(0)
  })
})
