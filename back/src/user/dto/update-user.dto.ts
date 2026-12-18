import { IsOptional } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

const Base = CreateUserDto as new () => Partial<CreateUserDto>;

/** Body of PUT /user/:id: the fields of the creation, all facultative (the rules stay those of CreateUserDto). */
export class UpdateUserDto extends Base {
  @IsOptional()
  email?: string;

  @IsOptional()
  firstName?: string;

  @IsOptional()
  lastName?: string;
}
