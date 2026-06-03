/**
 * submit-indexnow.js
 *
 * 从 dist/web/sitemap.xml 读取所有 SEO URL，批量提交给 IndexNow API。
 *
 * IndexNow 单次最多提交 10,000 条 URL，我们按需分批。
 *
 * 用法:
 *   node scripts/submit-indexnow.js
 *   node scripts/submit-indexnow.js --dry-run    # 只打印不提交
 *   node scripts/submit-indexnow.js --limit 100  # 只提交前 100 条
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

// ── 配置 ────────────────────────────────────────────────────────
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const HOST = process.env.SEO_HOST || 'bible.aliving.stream';
const KEY = process.env.INDEXNOW_KEY;
if (!KEY) {
  console.error('INDEXNOW_KEY environment variable is required');
  console.error('Usage: INDEXNOW_KEY=your-key node scripts/submit-indexnow.js');
  process.exit(1);
}
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const SITEMAP_PATH = path.resolve(__dirname, '..', 'dist', 'web', 'sitemap.xml');
const BATCH_SIZE = 10000; // IndexNow 单次上限

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const limitArg = args.findIndex(a => a === '--limit');
const LIMIT = limitArg >= 0 ? parseInt(args[limitArg + 1], 10) : Infinity;

// ── 提取 sitemap URL ───────────────────────────────────────────

function extractUrls(sitemapPath) {
  const xml = fs.readFileSync(sitemapPath, 'utf-8');
  const re = /<loc>(https:\/\/bible\.aliving\.stream\/[^<]+)<\/loc>/g;
  const urls = [];
  let match;
  while ((match = re.exec(xml)) !== null) {
    urls.push(match[1]);
  }
  return urls;
}

// ── 提交给 IndexNow ────────────────────────────────────────────

function submitIndexNow(urlList) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: KEY_LOCATION,
      urlList,
    });

    const url = new URL(INDEXNOW_ENDPOINT);
    const options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 30000,
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 202) {
          console.log(`   ✅ IndexNow accepted: ${res.statusCode} — ${body.trim()}`);
          resolve(true);
        } else {
          console.error(`   ❌ IndexNow returned ${res.statusCode}: ${body.trim()}`);
          resolve(false);
        }
      });
    });

    req.on('error', (err) => {
      console.error(`   ❌ Request failed: ${err.message}`);
      resolve(false);
    });

    req.write(payload);
    req.end();
  });
}

// ── 等价的 curl 命令（方便手动测试）─────────────────────────────

function printCurlExample(urlList) {
  const urls = urlList.slice(0, 10);
  const inner = urls.map(u => `      "${u}"`).join(',\n');
  console.log(`\n📋 等效 curl（前 10 条示例）：`);
  console.log(`curl -X POST ${INDEXNOW_ENDPOINT} \\
  -H "Content-Type: application/json; charset=utf-8" \\
  -d '{
    "host": "${HOST}",
    "key": "${KEY}",
    "keyLocation": "${KEY_LOCATION}",
    "urlList": [
${inner}
    ]
  }'`);
}

// ── 入口 ────────────────────────────────────────────────────────

(async () => {
  console.log('🚀 IndexNow URL 批量提交\n');

  if (!fs.existsSync(SITEMAP_PATH)) {
    console.error(`❌ Sitemap 不存在: ${SITEMAP_PATH}`);
    console.error('   请先运行: npm run generate-seo');
    process.exit(1);
  }

  const allUrls = extractUrls(SITEMAP_PATH);
  console.log(`📄 从 sitemap.xml 提取到 ${allUrls.length} 条 URL`);

  const urls = LIMIT < Infinity ? allUrls.slice(0, LIMIT) : allUrls;
  if (LIMIT < Infinity) {
    console.log(`⚠  限制模式：只处理前 ${LIMIT} 条`);
  }

  if (DRY_RUN) {
    console.log(`\n🔍 DRY RUN — 以下是前 20 条 URL：`);
    urls.slice(0, 20).forEach((u, i) => console.log(`   ${i + 1}. ${u}`));
    if (urls.length > 20) console.log(`   ... 还有 ${urls.length - 20} 条`);
    printCurlExample(urls);
    console.log(`\n💡 去掉 --dry-run 即可正式提交`);
    return;
  }

  // 分批提交
  let successCount = 0;
  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    console.log(`\n📤 提交第 ${Math.floor(i / BATCH_SIZE) + 1} 批 (${batch.length} 条)...`);
    const ok = await submitIndexNow(batch);
    if (ok) successCount += batch.length;
  }

  console.log(`\n✨ 完成！成功提交 ${successCount}/${urls.length} 条 URL`);

  printCurlExample(allUrls);
})().catch((err) => {
  console.error('❌ Fatal:', err);
  process.exit(1);
});
