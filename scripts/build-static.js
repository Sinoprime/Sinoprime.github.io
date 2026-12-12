/**
 * 静态站点构建：把源文件复制到 dist/
 * 运行：npm run build
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

// 主页面：优先 index.html，否则使用 chinabuy.html
const indexSrc = fs.existsSync(path.join(root, 'index.html'))
  ? 'index.html'
  : 'chinabuy.html';
fs.copyFileSync(path.join(root, indexSrc), path.join(dist, 'index.html'));

// 静态资源
for (const f of ['robots.txt', 'sitemap.xml', 'og-image.png']) {
  const src = path.join(root, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dist, f));
}

// guides 目录
const guidesSrc = path.join(root, 'guides');
const guidesDist = path.join(dist, 'guides');
if (fs.existsSync(guidesSrc)) {
  fs.mkdirSync(guidesDist, { recursive: true });
  for (const f of fs.readdirSync(guidesSrc)) {
    const s = path.join(guidesSrc, f);
    if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(guidesDist, f));
  }
}

console.log('[build] dist/ ready:');
for (const f of fs.readdirSync(dist, { recursive: true })) {
  console.log('  dist/' + f);
}
