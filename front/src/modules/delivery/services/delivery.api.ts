import api from '@/config/axios'
import type {
  DeliveryDetailDto,
  DeliveryDto,
  DeliveryPageDto,
  DeliveryRequestDto,
  DeliveryState,
} from '../types'

export const deliveryApi = {
  /** The most recent first, 10 per page. */
  async list(networkId: number, states: DeliveryState[], page = 1): Promise<DeliveryPageDto> {
    const { data } = await api.get<DeliveryPageDto>(`/network/${networkId}/delivery`, {
      params: { state: states.join(','), page },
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
}
