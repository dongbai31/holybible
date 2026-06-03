/**
 * cleanup-all.js
 *
 * 一键清理两个项目的不必要文件，为开源做准备。
 * 从 HolyBible 项目根目录运行: node scripts/cleanup-all.js
 */

const fs = require('fs');
const path = require('path');

const LU = 'D:/projects/LuminaVerse';
const HB = 'D:/projects/holybible';

let deletedCount = 0;

function del(p) {
  if (fs.existsSync(p)) {
    fs.rmSync(p, { recursive: true });
    deletedCount++;
    return true;
  }
  return false;
}

// ============================================================
// 第一步：从 LuminaVerse 复制缺失文件到 HolyBible
// ============================================================
console.log('=== 第1步: 执行 copy-remaining.js ===\n');
require('./copy-remaining.js');

// ============================================================
// 第二步：清理 LuminaVerse
// ============================================================
console.log('\n=== 第2步: 清理 LuminaVerse ===\n');

// 旧版文件 — 已被 *Lumina 版本替代
[
  'src/main.tsx',
  'src/Root.tsx',
  'src/routes/index.tsx',
  'src/App.tsx',
].forEach(f => {
  if (del(path.join(LU, f))) console.log(`  ✓ 已删除: ${f} (已被 *Lumina 版本替代)`);
});

// 空文件
if (del(path.join(LU, 'src/db/actionold.ts'))) console.log('  ✓ 已删除: src/db/actionold.ts (空文件)');

// 未被 webpack 引用的冗余 HTML
if (del(path.join(LU, 'public/web/index.html'))) console.log('  ✓ 已删除: public/web/index.html (未被引用)');

// 孤立的测试文件
if (del(path.join(LU, 'src/plugins/backgrounds/unsplash/api.test.ts'))) console.log('  ✓ 已删除: src/plugins/.../api.test.ts (唯一测试)');

// 构建产物
if (del(path.join(LU, 'dist'))) console.log('  ✓ 已删除: dist/ (构建产物)');
if (del(path.join(LU, 'worker/.wrangler'))) console.log('  ✓ 已删除: worker/.wrangler/ (本地状态)');

// 测试配置
if (del(path.join(LU, 'jest.config.json'))) console.log('  ✓ 已删除: jest.config.json');
if (del(path.join(LU, 'tsconfig.test.json'))) console.log('  ✓ 已删除: tsconfig.test.json');

// 修复 package.json 中的无效 scripts 引用
const luPkgPath = path.join(LU, 'package.json');
const luPkg = JSON.parse(fs.readFileSync(luPkgPath, 'utf-8'));
if (luPkg.scripts.translations) {
  delete luPkg.scripts.translations;
  fs.writeFileSync(luPkgPath, JSON.stringify(luPkg, null, 2) + '\n');
  console.log('  ✓ package.json: 已删除无效的 translations 脚本引用');
}

// ============================================================
// 第三步：清理 HolyBible
// ============================================================
console.log('\n=== 第3步: 清理 HolyBible ===\n');

// 空文件
if (del(path.join(HB, 'src/db/actionold.ts'))) console.log('  ✓ 已删除: src/db/actionold.ts (空文件)');

// LuminaVerse 遗留 — 插件类型存根
[
  'src/plugins/backgrounds/gradient/types.ts',
  'src/plugins/backgrounds/unsplash/types.ts',
  'src/plugins/widgets/time/types.ts',
].forEach(f => {
  if (del(path.join(HB, f))) console.log(`  ✓ 已删除: ${f} (LuminaVerse 遗留)`);
});

// 清理因删除文件而变空的目录
['src/plugins/backgrounds/gradient', 'src/plugins/backgrounds/unsplash', 'src/plugins/widgets/time', 'src/plugins/backgrounds', 'src/plugins/widgets'].forEach(d => {
  const dp = path.join(HB, d);
  try { if (fs.existsSync(dp) && fs.readdirSync(dp).length === 0) fs.rmdirSync(dp); } catch {}
});

// LuminaVerse 配置迁移
if (del(path.join(HB, 'src/db/migrations'))) console.log('  ✓ 已删除: src/db/migrations/ (LuminaVerse 配置迁移)');

// 测试配置
if (del(path.join(HB, 'jest.config.json'))) console.log('  ✓ 已删除: jest.config.json');
if (del(path.join(HB, 'tsconfig.test.json'))) console.log('  ✓ 已删除: tsconfig.test.json');

// 一次性垃圾脚本
const garbageScripts = [
  'scripts/copy-remaining.js',     // 一次性迁移，含硬编码路径
  'scripts/fix-bible-cache.html',  // 本地调试页面，引用 "Lumina" 和 localhost
  'scripts/parse1000.js',          // 一次性数据生成，输出已提交
];
garbageScripts.forEach(f => {
  if (del(path.join(HB, f))) console.log(`  ✓ 已删除: ${f} (一次性脚本)`);
});

// package.json 无需修改 — generate-seo-pages.js 和 submit-indexnow.js 保留

// ============================================================
// 自毁
// ============================================================
console.log('\n=== 清理完成! 共处理 ' + deletedCount + ' 项 ===');
console.log('\n接下来请运行:');
console.log('  cd D:/projects/holybible && npm install && npm run dev');
console.log('  cd D:/projects/LuminaVerse && npm install && npm run dev');

// 删除自身
const self = path.join(HB, 'scripts', 'cleanup-all.js');
if (fs.existsSync(self)) {
  fs.unlinkSync(self);
  console.log('\n(cleanup-all.js 已自毁)');
}
