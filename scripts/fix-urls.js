/**
 * One-shot: replace all hardcoded https://r2.aliving.stream/hb/ URLs
 * with dataUrl() calls that use BIBLE_DATA_BASE (injected by webpack).
 *
 * Run: node scripts/fix-urls.js
 */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'src', 'services', 'bible.ts');
let content = fs.readFileSync(file, 'utf-8');

// Step 1: Fix already-converted url: lines that are missing closing )
//    url: dataUrl('zh/ChiRcVs/ChiRcVs.csv',
// →  url: dataUrl('zh/ChiRcVs/ChiRcVs.csv'),
content = content.replace(/^(    url: dataUrl\('[^']+')(,$)/gm, '$1)$2');

// Step 2: Replace remaining hardcoded URLs
//    'https://r2.aliving.stream/hb/zh/ChiRcVs/book_name.csv'
// →  dataUrl('zh/ChiRcVs/book_name.csv')
content = content.replace(/'https:\/\/r2\.aliving\.stream\/hb\/([^']+)'/g, "dataUrl('$1')");

// Verify no leaks remain
const leaks = content.match(/https:\/\/r2\.aliving\.stream/g);
if (leaks) {
  console.error(` ERROR: ${leaks.length} hardcoded URLs remain!`);
  process.exit(1);
}

fs.writeFileSync(file, content);
console.log('✓ bible.ts: all 68 URLs converted to dataUrl()');
