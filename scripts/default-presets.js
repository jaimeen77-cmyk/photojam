// assets/presets/의 라이트룸 사전 설정(.xmp)을 앱과 같은 web/xmp.js로 읽어 web/default-presets.js를 만든다.
// 파일을 넣거나 빼거나 web/xmp.js를 고친 뒤에 다시 돌린다: node scripts/default-presets.js
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), { chromium } = require(path.join(root, 'desktop/node_modules/playwright-core'));
(async () => {
  const dir = path.join(root, 'assets/presets'), files = fs.readdirSync(dir).filter(f => f.endsWith('.xmp')).sort().map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
  const exe = process.env.CHROME || '/opt/pw-browsers/chromium', b = await chromium.launch({ executablePath: exe });
  try {
    const page = await b.newPage(); await page.addScriptTag({ path: path.join(root, 'web/xmp.js') });
    const list = await page.evaluate(async files => { self.photoAI = { fix: true }; const out = []; for (const [f, t] of files) out.push({ ...await PhotoXmp(t, f), group: '포토잼 프리셋' }); return out; }, files);
    // 마스크의 번호는 적용할 때 새로 매기므로, 다시 만들어도 파일이 같도록 순서대로 적는다
    let n = 0; for (const p of list) for (const m of p.masks) { m.id = 'd' + n++; for (const q of m.parts) q.id = 'd' + n++; }
    if (new Set(list.map(p => p.id)).size !== list.length) throw new Error('같은 사전 설정이 두 번 들어 있어요');
    fs.writeFileSync(path.join(root, 'web/default-presets.js'), '// 앱에 처음부터 들어 있는 프리셋. scripts/default-presets.js가 만든 파일이라 손으로 고치지 않는다\nself.PhotojamDefaults=[\n' + list.map(p => JSON.stringify(p)).join(',\n') + '\n];\n');
    console.log(list.length + '개'); for (const p of list) console.log(p.name, '|', p.v.ai ? 'AI ' + p.v.ai : '', p.masks.length ? '마스크 ' + p.masks.length : '', p.note.join(' / '));
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
