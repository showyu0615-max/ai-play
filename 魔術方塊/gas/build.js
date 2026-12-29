// 把網頁原始檔打包成 Google Apps Script 網頁應用程式的檔案
// 用法：node build.js（在 gas 資料夾內執行），然後 clasp push
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..');
const out = path.join(__dirname, 'dist');
fs.mkdirSync(out, { recursive: true });

const read = (p) => fs.readFileSync(path.join(src, p), 'utf8');
const wrap = (tag, body) => `<${tag}>\n${body}\n</${tag}>\n`;

fs.writeFileSync(path.join(out, 'style.html'), wrap('style', read('css/style.css')));
fs.writeFileSync(path.join(out, 'cube.html'), wrap('script', read('js/cube.js')));
fs.writeFileSync(path.join(out, 'solver.html'), wrap('script', read('js/solver.js')));
fs.writeFileSync(path.join(out, 'cfop.html'), wrap('script', read('js/cfop.js')));
fs.writeFileSync(path.join(out, 'app.html'), wrap('script', read('js/app.js')));

let html = read('index.html')
  .replace(/<link rel="stylesheet" href="css\/style.css">/, "<?!= include('style'); ?>")
  .replace(/<script src="js\/cube.js"><\/script>/, "<?!= include('cube'); ?>")
  .replace(/<script src="js\/solver.js"><\/script>/, "<?!= include('solver'); ?>")
  .replace(/<script src="js\/cfop.js"><\/script>/, "<?!= include('cfop'); ?>")
  .replace(/<script src="js\/app.js"><\/script>/, "<?!= include('app'); ?>")
  .replace(/<meta name="viewport"[^>]*>\s*/, ''); // GAS 由 addMetaTag 設定
fs.writeFileSync(path.join(out, 'index.html'), html);

fs.writeFileSync(path.join(out, 'Code.gs'), `function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('魔術方塊教學：一層一層學會還原')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}
`);

fs.writeFileSync(path.join(out, 'appsscript.json'), JSON.stringify({
  timeZone: 'Asia/Taipei',
  exceptionLogging: 'STACKDRIVER',
  runtimeVersion: 'V8',
  webapp: { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' }
}, null, 2));

console.log('已輸出到', out);
