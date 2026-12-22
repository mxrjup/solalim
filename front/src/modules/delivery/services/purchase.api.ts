import api from '@/config/axios'
import type { MyPurchaseDto } from '../purchase'

export const purchaseApi = {
  async mine(deliveryId: number): Promise<MyPurchaseDto[]> {
    const { data } = await api.get<MyPurchaseDto[]>(`/delivery/${deliveryId}/purchase/me`)
    return data
  },

  /** A product left out keeps its purchase; « 0 » removes it. Answers with all the purchases of the caller. */
  async saveMine(
    deliveryId: number,
    items: { productId: number; quantity: string }[],
  ): Promise<MyPurchaseDto[]> {
    const { data } = await api.put<MyPurchaseDto[]>(`/delivery/${deliveryId}/purchase/me`, {
      items,
    })
    return data
  },
}
