import type { DeliveryState } from './types'

/** Same shapes as back/src/delivery/dto/history.dto.ts. */
export interface PurchaseHistoryDto {
  networks: {
    id: number
    name: string
    deliveries: {
      id: number
      name: string
      state: DeliveryState
      distributionDate: string | null
      items: {
        productId: number
        name: string
        unit: string
        priceCents: number
        quantity: string
        totalCents: number
      }[]
      totalCents: number
    }[]
    totalCents: number
  }[]
  totalCents: number
}

/** `rank` is null while no purchase is counted (frozen and finished deliveries only). */
export interface MyRankDto {
  rank: number | null
  totalCents: number
}

export interface RankingPageDto {
  items: {
    rank: number
    userId: number
    firstName: string
    lastName: string
    totalCents: number
  }[]
  total: number
  pageSize: number
}
