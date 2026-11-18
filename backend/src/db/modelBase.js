// Every model goes through define(): BIGINT UNSIGNED primary key exposed as `id` in JS, mapped to the
// schema's real column (user_id, content_id, ...) via options.pk. snake_case columns come from `underscored`.
// Soft delete is NOT used: the schema has no deleted_at on most tables (use status columns instead).
module.exports = (sequelize, DataTypes, name, attributes, options = {}) => {
  const { pk = 'id', ...rest } = options;
  return sequelize.define(
    name,
    { id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true, field: pk }, ...attributes },
    { timestamps: true, paranoid: false, ...rest },
  );
};
