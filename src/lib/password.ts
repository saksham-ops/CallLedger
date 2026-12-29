import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

export function hashPassword(p: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(p, salt, 32).toString('hex');
}

export function checkPassword(p: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(p, salt, 32), Buffer.from(hash, 'hex'));
}
