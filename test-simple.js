console.log('Testing simple bot functionality...');

// Test basic dictionary loading
const fs = require('fs');
try {
  const dictContent = fs.readFileSync('CSW24.txt', 'utf8');
  const words = dictContent.split('\n')
    .map(line => line.trim().split(' ')[0])
    .filter(word => word.length > 0 && /^[A-Z]+$/.test(word))
    .map(word => word.toUpperCase());
  const dictionary = new Set(words);
  console.log(`✓ Loaded ${dictionary.size} words from dictionary`);
  
  // Test some common words
  const testWords = ['AT', 'IT', 'IN', 'ON', 'AN', 'IS', 'AS', 'TO', 'OF', 'OR', 'IF', 'UP', 'GO', 'NO', 'SO', 'WE', 'ME', 'HE', 'BE', 'DO'];
  console.log('Testing 2-letter words:');
  testWords.forEach(word => {
    console.log(`  ${word}: ${dictionary.has(word) ? 'VALID' : 'INVALID'}`);
  });
  
} catch (error) {
  console.log('Error:', error.message);
}
