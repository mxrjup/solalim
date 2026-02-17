import api from '../../../config/axios'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'
import type { NetworkRequestDto } from '../types/NetworkRequestDto'

const API_URL = '/api/network'
export const networkApi = {
  async getAll(page: number = 1): Promise<NetworkResponseDto[]> {
    const { data, headers } = await api.get(`${API_URL}/page/${page}`)
    console.log('Received data:', data)
    console.log('Response headers:', headers)
    return Array.isArray(data) ? (data as NetworkResponseDto[]) : []
  },

  async getOne(id: number): Promise<NetworkResponseDto> {
    const { data } = await api.get(`${API_URL}/${id}`)
    return data as NetworkResponseDto
  },

  async create(payload: NetworkRequestDto): Promise<NetworkResponseDto> {
    const { data } = await api.post(API_URL, payload, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data as NetworkResponseDto
  },

  async update(id: number, payload: NetworkRequestDto): Promise<NetworkResponseDto> {
    console.log('Updating network with ID:', id)
    const { data } = await api.put(`${API_URL}/${id}`, payload, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data as NetworkResponseDto
  },

  async delete(id: number): Promise<void> {
    await api.delete(`${API_URL}/${id}`)
  },
}
