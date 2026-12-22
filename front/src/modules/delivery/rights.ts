import { can } from '@/modules/auth/permissions'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
import type { DeliveryDto } from './types'

export const managesNetwork = (user: AuthMeDto | null, network: NetworkResponseDto) =>
  can(user, 'editNetwork', network.id, network.commune?.region.code ?? null)

/** Who changes a delivery and its products: a manager of the network, or its producer (ADR 0008, section 8). */
export const mayChangeDelivery = (
  user: AuthMeDto | null,
  delivery: DeliveryDto,
  network: NetworkResponseDto,
) =>
  managesNetwork(user, network) ||
  (!!user &&
    delivery.producer?.id === user.id &&
    user.memberships.some((m) => m.networkId === network.id && m.roles.includes('PRODUCER')))
