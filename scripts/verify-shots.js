// 검증 때 찍은 화면을 GitHub Actions 기록에 글자(base64)로 남기고, 기록에서 다시 그림으로 꺼낸다.
// 클라우드 작업 환경에서는 Actions에 올린 파일(artifact)은 받을 수 없고 기록만 읽을 수 있다.
//   node scripts/verify-shots.js print 폴더 이름...    있는 것만 남긴다
//   node scripts/verify-shots.js save 폴더 < 기록      꺼낸 그림의 경로를 적는다
const fs = require('node:fs'), path = require('node:path'), [cmd, dir, ...names] = process.argv.slice(2);
if (cmd === 'print') {
  for (const n of names) { const f = path.join(dir, n + '.png'); if (fs.existsSync(f)) for (const s of fs.readFileSync(f).toString('base64').match(/.{1,4000}/g)) console.log(`@그림@${n}@${s}`); }
} else if (cmd === 'save') {
  const all = {};
  for (const m of fs.readFileSync(0, 'utf8').matchAll(/@그림@([^@/\\\n]{1,40})@([A-Za-z0-9+/=]+)/g)) (all[m[1]] ??= []).push(m[2]);
  for (const [n, s] of Object.entries(all)) { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, path.basename(n) + '.png'); fs.writeFileSync(f, Buffer.from(s.join(''), 'base64')); console.log('화면:', f); }
} else { console.error('print 또는 save'); process.exit(1); }
