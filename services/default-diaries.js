const { Diary } = require('../models');

const defaultDiaries = [
  ['Ежедневник', '📔'],
  ['Учёба/Работа', '📚'],
  ['Тренировки', '🏃'],
  ['Питание', '🍎'],
  ['Идеи', '💡']
];

async function ensureDefaultDiaries(userId) {
  if (await Diary.count({ where: { userId } })) return;
  await Diary.bulkCreate(defaultDiaries.map(([name, icon]) => ({
    userId,
    name,
    icon,
    isArchived: false
  })), { ignoreDuplicates: true });
}

module.exports = ensureDefaultDiaries;
