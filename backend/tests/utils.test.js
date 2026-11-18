const password = require('../src/utils/password');
const { slugify } = require('../src/utils/slug');
const sanitize = require('../src/utils/sanitize');
const { t } = require('../src/utils/i18n');
const { toBooleanQuery } = require('../src/db/search');
const { ageOf, matureAllowed } = require('../src/middleware/ageGate');
const { assertOwnerOrRole } = require('../src/utils/ownership');
const { normalize } = require('../src/services/tags');

test('password hash/verify', async () => {
  const h = await password.hash('correct horse');
  expect(await password.verify('correct horse', h)).toBe(true);
  expect(await password.verify('wrong horse!', h)).toBe(false);
});

test('slugify keeps CJK, strips symbols', () => {
  expect(slugify('Hello, World!!')).toBe('hello-world');
  expect(slugify('進撃の巨人 Final')).toBe('進撃の巨人-final');
  expect(slugify('!!!')).toBe('item');
});

test('sanitize removes scripts and unsafe links', () => {
  expect(sanitize.rich('<p>hi</p><script>alert(1)</script>')).toBe('<p>hi</p>');
  expect(sanitize.rich('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:');
  expect(sanitize.plain('<b>bold</b> text')).toBe('bold text');
});

test('i18n falls back to English then key', () => {
  expect(t('ms', 'mail.verify.subject')).toBe('Sahkan e-mel anda');
  expect(t('xx', 'mail.verify.subject')).toBe('Verify your email');
  expect(t('en', 'nope.key')).toBe('nope.key');
});

test('fulltext query strips operators', () => {
  expect(toBooleanQuery('naruto -uzumaki "x"')).toBe('+naruto* +uzumaki* +x*');
  expect(toBooleanQuery('')).toBe('');
});

test('age gate', () => {
  expect(ageOf('2000-01-01', new Date('2020-06-01'))).toBe(20);
  expect(matureAllowed({ birthDate: '2000-01-01' }, 'MY')).toBe(true);
  expect(matureAllowed({ birthDate: new Date().toISOString() }, 'MY')).toBe(false);
  expect(matureAllowed({}, 'MY')).toBe(false);
});

test('ownership', () => {
  const row = { userId: 5 };
  expect(assertOwnerOrRole(row, { id: '5', role: 'user' })).toBe(row);
  expect(assertOwnerOrRole(row, { id: 9, role: 'admin' })).toBe(row);
  expect(() => assertOwnerOrRole(row, { id: 9, role: 'user' })).toThrow('Forbidden');
});

test('tag normalisation dedupes and limits', () => {
  expect(normalize(['Naruto', ' naruto ', 'One Piece'])).toEqual([{ slug: 'naruto', name: 'Naruto' }, { slug: 'one-piece', name: 'One Piece' }]);
});
