const dns = require('dns');

// Указываем DNS-серверы до подключения Mongoose
dns.setServers(['1.1.1.1', '8.8.8.8']);

const mongoose = require('mongoose');

async function connectMongo(uri = process.env.MONGO_URI) {
  const connectionString = uri?.trim();

  if (!connectionString) return false;

  await mongoose.connect(connectionString, {
    serverSelectionTimeoutMS: 15000
  });

  console.log('MongoDB connected successfully.');
  return true;
}

function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectMongo, isMongoConnected };