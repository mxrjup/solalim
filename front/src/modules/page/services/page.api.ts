import api from '@/config/axios'
import type { PageDto, PageSummaryDto } from '../types'

export const pageApi = {
  /** Every page in title order, or those whose title or text contains `q`. */
  async list(q?: string): Promise<PageSummaryDto[]> {
    const { data } = await api.get<PageSummaryDto[]>('/page', { params: { q } })
    return data
  },

  async get(slug: string): Promise<PageDto> {
    const { data } = await api.get<PageDto>(`/page/${encodeURIComponent(slug)}`)
    return data
  },

  /** Creates the page or replaces its title and text. National admin only. */
  async save(slug: string, page: { title: string; body: string }): Promise<PageDto> {
    const { data } = await api.put<PageDto>(`/page/${encodeURIComponent(slug)}`, page)
    return data
  },

  async remove(slug: string): Promise<void> {
    await api.delete(`/page/${encodeURIComponent(slug)}`)
  },
}
