const mongoose = require('mongoose');

async function connectMongo(uri = process.env.MONGO_URI) {
  const connectionString = uri?.trim();
  if (!connectionString) return false;

  await mongoose.connect(connectionString, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected successfully.');
  return true;
}

function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectMongo, isMongoConnected };
