require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('node:fs');
const path = require('node:path');
const entriesRouter = require('./routes/entries.routes');
const tagsRouter = require('./routes/tags.routes');
const authRouter = require('./routes/auth.routes');
const profileRouter = require('./routes/profile.routes');
const uploadsRouter = require('./routes/uploads.routes');
const { sequelize } = require('./models');
const { ValidationError } = require('sequelize');
const jwt = require('jsonwebtoken');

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
  res.json({ message: 'Diary API is running' });
});

app.use('/entries', entriesRouter);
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

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token has expired' });
  }

  if (err instanceof jwt.JsonWebTokenError) {
    return res.status(401).json({ error: 'Invalid authorization token' });
  }

  if (err.status === 400) {
    return res.status(400).json({ error: err.message });
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
    app.listen(port, () => {
      console.log(`Diary API server is running on port ${port}`);
    });
  } catch (error) {
    console.error('Unable to connect to the database:', error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
