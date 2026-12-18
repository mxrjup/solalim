export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;

/** `__Host-` forces Secure, Path=/ and no Domain: a sub-domain cannot plant a cookie. */
export const cookieName = (secure: boolean) =>
  secure ? '__Host-solalim_sid' : 'solalim_sid';

export function readCookie(header: string | undefined, name: string) {
  for (const part of header?.split(';') ?? []) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name)
      return part.slice(i + 1).trim();
  }
  return undefined;
}

export function sessionCookie(name: string, token: string, secure: boolean) {
  return `${name}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_S}${secure ? '; Secure' : ''}`;
}

export function clearCookie(name: string, secure: boolean) {
  return `${name}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}
