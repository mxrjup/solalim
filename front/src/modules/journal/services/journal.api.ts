import api from '@/config/axios'
import type { JournalEntryDto } from '../types'

export const journalApi = {
  /** The 1024 latest actions, the most recent first. National admin only. */
  async latest(): Promise<JournalEntryDto[]> {
    const { data } = await api.get<JournalEntryDto[]>('/journal')
    return data
  },
}
