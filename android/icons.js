// Generates launcher icons (from logo.svg) into DroidFish's res/mipmap-* folders.
// usage: node icons.js <logo.svg> <res dir>
const sharp = require('sharp'), fs = require('fs'), path = require('path');
const [logo, res] = process.argv.slice(2);
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
(async () => {
  for (const [d, n] of Object.entries(sizes)) {
    const dir = path.join(res, 'mipmap-' + d);
    fs.mkdirSync(dir, { recursive: true });
    const base = await sharp(logo, { density: 600 }).resize(n, n).png().toBuffer();
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), base);
    const mask = Buffer.from(`<svg width="${n}" height="${n}"><circle cx="${n / 2}" cy="${n / 2}" r="${n / 2}"/></svg>`);
    await sharp(base).composite([{ input: mask, blend: 'dest-in' }]).png().toFile(path.join(dir, 'ic_launcher_round.png'));
  }
  console.log('icons written');
})();
