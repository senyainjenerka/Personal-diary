module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      SELECT setval(
        pg_get_serial_sequence('"Entries"', 'id'),
        COALESCE(MAX("id"), 1),
        COUNT(*) > 0
      )
      FROM "Entries"
    `);
  },

  async down() {},
};
