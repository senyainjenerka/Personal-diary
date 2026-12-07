module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Users', 'isEmailVerified', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    await queryInterface.addColumn('Users', 'emailVerificationCode', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await queryInterface.addColumn('Users', 'emailVerificationExpiresAt', {
      type: Sequelize.DATE,
      allowNull: true
    });
    await queryInterface.bulkUpdate('Users', { isEmailVerified: true }, {});
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Users', 'emailVerificationExpiresAt');
    await queryInterface.removeColumn('Users', 'emailVerificationCode');
    await queryInterface.removeColumn('Users', 'isEmailVerified');
  }
};
