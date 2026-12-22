import api from '@/config/axios'
import type { MyPurchaseDto, PurchaseGridDto, PurchaseItem } from '../purchase'

export const purchaseApi = {
  async mine(deliveryId: number): Promise<MyPurchaseDto[]> {
    const { data } = await api.get<MyPurchaseDto[]>(`/delivery/${deliveryId}/purchase/me`)
    return data
  },

  /** A product left out keeps its purchase; « 0 » removes it. Answers with all the purchases of the caller. */
  async saveMine(deliveryId: number, items: PurchaseItem[]): Promise<MyPurchaseDto[]> {
    const { data } = await api.put<MyPurchaseDto[]>(`/delivery/${deliveryId}/purchase/me`, {
      items,
    })
    return data
  },

  /** The purchases of the members; a regulator gets their own subgroups only (G9). */
  async grid(deliveryId: number): Promise<PurchaseGridDto> {
    const { data } = await api.get<PurchaseGridDto>(`/delivery/${deliveryId}/purchase`)
    return data
  },

  /** Like `saveMine`, for a member. */
  async saveFor(
    deliveryId: number,
    userId: number,
    items: PurchaseItem[],
  ): Promise<MyPurchaseDto[]> {
    const { data } = await api.put<MyPurchaseDto[]>(`/delivery/${deliveryId}/purchase/${userId}`, {
      items,
    })
    return data
  },
}
