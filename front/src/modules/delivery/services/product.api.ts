import api from '@/config/axios'
import type { ProductDto, ProductRequestDto } from '../types'

export const productApi = {
  async create(deliveryId: number, body: ProductRequestDto): Promise<ProductDto> {
    const { data } = await api.post<ProductDto>(`/delivery/${deliveryId}/product`, body)
    return data
  },

  async update(id: number, body: ProductRequestDto): Promise<ProductDto> {
    const { data } = await api.put<ProductDto>(`/product/${id}`, body)
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/product/${id}`)
  },

  /** Every product of the delivery, in the wanted order. */
  async order(deliveryId: number, productIds: number[]): Promise<ProductDto[]> {
    const { data } = await api.post<ProductDto[]>(`/delivery/${deliveryId}/product/order`, {
      productIds,
    })
    return data
  },

  /** Copies products of other deliveries at the end of this one, in this order, without quota (G6). */
  async import(deliveryId: number, productIds: number[]): Promise<ProductDto[]> {
    const { data } = await api.post<ProductDto[]>(`/delivery/${deliveryId}/product/import`, {
      productIds,
    })
    return data
  },

  async setImage(id: number, image: Blob): Promise<ProductDto> {
    const form = new FormData()
    form.append('image', image, 'produit.jpg')
    const { data } = await api.post<ProductDto>(`/product/${id}/image`, form)
    return data
  },
}
