import type { NetworkResponseDto } from '../types/NetworkResponseDto'

export function network(id: number): NetworkResponseDto {
  return {
    id,
    name: `Réseau ${id}`,
    description: `Description ${id}`,
    shortDescription: null,
    location: `Lieu ${id}`,
    communeId: null,
    commune: null,
    latitude: null,
    longitude: null,
    visible: true,
    active: true,
    autoValidate: false,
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

export const montpellier = {
  code: '34172',
  name: 'Montpellier',
  department: '34',
  region: { code: '76', name: 'Occitanie' },
}
