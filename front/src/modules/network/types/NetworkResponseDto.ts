/** Same shape as back/src/network/dto/NetworkResponseDto.ts, as received in JSON (dates are strings). */
export interface NetworkResponseDto {
  id: number
  name: string
  description: string | null
  location: string | null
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
