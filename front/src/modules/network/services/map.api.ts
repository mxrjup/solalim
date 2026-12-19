import api from '@/config/axios'
import type { NetworkMapPointDto } from '../types/NetworkMapPointDto'

export const mapApi = {
  /** Visible and active networks that have a place (GET /network/map). */
  async points(): Promise<NetworkMapPointDto[]> {
    const { data } = await api.get<NetworkMapPointDto[]>('/network/map')
    return data
  },
}
