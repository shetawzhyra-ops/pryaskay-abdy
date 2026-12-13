const fs = require('fs');
const path = require('path');
const { minify: minifyJs } = require('terser');
const CleanCSS = require('clean-css');

const ROOT = path.resolve(__dirname, '..');

const CSS_FILES = [
  'public/css/style.css',
  'public/css/app-heritage.css',
  'public/css/app-dark-theme.css',
  'public/css/landing-heritage-test.css',
  'public/css/dreams-heritage.css'
];

const JS_FILES = [
  'public/js/app.js',
  'public/js/palettes.js',
  'public/js/poem-media.js',
  'public/js/triple-calendar.js',
  'public/js/public-font-scale.js',
  'public/js/dreams.js',
  'public/js/poems.js',
  'public/js/articles.js',
  'public/js/faq.js',
  'public/js/feedback.js',
  'public/js/pwa-install.js',
  'public/js/post-views.js',
  'public/js/post-comments.js'
];

async function run() {
  const cssMinifier = new CleanCSS({ level: 1, rebase: false });
  let totalBefore = 0;
  let totalAfter = 0;

  for (const rel of CSS_FILES) {
    const srcPath = path.join(ROOT, rel);
    if (!fs.existsSync(srcPath)) continue;
    const outPath = srcPath.replace(/\.css$/, '.min.css');
    const raw = fs.readFileSync(srcPath, 'utf8');
    const result = cssMinifier.minify(raw);
    if (result.errors && result.errors.length) {
      throw new Error(`CSS minify error in ${rel}: ${result.errors.join('; ')}`);
    }
    fs.writeFileSync(outPath, result.styles, 'utf8');
    totalBefore += raw.length;
    totalAfter += result.styles.length;
    console.log(`CSS ${path.basename(rel)}: ${(raw.length / 1024).toFixed(1)}K -> ${(result.styles.length / 1024).toFixed(1)}K`);
  }

  for (const rel of JS_FILES) {
    const srcPath = path.join(ROOT, rel);
    if (!fs.existsSync(srcPath)) continue;
    const outPath = srcPath.replace(/\.js$/, '.min.js');
    const raw = fs.readFileSync(srcPath, 'utf8');
    const result = await minifyJs(raw, {
      compress: {
        passes: 1,
        dead_code: true,
        drop_debugger: true
      },
      mangle: false, // keep top-level onclick="fnName()" handlers intact!
      format: { comments: false }
    });
    if (!result || typeof result.code !== 'string') {
      throw new Error(`JS minify failed for ${rel}`);
    }
    fs.writeFileSync(outPath, result.code, 'utf8');
    totalBefore += raw.length;
    totalAfter += result.code.length;
    console.log(`JS  ${path.basename(rel)}: ${(raw.length / 1024).toFixed(1)}K -> ${(result.code.length / 1024).toFixed(1)}K`);
  }

  const pct = totalBefore ? (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1) : '0';
  console.log(`TOTAL: ${(totalBefore / 1024).toFixed(1)}K -> ${(totalAfter / 1024).toFixed(1)}K (-${pct}%)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
