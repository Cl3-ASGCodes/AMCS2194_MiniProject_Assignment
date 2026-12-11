exports.one = (report) => {
  const row = report.get ? report.get({ plain: true }) : report;
  return {
    id: row.id,
    reporterId: row.reporterId,
    reportedUserId: row.reportedUserId,
    reportedUser: row.reportedUser || null,
    targetType: row.targetType,
    targetId: row.targetId,
    category: row.category,
    reason: row.reason,
    status: row.status,
    reviewedBy: row.reviewedBy,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

exports.list = (reports) => reports.map(exports.one);
