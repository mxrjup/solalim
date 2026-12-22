import {
  dummyHash,
  hashPassword,
  normalizeEmail,
  ServerBusyError,
  verifyPassword,
} from './password';
import { clearCookie, cookieName, readCookie, sessionCookie } from './cookie';

describe('password', () => {
  it('hashes with the settings inside, and verifies', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(stored).toMatch(/^scrypt\$65536\$8\$2\$[\w+/=]+\$[\w+/=]+$/);
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
    expect(await verifyPassword('correct horse batterz', stored)).toBe(false);
    expect(await hashPassword('correct horse battery')).not.toBe(stored);
  });

  it('fails like a wrong password on a malformed stored value', async () => {
    for (const stored of [
      '',
      'x',
      'scrypt$1$2$3$4',
      'scrypt$65536$8$2$$',
      'bcrypt$65536$8$2$AA==$AA==',
      'scrypt$a$8$2$AA==$AA==',
      'scrypt$99999999999$8$2$AA==$AA==',
    ]) {
      expect(await verifyPassword('anything', stored)).toBe(false);
    }
    expect(
      await verifyPassword(
        'x',
        (await hashPassword('y')).replace(/\$[^$]*$/, '$AA=='),
      ),
    ).toBe(false);
  });

  it('refuses settings that need more than 128 MiB, without computing', async () => {
    const stored = 'scrypt$1048576$32$1$AAAA$AAAA';
    const before = Date.now();
    expect(await verifyPassword('x', stored)).toBe(false);
    expect(Date.now() - before).toBeLessThan(500);
  });

  it('computes at most 2 hashes at once and then says the server is busy', async () => {
    const results = await Promise.allSettled([
      hashPassword('a'),
      hashPassword('b'),
      hashPassword('c'),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'fulfilled',
      'fulfilled',
      'rejected',
    ]);
    expect((results[2] as PromiseRejectedResult).reason).toBeInstanceOf(
      ServerBusyError,
    );
    // The place is free again afterwards.
    await expect(hashPassword('d')).resolves.toMatch(/^scrypt\$/);
  });

  it('does not keep a failed dummy hash, and has one to compare with', async () => {
    const busy = [hashPassword('a'), hashPassword('b')];
    await expect(dummyHash()).rejects.toBeInstanceOf(ServerBusyError);
    await Promise.all(busy);
    expect(await dummyHash()).toMatch(/^scrypt\$/);
  });

  it('gives the place back when the settings are refused', async () => {
    const [, , , , salt, hash] = (await hashPassword('x')).split('$');
    for (let i = 0; i < 3; i++) {
      // 3 is not a power of two: refused before scrypt runs.
      expect(await verifyPassword('x', `scrypt$3$8$2$${salt}$${hash}`)).toBe(
        false,
      );
    }
    await expect(hashPassword('y')).resolves.toMatch(/^scrypt\$/);
  });

  it('normalizes an address: trim, NFKC, lower case', () => {
    expect(normalizeEmail('  ＡDA@Example.FR \n')).toBe('ada@example.fr');
  });
});

describe('cookie', () => {
  it('reads one cookie among others', () => {
    expect(readCookie('a=1; solalim_sid=abc; b=2', 'solalim_sid')).toBe('abc');
    expect(readCookie('xsolalim_sid=abc', 'solalim_sid')).toBeUndefined();
    expect(readCookie(undefined, 'solalim_sid')).toBeUndefined();
  });

  it('uses the __Host- prefix and Secure together', () => {
    expect(cookieName(true)).toBe('__Host-solalim_sid');
    expect(cookieName(false)).toBe('solalim_sid');
    expect(sessionCookie('__Host-solalim_sid', 't', true)).toContain(
      '; Secure',
    );
    expect(sessionCookie('solalim_sid', 't', false)).not.toContain('Secure');
    expect(clearCookie('solalim_sid', false)).toContain('Max-Age=0');
  });
});
