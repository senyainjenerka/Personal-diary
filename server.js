require('dotenv').config();

const dns = require('dns');
dns.setServers(['1.1.1.1']);

const express = require('express');
const cors = require('cors');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const entriesRouter = require('./routes/entries.routes');
const tagsRouter = require('./routes/tags.routes');
const authRouter = require('./routes/auth.routes');
const profileRouter = require('./routes/profile.routes');
const uploadsRouter = require('./routes/uploads.routes');
const diariesRouter = require('./routes/diaries.routes');
const activityRouter = require('./routes/activity.routes');
const telegramRouter = require('./routes/telegram.routes');
const mediaRouter = require('./routes/media.routes');
const { sequelize } = require('./models');
const { ValidationError } = require('sequelize');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { connectMongo, isMongoConnected } = require('./config/mongo');
const createDiarySocket = require('./realtime/diary-socket');
const { startTelegramBot } = require('./services/telegram-bot');

const app = express();
const port = process.env.PORT || 3000;
const uploadDirectory = path.join(__dirname, 'uploads');
const localClientOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const configuredClientOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const clientOrigins = [...new Set([
  ...configuredClientOrigins,
  ...(!process.env.NODE_ENV || process.env.NODE_ENV === 'development' ? localClientOrigins : []),
])];

fs.mkdirSync(uploadDirectory, { recursive: true });

app.use(cors({
  origin: clientOrigins,
  credentials: true,
  exposedHeaders: ['X-Total-Count'],
}));
app.use(express.json());
app.use('/uploads', express.static(uploadDirectory));

app.get('/', (req, res) => {
  res.json({
    message: 'Diary API is running',
    mongodb: isMongoConnected() ? 'connected' : 'not connected',
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/entries', entriesRouter);
app.use('/diaries', diariesRouter);
app.use('/activity', activityRouter);
app.use('/telegram', telegramRouter);
app.use('/media', mediaRouter);
app.use('/tags', tagsRouter);
app.use('/auth', authRouter);
app.use('/profile', profileRouter);
app.use('/uploads', uploadsRouter);

app.use((err, req, res, next) => {
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: `File upload error: ${err.message}` });
  }

  if (err instanceof SyntaxError && err.status === 400 && err.body) {
    return res.status(400).json({ error: 'Request body contains invalid JSON' });
  }

  if (err instanceof ValidationError) {
    return res.status(400).json({ error: err.errors[0]?.message || err.message });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const firstError = Object.values(err.errors)[0];
    return res.status(400).json({ error: firstError?.message || err.message });
  }

  if (err instanceof mongoose.Error.CastError || err.name === 'StrictModeError') {
    return res.status(400).json({ error: err.message });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'A document with these unique values already exists' });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token has expired' });
  }

  if (err instanceof jwt.JsonWebTokenError) {
    return res.status(401).json({ error: 'Invalid authorization token' });
  }

  if (err.status === 400) {
    return res.status(400).json({ error: err.message });
  }
  if (err.status === 502) {
    console.error(`Media provider request failed: ${err.message}`);
    return res.status(502).json({ error: 'Не удалось получить результаты поиска от медиасервиса. Попробуйте позже.' });
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const httpServer = http.createServer(app);
const io = createDiarySocket(httpServer, clientOrigins);
app.set('io', io);

function scheduleMongoReconnect() {
  if (!process.env.MONGO_URI) return;
  let reconnectPending = false;
  const retryTimer = setInterval(async () => {
    if (isMongoConnected() || reconnectPending) return;
    reconnectPending = true;
    try {
      await connectMongo();
    } catch (error) {
      console.warn(`MongoDB is still unavailable: ${error.message}`);
    } finally {
      reconnectPending = false;
    }
  }, 30 * 1000);
  retryTimer.unref();
}

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
    if (process.env.MONGO_URI) {
      try {
        await connectMongo();
      } catch (error) {
        console.warn(`MongoDB is unavailable; activity and Telegram history logging is disabled: ${error.message}`);
      }
    } else {
      console.warn('MONGO_URI is not configured; MongoDB logging is disabled.');
    }
    scheduleMongoReconnect();
    httpServer.listen(port, () => {
      console.log(`Diary API server is running on port ${port}`);
      try {
        startTelegramBot(io);
      } catch (error) {
        console.error(`Unable to start Telegram bot: ${error.message}`);
      }
    });
  } catch (error) {
    console.error('Unable to start the server:', error.message);
    await sequelize.close();
    process.exitCode = 1;
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
