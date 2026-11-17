// scrypt from Node's crypto: no native dependency, memory-hard.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const P = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

exports.hash = async (password) => {
  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
    throw new Error('Password must be 8-1024 characters');
  }
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, P);
  return ['scrypt', P.N, P.r, P.p, salt.toString('base64'), key.toString('base64')].join('$');
};

exports.verify = async (password, stored) => {
  try {
    const [alg, N, r, p, saltB64, keyB64] = String(stored).split('$');
    if (alg !== 'scrypt' || typeof password !== 'string' || password.length > 1024) return false;
    const expected = Buffer.from(keyB64, 'base64');
    const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
      N: +N, r: +r, p: +p, maxmem: P.maxmem,
    });
    return crypto.timingSafeEqual(actual, expected);
  } catch (_) {
    return false;
  }
};
