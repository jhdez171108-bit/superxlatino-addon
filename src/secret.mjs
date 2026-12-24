import crypto from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
export const SX_KEY = crypto
  .createHash('sha256')
  .update('superxlatino|73578a7bd27c669b5836a228cb92eeb7a1a2086b7a6766cee77a6f9f5b1c8516|sx-v1')
  .digest();

export function encryptJson(obj) {
  const plain = Buffer.from(JSON.stringify(obj), 'utf8');
  const gz = gzipSync(plain);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SX_KEY, iv);
  const enc = Buffer.concat([cipher.update(gz), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from('SX1'), iv, tag, enc]);
}

export function decryptJson(buf) {
  if (buf.length < 31 || buf.subarray(0, 3).toString() !== 'SX1') throw new Error('formato SX1 invalido');
  const iv = buf.subarray(3, 15);
  const tag = buf.subarray(15, 31);
  const enc = buf.subarray(31);
  const decipher = crypto.createDecipheriv('aes-256-gcm', SX_KEY, iv);
  decipher.setAuthTag(tag);
  const gz = Buffer.concat([decipher.update(enc), decipher.final()]);
  return JSON.parse(gunzipSync(gz).toString('utf8'));
}
