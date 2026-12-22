/** Same shape as CommuneDto in back/src/network/dto/NetworkResponseDto.ts. */
export interface CommuneDto {
  code: string
  name: string
  department: string
  region: { code: string; name: string }
}

/** Same shape as back/src/network/dto/NetworkResponseDto.ts, as received in JSON (dates are strings). */
export interface NetworkResponseDto {
  id: number
  name: string
  description: string | null
  shortDescription: string | null
  /** Old free-text place, for networks created before the commune (T22). */
  location: string | null
  communeId: number | null
  commune: CommuneDto | null
  latitude: number | null
  longitude: number | null
  visible: boolean
  active: boolean
  /** Automatic validation of the candidacies (P04, inventory G3). */
  autoValidate: boolean
  createdAt: string
  updatedAt: string
  imageUrl: string
}

/** Same shape as NetworkPageDto in back/src/network/dto/NetworkResponseDto.ts. */
export interface NetworkPageDto {
  items: NetworkResponseDto[]
  total: number
  pageSize: number
}
