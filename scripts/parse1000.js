// Parse 1000.md and generate classicVersesData.ts
const fs = require('fs');
const path = require('path');

// Chinese book abbreviation → English book_id (from KJV book_name.csv)
const BOOK_MAP = {
  // OT
  '创': 'Genesis', '出': 'Exodus', '利': 'Leviticus', '民': 'Numbers', '申': 'Deuteronomy',
  '书': 'Joshua', '士': 'Judges', '得': 'Ruth', '撒上': 'I Samuel', '撒下': 'II Samuel',
  '王上': 'I Kings', '王下': 'II Kings', '代上': 'I Chronicles', '代下': 'II Chronicles',
  '拉': 'Ezra', '尼': 'Nehemiah', '斯': 'Esther', '伯': 'Job',
  '诗': 'Psalms', '箴': 'Proverbs', '传': 'Ecclesiastes', '歌': 'Song of Solomon',
  '赛': 'Isaiah', '耶': 'Jeremiah', '哀': 'Lamentations', '结': 'Ezekiel', '但': 'Daniel',
  '何': 'Hosea', '珥': 'Joel', '摩': 'Amos', '俄': 'Obadiah', '拿': 'Jonah',
  '弥': 'Micah', '鸿': 'Nahum', '哈': 'Habakkuk', '番': 'Zephaniah', '该': 'Haggai',
  '亚': 'Zechariah', '玛': 'Malachi',
  // NT
  '太': 'Matthew', '可': 'Mark', '路': 'Luke', '约': 'John', '徒': 'Acts',
  '罗': 'Romans', '林前': 'I Corinthians', '林后': 'II Corinthians', '加': 'Galatians', '弗': 'Ephesians',
  '腓': 'Philippians', '西': 'Colossians', '帖前': 'I Thessalonians', '帖后': 'II Thessalonians',
  '提前': 'I Timothy', '提后': 'II Timothy', '多': 'Titus', '门': 'Philemon', '来': 'Hebrews',
  '雅': 'James', '彼前': 'I Peter', '彼后': 'II Peter',
  '约壹': 'I John', '约贰': 'II John', '约叁': 'III John', '犹': 'Jude', '启': 'Revelation of John',
};

// Chinese numeral → integer (for chapter numbers)
function chineseToInt(s) {
  const map = {
    '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
    '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
    '百': 100,
  };
  let result = 0;
  let current = 0;
  let hasHundred = false;
  for (const ch of s) {
    if (ch === '百') {
      result += (current || 1) * 100;
      current = 0;
      hasHundred = true;
    } else if (ch === '十') {
      result += (current || 1) * 10;
      current = 0;
    } else if (ch === '零') {
      // zero digit, just skip (e.g. 一百零三 = 103)
      continue;
    } else {
      current = map[ch] || 0;
    }
  }
  result += current;
  return result;
}

// Book abbreviations sorted by length (longest first) for greedy matching
const BOOK_KEYS = Object.keys(BOOK_MAP).sort((a, b) => b.length - a.length);

// Chinese numeral start characters (for chapter boundary detection)
const CN_NUM_START = new Set(['一','二','三','四','五','六','七','八','九','十','百','零']);

// Strip 上/下/中 suffix from verse number, return { verse, suffix }
function stripVerseSuffix(s) {
  const m = s.match(/^(\d+)([上下中])?$/);
  if (m) return { verse: parseInt(m[1], 10), suffix: m[2] || '' };
  return { verse: parseInt(s, 10), suffix: '' };
}

// Parse a full reference like "提前二4" or "提后三16" into { bookId, chapter, verse }
function parseFullRef(raw) {
  let bookId = '';
  let abbrev = '';
  for (const key of BOOK_KEYS) {
    if (raw.startsWith(key)) {
      bookId = BOOK_MAP[key];
      abbrev = key;
      break;
    }
  }
  if (!bookId) return null;

  const rest = raw.slice(abbrev.length);

  // Find where Chinese chapter numeral ends and Arabic verse begins
  let chapterEnd = 0;
  while (chapterEnd < rest.length && CN_NUM_START.has(rest[chapterEnd])) {
    chapterEnd++;
  }

  const chapterStr = rest.slice(0, chapterEnd);
  const versePart = rest.slice(chapterEnd).split('~')[0];
  const { verse } = stripVerseSuffix(versePart);
  const chapter = chineseToInt(chapterStr);

  if (isNaN(chapter) || isNaN(verse)) {
    console.warn('Parse error:', raw, '→', { chapterStr, versePart });
    return null;
  }

  return { book: bookId, chapter: String(chapter), verse: String(verse) };
}

// Parse a partial reference (just verse or chapter+verse) inheriting context
function parsePartialRef(raw, prevBook, prevChapter) {
  // Try as full ref first
  const full = parseFullRef(raw);
  if (full) return full;

  // Check if it starts with Chinese numeral (chapter+verse only, no book)
  let chapterEnd = 0;
  while (chapterEnd < raw.length && CN_NUM_START.has(raw[chapterEnd])) {
    chapterEnd++;
  }

  if (chapterEnd > 0) {
    // Has chapter prefix: "八5" inheriting book only
    const chapterStr = raw.slice(0, chapterEnd);
    const versePart = raw.slice(chapterEnd).split('~')[0];
    const { verse } = stripVerseSuffix(versePart);
    const chapter = chineseToInt(chapterStr);
    if (!isNaN(chapter) && !isNaN(verse)) {
      return { book: prevBook, chapter: String(chapter), verse: String(verse) };
    }
  }

  // Just a verse number: "6" inheriting book and chapter
  const versePart = raw.split('~')[0];
  const { verse } = stripVerseSuffix(versePart);
  if (!isNaN(verse) && verse > 0) {
    return { book: prevBook, chapter: prevChapter, verse: String(verse) };
  }

  console.warn('Unknown ref:', raw);
  return null;
}

// Parse the markdown file
const mdPath = path.join(__dirname, '..', '1000.md');
const content = fs.readFileSync(mdPath, 'utf-8');

// Extract entries: look for "## <num>　<ref>"
const lines = content.split('\n');
const rawEntries = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  // Match: ## <number>　<reference_line>
  const m = line.match(/^##\s+(\d+)\s*　\s*(.+)/);
  if (!m) continue;
  const refLine = m[2].trim();

  // Split by 、to get individual references, with context inheritance
  const refs = refLine.split(/[、,，]/);
  let prevBook = '';
  let prevChapter = '';

  for (const rawRef of refs) {
    const trimmed = rawRef.trim();
    if (!trimmed) continue;

    const full = parseFullRef(trimmed);
    if (full) {
      rawEntries.push(full);
      prevBook = full.book;
      prevChapter = full.chapter;
    } else {
      const partial = parsePartialRef(trimmed, prevBook, prevChapter);
      if (partial) {
        rawEntries.push(partial);
        prevChapter = partial.chapter;
      }
    }
  }
}

// Assign unique sequential seqid starting from 1
const entries = rawEntries.map((e, i) => ({
  seqid: i + 1,
  book: e.book,
  chapter: e.chapter,
  verse: e.verse,
}));

console.log(`Parsed ${entries.length} verse references from ${mdPath}`);

// Generate the TypeScript output
const output = `export interface ClassicVerseRef {
  seqid: number;
  Book: string;
  Chapter: string;
  Verse: string;
}

// 1000+ classic Bible verse references (KJV-based).
// Book field is the English book_id from book_name.csv (e.g. "Genesis", "Revelation of John").
// Text is fetched at runtime from the appropriate Bible version.
// Generated from 1000.md

export const CLASSIC_VERSES: ClassicVerseRef[] = [
${entries.map(e => `  { seqid: ${e.seqid}, Book: "${e.book}", Chapter: "${e.chapter}", Verse: "${e.verse}" },`).join('\n')}
];

export const CLASSIC_VERSES_COUNT = CLASSIC_VERSES.length;
`;

const outPath = path.join(__dirname, '..', 'src', 'services', 'classicVersesData.ts');
fs.writeFileSync(outPath, output, 'utf-8');
console.log(`Written ${entries.length} entries to ${outPath}`);
