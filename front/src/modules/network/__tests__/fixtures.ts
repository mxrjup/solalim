import type { NetworkResponseDto } from '../types/NetworkResponseDto'

export function network(id: number): NetworkResponseDto {
  return {
    id,
    name: `Réseau ${id}`,
    description: `Description ${id}`,
    location: `Lieu ${id}`,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    imageUrl: `/image/network/${id}.png`,
  }
}

export function axiosError(status: number, message?: string | string[]) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data: message === undefined ? {} : { message } },
  })
}
