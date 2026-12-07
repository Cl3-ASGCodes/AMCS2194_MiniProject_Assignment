const define = require('../modelBase');

module.exports = (sequelize, DataTypes) => {
  const PersonalMessage = define(sequelize, DataTypes, 'PersonalMessage', {
    senderId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'sender_id' },
    receiverId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, field: 'receiver_id' },
    messageBody: { type: DataTypes.TEXT, allowNull: false, field: 'message_body' },
    sentAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'sent_at' },
  }, {
    tableName: 'personal_messages',
    pk: 'message_id',
    timestamps: false, // We use the custom 'sent_at' column defined in your schema.sql
  });

  PersonalMessage.associate = (models) => {
    PersonalMessage.belongsTo(models.User, { as: 'sender', foreignKey: 'senderId' });
    PersonalMessage.belongsTo(models.User, { as: 'receiver', foreignKey: 'receiverId' });
  };

  return PersonalMessage;
};