// Simple test script to check bot functionality
const fs = require('fs');

// Load dictionary
let dictionary = new Set();
try {
  const dictContent = fs.readFileSync('CSW24.txt', 'utf8');
  const words = dictContent.split('\n')
    .map(line => line.trim().split(' ')[0])
    .filter(word => word.length > 0 && /^[A-Z]+$/.test(word))
    .map(word => word.toUpperCase());
  dictionary = new Set(words);
  console.log(`Loaded ${dictionary.size} words from dictionary`);
} catch (error) {
  console.log('Error loading dictionary:', error.message);
}

// Test some simple 2-letter words
const testWords = ['AT', 'IT', 'IN', 'ON', 'AN', 'IS', 'AS', 'TO', 'OF', 'OR', 'IF', 'UP', 'GO', 'NO', 'SO', 'WE', 'ME', 'HE', 'BE', 'DO'];
console.log('\nTesting 2-letter words:');
testWords.forEach(word => {
  console.log(`${word}: ${dictionary.has(word) ? 'VALID' : 'INVALID'}`);
});

// Test some 3-letter words
const testWords3 = ['CAT', 'DOG', 'BAT', 'HAT', 'MAT', 'RAT', 'SIT', 'HIT', 'BIT', 'FIT'];
console.log('\nTesting 3-letter words:');
testWords3.forEach(word => {
  console.log(`${word}: ${dictionary.has(word) ? 'VALID' : 'INVALID'}`);
});
