# Scrabble Game

A fully functional two-player Scrabble game with both human vs human and human vs bot modes.

## Features

✅ **Complete Scrabble Implementation**

- 15×15 game board with official premium squares
- 100 tiles with correct distribution and point values
- Center star (Double Word) that must be covered on first move
- Premium squares: Double Letter (DL), Triple Letter (TL), Double Word (DW), Triple Word (TW)

✅ **Game Mechanics**

- Word validation using CSW24 dictionary (280,000+ words)
- Proper scoring with letter and word multipliers
- Cross-word formation and scoring
- 50-point Bingo bonus for using all 7 tiles
- Tile exchange and pass turn options
- 10-minute timer per player

✅ **Game Modes**

- **Human vs Human**: Two players can play against each other
- **Human vs Bot**: Play against an AI opponent that finds valid words

✅ **Game End Conditions**

- Bag is empty AND one player plays their last tile
- Both players pass twice in a row
- Player's timer runs out

✅ **Final Scoring**

- Subtract leftover tile points from each player's total
- Add those leftover points to the score of the player who finished all tiles

## How to Play

### Setup

1. Run `npm install` to install dependencies
2. Run `npm start` to start the server
3. Open http://localhost:3000 in your browser

### Playing the Game

1. **Enter your name** and choose:

   - **Play vs Human**: Wait for another player to join
   - **Play vs Bot**: Start immediately against the AI

2. **On your turn:**

   - Click on the board to select a starting position
   - Click tiles from your rack to place them
   - Press Enter to submit your word
   - Use Exchange to swap tiles
   - Use Pass to skip your turn

3. **Scoring:**

   - Each letter has a point value
   - Premium squares multiply letter or word scores
   - Use all 7 tiles for a 50-point Bingo bonus

4. **Winning:**
   - Highest score when the game ends wins!

## Controls

- **Click board**: Select starting position
- **Click tiles**: Add to current word
- **Enter**: Submit word
- **X**: Exchange tiles
- **Escape**: Clear current move

## Technical Details

- **Backend**: Node.js with Express and Socket.io
- **Frontend**: Vanilla JavaScript with modern CSS
- **Dictionary**: CSW24 (Collins Scrabble Words 2024)
- **Real-time**: WebSocket communication for multiplayer

## Bot AI

The bot opponent:

- Finds valid words from its rack
- Considers premium square bonuses
- Makes moves within 1 second
- Exchanges tiles when no valid words found
- Passes when no moves possible

Enjoy playing Scrabble! 🎯
