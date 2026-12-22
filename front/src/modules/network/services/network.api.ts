import api from '@/config/axios'
import type { CommuneDto, NetworkPageDto, NetworkResponseDto } from '../types/NetworkResponseDto'

const URL = '/network'

/** The FormData holds the fields of NetworkRequestDto (back) and the image in "file". */
export const networkApi = {
  /** `region`: INSEE code of a region; left out, every region. `q`: words to find (T5); left out, no search. */
  async getPage(page: number, region?: string, q?: string): Promise<NetworkPageDto> {
    const { data } = await api.get<NetworkPageDto>(`${URL}/page/${page}`, { params: { region, q } })
    return data
  },

  /** The networks the account manages or produces for, hidden ones included (G1, P1). */
  async getManaged(page: number): Promise<NetworkPageDto> {
    const { data } = await api.get<NetworkPageDto>(`${URL}/page/${page}`, {
      params: { scope: 'manage' },
    })
    return data
  },

  /** Communes whose name or INSEE code starts with `q` (2 characters at least, 20 results at most). */
  async searchCommunes(q: string): Promise<CommuneDto[]> {
    const { data } = await api.get<CommuneDto[]>('/communes', { params: { q } })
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
