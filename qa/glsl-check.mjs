import fs from 'node:fs';
const s = fs.readFileSync('js/world/effects.js', 'utf8');
const re = /const (\w+_(?:VERT|FRAG)) = `([\s\S]*?)`;/g;
let m, bad = 0, n = 0;
while ((m = re.exec(s))) {
  n += 1; const name = m[1], src = m[2];
  let b = 0, p = 0;
  for (const ch of src) { if (ch === '{') b += 1; if (ch === '}') b -= 1; if (ch === '(') p += 1; if (ch === ')') p -= 1; }
  const ok = b === 0 && p === 0 && src.trim().length > 100;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ' braces=' + b + ' parens=' + p + ' chars=' + src.length + ' lines=' + src.split('\n').length);
  if (!ok) bad += 1;
}
console.log('shaders=' + n + ' bad=' + bad);
process.exit(bad || n !== 9 ? 1 : 0);