const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'locales');
const bundles = {};
fs.readdirSync(dir).filter((f) => f.endsWith('.json')).forEach((f) => {
  bundles[f.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
});

const lookup = (bundle, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), bundle);

// t('ms', 'mail.verify.subject') -> falls back to English, then to the key itself
const t = (locale, key, vars = {}) => {
  const raw = lookup(bundles[locale] || {}, key) ?? lookup(bundles.en, key) ?? key;
  return String(raw).replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] ?? ''));
};
const supported = () => Object.keys(bundles);

module.exports = { t, supported };
