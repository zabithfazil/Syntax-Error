const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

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

// Game state management
const games = new Map();
const waitingPlayers = [];
const players = new Map();
const botGames = new Map();

// Scrabble tile distribution and values
const TILE_DISTRIBUTION = {
  'A': { count: 9, value: 1 },
  'B': { count: 2, value: 3 },
  'C': { count: 2, value: 3 },
  'D': { count: 4, value: 2 },
  'E': { count: 12, value: 1 },
  'F': { count: 2, value: 4 },
  'G': { count: 3, value: 2 },
  'H': { count: 2, value: 4 },
  'I': { count: 9, value: 1 },
  'J': { count: 1, value: 8 },
  'K': { count: 1, value: 5 },
  'L': { count: 4, value: 1 },
  'M': { count: 2, value: 3 },
  'N': { count: 6, value: 1 },
  'O': { count: 8, value: 1 },
  'P': { count: 2, value: 3 },
  'Q': { count: 1, value: 10 },
  'R': { count: 6, value: 1 },
  'S': { count: 4, value: 1 },
  'T': { count: 6, value: 1 },
  'U': { count: 4, value: 1 },
  'V': { count: 2, value: 4 },
  'W': { count: 2, value: 4 },
  'X': { count: 1, value: 8 },
  'Y': { count: 2, value: 4 },
  'Z': { count: 1, value: 10 },
  'BLANK': { count: 2, value: 0 }
};

// Premium squares on the board (official Scrabble layout)
const PREMIUM_SQUARES = {
  // Triple Word (TW) - corners and middle edges
  '0-0': 'TW', '0-7': 'TW', '0-14': 'TW',
  '7-0': 'TW', '7-14': 'TW',
  '14-0': 'TW', '14-7': 'TW', '14-14': 'TW',
  
  // Double Word (DW) - diagonal pattern
  '1-1': 'DW', '1-13': 'DW', '2-2': 'DW', '2-12': 'DW',
  '3-3': 'DW', '3-11': 'DW', '4-4': 'DW', '4-10': 'DW',
  '10-4': 'DW', '10-10': 'DW', '11-3': 'DW', '11-11': 'DW',
  '12-2': 'DW', '12-12': 'DW', '13-1': 'DW', '13-13': 'DW',
  
  // Center star (Double Word)
  '7-7': 'DW',
  
  // Triple Letter (TL) - specific positions
  '1-5': 'TL', '1-9': 'TL', '5-1': 'TL', '5-5': 'TL',
  '5-9': 'TL', '5-13': 'TL', '9-1': 'TL', '9-5': 'TL',
  '9-9': 'TL', '9-13': 'TL', '13-5': 'TL', '13-9': 'TL',
  
  // Double Letter (DL) - specific positions
  '0-3': 'DL', '0-11': 'DL', '2-6': 'DL', '2-8': 'DL',
  '3-0': 'DL', '3-7': 'DL', '3-14': 'DL', '6-2': 'DL',
  '6-6': 'DL', '6-8': 'DL', '6-12': 'DL', '7-3': 'DL',
  '7-11': 'DL', '8-2': 'DL', '8-6': 'DL', '8-8': 'DL',
  '8-12': 'DL', '11-0': 'DL', '11-7': 'DL', '11-14': 'DL',
  '12-6': 'DL', '12-8': 'DL', '14-3': 'DL', '14-11': 'DL'
};

// Load dictionary
let dictionary = new Set();
console.log('Loading dictionary...');
try {
  if (!fs.existsSync('CSW24.txt')) {
    throw new Error('CSW24.txt file not found');
  }
  const dictContent = fs.readFileSync('CSW24.txt', 'utf8');
  const words = dictContent.split('\n')
    .map(line => line.trim().split(' ')[0])
    .filter(word => word.length > 0 && /^[A-Z]+$/.test(word))
    .map(word => word.toUpperCase());
  dictionary = new Set(words);
  console.log(`✓ Loaded ${dictionary.size} words from CSW24.txt dictionary`);
} catch (error) {
  console.log('⚠ Dictionary file not found or error loading, using basic word list');
  console.log('Error:', error.message);
  dictionary = new Set(['AT', 'IT', 'IN', 'ON', 'AN', 'IS', 'AS', 'TO', 'OF', 'OR', 'IF', 'UP', 'GO', 'NO', 'SO', 'WE', 'ME', 'HE', 'BE', 'DO', 'CAT', 'DOG', 'BAT', 'HAT', 'MAT', 'RAT', 'SIT', 'HIT', 'BIT', 'FIT']);
}

class ScrabbleGame {
  constructor(gameId, player1, player2) {
    this.gameId = gameId;
    this.players = [player1, player2];
    this.currentPlayer = Math.random() < 0.5 ? 0 : 1;
    this.board = Array(15).fill().map(() => Array(15).fill(null));
    this.tileBag = this.createTileBag();
    this.racks = [[], []];
    this.scores = [0, 0];
    this.gameOver = false;
    this.timers = [600, 600]; // 10 minutes in seconds
    this.timerInterval = null;
    this.lastMoveTime = Date.now();
    this.consecutivePasses = 0;
    
    // Deal initial tiles
    this.dealInitialTiles();
    this.startTimer();
  }

  createTileBag() {
    const bag = [];
    for (const [letter, data] of Object.entries(TILE_DISTRIBUTION)) {
      for (let i = 0; i < data.count; i++) {
        bag.push({ letter, value: data.value });
      }
    }
    return this.shuffleArray(bag);
  }

  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  dealInitialTiles() {
    for (let player = 0; player < 2; player++) {
      for (let i = 0; i < 7; i++) {
        this.racks[player].push(this.tileBag.pop());
      }
    }
  }

  startTimer() {
    this.timerInterval = setInterval(() => {
      const now = Date.now();
      const timePassed = Math.floor((now - this.lastMoveTime) / 1000);
      
      if (timePassed > 0) {
        this.timers[this.currentPlayer] -= timePassed;
        this.lastMoveTime = now;
        
        if (this.timers[this.currentPlayer] <= 0) {
          this.timers[this.currentPlayer] = 0;
          this.endGame(this.currentPlayer === 0 ? 1 : 0);
        }
        
        // Emit timer update to all players
        io.to(this.gameId).emit('timer-update', {
          timers: this.timers,
          currentPlayer: this.currentPlayer
        });
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  endGame(winner) {
    this.gameOver = true;
    this.stopTimer();
    
    // Calculate final scores
    for (let player = 0; player < 2; player++) {
      const remainingValue = this.racks[player].reduce((sum, tile) => sum + tile.value, 0);
      this.scores[player] -= remainingValue;
    }
    
    // Add remaining tiles to winner's score
    const loser = winner === 0 ? 1 : 0;
    const remainingValue = this.racks[loser].reduce((sum, tile) => sum + tile.value, 0);
    this.scores[winner] += remainingValue;
  }

  isValidMove(tiles, startRow, startCol, direction) {
    // Check if first move covers center
    if (this.isFirstMove()) {
      const centerRow = 7, centerCol = 7;
      let coversCenter = false;
      
      for (const tile of tiles) {
        if (direction === 'horizontal') {
          if (startRow === centerRow && tile.col >= centerCol && tile.col < centerCol + tiles.length) {
            coversCenter = true;
            break;
          }
        } else {
          if (startCol === centerCol && tile.row >= centerRow && tile.row < centerRow + tiles.length) {
            coversCenter = true;
            break;
          }
        }
      }
      
      if (!coversCenter) return false;
    }

    // Check if word connects to existing tiles
    if (!this.isFirstMove()) {
      let connects = false;
      for (const tile of tiles) {
        if (this.hasAdjacentTile(tile.row, tile.col)) {
          connects = true;
          break;
        }
      }
      if (!connects) return false;
    }

    // Check if all tiles are valid
    for (const tile of tiles) {
      if (tile.row < 0 || tile.row >= 15 || tile.col < 0 || tile.col >= 15) {
        return false;
      }
      if (this.board[tile.row][tile.col] !== null) {
        return false;
      }
    }

    // Check if all words formed are valid
    const words = this.getWordsFormed(tiles, startRow, startCol, direction);
    for (const word of words) {
      if (!dictionary.has(word)) {
        return false;
      }
    }

    return true;
  }

  isFirstMove() {
    return this.board.every(row => row.every(cell => cell === null));
  }

  hasAdjacentTile(row, col) {
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    return directions.some(([dr, dc]) => {
      const newRow = row + dr;
      const newCol = col + dc;
      return newRow >= 0 && newRow < 15 && newCol >= 0 && newCol < 15 && 
             this.board[newRow][newCol] !== null;
    });
  }

  getWordsFormed(tiles, startRow, startCol, direction) {
    const words = [];
    
    // Place tiles temporarily
    const originalBoard = this.board.map(row => [...row]);
    tiles.forEach(tile => {
      this.board[tile.row][tile.col] = tile;
    });

    // Get main word
    const mainWord = this.getWordAt(startRow, startCol, direction);
    if (mainWord.length > 1) {
      words.push(mainWord);
    }

    // Get cross words
    tiles.forEach(tile => {
      const crossDirection = direction === 'horizontal' ? 'vertical' : 'horizontal';
      const crossWord = this.getWordAt(tile.row, tile.col, crossDirection);
      if (crossWord.length > 1) {
        words.push(crossWord);
      }
    });

    // Restore board
    this.board = originalBoard;
    
    return words;
  }

  getWordAt(row, col, direction) {
    let word = '';
    let r = row, c = col;
    
    // Find start of word
    if (direction === 'horizontal') {
      while (c > 0 && this.board[r][c - 1] !== null) c--;
    } else {
      while (r > 0 && this.board[r - 1][c] !== null) r--;
    }
    
    // Build word
    while (r < 15 && c < 15 && this.board[r][c] !== null) {
      word += this.board[r][c].letter;
      if (direction === 'horizontal') c++;
      else r++;
    }
    
    return word;
  }

  calculateScore(tiles, startRow, startCol, direction) {
    let totalScore = 0;
    let wordMultiplier = 1;
    
    // Calculate score for the main word formed by the new tiles
    for (const tile of tiles) {
      let tileValue = tile.value;
      const square = `${tile.row}-${tile.col}`;
      
      if (PREMIUM_SQUARES[square]) {
        switch (PREMIUM_SQUARES[square]) {
          case 'DL':
            tileValue *= 2;
            break;
          case 'TL':
            tileValue *= 3;
            break;
          case 'DW':
            wordMultiplier *= 2;
            break;
          case 'TW':
            wordMultiplier *= 3;
            break;
        }
      }
      
      totalScore += tileValue;
    }
    
    // Apply word multiplier
    totalScore *= wordMultiplier;
    
    // Add scores for cross-words formed
    for (const tile of tiles) {
      const crossDirection = direction === 'horizontal' ? 'vertical' : 'horizontal';
      const crossWord = this.getWordAt(tile.row, tile.col, crossDirection);
      
      if (crossWord.length > 1) {
        // Calculate score for this cross-word
        let crossScore = 0;
        let crossWordMultiplier = 1;
        
        // Get all tiles in the cross-word
        const crossTiles = this.getTilesInWord(tile.row, tile.col, crossDirection);
        
        for (const crossTile of crossTiles) {
          let crossTileValue = crossTile.value;
          const crossSquare = `${crossTile.row}-${crossTile.col}`;
          
          if (PREMIUM_SQUARES[crossSquare]) {
            switch (PREMIUM_SQUARES[crossSquare]) {
              case 'DL':
                crossTileValue *= 2;
                break;
              case 'TL':
                crossTileValue *= 3;
                break;
              case 'DW':
                crossWordMultiplier *= 2;
                break;
              case 'TW':
                crossWordMultiplier *= 3;
                break;
            }
          }
          
          crossScore += crossTileValue;
        }
        
        totalScore += crossScore * crossWordMultiplier;
      }
    }
    
    // 50-point bonus for using all 7 tiles (Bingo)
    if (tiles.length === 7) {
      totalScore += 50;
    }
    
    return totalScore;
  }
  
  getTilesInWord(row, col, direction) {
    const tiles = [];
    let r = row, c = col;
    
    // Find start of word
    if (direction === 'horizontal') {
      while (c > 0 && this.board[r][c - 1] !== null) c--;
    } else {
      while (r > 0 && this.board[r - 1][c] !== null) r--;
    }
    
    // Collect all tiles in word
    while (r < 15 && c < 15 && this.board[r][c] !== null) {
      tiles.push(this.board[r][c]);
      if (direction === 'horizontal') c++;
      else r++;
    }
    
    return tiles;
  }

  makeMove(tiles, startRow, startCol, direction) {
    if (this.gameOver) return false;
    
    if (!this.isValidMove(tiles, startRow, startCol, direction)) {
      return false;
    }
    
    // Place tiles on board
    tiles.forEach(tile => {
      this.board[tile.row][tile.col] = tile;
    });
    
    // Calculate and add score
    const moveScore = this.calculateScore(tiles, startRow, startCol, direction);
    this.scores[this.currentPlayer] += moveScore;
    
    // Remove tiles from rack
    tiles.forEach(tile => {
      const rackIndex = this.racks[this.currentPlayer].findIndex(rackTile => 
        rackTile.letter === tile.letter
      );
      if (rackIndex !== -1) {
        this.racks[this.currentPlayer].splice(rackIndex, 1);
      }
    });
    
    // Draw new tiles
    while (this.racks[this.currentPlayer].length < 7 && this.tileBag.length > 0) {
      this.racks[this.currentPlayer].push(this.tileBag.pop());
    }
    
    // Switch turns
    this.currentPlayer = 1 - this.currentPlayer;
    this.lastMoveTime = Date.now();
    this.consecutivePasses = 0; // Reset consecutive passes on successful move
    
    // Check for game end
    if (this.tileBag.length === 0 && (this.racks[0].length === 0 || this.racks[1].length === 0)) {
      this.endGame(this.racks[0].length === 0 ? 0 : 1);
    }
    
    // Check for consecutive passes (both players pass twice in a row)
    if (this.consecutivePasses >= 4) {
      // Game ends, winner is player with highest score
      const winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.endGame(winner);
    }
    
    return true;
  }

  getGameState() {
    return {
      gameId: this.gameId,
      players: this.players,
      currentPlayer: this.currentPlayer,
      board: this.board,
      racks: this.racks,
      scores: this.scores,
      gameOver: this.gameOver,
      timers: this.timers,
      tileBagCount: this.tileBag.length
    };
  }
}

// Simple Bot AI
class SimpleBot {
  constructor(game) {
    this.game = game;
    this.botPlayerNumber = 1;
  }

  makeMove() {
    console.log('Bot making move...');
    const rack = this.game.racks[this.botPlayerNumber];
    console.log('Bot rack:', rack.map(t => t.letter).join(''));
    
    // Quick check: if it's the first move, place a word on the center
    if (this.game.isFirstMove()) {
      const centerRow = 7, centerCol = 7;
      
      // Try to place a simple 2-letter word starting from center
      for (let i = 0; i < rack.length; i++) {
        for (let j = i + 1; j < rack.length; j++) {
          const tile1 = rack[i];
          const tile2 = rack[j];
          
          // Try horizontal from center
          const tiles = [
            { ...tile1, row: centerRow, col: centerCol },
            { ...tile2, row: centerRow, col: centerCol + 1 }
          ];
          
          if (this.game.isValidMove(tiles, centerRow, centerCol, 'horizontal')) {
            console.log('Bot found first move horizontal:', tiles.map(t => t.letter).join(''));
            const success = this.game.makeMove(tiles, centerRow, centerCol, 'horizontal');
            if (success) return { action: 'move', success: true };
          }
          
          // Try vertical from center
          const tilesVert = [
            { ...tile1, row: centerRow, col: centerCol },
            { ...tile2, row: centerRow + 1, col: centerCol }
          ];
          
          if (this.game.isValidMove(tilesVert, centerRow, centerCol, 'vertical')) {
            console.log('Bot found first move vertical:', tilesVert.map(t => t.letter).join(''));
            const success = this.game.makeMove(tilesVert, centerRow, centerCol, 'vertical');
            if (success) return { action: 'move', success: true };
          }
        }
      }
    } else {
      // Not first move - try to connect to existing tiles
      const existingPositions = [];
      for (let row = 0; row < 15; row++) {
        for (let col = 0; col < 15; col++) {
          if (this.game.board[row][col] !== null) {
            existingPositions.push({ row, col });
          }
        }
      }
      
      // Try to place words near existing tiles (much faster)
      for (const pos of existingPositions.slice(0, 5)) { // Only check first 5 existing tiles
        for (let i = 0; i < rack.length; i++) {
          for (let j = i + 1; j < rack.length; j++) {
            const tile1 = rack[i];
            const tile2 = rack[j];
            
            // Try horizontal near existing tile
            for (let offset = -1; offset <= 1; offset++) {
              const row = pos.row + offset;
              const col = pos.col;
              
              if (row >= 0 && row < 15 && col >= 0 && col < 14) {
                const tiles = [
                  { ...tile1, row: row, col: col },
                  { ...tile2, row: row, col: col + 1 }
                ];
                
                if (this.game.isValidMove(tiles, row, col, 'horizontal')) {
                  console.log('Bot found horizontal word:', tiles.map(t => t.letter).join(''));
                  const success = this.game.makeMove(tiles, row, col, 'horizontal');
                  if (success) return { action: 'move', success: true };
                }
              }
            }
            
            // Try vertical near existing tile
            for (let offset = -1; offset <= 1; offset++) {
              const row = pos.row;
              const col = pos.col + offset;
              
              if (row >= 0 && row < 14 && col >= 0 && col < 15) {
                const tiles = [
                  { ...tile1, row: row, col: col },
                  { ...tile2, row: row + 1, col: col }
                ];
                
                if (this.game.isValidMove(tiles, row, col, 'vertical')) {
                  console.log('Bot found vertical word:', tiles.map(t => t.letter).join(''));
                  const success = this.game.makeMove(tiles, row, col, 'vertical');
                  if (success) return { action: 'move', success: true };
                }
              }
            }
          }
        }
      }
    }
    
    // If no word found, exchange tiles
    if (this.game.tileBag.length >= 2) {
      console.log('Bot exchanging tiles');
      const tilesToExchange = rack.slice(0, 2);
      tilesToExchange.forEach(tile => {
        const rackIndex = this.game.racks[this.botPlayerNumber].findIndex(rackTile => rackTile.letter === tile.letter);
        if (rackIndex !== -1) {
          this.game.racks[this.botPlayerNumber].splice(rackIndex, 1);
          if (this.game.tileBag.length > 0) {
            this.game.racks[this.botPlayerNumber].push(this.game.tileBag.pop());
          }
        }
      });
      
      this.game.currentPlayer = 1 - this.game.currentPlayer;
      this.game.lastMoveTime = Date.now();
      return { action: 'exchange', success: true };
    }
    
    // If can't exchange, pass
    console.log('Bot passing turn');
    this.game.consecutivePasses++;
    this.game.currentPlayer = 1 - this.game.currentPlayer;
    this.game.lastMoveTime = Date.now();
    return { action: 'pass', success: true };
  }
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  
  socket.on('join-lobby', (playerName) => {
    console.log('Player joined lobby:', playerName, socket.id);
    players.set(socket.id, { name: playerName, socketId: socket.id });
    
    if (waitingPlayers.length === 0) {
      waitingPlayers.push(socket.id);
      socket.emit('waiting-for-player');
      console.log('Player waiting for opponent');
    } else {
      const player1Id = waitingPlayers.shift();
      const gameId = `game_${Date.now()}`;
      console.log('Creating game:', gameId, 'with players:', player1Id, socket.id);
      
      const game = new ScrabbleGame(gameId, player1Id, socket.id);
      games.set(gameId, game);
      
      // Notify both players
      io.to(player1Id).emit('game-started', { gameId, playerNumber: 0 });
      io.to(socket.id).emit('game-started', { gameId, playerNumber: 1 });
      
      // Send initial game state
      const gameState = game.getGameState();
      console.log('Sending game state:', gameState);
      io.to(player1Id).emit('game-state', gameState);
      io.to(socket.id).emit('game-state', gameState);
      
      // Join both players to the game room
      socket.join(gameId);
      const player1Socket = io.sockets.sockets.get(player1Id);
      if (player1Socket) {
        player1Socket.join(gameId);
      }
    }
  });

  socket.on('play-with-bot', (playerName) => {
    console.log('Player wants to play with bot:', playerName, socket.id);
    const gameId = `bot_game_${Date.now()}`;
    
    const game = new ScrabbleGame(gameId, socket.id, 'BOT');
    const bot = new SimpleBot(game);
    botGames.set(gameId, { game, bot });
    
    socket.emit('game-started', { gameId, playerNumber: 0, isBotGame: true });
    
    // Send initial game state
    const gameState = game.getGameState();
    socket.emit('game-state', gameState);
    
    socket.join(gameId);
    console.log('Bot game created:', gameId);
  });
  
  socket.on('make-move', (data) => {
    console.log('Make move received:', data);
    
    // Check if it's a bot game
    const botGame = botGames.get(data.gameId);
    if (botGame) {
      const { game, bot } = botGame;
      const playerNumber = game.players.indexOf(socket.id);
      
      if (playerNumber !== game.currentPlayer) {
        console.log('Not player turn:', playerNumber, 'current:', game.currentPlayer);
        socket.emit('error', 'Not your turn');
        return;
      }
      
      // Handle pass turn (no tiles)
      if (!data.tiles || data.tiles.length === 0) {
        console.log('Player passed turn');
        game.consecutivePasses++;
        game.currentPlayer = 1 - game.currentPlayer;
        game.lastMoveTime = Date.now();
        socket.emit('game-state', game.getGameState());
        
        // Bot's turn
        setTimeout(() => {
          if (game.currentPlayer === bot.botPlayerNumber && !game.gameOver) {
            console.log('Bot turn starting...');
            const botMove = bot.makeMove();
            console.log('Bot move result:', botMove);
            socket.emit('game-state', game.getGameState());
          }
        }, 500);
        return;
      }
      
      const success = game.makeMove(data.tiles, data.startRow, data.startCol, data.direction);
      if (success) {
        console.log('Move successful');
        const gameState = game.getGameState();
        socket.emit('game-state', gameState);
        
        // Bot's turn
        setTimeout(() => {
          if (game.currentPlayer === bot.botPlayerNumber && !game.gameOver) {
            console.log('Bot turn starting...');
            const botMove = bot.makeMove();
            console.log('Bot move result:', botMove);
            socket.emit('game-state', game.getGameState());
          }
        }, 500);
      } else {
        console.log('Invalid move');
        socket.emit('error', 'Invalid move');
      }
      return;
    }
    
    // Regular multiplayer game
    const game = games.get(data.gameId);
    if (!game) {
      console.log('Game not found:', data.gameId);
      return;
    }
    
    const playerNumber = game.players.indexOf(socket.id);
    if (playerNumber !== game.currentPlayer) {
      console.log('Not player turn:', playerNumber, 'current:', game.currentPlayer);
      socket.emit('error', 'Not your turn');
      return;
    }
    
    // Handle pass turn (no tiles)
    if (!data.tiles || data.tiles.length === 0) {
      console.log('Player passed turn');
      game.consecutivePasses++;
      game.currentPlayer = 1 - game.currentPlayer;
      game.lastMoveTime = Date.now();
      io.to(data.gameId).emit('game-state', game.getGameState());
      return;
    }
    
    const success = game.makeMove(data.tiles, data.startRow, data.startCol, data.direction);
    if (success) {
      console.log('Move successful');
      const gameState = game.getGameState();
      io.to(data.gameId).emit('game-state', gameState);
    } else {
      console.log('Invalid move');
      socket.emit('error', 'Invalid move');
    }
  });
  
  socket.on('exchange-tiles', (data) => {
    // Check if it's a bot game
    const botGame = botGames.get(data.gameId);
    if (botGame) {
      const { game, bot } = botGame;
      const playerNumber = game.players.indexOf(socket.id);
      
      if (playerNumber !== game.currentPlayer) {
        socket.emit('error', 'Not your turn');
        return;
      }
      
      // Exchange tiles
      data.tilesToExchange.forEach(tileLetter => {
        const rackIndex = game.racks[playerNumber].findIndex(tile => tile.letter === tileLetter);
        if (rackIndex !== -1) {
          game.racks[playerNumber].splice(rackIndex, 1);
          if (game.tileBag.length > 0) {
            game.racks[playerNumber].push(game.tileBag.pop());
          }
        }
      });
      
      // Switch turns
      game.currentPlayer = 1 - game.currentPlayer;
      game.lastMoveTime = Date.now();
      
      const gameState = game.getGameState();
      socket.emit('game-state', gameState);
      
      // Bot's turn
      setTimeout(() => {
        if (game.currentPlayer === bot.botPlayerNumber && !game.gameOver) {
          console.log('Bot turn starting...');
          const botMove = bot.makeMove();
          console.log('Bot move result:', botMove);
          socket.emit('game-state', game.getGameState());
        }
      }, 1000);
      return;
    }
    
    // Regular multiplayer game
    const game = games.get(data.gameId);
    if (!game) return;
    
    const playerNumber = game.players.indexOf(socket.id);
    if (playerNumber !== game.currentPlayer) {
      socket.emit('error', 'Not your turn');
      return;
    }
    
    // Exchange tiles
    data.tilesToExchange.forEach(tileLetter => {
      const rackIndex = game.racks[playerNumber].findIndex(tile => tile.letter === tileLetter);
      if (rackIndex !== -1) {
        game.racks[playerNumber].splice(rackIndex, 1);
        if (game.tileBag.length > 0) {
          game.racks[playerNumber].push(game.tileBag.pop());
        }
      }
    });
    
    // Switch turns
    game.currentPlayer = 1 - game.currentPlayer;
    game.lastMoveTime = Date.now();
    
    const gameState = game.getGameState();
    io.to(data.gameId).emit('game-state', gameState);
  });
  
  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    players.delete(socket.id);
    
    // Remove from waiting list
    const waitingIndex = waitingPlayers.indexOf(socket.id);
    if (waitingIndex !== -1) {
      waitingPlayers.splice(waitingIndex, 1);
    }
    
    // Handle game disconnection
    for (const [gameId, game] of games.entries()) {
      const playerIndex = game.players.indexOf(socket.id);
      if (playerIndex !== -1) {
        // End game, other player wins
        game.endGame(1 - playerIndex);
        const gameState = game.getGameState();
        io.to(gameId).emit('game-state', gameState);
        games.delete(gameId);
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, (err) => {
  if (err) {
    console.error('Error starting server:', err);
    process.exit(1);
  }
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} to play Scrabble!`);
  console.log('Press Ctrl+C to stop the server');
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});
