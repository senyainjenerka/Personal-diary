const { Diary, Entry } = require('../models');

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function list(req, res, next) {
  try {
    const archived = req.query.archived === 'true';
    const diaries = await Diary.findAll({
      where: { userId: req.user.id, isArchived: archived },
      order: [['id', 'ASC']]
    });
    const results = await Promise.all(diaries.map(async (diary) => ({
      ...diary.toJSON(),
      entryCount: await Entry.count({ where: { userId: req.user.id, diaryId: diary.id } })
    })));
    return res.json(results);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const icon = typeof req.body?.icon === 'string' && req.body.icon.trim() ? req.body.icon.trim() : '📔';
  if (!name || name.length > 80) {
    return res.status(400).json({ error: 'Diary name must contain 1 to 80 characters' });
  }

  try {
    const diary = await Diary.create({ userId: req.user.id, name, icon });
    return res.status(201).json({ ...diary.toJSON(), entryCount: 0 });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  const id = parseId(req.params.id);
  const changes = {};
  if (req.body?.name !== undefined) {
    if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 80) {
      return res.status(400).json({ error: 'Diary name must contain 1 to 80 characters' });
    }
    changes.name = req.body.name.trim();
  }
  if (req.body?.icon !== undefined) {
    if (typeof req.body.icon !== 'string' || !req.body.icon.trim() || req.body.icon.length > 16) {
      return res.status(400).json({ error: 'Diary icon must be a short non-empty string' });
    }
    changes.icon = req.body.icon.trim();
  }
  if (req.body?.isArchived !== undefined) {
    if (typeof req.body.isArchived !== 'boolean') {
      return res.status(400).json({ error: 'isArchived must be a boolean' });
    }
    changes.isArchived = req.body.isArchived;
  }
  if (!Object.keys(changes).length) {
    return res.status(400).json({ error: 'Provide a diary name, icon, or archive state' });
  }

  try {
    const diary = id === null ? null : await Diary.findOne({ where: { id, userId: req.user.id } });
    if (!diary) return res.status(404).json({ error: 'Diary not found' });
    await diary.update(changes);
    return res.json({
      ...diary.toJSON(),
      entryCount: await Entry.count({ where: { userId: req.user.id, diaryId: diary.id } })
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Diary not found' });

  try {
    const diary = await Diary.findOne({ where: { id, userId: req.user.id } });
    if (!diary) return res.status(404).json({ error: 'Diary not found' });
    await diary.destroy();
    return res.json({ message: 'Diary deleted successfully' });
  } catch (error) {
    return next(error);
  }
}

module.exports = { list, create, update, remove };
