import api from '@/config/axios'
import type { MessageContent, MessageDto } from '../types'

/** The most the API gives in one answer (`MESSAGE_LIMIT` of the back). */
export const MESSAGE_LIMIT = 100

export const messageApi = {
  /** The most recent first, 100 at most: one network and everybody, or all my networks and everybody. */
  async list(networkId?: number): Promise<MessageDto[]> {
    const { data } = await api.get<MessageDto[]>('/message', { params: { networkId } })
    return data
  },

  /** `networkId` null: to everybody (national admin only). */
  async create(networkId: number | null, content: MessageContent): Promise<MessageDto> {
    const { data } = await api.post<MessageDto>('/message', { networkId, ...content })
    return data
  },

  async update(id: number, content: MessageContent): Promise<MessageDto> {
    const { data } = await api.put<MessageDto>(`/message/${id}`, content)
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/message/${id}`)
  },
}
