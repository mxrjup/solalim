import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Query of GET /user/page/:page. */
export class UserListQueryDto {
  /** Words to look for in the first name, last name and e-mail. Case and accents ignored. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
