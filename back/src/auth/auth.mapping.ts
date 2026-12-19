import type { MembershipDto, MembershipRole, RegionDto } from './auth.types';

export const toRegionDto = (r: {
  id: number;
  code: string;
  name: string;
  open: boolean;
  openedAt: Date | null;
}): RegionDto => ({
  id: r.id,
  code: r.code,
  name: r.name,
  open: r.open,
  openedAt: r.openedAt?.toISOString() ?? null,
});

export const toMembershipDto = (m: {
  networkId: number;
  network: { name: string };
  isBuyer: boolean;
  isCandidate: boolean;
  isProducer: boolean;
  isReferent: boolean;
  isRegulator: boolean;
  subgroupId: number | null;
  validFrom: Date;
}): MembershipDto => ({
  networkId: m.networkId,
  networkName: m.network.name,
  roles: (
    [
      [m.isBuyer, 'BUYER'],
      [m.isCandidate, 'CANDIDATE'],
      [m.isProducer, 'PRODUCER'],
      [m.isReferent, 'REFERENT'],
      [m.isRegulator, 'REGULATOR'],
    ] as [boolean, MembershipRole][]
  )
    .filter(([on]) => on)
    .map(([, role]) => role),
  subgroupId: m.subgroupId,
  validFrom: m.validFrom.toISOString(),
});
