jest.mock('../../src/services/mail', () => ({ queueTemplate: jest.fn().mockResolvedValue() }));

const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const { Notification, User } = require('../../src/db/models');

jest.setTimeout(30000);

describeDb('Moderation enforcement', () => {
  let admin;
  let moderator;
  let reporter;
  let author;
  let legalAuthor;

  beforeAll(async () => {
    admin = await makeUser('admin');
    moderator = await makeUser('moderator');
    reporter = await makeUser('user');
    author = await makeUser('user');
    legalAuthor = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupUsers([admin, moderator, reporter, author, legalAuthor]);
    await sequelize.close();
  });

  const createPost = async (user, content) => {
    const r = await request(app).post('/api/v1/posts').set('Authorization', bearer(user))
      .send({ postContent: content });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  const createReport = async (post, category = 'copyright') => {
    const r = await request(app).post('/api/v1/moderation/reports').set('Authorization', bearer(reporter))
      .send({ targetType: 'feed_post', targetId: post.id, category, reason: 'This content needs formal review' });
    expect(r.status).toBe(201);
    return r.body.data;
  };

  const act = async (report, body) => {
    const r = await request(app).post(`/api/v1/moderation/reports/${report.id}/action`)
      .set('Authorization', bearer(admin)).send(body);
    expect(r.status).toBe(200);
    return r.body.data;
  };

  test('confirmed violations are counted, notified, and trigger an automatic ban at three', async () => {
    const posts = [];
    for (let i = 0; i < 3; i += 1) posts.push(await createPost(author, `violating post ${i}`));

    const first = await act(await createReport(posts[0]), {
      decision: 'confirm_violation',
      action: 'warning',
      severity: 'low',
      resolutionNote: 'first confirmed infringement',
    });
    expect(first.violationCount).toBe(1);
    expect(first.actionTaken).toBe('warning');

    const second = await act(await createReport(posts[1]), {
      decision: 'confirm_violation',
      action: 'warning',
      severity: 'medium',
      resolutionNote: 'second confirmed infringement',
    });
    expect(second.violationCount).toBe(2);
    expect(second.actionTaken).toBe('warning');

    const third = await act(await createReport(posts[2]), {
      decision: 'confirm_violation',
      action: 'warning',
      severity: 'high',
      resolutionNote: 'third confirmed infringement',
    });
    expect(third.violationCount).toBe(3);
    expect(third.actionTaken).toBe('ban');
    expect(third.accountStatus).toBe('banned');

    const refreshed = await User.findByPk(author.id);
    expect(refreshed.accountStatus).toBe('banned');

    const notes = await Notification.findAll({ where: { userId: author.id, type: 'violation.confirmed' } });
    expect(notes).toHaveLength(3);
    expect(notes.some((note) => String(note.payload.text).includes('Action taken'))).toBe(true);

    const blocked = await request(app).post('/api/v1/posts').set('Authorization', bearer(author))
      .send({ postContent: 'post after ban' });
    expect(blocked.status).toBe(403);
  });

  test('duplicate confirmations and non-admin suspensions are rejected', async () => {
    const post = await createPost(legalAuthor, 'duplicate review post');
    const report = await createReport(post, 'inappropriate');

    const forbidden = await request(app).post(`/api/v1/moderation/reports/${report.id}/action`)
      .set('Authorization', bearer(moderator))
      .send({ decision: 'confirm_violation', action: 'suspend' });
    expect(forbidden.status).toBe(403);

    const first = await act(report, { decision: 'confirm_violation', action: 'warning' });
    expect(first.violationCount).toBe(1);

    const duplicate = await request(app).post(`/api/v1/moderation/reports/${report.id}/action`)
      .set('Authorization', bearer(admin))
      .send({ decision: 'confirm_violation', action: 'warning' });
    expect(duplicate.status).toBe(409);
  });

  test('evidence and legal case exports are admin-only and contain usable case data', async () => {
    const post = await createPost(legalAuthor, 'evidence review post');
    const report = await createReport(post);

    const forbiddenEvidence = await request(app).post(`/api/v1/moderation/reports/${report.id}/evidence`)
      .set('Authorization', bearer(moderator)).send({ note: 'moderator note' });
    expect(forbiddenEvidence.status).toBe(403);

    const evidence = await request(app).post(`/api/v1/moderation/reports/${report.id}/evidence`)
      .set('Authorization', bearer(admin)).send({ note: 'manual preservation' });
    expect(evidence.status).toBe(201);
    expect(evidence.body.data.sha256).toMatch(/^[a-f0-9]{64}$/);

    const forbiddenCase = await request(app).post('/api/v1/moderation/legal-cases')
      .set('Authorization', bearer(moderator)).send({ reportIds: [report.id] });
    expect(forbiddenCase.status).toBe(403);

    const created = await request(app).post('/api/v1/moderation/legal-cases')
      .set('Authorization', bearer(admin))
      .send({ reportIds: [report.id], title: 'Infringement packet' });
    expect(created.status).toBe(201);
    const reference = created.body.data.caseReference;
    expect(reference).toMatch(/^LEGAL-/);

    const listForbidden = await request(app).get('/api/v1/moderation/legal-cases').set('Authorization', bearer(moderator));
    expect(listForbidden.status).toBe(403);

    const list = await request(app).get('/api/v1/moderation/legal-cases').set('Authorization', bearer(admin));
    expect(list.status).toBe(200);
    expect(list.body.data.some((row) => row.caseReference === reference)).toBe(true);

    const json = await request(app).get(`/api/v1/moderation/legal-cases/${created.body.data.id}/export?format=json`)
      .set('Authorization', bearer(admin));
    expect(json.status).toBe(200);
    expect(json.headers['content-disposition']).toContain(reference);
    const snapshot = JSON.parse(json.text);
    expect(snapshot.reference).toBe(reference);
    expect(snapshot.reports[0].reason).toBe('This content needs formal review');
    expect(snapshot.reports[0].evidence.length).toBeGreaterThanOrEqual(2);
    expect(json.text).not.toContain('passwordHash');

    const csv = await request(app).get(`/api/v1/moderation/legal-cases/${created.body.data.id}/export?format=csv`)
      .set('Authorization', bearer(admin));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(reference);
    expect(csv.text).toContain('evidenceKind');

    const invalid = await request(app).get(`/api/v1/moderation/legal-cases/${created.body.data.id}/export?format=pdf`)
      .set('Authorization', bearer(admin));
    expect(invalid.status).toBe(400);
  });

  test('users can read their own violation summary and counts', async () => {
    const r = await request(app).get('/api/v1/moderation/violations/me').set('Authorization', bearer(author));
    expect(r.status).toBe(200);
    expect(r.body.data.count).toBe(3);
    expect(r.body.data.recent).toBe(3);
    expect(r.body.data.banThreshold).toBe(3);
    expect(r.body.data.accountStatus).toBe('banned');
    expect(r.body.data.latest.category).toBe('copyright');
  });
});
