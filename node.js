// CHAOS SMP BACKEND (Node.js + Express + Socket.io)
// Simple full starter backend: admin panel, ranking, chat, guilds (basic)

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const SECRET = "chaos_secret_key_change_me";

// =====================
// DATABASE (SQLite)
// =====================
const db = new sqlite3.Database('./chaos.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT,
    nickname TEXT,
    kills INTEGER DEFAULT 0,
    points INTEGER DEFAULT 0,
    guild TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS guilds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    owner TEXT,
    members TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user TEXT,
    message TEXT,
    time INTEGER
  )`);
});

// =====================
// AUTH (ADMIN)
// =====================
app.post('/admin/login', (req, res) => {
  const { password } = req.body;

  if (password === "chaos123") {
    const token = jwt.sign({ role: 'admin' }, SECRET);
    return res.json({ token });
  }

  res.status(401).json({ error: "Wrong password" });
});

function auth(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.sendStatus(403);

  try {
    jwt.verify(token, SECRET);
    next();
  } catch {
    res.sendStatus(403);
  }
}

// =====================
// MINECRAFT PLAYER REGISTER / LOGIN
// =====================
app.post('/player/login', (req, res) => {
  const { uuid, nickname } = req.body;

  db.get("SELECT * FROM users WHERE uuid = ?", [uuid], (err, row) => {
    if (!row) {
      db.run("INSERT INTO users (uuid, nickname) VALUES (?, ?)", [uuid, nickname]);
    }
    res.json({ success: true });
  });
});

// =====================
// RANKING TOP PLAYERS
// =====================
app.get('/top', (req, res) => {
  db.all("SELECT nickname, kills, points FROM users ORDER BY points DESC LIMIT 10", (err, rows) => {
    res.json(rows);
  });
});

// =====================
// GUILDS SYSTEM
// =====================
app.post('/guild/create', (req, res) => {
  const { name, owner } = req.body;

  db.run("INSERT INTO guilds (name, owner, members) VALUES (?, ?, ?)", [name, owner, owner], () => {
    res.json({ success: true });
  });
});

app.post('/guild/join', (req, res) => {
  const { name, player } = req.body;

  db.get("SELECT members FROM guilds WHERE name = ?", [name], (err, row) => {
    if (!row) return res.status(404).json({ error: "No guild" });

    let members = row.members + "," + player;

    db.run("UPDATE guilds SET members = ? WHERE name = ?", [members, name]);
    res.json({ success: true });
  });
});

// =====================
// LIVE CHAT (Socket.io)
// =====================
io.on('connection', (socket) => {
  console.log('User connected');

  socket.on('message', (data) => {
    const msg = {
      user: data.user,
      message: data.message,
      time: Date.now()
    };

    db.run("INSERT INTO messages (user, message, time) VALUES (?, ?, ?)",
      [msg.user, msg.message, msg.time]);

    io.emit('message', msg);
  });
});

// =====================
// ANTI-CHEAT / WHITELIST (SIMPLE API)
// =====================
app.post('/whitelist/add', auth, (req, res) => {
  const { uuid } = req.body;
  db.run("INSERT OR IGNORE INTO users (uuid) VALUES (?)", [uuid]);
  res.json({ success: true });
});

// =====================
// START SERVER
// =====================
server.listen(3000, () => {
  console.log("Chaos SMP Backend running on port 3000");
});
