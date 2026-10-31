async function syncIdSequence(queryInterface, tableName) {
  const allowedTables = new Set(['Entries', 'Photos', 'Tags']);
  if (!allowedTables.has(tableName)) {
    throw new Error(`Unsupported sequence table: ${tableName}`);
  }

  await queryInterface.sequelize.query(`
    SELECT setval(
      pg_get_serial_sequence('"${tableName}"', 'id'),
      COALESCE(MAX("id"), 1),
      COUNT(*) > 0
    )
    FROM "${tableName}"
  `);
}

module.exports = { syncIdSequence };
