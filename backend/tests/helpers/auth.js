const { signAccessToken } = require('../../src/middleware/auth');

const tokenFor = (user) => signAccessToken({ id: user.id, role: user.role });
const bearer = (user) => `Bearer ${tokenFor(user)}`;

module.exports = { tokenFor, bearer };
