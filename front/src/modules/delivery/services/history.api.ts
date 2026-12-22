import api from '@/config/axios'
import type { MyRankDto, PurchaseHistoryDto, RankingPageDto } from '../history'

/** Purchase history and ranking of the buyers (P21, ADR 0008, section 7). */
export const historyApi = {
  async mine(): Promise<PurchaseHistoryDto> {
    const { data } = await api.get<PurchaseHistoryDto>('/purchase/history')
    return data
  },

  async myRank(): Promise<MyRankDto> {
    const { data } = await api.get<MyRankDto>('/ranking/me')
    return data
  },

  /** National admin only (A8). */
  async ranking(page: number): Promise<RankingPageDto> {
    const { data } = await api.get<RankingPageDto>('/ranking', { params: { page } })
    return data
  },
}
