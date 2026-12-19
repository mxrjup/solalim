import { IsBoolean } from 'class-validator';

/** Body of PUT /network/:id/candidacy/:userId (inventory G2). */
export class AnswerDto {
  @IsBoolean()
  accept: boolean;
}

/** Body of PUT /network/:id/validation (inventory G3). */
export class ValidationDto {
  @IsBoolean()
  autoValidate: boolean;
}

/** Answer of POST /network/:id/candidacy (inventory C2). */
export interface CandidacyStatusDto {
  /** `MEMBER` when the network validates by itself and the account was accepted elsewhere. */
  status: 'CANDIDATE' | 'MEMBER';
}

/** One line of GET /candidacy: a pending candidacy in a network the caller manages. */
export interface PendingCandidacyDto {
  networkId: number;
  networkName: string;
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  since: string;
}
