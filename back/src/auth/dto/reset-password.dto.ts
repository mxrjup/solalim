import { IsString, Length, MaxLength, MinLength } from 'class-validator';

/** Body of POST /auth/password/reset (inventory V6). The token is the one of the link: 43 characters. */
export class ResetPasswordDto {
  @IsString()
  @Length(43, 43)
  token: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword: string;
}
