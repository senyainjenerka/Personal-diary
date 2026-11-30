module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('EntryRevisions', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      entryId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Entries', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      title: { type: Sequelize.STRING, allowNull: false },
      content: { type: Sequelize.TEXT, allowNull: false },
      mood: { type: Sequelize.STRING, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') }
    });
    await queryInterface.addIndex('EntryRevisions', ['entryId', 'createdAt']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('EntryRevisions');
  }
};
