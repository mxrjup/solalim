import { ValidateIf } from 'class-validator';
import { CreateUserDto, given } from './create-user.dto';

const Base = CreateUserDto as new () => Partial<CreateUserDto>;

/** Body of PUT /user/:id: the fields of the creation, all facultative (the rules stay those of CreateUserDto). */
export class UpdateUserDto extends Base {
  @ValidateIf(given)
  email?: string;

  @ValidateIf(given)
  firstName?: string;

  @ValidateIf(given)
  lastName?: string;
}
