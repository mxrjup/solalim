import {
  TEMPORARY_PASSWORD_DAYS,
  temporaryPassword,
  temporaryPasswordExpiry,
} from './temporary-password';

describe('temporaryPassword', () => {
  it('has 16 characters without ambiguous letters, and differs each time', () => {
    const a = temporaryPassword();
    expect(a).toMatch(/^[a-zA-Z2-9]{16}$/);
    expect(a).not.toMatch(/[0OlI1]/);
    expect(temporaryPassword()).not.toBe(a);
  });

  it('expires after 7 days', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(temporaryPasswordExpiry(now).toISOString()).toBe(
      '2026-01-08T00:00:00.000Z',
    );
    expect(TEMPORARY_PASSWORD_DAYS).toBe(7);
  });
});
