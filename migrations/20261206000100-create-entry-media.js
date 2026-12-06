module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('EntryMedia', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      entryId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Entries', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      type: { type: Sequelize.STRING, allowNull: false },
      externalId: { type: Sequelize.STRING, allowNull: true },
      title: { type: Sequelize.STRING, allowNull: false },
      subtitle: { type: Sequelize.STRING, allowNull: true },
      year: { type: Sequelize.STRING, allowNull: true },
      coverUrl: { type: Sequelize.TEXT, allowNull: true },
      previewUrl: { type: Sequelize.TEXT, allowNull: true },
      rating: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('EntryMedia', ['entryId']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('EntryMedia');
  }
};
