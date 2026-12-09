const request = require('supertest');
const app = require('../../src/app');
const { describeDb, makeUser, cleanupUsers, sequelize } = require('../helpers/db');
const { bearer } = require('../helpers/auth');
const {
  MessageRequest,
  PersonalMessage,
  Report,
  UserBlock,
} = require('../../src/db/models');

describeDb('Messaging persistence', () => {
  let alice;
  let bob;

  const cleanupRelationship = async () => {
    const ids = [alice.id, bob.id];
    await PersonalMessage.destroy({ where: { senderId: ids } }).catch(() => {});
    await PersonalMessage.destroy({ where: { receiverId: ids } }).catch(() => {});
    await MessageRequest.destroy({ where: { requesterId: ids } }).catch(() => {});
    await MessageRequest.destroy({ where: { recipientId: ids } }).catch(() => {});
    await UserBlock.destroy({ where: { blockerId: ids } }).catch(() => {});
    await UserBlock.destroy({ where: { blockedUserId: ids } }).catch(() => {});
    await Report.destroy({ where: { reporterId: ids } }).catch(() => {});
    await Report.destroy({ where: { reportedUserId: ids } }).catch(() => {});
  };

  beforeAll(async () => {
    alice = await makeUser('user');
    bob = await makeUser('user');
  });

  afterAll(async () => {
    await cleanupRelationship();
    await cleanupUsers([alice, bob]);
    await sequelize.close();
  });

  test('first message opens a request and the recipient must accept before replying', async () => {
    const first = await request(app)
      .post(`/api/v1/messages/${bob.id}`)
      .set('Authorization', bearer(alice))
      .send({ messageBody: 'hello bob' });
    expect(first.status).toBe(201);

    const bobState = await request(app)
      .get(`/api/v1/messages/${alice.id}/state`)
      .set('Authorization', bearer(bob));
    expect(bobState.status).toBe(200);
    expect(bobState.body.data).toMatchObject({
      status: 'pending',
      incomingRequest: true,
      canSend: false,
    });

    const blockedReply = await request(app)
      .post(`/api/v1/messages/${alice.id}`)
      .set('Authorization', bearer(bob))
      .send({ messageBody: 'replying too early' });
    expect(blockedReply.status).toBe(403);

    const accepted = await request(app)
      .post(`/api/v1/messages/${alice.id}/request`)
      .set('Authorization', bearer(bob))
      .send({ action: 'accept' });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toMatchObject({ status: 'accepted', canSend: true });

    const reply = await request(app)
      .post(`/api/v1/messages/${alice.id}`)
      .set('Authorization', bearer(bob))
      .send({ messageBody: 'reply after accept' });
    expect(reply.status).toBe(201);

    const history = await request(app)
      .get(`/api/v1/messages/${bob.id}?limit=100`)
      .set('Authorization', bearer(alice));
    expect(history.status).toBe(200);
    expect(history.body.rows.map((row) => row.messageBody))
      .toEqual(expect.arrayContaining(['hello bob', 'reply after accept']));
  });

  test('inbox lists conversation partners with the latest message preview', async () => {
    const inbox = await request(app)
      .get('/api/v1/messages?limit=50')
      .set('Authorization', bearer(alice));
    expect(inbox.status).toBe(200);
    expect(inbox.body.meta).toMatchObject({ page: 1, limit: 50, total: 1 });

    const row = inbox.body.rows.find((entry) => String(entry.partner.id) === String(bob.id));
    expect(row).toBeTruthy();
    expect(row.partner).toMatchObject({ id: bob.id, username: bob.username });
    expect(row.lastMessage.messageBody).toBe('reply after accept');

    const bobInbox = await request(app)
      .get('/api/v1/messages?limit=50')
      .set('Authorization', bearer(bob));
    expect(bobInbox.status).toBe(200);
    expect(bobInbox.body.rows.some((entry) => String(entry.partner.id) === String(alice.id))).toBe(true);
  });

  test('blocks persist across reloads and stop messages in both directions', async () => {
    const block = await request(app)
      .post(`/api/v1/messages/${bob.id}/block`)
      .set('Authorization', bearer(alice));
    expect(block.status).toBe(200);
    expect(block.body.data).toMatchObject({ status: 'blocked', blockedByMe: true });

    const bobState = await request(app)
      .get(`/api/v1/messages/${alice.id}/state`)
      .set('Authorization', bearer(bob));
    expect(bobState.body.data).toMatchObject({
      status: 'blocked',
      blockedByThem: true,
      canSend: false,
    });

    const fromAlice = await request(app)
      .post(`/api/v1/messages/${bob.id}`)
      .set('Authorization', bearer(alice))
      .send({ messageBody: 'should fail' });
    expect(fromAlice.status).toBe(403);

    const fromBob = await request(app)
      .post(`/api/v1/messages/${alice.id}`)
      .set('Authorization', bearer(bob))
      .send({ messageBody: 'should also fail' });
    expect(fromBob.status).toBe(403);

    const unblock = await request(app)
      .delete(`/api/v1/messages/${bob.id}/block`)
      .set('Authorization', bearer(alice));
    expect(unblock.status).toBe(200);
    expect(unblock.body.data).toMatchObject({ status: 'accepted', blockedByMe: false });
  });

  test('reporting a user is persisted and reflected in conversation state', async () => {
    const report = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', bearer(bob))
      .send({
        targetType: 'user',
        targetId: alice.id,
        category: 'inappropriate',
        reason: 'Harassing messages in the chat thread.',
      });
    expect(report.status).toBe(201);

    const state = await request(app)
      .get(`/api/v1/messages/${alice.id}/state`)
      .set('Authorization', bearer(bob));
    expect(state.status).toBe(200);
    expect(state.body.data.reportedByMe).toBe(true);
  });
});
