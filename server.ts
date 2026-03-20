import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize SQLite lazily or handle failure
  let db: any = null;
  const initDb = async () => {
    try {
      db = await open({
        filename: path.join(__dirname, 'cattle_pro.db'),
        driver: sqlite3.Database
      });
      await db.exec(`
        CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT, role TEXT);
        CREATE TABLE IF NOT EXISTS cattle (id INTEGER PRIMARY KEY AUTOINCREMENT, tag_id TEXT UNIQUE, name TEXT, age INTEGER, breed TEXT, gender TEXT, weight REAL, health_status TEXT, vaccination_status TEXT, feeding_schedule TEXT, status TEXT DEFAULT 'active');
        CREATE TABLE IF NOT EXISTS health_records (id INTEGER PRIMARY KEY AUTOINCREMENT, cattle_id INTEGER, disease TEXT, symptoms TEXT, treatment TEXT, medicine TEXT, date TEXT, FOREIGN KEY(cattle_id) REFERENCES cattle(id));
        CREATE TABLE IF NOT EXISTS finance (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, category TEXT, amount REAL, description TEXT, date TEXT);
        CREATE TABLE IF NOT EXISTS partners (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, investment REAL, share_percentage REAL, status TEXT DEFAULT 'active');
        CREATE TABLE IF NOT EXISTS employees (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, role TEXT, salary REAL, advance_balance REAL DEFAULT 0);
      `);
      const admin = await db.get('SELECT * FROM users WHERE username = ?', ['admin']);
      if (!admin) {
        await db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', ['admin', 'admin123', 'Admin']);
      }
      console.log('Database initialized');
    } catch (err) {
      console.error('Database init error:', err);
    }
  };

  // Start DB init in background
  initDb();

  // API Routes
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/login', async (req, res) => {
    if (!db) return res.status(503).json({ message: 'Database initializing' });
    const { username, password } = req.body;
    const user = await db.get('SELECT * FROM users WHERE username = ? AND password = ?', [username, password]);
    if (user) res.json({ success: true, user: { username: user.username, role: user.role } });
    else res.status(401).json({ success: false, message: 'Invalid credentials' });
  });

  app.get('/api/cattle', async (req, res) => {
    if (!db) return res.json([]);
    const cattle = await db.all('SELECT * FROM cattle WHERE status = "active"');
    res.json(cattle);
  });

  app.post('/api/cattle', async (req, res) => {
    if (!db) return res.status(503).json({ message: 'Database initializing' });
    const { tag_id, name, age, breed, gender, weight, health_status, vaccination_status, feeding_schedule } = req.body;
    await db.run(
      'INSERT INTO cattle (tag_id, name, age, breed, gender, weight, health_status, vaccination_status, feeding_schedule) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [tag_id, name, age, breed, gender, weight, health_status, vaccination_status, feeding_schedule]
    );
    res.json({ success: true });
  });

  // Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
