import { can } from '@/modules/auth/permissions'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import type { ProducerDto } from './types'

/**
 * Who changes a profile: the producer, or who manages one of their networks (ADR 0008, section 11).
 * The region of a network is not known here: a regional admin out of it gets the 404 of the back.
 */
export const mayEditProducer = (user: AuthMeDto | null, producer: ProducerDto) =>
  !!user &&
  (user.id === producer.id || producer.networks.some((n) => can(user, 'editNetwork', n.id)))
