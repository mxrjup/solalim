import type { NetworkResponseDto } from './types/NetworkResponseDto'

/** Where the network is: its commune, or the old free text for a network created before T22. */
export function placeOf(network: NetworkResponseDto): string | null {
  const c = network.commune
  return c ? `${c.name}, département ${c.department}, ${c.region.name}` : network.location
}

/** "Masqué" and "Inactif": only admins and referents see such networks. */
export function statesOf(network: NetworkResponseDto): string[] {
  return [...(network.visible ? [] : ['Masqué']), ...(network.active ? [] : ['Inactif'])]
}
