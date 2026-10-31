module.exports = {
  async up(queryInterface) {
    for (const tableName of ['Photos', 'Tags']) {
      await queryInterface.sequelize.query(`
        SELECT setval(
          pg_get_serial_sequence('"${tableName}"', 'id'),
          COALESCE(MAX("id"), 1),
          COUNT(*) > 0
        )
        FROM "${tableName}"
      `);
    }
  },

  async down() {},
};
