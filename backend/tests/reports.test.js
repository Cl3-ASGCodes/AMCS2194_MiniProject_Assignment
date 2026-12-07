const reports = require('../src/modules/reports/reports.schema');
const users = require('../src/modules/users/users.schema');

test('report creation accepts supported target and category values', () => {
  const parsed = reports.create.safeParse({
    body: { targetType: 'feed_post', targetId: '15', category: 'cyberbullying', reason: 'This post is harassing another member.' },
  });
  expect(parsed.success).toBe(true);
  expect(parsed.data.body.targetId).toBe(15);
});

test('report creation rejects unsupported target types and invalid ids', () => {
  expect(reports.create.safeParse({ body: { targetType: 'unknown', targetId: 0, reason: 'Please check this.' } }).success).toBe(false);
});

test('report status update only accepts moderation statuses', () => {
  expect(reports.update.safeParse({ params: { id: '12' }, body: { status: 'reviewing' } }).success).toBe(true);
  expect(reports.update.safeParse({ params: { id: '12' }, body: { status: 'open' } }).success).toBe(false);
});

test('user settings accepts a configured landing page', () => {
  expect(users.updateSettings.safeParse({ body: { landingPage: 'reports' } }).success).toBe(true);
  expect(users.updateSettings.safeParse({ body: { landingPage: '/not-a-route' } }).success).toBe(false);
});

test('user settings rejects impossible birth dates', () => {
  expect(users.updateSettings.safeParse({ body: { birthDate: '2000-02-31' } }).success).toBe(false);
});


const ageGate = require('../src/middleware/ageGate');

test('age gate calculates age before and after the birthday correctly', () => {
  expect(ageGate.ageOf('2000-12-08', new Date('2026-12-07T12:00:00Z'))).toBe(25);
  expect(ageGate.ageOf('2000-12-07', new Date('2026-12-07T12:00:00Z'))).toBe(26);
});

test('age gate denies accounts without a birth date and applies country minimum age', () => {
  expect(ageGate.matureAllowed({}, 'MY')).toBe(false);
  expect(ageGate.matureAllowed({ birthDate: '2010-01-01' }, 'MY')).toBe(false);
  expect(ageGate.matureAllowed({ birthDate: '2008-12-07' }, 'KR', { now: new Date('2026-12-07') })).toBe(false);
});
