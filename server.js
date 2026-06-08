const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = 3000;

const server = http.createServer((req, res) => {
  if (req.url === "/" || req.url === "/index.html") {
    const file = fs.readFileSync(path.join(__dirname, "public", "index.html"));
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(file);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

const wss = new WebSocketServer({ server });

const clients = new Map(); // ws -> { username, color }

const COLORS = [
  "#e74c3c", "#3498db", "#2ecc71", "#f39c12",
  "#9b59b6", "#1abc9c", "#e67e22", "#e91e63",
];
let colorIndex = 0;

function broadcast(data, exclude = null) {
  const msg = JSON.stringify(data);
  for (const [client] of clients) {
    if (client !== exclude && client.readyState === 1) {
      client.send(msg);
    }
  }
}

function broadcastAll(data) {
  const msg = JSON.stringify(data);
  for (const [client] of clients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

function userList() {
  return [...clients.values()].map((u) => ({ username: u.username, color: u.color }));
}

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    if (data.type === "join") {
      const username = String(data.username || "Anónimo").trim().slice(0, 20);
      const color = COLORS[colorIndex % COLORS.length];
      colorIndex++;

      clients.set(ws, { username, color });

      // Confirmar al usuario su info
      ws.send(JSON.stringify({ type: "welcome", username, color }));

      // Notificar a todos
      broadcastAll({ type: "system", text: `${username} se unió al chat`, users: userList() });
    }

    if (data.type === "message") {
      const user = clients.get(ws);
      if (!user) return;

      const text = String(data.text || "").trim().slice(0, 500);
      if (!text) return;

      broadcastAll({
        type: "message",
        username: user.username,
        color: user.color,
        text,
        time: new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
      });
    }
  });

  ws.on("close", () => {
    const user = clients.get(ws);
    if (user) {
      clients.delete(ws);
      broadcastAll({ type: "system", text: `${user.username} salió del chat`, users: userList() });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Chat corriendo en http://localhost:${PORT}`);
});
