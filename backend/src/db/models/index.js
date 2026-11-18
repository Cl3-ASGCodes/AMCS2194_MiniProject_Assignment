// Auto-loads every *.model.js in this folder. Each file exports (sequelize, DataTypes) => Model
// and may define Model.associate = (models) => {...}
const fs = require('fs');
const path = require('path');
const { DataTypes } = require('sequelize');
const sequelize = require('../index');

const models = {};
fs.readdirSync(__dirname)
  .filter((f) => f.endsWith('.model.js'))
  .forEach((f) => {
    const model = require(path.join(__dirname, f))(sequelize, DataTypes);
    models[model.name] = model;
  });
Object.values(models).forEach((m) => m.associate && m.associate(models));

module.exports = { sequelize, ...models };
