require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const taskRoutes = require('./routes/taskRoutes');
const app = express();

app.use(cors());
app.use(express.json()); // built-in body parser
app.use('/api/tasks', taskRoutes);

const PORT = process.env.PORT || 5000;

app.get('/', (req, res) => {
  res.send('API Running');
});

const startServer = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not configured');
  }

  const mongoOptions = process.env.MONGO_AUTH_SOURCE
    ? { authSource: process.env.MONGO_AUTH_SOURCE }
    : {};

  await mongoose.connect(process.env.MONGO_URI, mongoOptions);
  console.log('MongoDB connected');
  app.listen(PORT, () => console.log(`Server started on port ${PORT}`));
};

startServer().catch((error) => {
  if (error.code === 18) {
    console.error(
      'MongoDB authentication failed. Verify the MONGO_URI username/password and set MONGO_AUTH_SOURCE to the database where the MongoDB user was created (often "admin").'
    );
  } else {
    console.error('Failed to start server:', error);
  }
  process.exitCode = 1;
});