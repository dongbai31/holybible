/**
 * copy-remaining.js
 *
 * Run this ONCE from the HolyBible project root to copy the remaining
 * files from LuminaVerse that couldn't be auto-copied (large files,
 * binary icons, locale JSONs, etc.).
 *
 * Usage: node scripts/copy-remaining.js
 */

const fs = require('fs');
const path = require('path');

const LU = 'D:/projects/LuminaVerse';
const HB = 'D:/projects/holybible';

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function copy(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  console.log(`  COPY ${path.relative(HB, dest)}`);
}

function copyDir(srcDir, destDir) {
  ensureDir(destDir);
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDir(src, dest);
    } else {
      copy(src, dest);
    }
  }
}

console.log('Copying remaining files from LuminaVerse to HolyBible...\n');

// 1. Bible app component (large file)
console.log('1. Bible app files:');
copy(`${LU}/src/App.tsx`, `${HB}/src/App.tsx`);
copy(`${LU}/src/app.css`, `${HB}/src/app.css`);

// 2. Classic verses data (large file)
console.log('2. Classic verses:');
copy(`${LU}/src/services/classicVersesData.ts`, `${HB}/src/services/classicVersesData.ts`);

// 3. Locale JSON files
console.log('3. Locale JSONs:');
copyDir(`${LU}/src/locales/lang`, `${HB}/src/locales/lang`);
copy(`${LU}/src/locales/locales.ts`, `${HB}/src/locales/locales.ts`);

// 4. Public assets
console.log('4. Public assets:');
copyDir(`${LU}/public/shared`, `${HB}/public/shared`);
copyDir(`${LU}/public/web`, `${HB}/public/web`);

// 5. Scripts
console.log('5. Scripts:');
copy(`${LU}/scripts/generate-seo-pages.js`, `${HB}/scripts/generate-seo-pages.js`);
copy(`${LU}/scripts/submit-indexnow.js`, `${HB}/scripts/submit-indexnow.js`);
copy(`${LU}/scripts/fix-bible-cache.html`, `${HB}/scripts/fix-bible-cache.html`);
copy(`${LU}/scripts/parse1000.js`, `${HB}/scripts/parse1000.js`);

console.log('\nDone! All remaining files copied.');
console.log('\nNow run: npm install && npm run dev');
