// Copies the web app into www/ for Capacitor
const fs = require('fs'), path = require('path');
fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www', { recursive: true });
for (const f of ['index.html', 'style.css', 'app.js', 'play.js', 'scan.js', 'logo.svg'])
  fs.copyFileSync(f, path.join('www', f));
for (const d of ['pieces', 'engine', 'vendor'])
  fs.cpSync(d, path.join('www', d), { recursive: true });
console.log('www ready:', fs.readdirSync('www').join(', '));
