const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const spritesSrc = path.join(root, 'assets', 'sprites');
const spritesDst = path.join(root, 'website', 'assets', 'sprites');
const iconSrc = path.join(root, 'assets', 'beaver-buddy-icon.png');
const iconDst = path.join(root, 'website', 'assets', 'beaver-buddy-icon.png');

fs.rmSync(spritesDst, { recursive: true, force: true });
fs.mkdirSync(spritesDst, { recursive: true });

for (const entry of fs.readdirSync(spritesSrc, { withFileTypes: true })) {
  if (entry.isFile()) {
    fs.copyFileSync(path.join(spritesSrc, entry.name), path.join(spritesDst, entry.name));
  }
}

if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, iconDst);
}

const charMapSrc = path.join(root, 'assets', 'character-map.json');
const charMapDst = path.join(root, 'website', 'assets', 'character-map.json');
if (fs.existsSync(charMapSrc)) {
  fs.copyFileSync(charMapSrc, charMapDst);
}

console.log('Website assets synced successfully.');
