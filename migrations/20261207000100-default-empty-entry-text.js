module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('Entries', 'title', {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: ''
    });
    await queryInterface.changeColumn('Entries', 'content', {
      type: Sequelize.TEXT,
      allowNull: false,
      defaultValue: ''
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('Entries', 'title', {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: null
    });
    await queryInterface.changeColumn('Entries', 'content', {
      type: Sequelize.TEXT,
      allowNull: false,
      defaultValue: null
    });
  }
};
