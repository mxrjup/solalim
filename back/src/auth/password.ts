import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { HttpException } from '@nestjs/common';

// OWASP minimum for scrypt: 64 MiB per hash (ADR 0005, section 3).
const N = 65536;
const R = 8;
const P = 2;
const KEY_LENGTH = 64;
const MAX_PARALLEL = 2;

/** More than MAX_PARALLEL hashes at once would use up libuv's thread pool: 503 and come back later (ADR 0005, section 3). */
export class ServerBusyError extends HttpException {
  constructor() {
    super(
      {
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Server busy',
        code: 'SERVER_BUSY',
      },
      503,
    );
  }
}

let running = 0;

function derive(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
) {
  if (running >= MAX_PARALLEL) throw new ServerBusyError();
  running++;
  return new Promise<Buffer>((resolve, reject) => {
    const done = (error: Error | null, key?: Buffer) => {
      running--;
      if (error) reject(error);
      else resolve(key!);
    };
    try {
      scrypt(
        password,
        salt,
        KEY_LENGTH,
        { N: n, r, p, maxmem: 256 * n * r },
        done,
      );
    } catch (e) {
      // Bad settings throw at once, without calling back: give the place back.
      done(e as Error);
    }
  });
}

/** Form `scrypt$N$r$p$salt$hash` (base64): the settings travel with the value. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** A value that is not well formed fails like a wrong password, never with a 500. */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [name, n, r, p, salt, hash] = stored.split('$');
  const [nn, rr, pp] = [n, r, p].map(Number);
  if (
    name !== 'scrypt' ||
    !salt ||
    !hash ||
    ![nn, rr, pp].every(Number.isInteger)
  )
    return false;
  if (
    !Number.isInteger(Math.log2(nn)) ||
    nn < 2 ||
    nn > 2 ** 20 ||
    nn * rr > 2 ** 20 || // 128 * N * r bytes: at most 128 MiB (ADR 0005, section 3)
    rr < 1 ||
    rr > 32 ||
    pp < 1 ||
    pp > 16
  )
    return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await derive(password, Buffer.from(salt, 'base64'), nn, rr, pp);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummy: Promise<string> | undefined;

/** Hash to compare with when the account is unknown or disabled: same time, same answer. */
export function dummyHash(): Promise<string> {
  // A failed attempt (busy server) is not kept: a kept failure would answer 503 for unknown addresses only.
  return (dummy ??= hashPassword(randomBytes(16).toString('hex')).catch(
    (e: unknown) => {
      dummy = undefined;
      throw e;
    },
  ));
}

/** trim, NFKC, lower case, in this order (the database refuses anything else, ADR 0005). */
export const normalizeEmail = (email: string) =>
  email.trim().normalize('NFKC').toLowerCase();
