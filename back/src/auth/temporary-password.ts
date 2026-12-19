import { randomInt } from 'node:crypto';

/** No 0 O 1 l I: the admin reads the password out loud or types it from a screen (ADR 0005, section 3). */
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LENGTH = 16;
export const TEMPORARY_PASSWORD_DAYS = 7;

export const temporaryPassword = () =>
  Array.from(
    { length: LENGTH },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');

export const temporaryPasswordExpiry = (now = new Date()) =>
  new Date(now.getTime() + TEMPORARY_PASSWORD_DAYS * 24 * 3600 * 1000);
