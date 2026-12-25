// 두 버전의 속도를 같은 기계에서 번갈아 재어 견준다: node verify/speed.js 이전버전 새버전|here 사진폴더 [결과.json] [pc|nas]
// 그래픽 카드가 없는 기계라 숫자 자체는 진짜 기기와 다르다. 두 버전의 차이만 본다. 다른 일을 함께 돌리지 않는다.
// 윈도우에서 설치된 앱 하나를 잴 때: node verify/speed.js --exe photojam.exe 사진폴더 결과.json
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { stand } = require('./stand.js');
const mid = l => [...l].sort((a, b) => a - b)[l.length >> 1], TIMES = +process.env.TIMES || 3;

async function once(o) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-speed-')), r = {}; let next, t = Date.now();
  const s = await stand({ ...o, home, ask: async () => [next] }), page = s.page, lap = async (k, f) => { const t = Date.now(); await f(); r[k] = Date.now() - t; };
  const shown = n => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), n, { polling: 20, timeout: 120000 });
  const open = async f => { next = path.join(o.photos, '큰 사진', f); await page.click('#open'); await shown(f); };
  try {
    if (s.login) { await page.fill('#nasId', s.login.account); await page.fill('#nasPw', s.login.password); await page.click('#nasGo'); await page.waitForSelector('html.in'); }
    await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent, null, { polling: 20 }); r['앱 켜기'] = Date.now() - t; await page.waitForTimeout(1500);
    await lap('2400만 화소 JPG 열기', () => open('2400만.jpg')); await page.waitForTimeout(800);
    await lap('다른 JPG 열기', () => open('2400만 둘째.jpg')); await page.waitForTimeout(800);
    await lap('2400만 화소 RAW 열기', () => open('2400만 RAW.dng')); await page.waitForTimeout(1500);
    // 막대를 움직인 뒤 막대그래프가 바뀔 때까지. 여덟 번의 가운데 값
    r['노출 막대에 화면이 따라오기'] = mid(await page.evaluate(async () => { const h = document.getElementById('hist'), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), e = document.getElementById('expN'), out = []; c.width = h.width; c.height = h.height;
      const see = () => { x.clearRect(0, 0, c.width, c.height); x.drawImage(h, 0, 0); return x.getImageData(0, 0, c.width, c.height).data.reduce((a, b, i) => (a * 31 + b + i % 7) | 0, 0); };
      for (let i = 1; i <= 8; i++) { const was = see(), t = performance.now(); e.value = String(i % 2 ? .6 + i / 20 : -.4 - i / 20); for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); while (see() === was) { if (performance.now() - t > 20000) throw new Error('막대를 움직여도 화면이 바뀌지 않아요'); await new Promise(ok => requestAnimationFrame(ok)); } out.push(Math.round(performance.now() - t)); await new Promise(ok => setTimeout(ok, 500)); } return out; }));
    await page.click('#save'); if (o.kind === 'pc') { next = path.join(home, '내보낸 사진'); fs.mkdirSync(next); await page.click('#dirPick'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, next); }
    const got = o.kind === 'nas' && page.waitForEvent('download', { timeout: 120000 });
    await lap('원본 크기 JPG로 내보내기', async () => { await page.click('#saveGo'); await (got || page.waitForFunction(() => document.getElementById('saveInfo').textContent.includes('내보냈어요') && !document.getElementById('saveGo').disabled, null, { polling: 20, timeout: 120000 })); });
    return r;
  } catch (e) { e.message += '\n' + s.errors.join('\n'); throw e; } finally { await s.close(); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); }
}
// 0.1초보다 많이, 그리고 15%보다 많이 느려진 것만 느려졌다고 본다. 켤 때마다 달라지는 폭이 그 차이보다 크면 판단하지 않는다
function compare(a, b) {
  if (a.length < 3) console.error('세 번보다 적게 재어 판정이 틀릴 수 있어요'); return Object.keys(b[0]).map(k => { const x = a.map(r => r[k]), y = b.map(r => r[k]), d = mid(y) - mid(x), spread = Math.max(...x) - Math.min(...x), far = Math.abs(d) > 100 && Math.abs(d) > mid(x) * .15;
    return { 항목: k, 이전: mid(x), 새것: mid(y), 차이: d, 판정: !far ? '비슷함' : Math.min(...y) > Math.max(...x) ? '느려짐' : Math.max(...y) < Math.min(...x) ? '빨라짐' : `다시 재 보기 (흔들림 ${spread}ms)`, 잰값: { 이전: x, 새것: y } }; });
}
module.exports = { compare };
if (require.main === module) (async () => {
  const a = process.argv.slice(2);
  if (a[0] === '--exe') { const l = []; for (let i = 0; i < TIMES; i++) l.push(await once({ kind: 'pc', exe: a[1], photos: path.resolve(a[2]) })); fs.writeFileSync(a[3], JSON.stringify(l)); console.log(l); return; }
  if (a[0] === '--compare') { const [x, y] = a.slice(1).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))); print(compare(x, y)); return; }
  const [old, now, photos, out, kind = 'pc'] = a, was = [], is = []; if (!photos) throw new Error('사용법: node verify/speed.js 이전버전 새버전|here 사진폴더 [결과.json] [pc|nas]');
  const run = async (v, l) => l.push(await once({ kind, version: v, photos: path.resolve(photos) }));
  for (let i = 0; i < TIMES; i++) for (const [v, l] of i % 2 ? [[now, is], [old, was]] : [[old, was], [now, is]]) await run(v, l); // 먼저 재는 쪽을 번갈아 바꾼다
  const r = compare(was, is); print(r); if (out) fs.writeFileSync(out, JSON.stringify({ 이전: old, 새것: now, 앱: kind, 결과: r }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
function print(r) { console.log('| 하는 일 | 이전 | 새 버전 | 판정 |\n| --- | --- | --- | --- |'); for (const x of r) console.log(`| ${x.항목} | ${(x.이전 / 1000).toFixed(2)}초 | ${(x.새것 / 1000).toFixed(2)}초 | ${x.판정} |`); }
