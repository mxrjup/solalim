import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateUserDto } from './update-user.dto';

describe('UpdateUserDto', () => {
  it('accepts an empty body: every field is facultative', async () => {
    const errors = await validate(plainToInstance(UpdateUserDto, {}));
    expect(errors).toEqual([]);
  });

  it('accepts a partial valid body and still refuses a wrong value', async () => {
    const check = (body: object) =>
      validate(plainToInstance(UpdateUserDto, body));
    expect(await check({ firstName: 'Ana' })).toEqual([]);
    expect(await check({ email: 'pas-un-email' })).not.toEqual([]);
    // Valid for @IsEmail, refused by the database (no spaces): 400, not 500.
    expect(await check({ email: '"a b"@example.fr' })).not.toEqual([]);
  });
});
