const { Telegraf } = require('telegraf');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Op } = require('sequelize');
const { Entry, Photo, Tag, User } = require('../models');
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
const emitEntryEvent = require('../realtime/entry-events');
const logActivity = require('./activity-log');

const uploadDirectory = path.join(__dirname, '..', 'uploads');
const maximumPhotoSize = 5 * 1024 * 1024;
const dailySent = new Set();
const weeklyDigestsSent = new Set();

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
      await context.reply('Чтобы подключить аккаунт, отправьте код из профиля дневника командой /start <код>.');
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
    await context.reply('Аккаунт дневника подключён. Теперь можно присылать записи и отвечать на вопросы дня.');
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

  bot.help(async (context) => {
    await context.reply(
      'Запись: /entry [ГГГГ-ММ-ДД] #тег1 #тег2 текст\n' +
      'Пример: /entry 2026-12-01 #учёба #экзамен Повторила конспект\n' +
      'Без даты запись сохранится за сегодня. Для фото укажите дату и теги в подписи.\n' +
      'Допустимы даты за последние 10 лет и не позже сегодняшнего дня.'
    );
  });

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
