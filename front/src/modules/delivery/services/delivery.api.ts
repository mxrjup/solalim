import api from '@/config/axios'
import type {
  DeliveryDetailDto,
  DeliveryDto,
  DeliveryPageDto,
  DeliveryRequestDto,
  DeliveryState,
} from '../types'

export const deliveryApi = {
  /** The most recent first, 10 per page. `mine`: only the deliveries whose producer is the caller (P1). */
  async list(
    networkId: number,
    states: DeliveryState[],
    page = 1,
    mine = false,
  ): Promise<DeliveryPageDto> {
    const { data } = await api.get<DeliveryPageDto>(`/network/${networkId}/delivery`, {
      params: { state: states.join(','), page, scope: mine ? 'mine' : undefined },
    })
    return data
  },

  async get(id: number): Promise<DeliveryDetailDto> {
    const { data } = await api.get<DeliveryDetailDto>(`/delivery/${id}`)
    return data
  },

  /** An empty delivery: the back names it « Mois Année » and links it to the producer who creates it. */
  async create(networkId: number): Promise<DeliveryDto> {
    const { data } = await api.post<DeliveryDto>(`/network/${networkId}/delivery`, {})
    return data
  },

  /** A new delivery with the name, description and products of `from` (G5, P2). */
  async copy(networkId: number, from: number): Promise<DeliveryDto> {
    const { data } = await api.post<DeliveryDto>(`/network/${networkId}/delivery`, {
      copyFromId: from,
    })
    return data
  },

  async update(id: number, body: DeliveryRequestDto): Promise<DeliveryDto> {
    const { data } = await api.put<DeliveryDto>(`/delivery/${id}`, body)
    return data
  },

  async changeState(id: number, state: DeliveryState): Promise<DeliveryDto> {
    const { data } = await api.post<DeliveryDto>(`/delivery/${id}/state`, { state })
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/delivery/${id}`)
  },

  /** G10, P8: the finished deliveries without purchase; a producer deletes only their own. */
  async removeEmpty(networkId: number): Promise<{ deleted: number }> {
    const { data } = await api.post<{ deleted: number }>(
      `/network/${networkId}/delivery/delete-empty`,
    )
    return data
  },
}
