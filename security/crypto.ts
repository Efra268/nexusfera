import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number, opt: object) => Promise<Buffer>;
// OWASP password storage guidance: scrypt N=2^17, r=8, p=1.
const N = 2 ** 17, r = 8, p = 1, maxmem = 256 * 1024 * 1024;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw.normalize('NFKC'), salt, 32, { N, r, p, maxmem });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, n, rr, pp, salt, key] = stored.split('$');
  const want = Buffer.from(key, 'base64url');
  const got = await scrypt(pw.normalize('NFKC'), Buffer.from(salt, 'base64url'), want.length, { N: +n, r: +rr, p: +pp, maxmem });
  return timingSafeEqual(want, got);
}
export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** Constant-time string compare, for hashes/tokens of equal length. */
export const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
