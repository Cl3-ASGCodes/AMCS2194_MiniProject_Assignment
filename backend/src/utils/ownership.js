const AppError = require('./AppError');

const isOwner = (resource, user, ownerField = 'userId') =>
  !!resource && !!user && String(resource[ownerField]) === String(user.id);

// Throws unless the user owns the resource or has one of the override roles.
// Use after loading the row: assertOwnerOrRole(artwork, req.user) then update/destroy.
const assertOwnerOrRole = (resource, user, { roles = ['moderator', 'admin'], ownerField = 'userId' } = {}) => {
  if (!resource) throw AppError.notFound();
  if (!user) throw AppError.unauthorized();
  const held = user.roles || (user.role ? [user.role] : []);
  if (isOwner(resource, user, ownerField) || roles.some((role) => held.includes(role))) return resource;
  throw AppError.forbidden();
};

// Load + check in one call. Returns 404 for missing rows.
const findOwned = async (Model, id, user, opts = {}) => {
  const row = await Model.findByPk(id, opts.findOptions);
  return assertOwnerOrRole(row, user, opts);
};

module.exports = { isOwner, assertOwnerOrRole, findOwned };
