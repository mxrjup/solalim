/** Same shape as NetworkMapPointDto in back/src/network/dto/NetworkResponseDto.ts. */
export interface NetworkMapPointDto {
  id: number
  name: string
  commune: { code: string; name: string; region: { code: string; name: string } } | null
  latitude: number
  longitude: number
}
