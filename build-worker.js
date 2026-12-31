const fs=require('node:fs');
const path=require('node:path');
const publicDir=path.join(__dirname,'public');
const assets=Object.fromEntries(['index.html','app.js','style.css','trophy.svg'].map(name=>[name,fs.readFileSync(path.join(publicDir,name),'utf8')]));
const words=JSON.parse(fs.readFileSync(path.join(__dirname,'words.json'),'utf8'));
fs.writeFileSync(path.join(__dirname,'worker-assets.mjs'),'export const assets = '+JSON.stringify(assets)+';\nexport const words = '+JSON.stringify(words)+';\n');
console.log('Worker assets built.');
