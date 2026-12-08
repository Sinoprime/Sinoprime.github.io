/**
 * SEO 文件生成器
 * 用法：
 *   SITE_URL="https://your-domain.com" node seo/generate-seo.js
 * 未设置时使用默认域名。
 */
const fs = require('fs');
const path = require('path');

const SITE_URL = (process.env.SITE_URL || 'https://www.sinoprime.com').replace(/\/+$/, '');
const today = new Date().toISOString().slice(0, 10);
const root = path.join(__dirname, '..');

// ---------------- robots.txt ----------------
const robots = `# robots.txt for ${SITE_URL}
User-agent: *
Allow: /
Disallow: /admin
Disallow: /api
Disallow: /settings
Disallow: /checkout

User-agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /api
Disallow: /settings
Disallow: /checkout

User-agent: Bingbot
Allow: /
Disallow: /admin
Disallow: /api
Disallow: /settings
Disallow: /checkout

Sitemap: ${SITE_URL}/sitemap.xml
`;

// ---------------- sitemap.xml ----------------
const pages = [
  { loc: `${SITE_URL}/`, changefreq: 'weekly', priority: '1.0' },
  { loc: `${SITE_URL}/#/new-order`, changefreq: 'monthly', priority: '0.7' },
  { loc: `${SITE_URL}/#/login`, changefreq: 'yearly', priority: '0.3' }
];

const urls = pages.map(p => `  <url>
    <loc>${p.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

fs.writeFileSync(path.join(root, 'robots.txt'), robots, 'utf8');
fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap, 'utf8');

console.log(`[seo] robots.txt + sitemap.xml written for ${SITE_URL}`);
