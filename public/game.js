class ScrabbleClient {
    constructor() {
        this.socket = io();
        this.gameState = null;
        this.playerNumber = null;
        this.gameId = null;
        this.currentMove = {
            tiles: [],
            startRow: null,
            startCol: null,
            direction: null
        };
        this.selectedTiles = new Set();
        this.isExchanging = false;
        
        this.initializeEventListeners();
        this.initializeSocketListeners();
    }

    initializeEventListeners() {
        // Lobby events
        document.getElementById('joinGame').addEventListener('click', () => {
            const playerName = document.getElementById('playerName').value.trim();
            if (playerName) {
                this.socket.emit('join-lobby', playerName);
            }
        });

        document.getElementById('playWithBot').addEventListener('click', () => {
            const playerName = document.getElementById('playerName').value.trim();
            if (playerName) {
                this.socket.emit('play-with-bot', playerName);
            }
        });

        document.getElementById('playerName').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('joinGame').click();
            }
        });

        // Game control events
        document.getElementById('shuffleRack').addEventListener('click', () => {
            this.shuffleRack();
        });

        document.getElementById('exchangeTiles').addEventListener('click', () => {
            this.startExchange();
        });

        document.getElementById('passTurn').addEventListener('click', () => {
            this.showPassModal();
        });

        // Modal events
        document.getElementById('confirmExchange').addEventListener('click', () => {
            this.confirmExchange();
        });

        document.getElementById('cancelExchange').addEventListener('click', () => {
            this.cancelExchange();
        });

        document.getElementById('confirmPass').addEventListener('click', () => {
            this.confirmPass();
        });

        document.getElementById('cancelPass').addEventListener('click', () => {
            this.cancelPass();
        });

        // Keyboard events
        document.addEventListener('keydown', (e) => {
            this.handleKeyPress(e);
        });
    }

    initializeSocketListeners() {
        this.socket.on('connect', () => {
            console.log('Connected to server');
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
        });

        this.socket.on('waiting-for-player', () => {
            console.log('Waiting for player');
            document.getElementById('waitingMessage').classList.remove('hidden');
        });

        this.socket.on('game-started', (data) => {
            console.log('Game started:', data);
            this.playerNumber = data.playerNumber;
            this.gameId = data.gameId;
            this.isBotGame = data.isBotGame || false;
            this.showGameScreen();
        });

        this.socket.on('game-state', (state) => {
            console.log('Game state received:', state);
            this.gameState = state;
            this.updateGameDisplay();
        });

        this.socket.on('error', (message) => {
            console.log('Error:', message);
            this.showError(message);
        });

        this.socket.on('timer-update', (data) => {
            if (this.gameState) {
                this.gameState.timers = data.timers;
                this.gameState.currentPlayer = data.currentPlayer;
                this.updateTimers();
            }
        });
    }

    showGameScreen() {
        document.getElementById('lobby').classList.add('hidden');
        document.getElementById('game').classList.remove('hidden');
        this.initializeBoard();
        console.log('Game screen shown, player number:', this.playerNumber);
    }

    initializeBoard() {
        const board = document.getElementById('board');
        board.innerHTML = '';

        // Premium squares configuration (official Scrabble layout)
        const premiumSquares = {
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

        for (let row = 0; row < 15; row++) {
            for (let col = 0; col < 15; col++) {
                const cell = document.createElement('div');
                cell.className = 'board-cell';
                cell.dataset.row = row;
                cell.dataset.col = col;

                const squareKey = `${row}-${col}`;
                if (premiumSquares[squareKey]) {
                    cell.classList.add(this.getPremiumClass(premiumSquares[squareKey]));
                }

                if (row === 7 && col === 7) {
                    cell.classList.add('center-star');
                }

                cell.addEventListener('click', () => {
                    this.handleBoardClick(row, col);
                });

                board.appendChild(cell);
            }
        }
    }

    getPremiumClass(type) {
        switch (type) {
            case 'DL': return 'double-letter';
            case 'TL': return 'triple-letter';
            case 'DW': return 'double-word';
            case 'TW': return 'triple-word';
            default: return '';
        }
    }

    updateGameDisplay() {
        if (!this.gameState) return;

        // Update board
        this.updateBoard();

        // Update player info
        this.updatePlayerInfo();

        // Update tile rack
        this.updateTileRack();

        // Update game status
        this.updateGameStatus();

        // Update timers
        this.updateTimers();
    }

    updateBoard() {
        const cells = document.querySelectorAll('.board-cell');
        cells.forEach(cell => {
            const row = parseInt(cell.dataset.row);
            const col = parseInt(cell.dataset.col);
            const tile = this.gameState.board[row][col];

            cell.classList.remove('occupied', 'selected');
            cell.textContent = '';

            if (tile) {
                cell.classList.add('occupied');
                cell.textContent = tile.letter;
            }
        });
    }

    updatePlayerInfo() {
        const players = document.querySelectorAll('.player');
        players.forEach((playerEl, index) => {
            const player = this.gameState.players[index];
            let playerName;
            
            if (this.isBotGame && index === 1) {
                playerName = 'Bot';
            } else if (player) {
                playerName = `Player ${index + 1}`;
            } else {
                playerName = 'Waiting...';
            }
            
            const score = this.gameState.scores[index] || 0;

            playerEl.querySelector('.player-name').textContent = playerName;
            playerEl.querySelector('.player-score').textContent = score;

            if (index === this.gameState.currentPlayer) {
                playerEl.classList.add('current');
            } else {
                playerEl.classList.remove('current');
            }
        });
    }

    updateTileRack() {
        const rack = document.getElementById('rack');
        rack.innerHTML = '';

        if (this.gameState && this.gameState.racks && this.gameState.racks[this.playerNumber]) {
            console.log('Updating rack for player', this.playerNumber, ':', this.gameState.racks[this.playerNumber]);
            this.gameState.racks[this.playerNumber].forEach((tile, index) => {
                const tileEl = document.createElement('div');
                tileEl.className = 'rack-tile';
                tileEl.textContent = tile.letter;
                tileEl.dataset.tileIndex = index;
                tileEl.dataset.letter = tile.letter;

                if (tile.letter === 'BLANK') {
                    tileEl.classList.add('blank');
                    tileEl.textContent = '?';
                }

                tileEl.addEventListener('click', () => {
                    this.handleTileClick(tileEl, tile);
                });

                tileEl.addEventListener('dragstart', (e) => {
                    e.dataTransfer.setData('text/plain', index);
                    tileEl.classList.add('dragging');
                });

                tileEl.addEventListener('dragend', () => {
                    tileEl.classList.remove('dragging');
                });

                rack.appendChild(tileEl);
            });
        } else {
            console.log('No rack data for player', this.playerNumber);
        }
    }

    updateGameStatus() {
        const statusEl = document.getElementById('gameStatus');
        const currentWordEl = document.getElementById('currentWord');
        const wordScoreEl = document.getElementById('wordScore');

        if (this.gameState.gameOver) {
            statusEl.textContent = 'Game Over!';
            currentWordEl.textContent = '';
            wordScoreEl.textContent = 'Score: 0';
        } else if (this.gameState.currentPlayer === this.playerNumber) {
            statusEl.textContent = 'Your turn';
        } else {
            if (this.isBotGame && this.gameState.currentPlayer === 1) {
                statusEl.textContent = 'Bot is thinking...';
            } else {
                statusEl.textContent = 'Opponent\'s turn';
            }
        }

        // Update current word display
        if (this.currentMove.tiles.length > 0) {
            const word = this.currentMove.tiles.map(tile => tile.letter).join('');
            currentWordEl.textContent = `Current word: ${word}`;
            wordScoreEl.textContent = `Score: ${this.calculateCurrentScore()}`;
        } else {
            currentWordEl.textContent = '';
            wordScoreEl.textContent = 'Score: 0';
        }
    }

    updateTimers() {
        const timer1 = document.getElementById('timer1');
        const timer2 = document.getElementById('timer2');

        const formatTime = (seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        timer1.textContent = formatTime(this.gameState.timers[0]);
        timer2.textContent = formatTime(this.gameState.timers[1]);

        // Add warning class for low time
        timer1.classList.toggle('warning', this.gameState.timers[0] < 60);
        timer2.classList.toggle('warning', this.gameState.timers[1] < 60);
    }

    handleBoardClick(row, col) {
        if (this.gameState.gameOver || this.gameState.currentPlayer !== this.playerNumber) {
            return;
        }

        // If no tiles selected, set starting position
        if (this.currentMove.tiles.length === 0) {
            this.currentMove.startRow = row;
            this.currentMove.startCol = col;
            this.currentMove.direction = 'horizontal'; // Default to horizontal
            this.updateBoardSelection();
        } else {
            // Toggle direction
            this.currentMove.direction = this.currentMove.direction === 'horizontal' ? 'vertical' : 'horizontal';
            this.updateBoardSelection();
        }
    }

    updateBoardSelection() {
        // Clear previous selection
        document.querySelectorAll('.board-cell.selected').forEach(cell => {
            cell.classList.remove('selected');
        });

        // Highlight current path
        if (this.currentMove.tiles.length > 0) {
            const { startRow, startCol, direction } = this.currentMove;
            for (let i = 0; i < this.currentMove.tiles.length; i++) {
                const row = direction === 'horizontal' ? startRow : startRow + i;
                const col = direction === 'horizontal' ? startCol + i : startCol;
                
                if (row >= 0 && row < 15 && col >= 0 && col < 15) {
                    const cell = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
                    if (cell && !cell.classList.contains('occupied')) {
                        cell.classList.add('selected');
                    }
                }
            }
        }
    }

    handleTileClick(tileEl, tile) {
        if (this.gameState.gameOver || this.gameState.currentPlayer !== this.playerNumber) {
            console.log('Not your turn or game over');
            return;
        }

        if (this.isExchanging) {
            tileEl.classList.toggle('selected');
            if (tileEl.classList.contains('selected')) {
                this.selectedTiles.add(tile.letter);
            } else {
                this.selectedTiles.delete(tile.letter);
            }
            return;
        }

        // Add tile to current move
        if (this.currentMove.startRow !== null && this.currentMove.startCol !== null) {
            const nextPosition = this.getNextPosition();
            if (nextPosition) {
                this.currentMove.tiles.push({
                    ...tile,
                    row: nextPosition.row,
                    col: nextPosition.col
                });
                this.updateBoardSelection();
                this.updateGameStatus();
                console.log('Added tile to move:', tile.letter, 'at', nextPosition);
            } else {
                console.log('No valid position for tile');
            }
        } else {
            console.log('Please select a starting position first');
        }
    }

    getNextPosition() {
        const { startRow, startCol, direction, tiles } = this.currentMove;
        const nextIndex = tiles.length;
        
        let row, col;
        if (direction === 'horizontal') {
            row = startRow;
            col = startCol + nextIndex;
        } else {
            row = startRow + nextIndex;
            col = startCol;
        }

        // Check if position is valid and not occupied
        if (row >= 0 && row < 15 && col >= 0 && col < 15) {
            const cell = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
            if (cell && !cell.classList.contains('occupied')) {
                return { row, col };
            }
        }

        return null;
    }

    handleKeyPress(e) {
        if (this.gameState.gameOver || this.gameState.currentPlayer !== this.playerNumber) {
            return;
        }

        if (e.key === 'Enter') {
            this.submitMove();
        } else if (e.key === 'x' || e.key === 'X') {
            if (this.currentMove.tiles.length === 0) {
                this.startExchange();
            }
        } else if (e.key === 'Escape') {
            this.clearCurrentMove();
        }
    }

    submitMove() {
        if (!this.gameId) {
            this.showError('Not connected to a game');
            return;
        }

        if (this.currentMove.tiles.length === 0) {
            this.showPassModal();
            return;
        }

        if (this.currentMove.startRow === null || this.currentMove.startCol === null) {
            this.showError('Please click on a starting position first');
            return;
        }

        console.log('Submitting move:', this.currentMove);
        this.socket.emit('make-move', {
            gameId: this.gameId,
            tiles: this.currentMove.tiles,
            startRow: this.currentMove.startRow,
            startCol: this.currentMove.startCol,
            direction: this.currentMove.direction
        });

        this.clearCurrentMove();
    }

    clearCurrentMove() {
        this.currentMove = {
            tiles: [],
            startRow: null,
            startCol: null,
            direction: null
        };
        this.updateBoardSelection();
        this.updateGameStatus();
    }

    calculateCurrentScore() {
        // Simple score calculation for display
        let score = 0;
        this.currentMove.tiles.forEach(tile => {
            score += tile.value || 0;
        });
        return score;
    }

    shuffleRack() {
        if (this.gameState && this.gameState.racks && this.gameState.racks[this.playerNumber]) {
            const rack = this.gameState.racks[this.playerNumber];
            for (let i = rack.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [rack[i], rack[j]] = [rack[j], rack[i]];
            }
            this.updateTileRack();
            console.log('Rack shuffled');
        } else {
            console.log('Cannot shuffle - no rack data');
        }
    }

    startExchange() {
        this.isExchanging = true;
        this.selectedTiles.clear();
        this.showExchangeModal();
    }

    showExchangeModal() {
        const modal = document.getElementById('exchangeModal');
        const exchangeRack = document.getElementById('exchangeRack');
        
        exchangeRack.innerHTML = '';
        
        if (this.gameState && this.gameState.racks[this.playerNumber]) {
            this.gameState.racks[this.playerNumber].forEach((tile, index) => {
                const tileEl = document.createElement('div');
                tileEl.className = 'rack-tile';
                tileEl.textContent = tile.letter;
                tileEl.dataset.tileIndex = index;
                tileEl.dataset.letter = tile.letter;

                if (tile.letter === 'BLANK') {
                    tileEl.classList.add('blank');
                    tileEl.textContent = '?';
                }

                tileEl.addEventListener('click', () => {
                    tileEl.classList.toggle('selected');
                    if (tileEl.classList.contains('selected')) {
                        this.selectedTiles.add(tile.letter);
                    } else {
                        this.selectedTiles.delete(tile.letter);
                    }
                });

                exchangeRack.appendChild(tileEl);
            });
        }

        modal.classList.remove('hidden');
    }

    confirmExchange() {
        if (!this.gameId) {
            this.showError('Not connected to a game');
            return;
        }

        if (this.selectedTiles.size === 0) {
            this.showError('Please select tiles to exchange');
            return;
        }

        console.log('Exchanging tiles:', Array.from(this.selectedTiles));
        this.socket.emit('exchange-tiles', {
            gameId: this.gameId,
            tilesToExchange: Array.from(this.selectedTiles)
        });

        this.cancelExchange();
    }

    cancelExchange() {
        this.isExchanging = false;
        this.selectedTiles.clear();
        document.getElementById('exchangeModal').classList.add('hidden');
    }

    showPassModal() {
        document.getElementById('passModal').classList.remove('hidden');
    }

    confirmPass() {
        if (!this.gameId) {
            this.showError('Not connected to a game');
            return;
        }

        console.log('Passing turn');
        this.socket.emit('make-move', {
            gameId: this.gameId,
            tiles: [],
            startRow: null,
            startCol: null,
            direction: null
        });
        this.cancelPass();
    }

    cancelPass() {
        document.getElementById('passModal').classList.add('hidden');
    }

    showError(message) {
        const errorEl = document.getElementById('errorMessage');
        errorEl.textContent = message;
        errorEl.classList.remove('hidden');
        
        setTimeout(() => {
            errorEl.classList.add('hidden');
        }, 3000);
    }
}

// Initialize the game when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new ScrabbleClient();
});
