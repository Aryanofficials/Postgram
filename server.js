require('dotenv').config();

const path = require('path');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');

const connectDB = require('./config/db');
const seedDatabaseIfEmpty = require('./utils/seed');
const { attachUser } = require('./middleware/auth');
const pageController = require('./controllers/pageController');

const routes = require('./routes');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.set('io', io);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Dynamic XML sitemap (includes all public profiles, posts, about, contact)
app.get('/sitemap.xml', pageController.getSitemap);

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(attachUser);

app.use('/', routes);

// 404 fallback
app.use((req, res) => {
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(404).json({ error: 'API route not found.' });
  }
  return res.status(404).render('error', {
    title: '404 — AURA',
    message: 'Page not found. Bro wandered off the map.',
  });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err.message);
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(500).json({ error: err.message || 'Internal server error.' });
  }
  return res.status(500).render('error', {
    title: 'Error — AURA',
    message: err.message || 'Something broke on the server.',
  });
});

io.on('connection', (socket) => {
  socket.on('disconnect', () => {});
});

const PORT = process.env.PORT || 3000;

async function start() {
  try {
    await connectDB();
    await seedDatabaseIfEmpty();
    server.listen(PORT, () => {
      console.log(`🔥 AURA server live at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Fatal startup failure:', err.message);
    process.exit(1);
  }
}

start();
