import api from '@/config/axios'
import type { NetworkPageDto, NetworkResponseDto } from '../types/NetworkResponseDto'

const URL = '/network'

// shortcut: copy of PAGE_SIZE in back/src/network/network.service.ts; return a total from the API if pages get complex.
export const PAGE_SIZE = 10

/** The FormData holds name, description, location and the image in "file". */
export const networkApi = {
  async getPage(page: number): Promise<NetworkPageDto> {
    const { data } = await api.get<NetworkPageDto>(`${URL}/page/${page}`)
    return data
  },

  async getOne(id: number): Promise<NetworkResponseDto> {
    const { data } = await api.get<NetworkResponseDto>(`${URL}/${id}`)
    return data
  },

  async create(form: FormData): Promise<NetworkResponseDto> {
    const { data } = await api.post<NetworkResponseDto>(URL, form)
    return data
  },

  async update(id: number, form: FormData): Promise<NetworkResponseDto> {
    const { data } = await api.put<NetworkResponseDto>(`${URL}/${id}`, form)
    return data
  },

  async delete(id: number): Promise<void> {
    await api.delete(`${URL}/${id}`)
  },
}
