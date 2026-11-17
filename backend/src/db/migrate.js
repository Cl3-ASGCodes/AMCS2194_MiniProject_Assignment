// CLI: node src/db/migrate.js [up|down|status]   (default: up)
const path = require('path');
const { Umzug, SequelizeStorage } = require('umzug');
const sequelize = require('./index');

const umzug = new Umzug({
  migrations: { glob: path.join(__dirname, 'migrations', '*.js').split(path.sep).join('/') },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: console,
});

module.exports = umzug;

if (require.main === module) {
  (async () => {
    const cmd = process.argv[2] || 'up';
    if (cmd === 'up') await umzug.up();
    else if (cmd === 'down') await umzug.down();
    else if (cmd === 'status') console.log({ pending: (await umzug.pending()).map((m) => m.name), executed: (await umzug.executed()).map((m) => m.name) });
    else throw new Error(`Unknown command: ${cmd}`);
    await sequelize.close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
