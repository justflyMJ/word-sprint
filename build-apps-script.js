const fs=require('node:fs');
const path=require('node:path');
const words=[...new Map(require('./words.json').map(w=>[w[0],w])).values()];
const source=fs.readFileSync(path.join(__dirname,'apps-script','Code.template.gs'),'utf8');
fs.writeFileSync(path.join(__dirname,'apps-script','Code.gs'),source+'\nconst WORDS = '+JSON.stringify(words)+';\n');
