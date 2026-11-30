module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Diaries', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      name: { type: Sequelize.STRING(80), allowNull: false },
      icon: { type: Sequelize.STRING(16), allowNull: false, defaultValue: '📔' },
      isArchived: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('Diaries', ['userId', 'name'], { unique: true });

    await queryInterface.addColumn('Entries', 'diaryId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'Diaries', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    });
    await queryInterface.addColumn('Entries', 'isBookmarked', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    await queryInterface.addColumn('Entries', 'deletedAt', {
      type: Sequelize.DATE,
      allowNull: true
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Entries', 'deletedAt');
    await queryInterface.removeColumn('Entries', 'isBookmarked');
    await queryInterface.removeColumn('Entries', 'diaryId');
    await queryInterface.dropTable('Diaries');
  }
};
