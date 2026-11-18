// CLI: node src/db/seeders/index.js   (runs every NNN-*.js in this folder, in order; all seeders are idempotent)
const fs = require('fs');
const path = require('path');
const models = require('../models');

(async () => {
  const files = fs.readdirSync(__dirname).filter((f) => /^\d+-.*\.js$/.test(f)).sort();
  for (const f of files) {
    console.log(`seeding ${f}`);
    // eslint-disable-next-line no-await-in-loop
    await require(path.join(__dirname, f))(models);
  }
  await models.sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
