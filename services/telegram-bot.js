const { Telegraf, Markup } = require('telegraf');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Op } = require('sequelize');
const { Entry, EntryMedia, Photo, Tag, User, sequelize } = require('../models');
const { choosePrompt } = require('./reflection-question');
const {
  saveTelegramLog,
  findTelegramQuestion,
  getQuestionHistory,
  findQuestionForDate,
  hasDigestForDate
} = require('./telegram-log');
const { getDigest } = require('./digest');
const createMediaGroupBuffer = require('./telegram-media-groups');
const { parseTelegramEntryInput } = require('./telegram-entry-input');
const { getEntryDateBounds } = require('./entry-date');
const { searchMedia } = require('./media-search');
const createMediaSelectionStore = require('./telegram-media-selection');
const emitEntryEvent = require('../realtime/entry-events');
const logActivity = require('./activity-log');

const uploadDirectory = path.join(__dirname, '..', 'uploads');
const maximumPhotoSize = 5 * 1024 * 1024;
const dailySent = new Set();
const weeklyDigestsSent = new Set();
const mediaSelections = createMediaSelectionStore();

function getTelegramHelp() {
  return [
    'Быстрые команды дневника 🌿',
    '/entry [ГГГГ-ММ-ДД] #тег Текст — добавить заметку',
    '/movie или /film Название — добавить фильм',
    '/book Название — добавить книгу',
    '/song, /music или /track Название — добавить песню',
    '/digest — итоги недели',
    'Можно прислать обычный текст или фото с подписью — это тоже станет записью.',
    'Дату можно указать за последние 10 лет, не позже сегодняшнего дня.'
  ].join('\n');
}

function formatMediaResult(item, index) {
  const details = [item.subtitle, item.year].filter(Boolean).join(' · ');
  return `${index + 1}. ${item.title}${details ? ` — ${details}` : ''}`;
}

async function saveTelegramMedia(user, item, rating, io) {
  const icon = item.type === 'movie' ? '🎬' : item.type === 'book' ? '📚' : '🎵';
  const displayTitle = `${icon} ${item.title}`;
  const ratingText = rating ? `\nОценка: ${'★'.repeat(rating)}` : '';
  const entry = await sequelize.transaction(async (transaction) => {
    const newEntry = await Entry.create({
      userId: user.id,
      title: '',
      content: '',
      date: todayDate(),
      isPrivate: true
    }, { transaction });
    await EntryMedia.create({
      entryId: newEntry.id,
      type: item.type,
      externalId: item.externalId || null,
      title: item.title,
      subtitle: item.subtitle || null,
      year: item.year || null,
      coverUrl: item.coverUrl || null,
      previewUrl: item.previewUrl || null,
      rating
    }, { transaction });
    return newEntry;
  });

  await logActivity({
    userId: user.id,
    action: 'created',
    entryId: entry.id,
    meta: { title: displayTitle, mediaType: item.type, rating }
  });
  await saveTelegramLog({
    userId: user.id,
    type: 'answer',
    answer: `${displayTitle}${ratingText}`,
    messageId: null
  });
  emitEntryEvent({ user: { id: user.id } }, 'entry:created', entry.id, io);
  return { entry, title: displayTitle };
}

function todayDate() {
  return getEntryDateBounds().max;
}

async function getPromptForToday(userId, date = todayDate()) {
  const existing = await findQuestionForDate(userId, date);
  if (existing?.question) return existing.question;
  return choosePrompt(await getQuestionHistory(userId), `${userId}:${date}`);
}

async function downloadTelegramPhoto(bot, photo) {
  const fileUrl = await bot.telegram.getFileLink(photo.file_id);
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error(`Telegram photo download failed with HTTP ${response.status}`);
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maximumPhotoSize) throw new Error('Telegram photo exceeds the 5 MB limit');

  const extension = path.extname(new URL(fileUrl).pathname).toLowerCase();
  const safeExtension = ['.jpg', '.jpeg', '.png', '.webp'].includes(extension) ? extension : '.jpg';
  const filename = `${crypto.randomUUID()}${safeExtension}`;
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maximumPhotoSize) throw new Error('Telegram photo exceeds the 5 MB limit');

  await fs.mkdir(uploadDirectory, { recursive: true });
  await fs.writeFile(path.join(uploadDirectory, filename), buffer, { flag: 'wx' });
  return `/uploads/${filename}`;
}

async function sendDailyQuestions(bot) {
  const date = todayDate();
  const users = await User.findAll({
    where: { telegramChatId: { [Op.ne]: null } },
    attributes: ['id', 'telegramChatId']
  });

  for (const user of users) {
    const sentKey = `${date}:${user.id}`;
    if (dailySent.has(sentKey)) continue;
    try {
      if (await findQuestionForDate(user.id, date)) {
        dailySent.add(sentKey);
        continue;
      }
      const question = await getPromptForToday(user.id, date);
      if (!question) continue;
      const message = await bot.telegram.sendMessage(user.telegramChatId, `Вопрос дня 🌱\n\n${question}`);
      await saveTelegramLog({
        userId: user.id,
        type: 'question',
        question,
        messageId: message.message_id
      });
      dailySent.add(sentKey);
    } catch (error) {
      console.error(`Unable to send daily question to user ${user.id}: ${error.message}`);
    }
  }
}

async function sendWeeklyDigests(bot) {
  const now = new Date();
  if (now.getUTCDay() !== 0 || now.getUTCHours() < 18) return;
  const date = todayDate();
  const users = await User.findAll({
    where: { telegramChatId: { [Op.ne]: null } },
    attributes: ['id', 'telegramChatId']
  });

  for (const user of users) {
    const sentKey = `${date}:${user.id}`;
    if (weeklyDigestsSent.has(sentKey)) continue;
    try {
      if (await hasDigestForDate(user.id, date)) {
        weeklyDigestsSent.add(sentKey);
        continue;
      }
      const digest = await getDigest(user.id, 'week');
      await bot.telegram.sendMessage(user.telegramChatId, `Итоги недели 📖\n\n${digest.summary}`);
      await saveTelegramLog({ userId: user.id, type: 'digest', answer: digest.summary });
      weeklyDigestsSent.add(sentKey);
    } catch (error) {
      console.error(`Unable to send weekly digest to user ${user.id}: ${error.message}`);
    }
  }
}

async function saveIncomingMessages(bot, io, messages) {
  const message = messages[0];
  const user = await User.findOne({ where: { telegramChatId: String(message.chat.id) } });
  if (!user) {
    await bot.telegram.sendMessage(message.chat.id, 'Сначала подключите Telegram в профиле дневника.');
    return;
  }

  const photos = messages
    .map((item) => item.photo?.[item.photo.length - 1])
    .filter(Boolean);
  const rawText = messages.map((item) => item.text || item.caption || '').find(Boolean) || '';
  const parsedInput = parseTelegramEntryInput(rawText);
  const { content } = parsedInput;
  if (!photos.length && !content) return;

  const photoUrls = [];
  try {
    for (const photo of photos) {
      photoUrls.push(await downloadTelegramPhoto(bot, photo));
    }
  } catch (error) {
    await Promise.all(photoUrls.map(async (url) => {
      try {
        await fs.unlink(path.join(uploadDirectory, path.basename(url)));
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') console.error(`Unable to remove Telegram photo: ${cleanupError.message}`);
      }
    }));
    throw error;
  }

  const repliedMessage = messages.find((item) => item.reply_to_message?.message_id);
  const questionLog = repliedMessage
    ? await findTelegramQuestion(user.id, repliedMessage.reply_to_message.message_id)
    : null;
  const quotedQuestion = repliedMessage?.reply_to_message?.text
    ?.replace(/^Вопрос дня[^\n]*\n\s*/, '')
    .trim();
  const questionTitle = questionLog?.question || (quotedQuestion && quotedQuestion !== repliedMessage.reply_to_message.text
    ? quotedQuestion
    : null);
  const isQuestionReply = Boolean(questionTitle);
  const title = isQuestionReply
    ? questionTitle
    : content.slice(0, 80) || (photos.length > 1 ? 'Фотоальбом из Telegram' : 'Запись из Telegram');
  let entry;
  try {
    entry = await Entry.create({
      userId: user.id,
      title,
      content: content || (photos.length > 1 ? `Фото из Telegram (${photos.length})` : 'Фото из Telegram'),
      date: parsedInput.date,
      isPrivate: true
    });
    if (photoUrls.length) {
      await Photo.bulkCreate(photoUrls.map((url) => ({ entryId: entry.id, url })));
    }
    const tagNames = [...parsedInput.tags];
    if (isQuestionReply && !tagNames.some((tag) => tag.toLocaleLowerCase('ru-RU') === 'вопрос-дня')) {
      tagNames.push('вопрос-дня');
    }
    if (tagNames.length) {
      const tags = await Promise.all(tagNames.map((name) =>
        Tag.findOrCreate({ where: { name } }).then(([tag]) => tag)
      ));
      await entry.setTags(tags);
    }
  } catch (error) {
    if (entry) {
      try {
        await entry.destroy({ force: true });
      } catch (cleanupError) {
        console.error(`Unable to remove incomplete Telegram entry: ${cleanupError.message}`);
      }
    }
    await Promise.all(photoUrls.map(async (url) => {
      try {
        await fs.unlink(path.join(uploadDirectory, path.basename(url)));
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') console.error(`Unable to remove Telegram photo: ${cleanupError.message}`);
      }
    }));
    throw error;
  }

  await saveTelegramLog({
    userId: user.id,
    type: 'answer',
    ...(isQuestionReply ? { question: questionTitle } : {}),
    answer: content || `Фото из Telegram (${photos.length})`,
    messageId: message.message_id
  });
  await logActivity({
    userId: user.id,
    action: isQuestionReply ? 'telegram_reply' : 'created',
    entryId: entry.id,
    meta: { title, photoCount: photoUrls.length }
  });
  emitEntryEvent({ user: { id: user.id } }, 'entry:created', entry.id, io);
  try {
    await bot.telegram.sendMessage(message.chat.id, photos.length > 1
      ? `Фотоальбом из ${photos.length} фото сохранён одной записью в дневнике 🌿`
      : 'Запись сохранена в дневнике 🌿');
  } catch (error) {
    console.error(`Entry ${entry.id} was saved, but Telegram confirmation failed: ${error.message}`);
  }
}

function startTelegramBot(io, token = process.env.TELEGRAM_BOT_TOKEN) {
  if (!token) return null;
  const bot = new Telegraf(token);
  const mediaGroups = createMediaGroupBuffer({
    onFlush: (messages) => saveIncomingMessages(bot, io, messages),
    onError: async (error, messages) => {
      const chatId = messages[0]?.chat.id;
      console.error(`Unable to save Telegram media group: ${error.message}`);
      if (chatId) {
        try {
          await bot.telegram.sendMessage(chatId, 'Не удалось сохранить фотоальбом. Попробуйте отправить его ещё раз.');
        } catch (replyError) {
          console.error(`Unable to notify Telegram chat ${chatId}: ${replyError.message}`);
        }
      }
    }
  });

  bot.start(async (context) => {
    const message = context.message;
    const code = context.startPayload;
    if (!code) {
      await context.reply(
        `Чтобы подключить аккаунт, отправьте код из профиля командой /start <код>.\n\n${getTelegramHelp()}`
      );
      return;
    }
    const user = await User.findOne({
      where: { telegramLinkCode: code, telegramLinkExpiresAt: { [Op.gt]: new Date() } }
    });
    if (!user) {
      await context.reply('Код не найден или срок его действия истёк. Создайте новый код в профиле.');
      return;
    }
    user.telegramChatId = String(message.chat.id);
    user.telegramLinkCode = null;
    user.telegramLinkExpiresAt = null;
    await user.save();
    await context.reply(`Аккаунт дневника подключён 🌿\n\n${getTelegramHelp()}`);
  });

  for (const [type, commands] of [
    ['movie', ['movie', 'film']],
    ['book', ['book']],
    ['track', ['song', 'music', 'track']]
  ]) {
    for (const command of commands) {
      bot.command(command, async (context) => {
        const query = context.message.text.replace(/^\/\w+(?:@\S+)?\s*/, '').trim();
        if (!query) {
          const example = type === 'movie' ? '/movie Интерстеллар' : type === 'book' ? '/book Мастер и Маргарита' : '/song название песни';
          await context.reply(`Напишите название после команды, например: ${example}`);
          return;
        }

        const user = await User.findOne({ where: { telegramChatId: String(context.chat.id) } });
        if (!user) {
          await context.reply('Сначала подключите Telegram в профиле дневника.');
          return;
        }

        let results;
        try {
          results = (await searchMedia(type, query)).slice(0, 5);
        } catch (error) {
          console.error(`Telegram ${type} search failed: ${error.message}`);
          await context.reply('Не удалось выполнить поиск. Попробуйте ещё раз позже.');
          return;
        }
        if (!results.length) {
          await context.reply('Ничего не нашлось. Попробуйте уточнить название.');
          return;
        }

        const keyboard = Markup.inlineKeyboard([
          ...results.map((item, index) => [
            Markup.button.callback(String(index + 1), `media_pick:${index}`)
          ]),
          [Markup.button.callback('Отмена', 'media_cancel')]
        ]);
        const sentMessage = await context.reply(
          `Выберите ${type === 'movie' ? 'фильм' : type === 'book' ? 'книгу' : 'песню'}:\n\n${results.map(formatMediaResult).join('\n')}`,
          keyboard
        );
        mediaSelections.save(context.chat.id, sentMessage.message_id, user.id, results);
      });
    }
  }

  bot.action(/^media_(?:pick:\d|cancel|rate:(?:none|[1-5]))$/, async (context) => {
    const callback = context.callbackQuery;
    const message = callback.message;
    if (!message) {
      await context.answerCbQuery('Не удалось найти сообщение с результатами.');
      return;
    }
    const user = await User.findOne({ where: { telegramChatId: String(callback.from.id) } });
    if (!user) {
      await context.answerCbQuery('Сначала подключите Telegram в профиле дневника.');
      return;
    }

    const key = `${message.chat.id}:${message.message_id}`;
    let result;
    try {
      result = await mediaSelections.handleCallback(
        key,
        user.id,
        callback.data,
        (item, rating) => saveTelegramMedia(user, item, rating, io)
      );
    } catch (error) {
      console.error(`Unable to save Telegram media selection: ${error.message}`);
      await context.answerCbQuery('Не удалось сохранить. Попробуйте выбрать ещё раз.');
      return;
    }

    if (result.status === 'expired') {
      await context.answerCbQuery('Список устарел. Повторите поиск.');
      return;
    }
    if (result.status === 'invalid') {
      await context.answerCbQuery('Выбор недоступен.');
      return;
    }
    if (result.status === 'cancelled') {
      await context.answerCbQuery('Поиск отменён.');
      await context.editMessageText('Добавление отменено.');
      return;
    }
    if (result.status === 'rating') {
      await context.answerCbQuery();
      await context.editMessageText(
        `Оцените «${result.item.title}» или пропустите оценку:`,
        Markup.inlineKeyboard([
          [1, 2, 3, 4, 5].map((rating) => Markup.button.callback(`⭐ ${rating}`, `media_rate:${rating}`)),
          [Markup.button.callback('Без оценки', 'media_rate:none')]
        ])
      );
      return;
    }
    if (result.status === 'saving') {
      await context.answerCbQuery('Сохраняю запись…');
      return;
    }

    await context.answerCbQuery('Сохранено в дневник.');
    await context.editMessageText(`Добавлено в дневник: ${result.title}`);
    if (result.item.type === 'track' && result.item.previewUrl) {
      try {
        await context.replyWithAudio(result.item.previewUrl, { caption: 'Фрагмент песни' });
      } catch (error) {
        console.error(`Unable to send Telegram audio preview: ${error.message}`);
      }
    }
  });

  bot.command('digest', async (context) => {
    const message = context.message;
    const user = await User.findOne({ where: { telegramChatId: String(message.chat.id) } });
    if (!user) {
      await context.reply('Сначала подключите Telegram в профиле дневника.');
      return;
    }
    const digest = await getDigest(user.id, 'week');
    await context.reply(`Итоги недели 📖\n\n${digest.summary}`);
    await saveTelegramLog({ userId: user.id, type: 'digest', answer: digest.summary });
  });

  bot.command('entry', async (context) => {
    try {
      const input = parseTelegramEntryInput(context.message.text);
      if (!input.content && !context.message.photo) {
        await context.reply('Напишите текст после команды. Пример: /entry 2026-12-01 #учёба Подготовила конспект');
        return;
      }
      await saveIncomingMessages(bot, io, [context.message]);
    } catch (error) {
      await context.reply(error.userMessage || 'Не удалось сохранить запись. Попробуйте ещё раз.');
    }
  });

  bot.help((context) => context.reply(getTelegramHelp()));

  bot.on('message', async (context) => {
    const message = context.message;
    if (!message.text && !message.caption && !message.photo) return;
    if (message.text?.startsWith('/')) return;
    if (message.media_group_id) {
      mediaGroups.add(`${message.chat.id}:${message.media_group_id}`, message);
      return;
    }
    try {
      await saveIncomingMessages(bot, io, [message]);
    } catch (error) {
      console.error(`Unable to save Telegram message: ${error.message}`);
      await context.reply(error.userMessage || 'Не удалось сохранить сообщение. Попробуйте ещё раз.');
    }
  });

  bot.catch((error) => {
    console.error(`Telegram bot error: ${error.message}`);
  });
  void bot.launch().catch((error) => console.error(`Unable to launch Telegram polling: ${error.message}`));

  // Telegram polling continues independently from the PostgreSQL API.
  const scheduler = setInterval(async () => {
    try {
      mediaSelections.removeExpired();
      await sendDailyQuestions(bot);
      await sendWeeklyDigests(bot);
    } catch (error) {
      console.error(`Telegram scheduler error: ${error.message}`);
    }
  }, 60 * 1000);
  scheduler.unref();
  void sendDailyQuestions(bot).catch((error) => console.error(`Telegram daily question error: ${error.message}`));
  return { bot, scheduler };
}

module.exports = { startTelegramBot, getPromptForToday, choosePrompt };
