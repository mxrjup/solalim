import api from '@/config/axios'
import type { DeliveryPageDto, DeliveryState } from '../types'

export const deliveryApi = {
  /** The most recent first, 10 per page. */
  async list(networkId: number, states: DeliveryState[], page = 1): Promise<DeliveryPageDto> {
    const { data } = await api.get<DeliveryPageDto>(`/network/${networkId}/delivery`, {
      params: { state: states.join(','), page },
    })
    return data
  },
}
