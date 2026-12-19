import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateUserDto } from './update-user.dto';

describe('UpdateUserDto', () => {
  it('accepts an empty body: every field is facultative', async () => {
    const errors = await validate(plainToInstance(UpdateUserDto, {}));
    expect(errors).toEqual([]);
  });
});
