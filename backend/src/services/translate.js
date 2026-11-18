const crypto = require('crypto');
const env = require('../config/env');
const cache = require('./cache');
const AppError = require('../utils/AppError');

// Platform locale -> DeepL target. Malay ('ms') is NOT offered by DeepL as far as I know, so it is
// reported as unsupported rather than silently mistranslated. Verify against DeepL's current language list.
const TARGETS = { en: 'EN-US', zh: 'ZH', ja: 'JA', id: 'ID' };
const MAX_CHARS = 5000;
const TTL = 30 * 86400;

// Output is untrusted text: run it through utils/sanitize before storing or rendering as HTML.
const translate = async (text, target, { source } = {}) => {
  if (!env.DEEPL_API_KEY) throw new AppError(503, 'TRANSLATION_UNAVAILABLE', 'Translation is not configured');
  if (!TARGETS[target]) throw new AppError(422, 'LANG_UNSUPPORTED', `Translation to "${target}" is not supported`);
  if (typeof text !== 'string' || !text.trim()) throw AppError.badRequest('Nothing to translate');
  if (text.length > MAX_CHARS) throw AppError.badRequest(`Text too long (max ${MAX_CHARS} characters)`);

  const key = `tr:${crypto.createHash('sha1').update(`${target}\0${text}`).digest('hex')}`;
  const hit = await cache.getJSON(key).catch(() => null);
  if (hit) return { ...hit, cached: true };

  const host = env.DEEPL_API_KEY.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
  const res = await fetch(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: [text], target_lang: TARGETS[target], ...(source && { source_lang: source.toUpperCase() }) }),
  });
  if (!res.ok) throw new AppError(502, 'TRANSLATION_FAILED', `Translation provider error (${res.status})`);
  const out = (await res.json()).translations?.[0];
  const result = { text: out.text, detectedSource: out.detected_source_language, target, provider: 'deepl' };
  cache.setJSON(key, result, TTL).catch(() => {});
  return { ...result, cached: false };
};

module.exports = { translate, TARGETS };
