module.exports = {
  up: async ({ context: qi }) => {
    const indexes = await qi.showIndex('reports');
    if (!indexes.some((index) => index.name === 'idx_reports_reporter_target_status')) {
      await qi.addIndex('reports', ['reporter_id', 'target_type', 'target_id', 'status'], {
        name: 'idx_reports_reporter_target_status',
      });
    }
  },
  down: async ({ context: qi }) => {
    const indexes = await qi.showIndex('reports');
    if (indexes.some((index) => index.name === 'idx_reports_reporter_target_status')) {
      await qi.removeIndex('reports', 'idx_reports_reporter_target_status');
    }
  },
};
