// Contract: docs/adr/0008-orders-products-and-purchases.md, section 11.
export interface ProducerDto {
  id: number
  firstName: string
  lastName: string
  /** HTML cleaned by the back. */
  description: string
  imageUrl: string | null
  latitude: number | null
  longitude: number | null
  /** The networks the caller may see where this account is a producer. */
  networks: { id: number; name: string }[]
}

/** A point of the public map: only the producers that have a position. */
export type ProducerMapPointDto = Omit<ProducerDto, 'description' | 'latitude' | 'longitude'> & {
  latitude: number
  longitude: number
}

export type PositionDto =
  | { plusCode: string }
  | { latitude: number; longitude: number }
  | { latitude: null; longitude: null }

export type ProducerProfileRequestDto = { description?: string } & Partial<
  Record<'latitude' | 'longitude', number | null>
> & { plusCode?: string }
