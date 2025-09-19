console.log('Starting test server...');

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.static('public'));

console.log('Server setup complete');

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  
  socket.on('play-with-bot', (playerName) => {
    console.log('Bot game requested by:', playerName);
    socket.emit('game-started', { gameId: 'test', playerNumber: 0, isBotGame: true });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, (err) => {
  if (err) {
    console.error('Error starting server:', err);
    process.exit(1);
  }
  console.log(`Test server running on port ${PORT}`);
});
