import api from '@/config/axios'
import type { ProducerDto, ProducerMapPointDto, ProducerProfileRequestDto } from '../types'

export const producerApi = {
  async map(): Promise<ProducerMapPointDto[]> {
    const { data } = await api.get<ProducerMapPointDto[]>('/producer/map')
    return data
  },

  async get(id: number): Promise<ProducerDto> {
    const { data } = await api.get<ProducerDto>(`/producer/${id}`)
    return data
  },

  async update(id: number, body: ProducerProfileRequestDto): Promise<ProducerDto> {
    const { data } = await api.put<ProducerDto>(`/producer/${id}/profile`, body)
    return data
  },

  async setImage(id: number, image: Blob): Promise<ProducerDto> {
    const form = new FormData()
    form.append('image', image, 'producteur.jpg')
    const { data } = await api.post<ProducerDto>(`/producer/${id}/image`, form)
    return data
  },
}
