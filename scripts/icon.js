// Builds launcher icon sources from logo.svg (used by @capacitor/assets)
const sharp = require('sharp'), fs = require('fs');
(async () => {
  fs.mkdirSync('assets', { recursive: true });
  await sharp('logo.svg', { density: 600 }).resize(1024, 1024).png().toFile('assets/icon-only.png');
  const fg = await sharp('logo.svg', { density: 600 }).resize(680, 680).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fg, gravity: 'center' }]).png().toFile('assets/icon-foreground.png');
  await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#262522' } }).png().toFile('assets/icon-background.png');
})();
