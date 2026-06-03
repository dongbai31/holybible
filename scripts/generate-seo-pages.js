/**
 * generate-seo-pages.js
 *
 * 从 R2 拉取圣经 CSV 数据，为每个版本每卷每章生成静态 HTML 页面。
 *
 * 页面层级：
 *   1. 版本总目录 /seo/
 *   2. 书卷目录   /seo/ChiRcVs/
 *   3. 章节目录   /seo/ChiRcVs/genesis/
 *   4. 经文页面   /seo/ChiRcVs/genesis/1/
 *
 * 人类 vs 爬虫分流由 Cloudflare Pages Function middleware 处理。
 *
 * 用法: node scripts/generate-seo-pages.js
 * 输出: dist/web/seo/
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

// ── 配置 ────────────────────────────────────────────────────────
const BASE_URL = process.env.SEO_BASE_URL || 'http://localhost:3000';
const R2_BASE = process.env.BIBLE_DATA_BASE || 'https://r2.aliving.stream/hb';
const OUTPUT_DIR = path.resolve(__dirname, '..', 'dist', 'web', 'seo');
const SITEMAP_PATH = path.resolve(__dirname, '..', 'dist', 'web', 'sitemap.xml');
const ROBOTS_PATH = path.resolve(__dirname, '..', 'dist', 'web', 'robots.txt');
const FUNCTIONS_DIR = path.resolve(__dirname, '..', 'functions', 'seo');

// 版本配置（含 i18n 标签）
const VERSIONS = [
  {
    id: 'ChiRcVs',
    name: '恢复注解版(简体)',
    language: 'zh',
    lang: 'zh',
    // i18n labels
    i18n: {
      indexTitle: '圣经版本目录',
      indexDesc: '以下版本提供了完整的静态页面，可供搜索引擎索引',
      totalBooks: (n) => `共 ${n} 卷书，点击进入各卷章节列表`,
      otLabel: '旧约',
      ntLabel: '新约',
      chaptersCount: (n) => `共 ${n} 章`,
      backToBooks: '← 返回书卷目录',
      chapterNav: '📖 章节目录',
      chapter: (n) => `第 ${n} 章`,
      breadcrumbRoot: '圣经',
      breadcrumbChapter: (n) => `第${n}章`,
      versionDesc: (name) => `浏览${name}全部66卷书，旧约和新约完整目录`,
      versionOgDesc: (name) => `在线阅读${name}全部书卷`,
    },
    siteName: 'Living Stream 在线圣经',
    titleBook: (book) => book.name,
    titleChapter: (book, ch) => `${book.name} 第${ch}章`,
    titlePage: (book, ch) => `${book.name} 第${ch}章 - 恢复注解版(简体) | Living Stream 在线圣经`,
    metaDesc: (book, ch, verses) => {
      const snippet = verses.slice(0, 2).map(v => v.Text.replace(/"/g, '').replace(/\n/g, ' ')).join(' ').substring(0, 120);
      return `阅读${book.name}第${ch}章恢复注解版经文。${snippet}`;
    },
  },
  {
    id: 'KJV',
    name: 'King James Version',
    language: 'en',
    lang: 'en',
    i18n: {
      indexTitle: 'Bible Versions',
      indexDesc: 'The following versions have static pages available for search engine indexing',
      totalBooks: (n) => `${n} books in total — click to browse chapters`,
      otLabel: 'Old Testament',
      ntLabel: 'New Testament',
      chaptersCount: (n) => `${n} chapters`,
      backToBooks: '← Back to Books',
      chapterNav: '📖 Chapter Index',
      chapter: (n) => `Chapter ${n}`,
      breadcrumbRoot: 'Bible',
      breadcrumbChapter: (n) => `Chapter ${n}`,
      versionDesc: (name) => `Browse all 66 books of the ${name} — Old and New Testament`,
      versionOgDesc: (name) => `Read the ${name} online`,
    },
    siteName: 'Living Stream Bible',
    titleBook: (book) => book.name,
    titleChapter: (book, ch) => `${book.name} ${ch}`,
    titlePage: (book, ch) => `${book.name} Chapter ${ch} - KJV | Living Stream Bible`,
    metaDesc: (book, ch, verses) => {
      const snippet = verses.slice(0, 2).map(v => v.Text.replace(/"/g, '').replace(/\n/g, ' ')).join(' ').substring(0, 120);
      return `Read ${book.name} chapter ${ch} (KJV). ${snippet}`;
    },
  },
];

// ── 工具函数 ────────────────────────────────────────────────────

/** HTTP GET 请求 */
function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { timeout: 60000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) {
        https.get(res.headers.location, (r2) => {
          let data = '';
          r2.on('data', c => data += c);
          r2.on('end', () => resolve(data));
        }).on('error', reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      let data = '';
      res.on('data', chunk => data += chunk.toString());
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

/** 分割 CSV 行（自动检测 Tab 或逗号分隔） */
function splitCSVLine(line) {
  const hasTab = line.includes('\t');
  const delimiter = hasTab ? '\t' : ',';
  const result = [];
  let current = '';
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (ch === delimiter && !inQuotes) { result.push(current.trim()); current = ''; continue; }
    current += ch;
  }
  result.push(current.trim());
  return result;
}

/** 解析经文 CSV（Tab 或逗号，列数可变） */
function parseVersesCSV(csvText) {
  const lines = csvText.trim().split('\n');
  if (lines.length === 0) return [];
  const dataLines = lines.slice(1);
  return dataLines.map(line => {
    const v = splitCSVLine(line);
    if (v.length < 4) return null;
    // 5列: _id, Book, Chapter, Verse, Text (无 Flag)
    // 6列: _id, Book, Chapter, Verse, Flag, Text (有 Flag)
    const hasFlag = v.length >= 6;
    return {
      _id: v[0] || '',
      Book: v[1] || '',
      Chapter: v[2] || '',
      Verse: v[3] || '',
      Flag: hasFlag ? (v[4] || '0') : '0',
      Text: hasFlag ? (v[5] || '') : (v[4] || ''),
    };
  }).filter(Boolean);
}

/** 解析书卷名称 CSV */
function parseBookCSV(csvText) {
  const lines = csvText.trim().split('\n');
  return lines.slice(1).map(line => {
    const v = splitCSVLine(line);
    if (v.length < 4) return null;
    return { _id: v[0] || '', book_id: v[1] || '', name: v[2] || '', acronym_name: v[3] || '' };
  }).filter(Boolean);
}

/** HTML 转义 */
function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 公共 CSS */
const COMMON_CSS = `
	  * { margin: 0; padding: 0; box-sizing: border-box; }
	  body { font-family: Georgia, "Times New Roman", "Microsoft YaHei", "Noto Serif SC", serif; max-width: 780px; margin: 0 auto; padding: 24px 20px 60px; line-height: 2; color: #222; background: #fff; }
	  h1 { text-align: center; font-size: 1.5em; margin-bottom: 28px; padding-bottom: 16px; border-bottom: 2px solid #e0d5c1; color: #4a3728; }
	  footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid #e0d5c1; text-align: center; font-size: 0.8em; color: #999; }
	  footer a { color: #8b7355; text-decoration: none; }
	`;

/** 生成公共 HTML 外壳 */
function htmlShell(lang, title, desc, url, ogTitle, ogDesc, siteName, bodyContent) {
  const breadcrumb = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: BASE_URL + '/',
  });
  const canonicalUrl = url.replace(/\/index\.html$/, '/');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:title" content="${esc(ogTitle || title)}">
<meta property="og:description" content="${esc(ogDesc || desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:site_name" content="${esc(siteName)}">
<meta name="twitter:card" content="summary">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script type="application/ld+json">${breadcrumb}</script>
<style>${COMMON_CSS}</style>
</head>
<body>
${bodyContent}
<footer><p><a href="/">${esc(siteName)}</a></p></footer>
</body>
</html>`;
}

/** 版本总目录：/seo/index.html */
function generateVersionIndex() {
  const items = VERSIONS.map(v =>
    `<li><a href="./${v.id}/">${esc(v.name)}</a> <small style="color:#999">(${v.language.toUpperCase()})</small></li>`
  ).join('\n');

  const body = `<h1>Bible Versions / 圣经版本</h1>
<p style="text-align:center;margin-bottom:24px;color:#666;">Static pages for search engine indexing / 搜索引擎索引静态页面</p>
<ol style="padding-left:2em;line-height:2.4;font-size:1.1em;">${items}</ol>`;

  return htmlShell('en',
    'Bible Versions | Living Stream',
    'Living Stream online Bible — Chinese Recovery Version and King James Version, full text available for search engine indexing',
    `${BASE_URL}/seo/`,
    'Bible Versions | Living Stream',
    'Multi-version online Bible with full Chinese and English text',
    'Living Stream',
    body);
}

/** 版本内书卷目录：/seo/ChiRcVs/index.html */
function generateBookIndex(version, books) {
  const otBooks = books.slice(0, 39);
  const ntBooks = books.slice(39);
  const t = version.i18n;

  function renderBookList(list, title) {
    const items = list.map(b =>
      `<li><a href="./${b.book_id.toLowerCase()}/">${esc(b.name)}</a> <small style="color:#999">(${esc(b.acronym_name)})</small></li>`
    ).join('\n');
    return `<h2 style="margin-top:24px;color:#4a3728;">${title}</h2>
<ol style="padding-left:2em;line-height:2.2;font-size:1.05em;">${items}</ol>`;
  }

  const body = `<h1>${esc(version.name)} &mdash; ${t.indexTitle}</h1>
<p style="text-align:center;margin-bottom:24px;color:#666;">${t.totalBooks(66)}</p>
${renderBookList(otBooks, t.otLabel)}
${renderBookList(ntBooks, t.ntLabel)}`;

  return htmlShell(version.lang,
    `${version.name} &mdash; ${t.indexTitle} | ${version.siteName}`,
    t.versionDesc(version.name),
    `${BASE_URL}/seo/${version.id}/`,
    `${version.name} &mdash; ${t.indexTitle}`,
    t.versionOgDesc(version.name),
    version.siteName,
    body);
}

/** 卷内章节目录：/seo/ChiRcVs/genesis/index.html */
function generateChapterIndex(version, book, chapters) {
  const t = version.i18n;
  const items = chapters.map(ch =>
    `<li><a href="./${ch}/">${t.chapter(ch)}</a></li>`
  ).join('\n');

  const title = `${version.titleBook(book)} &mdash; Chapters`;
  const body = `<h1>${esc(version.titleBook(book))}</h1>
<p style="text-align:center;margin-bottom:24px;color:#666;">${t.chaptersCount(chapters.length)}</p>
<ol style="padding-left:2em;line-height:2.2;font-size:1.05em;columns:3;column-gap:2em;">${items}</ol>
<p style="text-align:center;margin-top:20px;"><a href="../">${t.backToBooks}</a></p>`;

  return htmlShell(version.lang,
    `${title} | ${version.siteName}`,
    `${esc(version.titleBook(book))} — ${t.chaptersCount(chapters.length)}, ${version.name}`,
    `${BASE_URL}/seo/${version.id}/${book.book_id.toLowerCase()}/`,
    title,
    `Read all chapters of ${esc(version.titleBook(book))} online`,
    version.siteName,
    body);
}

/** 章节经文页面：/seo/ChiRcVs/genesis/1/index.html */
function generateChapterPage(version, book, chapter, verses) {
  const t = version.i18n;
  const title = version.titlePage(book, chapter);
  const desc = version.metaDesc(book, chapter, verses);
  const pageUrl = `${BASE_URL}/seo/${version.id}/${book.book_id.toLowerCase()}/${chapter}/`;
  const bookUrl = `${BASE_URL}/seo/${version.id}/${book.book_id.toLowerCase()}/`;

  const versesHTML = verses.map(v =>
    `  <p class="verse" id="v${v.Verse}"><sup class="verse-num">${v.Verse}</sup> <span class="verse-text">${esc(v.Text)}</span></p>`
  ).join('\n');

  const chapterNav = verses.length > 0
    ? `<nav style="display:flex;justify-content:center;gap:12px;margin-bottom:20px;font-size:0.9em;">
<a href="${bookUrl}">${t.chapterNav}</a>
</nav>`
    : '';

  const body = `<h1>${version.titleChapter(book, chapter)}</h1>
${chapterNav}
${versesHTML}
${chapterNav}`;

  const breadcrumbJSON = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.breadcrumbRoot, item: BASE_URL + '/seo/' },
      { '@type': 'ListItem', position: 2, name: version.name, item: `${BASE_URL}/seo/${version.id}/` },
      { '@type': 'ListItem', position: 3, name: esc(book.name), item: bookUrl },
      { '@type': 'ListItem', position: 4, name: t.breadcrumbChapter(chapter) },
    ],
  });

  return `<!DOCTYPE html>
<html lang="${version.lang}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${pageUrl}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${pageUrl}">
<meta property="og:site_name" content="${esc(version.siteName)}">
<meta name="twitter:card" content="summary">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script type="application/ld+json">${breadcrumbJSON}</script>
<style>
  ${COMMON_CSS}
  .verse { margin-bottom: 4px; padding: 2px 0; }
  .verse-num { color: #8b7355; font-size: 0.7em; font-weight: bold; margin-right: 4px; vertical-align: super; }
  .verse-text { font-size: 1.05em; }
  nav a { color: #8b7355; text-decoration: none; padding: 4px 12px; border: 1px solid #e0d5c1; border-radius: 4px; }
  nav a:hover { background: #f5f0e8; }
  .chapter-nav { display: flex; justify-content: center; gap: 8px; margin: 20px 0; font-size: 0.9em; flex-wrap: wrap; }
</style>
</head>
<body>
${body}
<footer>
  <p>${esc(version.name)} &mdash; <a href="/">${esc(version.siteName)}</a></p>
</footer>
</body>
</html>`;
}

// ── 主流程 ──────────────────────────────────────────────────────

async function processVersion(version) {
  console.log(`\n📖 [${version.id}] ${version.name}`);

  const bookUrl = `${R2_BASE}/${version.language}/${version.id}/book_name.csv`;
  console.log(`   📥 Loading books: ${bookUrl}`);
  const bookCSV = await fetchText(bookUrl);
  const books = parseBookCSV(bookCSV);
  console.log(`   📚 ${books.length} books`);

  const verseUrl = `${R2_BASE}/${version.language}/${version.id}/${version.id}.csv`;
  console.log(`   📥 Loading verses...`);
  const verseCSV = await fetchText(verseUrl);
  const verses = parseVersesCSV(verseCSV);
  console.log(`   📝 ${verses.length} verses`);

  // Sample first verse to verify parsing
  if (verses.length > 0) {
    const sample = verses[0];
    console.log(`   🔍 Sample: Book="${sample.Book}" Ch=${sample.Chapter} V=${sample.Verse} Text="${sample.Text.substring(0,40)}..."`);
  }

  // (book标识, chapter) → verses
  const chapterMap = new Map();
  for (const v of verses) {
    const key = `${v.Book}|${parseInt(v.Chapter)}`;
    if (!chapterMap.has(key)) chapterMap.set(key, []);
    chapterMap.get(key).push(v);
  }

  // book._id → Set<chapter>
  const bookChaptersMap = new Map();
  for (const book of books) {
    const chSet = new Set();
    const refs = [book._id, book.book_id, book.name, book.acronym_name].filter(Boolean);
    for (const [key] of chapterMap) {
      const [bookRef, chStr] = key.split('|');
      if (refs.includes(bookRef)) chSet.add(parseInt(chStr));
    }
    bookChaptersMap.set(book._id, chSet);
  }

  // 生成版本书卷目录
  const versionDir = path.join(OUTPUT_DIR, version.id);
  fs.mkdirSync(versionDir, { recursive: true });
  const bookIndexHTML = generateBookIndex(version, books);
  fs.writeFileSync(path.join(versionDir, 'index.html'), bookIndexHTML, 'utf-8');
  console.log(`   📄 Book index: ${versionDir}/index.html`);

  let pageCount = 0;
  const urlEntries = [];

  for (const book of books) {
    const chapters = Array.from(bookChaptersMap.get(book._id) || []).sort((a, b) => a - b);
    if (chapters.length === 0) {
      console.log(`   ⚠ ${book.name}: no verses found`);
      continue;
    }

    const bookSlug = book.book_id.toLowerCase().trim();
    const bookDir = path.join(versionDir, bookSlug);
    fs.mkdirSync(bookDir, { recursive: true });

    // 卷内章节目录
    const chapterIndexHTML = generateChapterIndex(version, book, chapters);
    fs.writeFileSync(path.join(bookDir, 'index.html'), chapterIndexHTML, 'utf-8');

    urlEntries.push({
      loc: `${BASE_URL}/seo/${version.id}/${bookSlug}/`,
      lastmod: new Date().toISOString().split('T')[0],
      changefreq: 'monthly',
      priority: '0.6',
    });

    for (const chapter of chapters) {
      const refs = [book._id, book.book_id, book.name, book.acronym_name].filter(Boolean);
      let chapterVerses = null;
      for (const ref of refs) {
        const key = `${ref}|${chapter}`;
        if (chapterMap.has(key)) { chapterVerses = chapterMap.get(key); break; }
      }

      if (!chapterVerses || chapterVerses.length === 0) {
        console.log(`   ⚠ ${book.name} chapter ${chapter}: no verses`);
        continue;
      }

      chapterVerses.sort((a, b) => parseInt(a.Verse) - parseInt(b.Verse));

      const chapterDir = path.join(bookDir, String(chapter));
      fs.mkdirSync(chapterDir, { recursive: true });
      const html = generateChapterPage(version, book, chapter, chapterVerses);
      fs.writeFileSync(path.join(chapterDir, 'index.html'), html, 'utf-8');
      pageCount++;

      urlEntries.push({
        loc: `${BASE_URL}/seo/${version.id}/${bookSlug}/${chapter}/`,
        lastmod: new Date().toISOString().split('T')[0],
        changefreq: 'monthly',
        priority: '0.7',
      });
    }
  }

  console.log(`   ✅ ${pageCount} chapter pages + 67 index pages`);
  return { books, pageCount, urlEntries };
}

// ── 输出函数 ────────────────────────────────────────────────────

function generateSitemap(allEntries) {
  const xmlEntries = allEntries.map(e =>
`  <url>
    <loc>${esc(e.loc)}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`
  ).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlEntries}
</urlset>`;
}

function generateRobots() {
  return `User-agent: *
Allow: /
Sitemap: ${BASE_URL}/sitemap.xml
Host: ${BASE_URL}
`;
}

function generateMiddleware() {
  const content = `/**
 * SEO Middleware — Human vs Bot routing
 *
 * /seo/* requests:
 *   - Index/listing pages (/seo/, /seo/ChiRcVs/, /seo/ChiRcVs/genesis/)
 *     → always serve static HTML (both bots and humans)
 *   - Chapter content pages (/seo/ChiRcVs/genesis/1/):
 *     - Bots → serve static HTML for indexing
 *     - Humans → redirect to SPA (/?bk=bookname&ch=chapternum)
 *
 * Trailing-slash normalization:
 *   Cloudflare Pages does NOT auto-resolve directory index files for
 *   paths without a trailing slash. /seo/KJV looks for a file named
 *   "KJV" rather than "KJV/index.html". We redirect to add the slash.
 */

// Comprehensive bot/crawler detection — covers all major search engines and tools
const BOT_PATTERN =
  /googlebot|google-inspectiontool|googleother|google-read-aloud|adsbot-google|apis-google|mediapartners-google|bingbot|slurp|duckduckbot|baiduspider|yandex|facebookexternalhit|twitterbot|linkedinbot|discordbot|whatsapp|telegrambot|ia_archiver|petalbot|applebot|ahrefsbot|semrushbot|mj12bot|dotbot|rogerbot/i;

function isBot(userAgent) {
  return BOT_PATTERN.test(userAgent);
}

/**
 * Parse /seo/{version}/{book}/{chapter}/ paths.
 * Returns { version, book, chapter } or null for index/listing pages.
 */
function parseSeoPath(pathname) {
  // Normalize: strip trailing slash for consistent parsing
  const path = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  // Remove .html extension if present
  const cleanPath = path.replace(/\\.html$/, "");
  const parts = cleanPath.split("/").filter(Boolean);
  // Valid chapter page: seo + version + book + chapter (at least 4 parts)
  if (parts.length >= 4 && parts[0] === "seo") {
    return {
      version: parts[1] || "",
      book: parts[2] || "",
      chapter: parts[3] || "",
    };
  }
  return null;
}

export const onRequest = async (context) => {
  let url;
  try {
    url = new URL(context.request.url);
  } catch {
    return context.next();
  }

  const pathname = url.pathname;
  const userAgent = (context.request.headers.get("User-Agent") || "").toLowerCase();

  // ── 1. Trailing-slash normalization for /seo/ directory paths ──
  // Cloudflare Pages does NOT auto-resolve /dir → /dir/index.html.
  // /seo/KJV, /seo/KJV/genesis, /seo/KJV/genesis/1 all need a
  // trailing slash to trigger directory-index resolution.
  // Exclude paths that look like files (contain a "." in the last segment).
  if (pathname.startsWith("/seo/") && !pathname.endsWith("/")) {
    const lastSegment = pathname.split("/").pop() || "";
    if (!lastSegment.includes(".")) {
      return Response.redirect(url.origin + pathname + "/" + url.search, 301);
    }
  }

  // ── 2. Redirect .html URLs to clean URLs (301 permanent) ──
  // CF Pages auto-redirects .html→clean URL, which Google reports as
  // "redirect error" in Search Console. This explicit 301 makes the
  // redirect chain predictable and the canonical URL clear.
  if (pathname.endsWith(".html")) {
    const cleanUrl = pathname.replace(/\\/index\\.html$/, "/").replace(/\\.html$/, "/");
    return Response.redirect(url.origin + cleanUrl + url.search, 301);
  }

  // ── 3. Parse the SEO path — only chapter content pages get redirected ──
  const parsed = parseSeoPath(pathname);

  // Index/listing pages: always serve static HTML (no SPA equivalent for these)
  if (!parsed || !parsed.book || !parsed.chapter) {
    return context.next();
  }

  // Chapter content pages: bots get static HTML for indexing
  if (isBot(userAgent)) {
    return context.next();
  }

  // Human users on chapter pages → redirect to SPA
  try {
    const redirectUrl = new URL("/", url.origin);
    redirectUrl.searchParams.set("bk", parsed.book);
    redirectUrl.searchParams.set("ch", parsed.chapter);
    return Response.redirect(redirectUrl.toString(), 302);
  } catch {
    return context.next();
  }
};`;
  const middlewareDir = FUNCTIONS_DIR;
  fs.mkdirSync(middlewareDir, { recursive: true });
  fs.writeFileSync(path.join(middlewareDir, '_middleware.ts'), content, 'utf-8');
  console.log(`\n🔧 Middleware: ${middlewareDir}/_middleware.ts`);
}

function generateRedirects() {
  const content = `# Cloudflare Pages Redirect Rules

# Permanently redirect .html SEO URLs to clean URLs (prevents
# Google "redirect error" from CF auto-clean-URL behavior)
/seo/*index.html /seo/:splat 301

# SEO static pages — serve directly, never redirect or SPA-fallback
/seo/* /seo/:splat 200

# SPA fallback — all other unmatched paths serve the app shell
/* /index.html 200
`;
  const outputPath = path.join(OUTPUT_DIR, '..', '_redirects');
  fs.writeFileSync(outputPath, content, 'utf-8');
  console.log(`🔀 Redirects: ${outputPath}`);
}

function generateHeaders() {
  const content = `# SEO static pages — allow indexing, set caching
/seo/*
  X-Robots-Tag: index, follow
  Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400

# Sitemap
/sitemap.xml
  Cache-Control: public, max-age=3600
  Content-Type: application/xml; charset=utf-8

# Service worker — short cache
/service-worker.js
  Cache-Control: public, max-age=3600
`;
  const outputPath = path.join(OUTPUT_DIR, '..', '_headers');
  fs.writeFileSync(outputPath, content, 'utf-8');
  console.log(`📋 Headers: ${outputPath}`);
}

// ── 入口 ────────────────────────────────────────────────────────

(async () => {
  console.log('🚀 Generating Bible SEO static pages...\n');

  if (fs.existsSync(OUTPUT_DIR)) fs.rmSync(OUTPUT_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const rootIndexHTML = generateVersionIndex();
  fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), rootIndexHTML, 'utf-8');
  console.log('📄 Version index: seo/index.html');

  const allEntries = [
    { loc: `${BASE_URL}/seo/`, lastmod: new Date().toISOString().split('T')[0], changefreq: 'monthly', priority: '0.8' },
  ];

  for (const version of VERSIONS) {
    try {
      const result = await processVersion(version);
      allEntries.push(
        { loc: `${BASE_URL}/seo/${version.id}/`, lastmod: new Date().toISOString().split('T')[0], changefreq: 'monthly', priority: '0.7' },
        ...result.urlEntries,
      );
    } catch (err) {
      console.error(`   ❌ ${version.id} failed: ${err.message}`);
    }
  }

  const sitemap = generateSitemap(allEntries);
  const sitemapDir = path.dirname(SITEMAP_PATH);
  if (!fs.existsSync(sitemapDir)) fs.mkdirSync(sitemapDir, { recursive: true });
  fs.writeFileSync(SITEMAP_PATH, sitemap, 'utf-8');
  console.log(`\n🗺️  Sitemap: ${SITEMAP_PATH} (${allEntries.length} URLs)`);

  const robots = generateRobots();
  fs.writeFileSync(ROBOTS_PATH, robots, 'utf-8');
  console.log(`🤖 Robots: ${ROBOTS_PATH}`);

  generateMiddleware();
  generateRedirects();
  generateHeaders();

  console.log('\n✨ Done!');
  console.log(`   /seo/                     → Version index`);
  console.log(`   /seo/ChiRcVs/             → Books index`);
  console.log(`   /seo/ChiRcVs/genesis/     → Chapter index`);
  console.log(`   /seo/ChiRcVs/genesis/1/   → Chapter content`);
  console.log(`\n   Deploy & visit: ${BASE_URL}/sitemap.xml`);
})().catch(err => {
  console.error('❌ Fatal:', err);
  process.exit(1);
});
