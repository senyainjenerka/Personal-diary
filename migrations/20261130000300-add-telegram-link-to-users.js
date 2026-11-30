module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Users', 'telegramChatId', {
      type: Sequelize.STRING,
      allowNull: true,
      unique: true
    });
    await queryInterface.addColumn('Users', 'telegramLinkCode', {
      type: Sequelize.STRING(32),
      allowNull: true,
      unique: true
    });
    await queryInterface.addColumn('Users', 'telegramLinkExpiresAt', {
      type: Sequelize.DATE,
      allowNull: true
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Users', 'telegramLinkExpiresAt');
    await queryInterface.removeColumn('Users', 'telegramLinkCode');
    await queryInterface.removeColumn('Users', 'telegramChatId');
  }
};
