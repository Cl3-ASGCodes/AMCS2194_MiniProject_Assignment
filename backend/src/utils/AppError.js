class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
AppError.badRequest = (m = 'Bad request') => new AppError(400, 'BAD_REQUEST', m);
AppError.unauthorized = (m = 'Unauthorized') => new AppError(401, 'UNAUTHORIZED', m);
AppError.forbidden = (m = 'Forbidden') => new AppError(403, 'FORBIDDEN', m);
AppError.notFound = (m = 'Not found') => new AppError(404, 'NOT_FOUND', m);
AppError.conflict = (m = 'Conflict') => new AppError(409, 'CONFLICT', m);
module.exports = AppError;
