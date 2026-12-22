import api from '@/config/axios'
import type { DeliveryState } from '../types'

/** Same shape as back/src/delivery/dto/crosstab.dto.ts. One page of deliveries, the most recent first. */
export interface CrosstabDto {
  deliveries: { id: number; name: string; state: DeliveryState }[]
  total: number
  pageSize: number
  buyers: {
    userId: number
    firstName: string
    lastName: string
    /** In the order of `deliveries`; null: no purchase. */
    amounts: (number | null)[]
    totalCents: number
  }[]
  totals: { amounts: number[]; totalCents: number }
}

export interface CrosstabQuery {
  states: DeliveryState[]
  page: number
  /** Only the deliveries whose producer is the caller. */
  mine: boolean
}

const paramsOf = ({ states, page, mine }: CrosstabQuery) => ({
  state: states.join(','),
  page,
  scope: mine ? 'mine' : undefined,
})

/** Who bought in which deliveries of a network (G12). */
export const crosstabApi = {
  async get(networkId: number, query: CrosstabQuery): Promise<CrosstabDto> {
    const { data } = await api.get<CrosstabDto>(`/network/${networkId}/crosstab`, {
      params: paramsOf(query),
    })
    return data
  },

  pdfUrl: (networkId: number, query: CrosstabQuery) =>
    api.getUri({ url: `/network/${networkId}/crosstab/pdf`, params: paramsOf(query) }),
}
