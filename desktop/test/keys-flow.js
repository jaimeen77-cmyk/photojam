// 라이트룸 단축키(keys.js)와 설명서(help.js) 확인. 단축키 화면에 적힌 글쇠가 정말 그 일을 하는지 본다
const assert = require('node:assert/strict'), path = require('node:path');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const val = (page, id) => page.evaluate(id => +document.getElementById(id).value, id), tab = page => page.getAttribute('body', 'data-tab'), has = (page, c) => page.evaluate(c => document.body.classList.contains(c), c);
const press = async (page, ...l) => { for (const k of l) await page.keyboard.press(k); }, until = (page, f, a) => page.waitForFunction(f, a, { timeout: 20000 });
const loose = page => page.evaluate(() => document.activeElement?.blur());

// 보정 화면. 사진 한 장을 보정하지 않은 채로 시작해서 그대로 돌려놓는다
async function pc(page) {
  await page.click('#helpBtn'); await until(page, () => document.getElementById('helpBox').open); assert.ok(await page.isVisible('#helpGuide')); await shot(page, '90-설명서');
  await press(page, 'Control+/'); assert.ok(await page.isVisible('#helpList') && !await page.isVisible('#helpGuide')); await shot(page, '91-단축키');
  await page.fill('#helpFind', '자르기 초기화'); assert.equal(await page.locator('#helpList dl div:visible').count(), 1); await page.fill('#helpFind', '없는말'); assert.ok(await page.isVisible('#helpNone')); await page.click('#helpClose');
  await until(page, () => !document.activeElement.id); // 닫은 뒤 단추에 초점이 남지 않는다
  await loose(page);
  // 막대: 마침표로 고르고, 올리고, 실행 취소 한 번으로 되돌린다
  await page.click('#tabs [data-t=edit]'); await loose(page); await press(page, '.'); const id = await page.evaluate(() => document.activeElement.id); assert.ok(id); const was = await val(page, id);
  await press(page, '='); const one = await val(page, id) - was; assert.ok(one > 0); await press(page, 'Shift+='); assert.ok(await val(page, id) - was > one * 3); await press(page, 'Control+z', 'Control+z'); assert.equal(await val(page, id), was); await press(page, '=', ';'); assert.equal(await val(page, id), was); await press(page, 'Control+z', 'Control+z');
  await loose(page); await press(page, 'v'); assert.equal(await page.getAttribute('#bw', 'aria-pressed'), 'true'); await press(page, 'v');
  // 글자를 쓰는 칸에서는 단축키가 듣지 않는다
  await press(page, 'Control+Shift+n'); await page.fill('#newName', ''); await page.type('#newName', 'v'); assert.equal(await page.inputValue('#newName'), 'v'); await page.click('#partNo'); assert.equal(await page.getAttribute('#bw', 'aria-pressed'), 'false');
  // 항목 펴기, 사진에서 고르기
  await loose(page); const open = () => page.getAttribute('.acc[data-s=effect] .fold', 'aria-expanded'), o = await open(); await press(page, 'Control+8'); assert.notEqual(await open(), o); await press(page, 'Control+8'); assert.equal(await open(), o);
  await press(page, 'w'); assert.equal(await page.getAttribute('#wbPick', 'aria-pressed'), 'true'); await press(page, 'w'); assert.equal(await page.getAttribute('#wbPick', 'aria-pressed'), 'false');
  await press(page, 'Control+Alt+Shift+S'); assert.deepEqual([await page.inputValue('#mixBy'), await page.getAttribute('#mixAim', 'aria-pressed')], ['sa', 'true']); await press(page, 'Control+Alt+Shift+N'); assert.equal(await page.getAttribute('#mixAim', 'aria-pressed'), 'false');
  // 자르기: 비율 고정, 가로세로 바꾸기, 초기화, 회전
  const box = () => page.evaluate(() => { const r = document.getElementById('cropBox').getBoundingClientRect(); return r.width / r.height; });
  await press(page, 'r'); await page.waitForTimeout(300); const a = await box(); await press(page, 'x'); await page.waitForTimeout(300); assert.ok(Math.abs(await box() * a - 1) < .05, `${a} ${await box()}`); await press(page, 'Control+Alt+r'); await page.waitForTimeout(300); assert.ok(Math.abs(await box() / a - 1) < .02); await press(page, 'Enter'); assert.equal(await tab(page), 'edit');
  await press(page, 'Control+]', 'Control+[');
  // 지우기와 마스크
  await press(page, 'q'); assert.equal(await tab(page), 'erase'); await press(page, 'q', 'Shift+W'); assert.equal(await tab(page), 'mask'); await press(page, 'k', 'k'); assert.equal(await page.locator('#maskList .mk').count(), 1, '칠하지 않은 브러시를 또 만들지 않는다'); await press(page, 'Delete'); assert.equal(await page.locator('#maskList .mk').count(), 0); await press(page, 'Shift+W');
  // 보기
  const z = () => page.textContent('#zoom'), z0 = await z(); await press(page, 'z'); await until(page, t => document.getElementById('zoom').textContent !== t, z0); await press(page, 'Space'); await until(page, t => document.getElementById('zoom').textContent === t, z0);
  for (const [k, s] of [['F7', '#rail'], ['F8', 'aside'], ['F5', 'header >> nth=0'], ['t', '#tools']]) { await press(page, k); assert.equal(await page.isVisible(s), false, k); await press(page, k); assert.ok(await page.isVisible(s), k); }
  await press(page, 'l'); assert.ok(await has(page, 'dim1')); await press(page, 'l', 'l'); assert.ok(!await has(page, 'dim1') && !await has(page, 'dim2'));
  const full = () => page.evaluate(() => !!document.fullscreenElement); await press(page, 'f'); await until(page, () => document.body.classList.contains('solo') && document.fullscreenElement); await press(page, 'Escape'); await until(page, () => !document.body.classList.contains('solo') && !document.fullscreenElement); assert.ok(!await full() && await page.isVisible('header >> nth=0'));
  // 숫자 칸에서 Enter나 Esc를 누르면 칸에서 나와, 다음에 누른 글쇠가 숫자로 들어가지 않는다
  await page.fill('#expN', '1'); await press(page, 'Enter', '3'); assert.equal(await page.inputValue('#expN'), '1'); assert.equal(await page.evaluate(() => document.activeElement.id), ''); await page.click('#expN'); await press(page, 'Escape'); assert.equal(await page.evaluate(() => document.activeElement.id), ''); await press(page, '0');
  await press(page, 'Control+Shift+r'); while (!await page.isDisabled('#undo')) await press(page, 'Control+z'); assert.ok(await page.isDisabled('#undo')); await page.click('#tabs [data-t=edit]');
}
// 사진 목록. 사진이 세 장 넘게 보이는 상태에서 시작하고, 고른 것과 별점을 돌려놓는다
async function grid(page) {
  const rest = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))), sel = async () => { await rest(); return page.locator('#grid .cur').getAttribute('title'); }, n = async () => { await rest(); return page.locator('#grid .pick').count(); }, view = () => page.getAttribute('#gridSize [aria-pressed=true]', 'data-v'), stars = () => page.locator('#grid .cur').getAttribute('data-n'), starred = n => until(page, n => document.querySelector('#grid .cur')?.dataset.n === n, n); // 칸은 다음 화면을 그릴 때 바뀐다
  await loose(page); await press(page, 'Home'); const first = await sel(); await press(page, 'Control+ArrowRight'); const second = await sel(); assert.notEqual(second, first); await press(page, 'Control+ArrowLeft'); assert.equal(await sel(), first);
  const s0 = await stars(); await press(page, '3', ']'); await starred('4'); await press(page, 'Shift+Digit2'); assert.equal(await sel(), second, '다음 사진으로'); await press(page, 'Home'); await starred('2'); await press(page, s0);
  const v = await view(); await press(page, 'e'); assert.equal(await view(), 'fit'); assert.equal(await sel(), first); assert.ok(await page.isVisible('#gridFilm')); await press(page, 'F6'); assert.ok(!await page.isVisible('#gridFilm')); await press(page, 'F6'); assert.ok(await page.isVisible('#gridFilm')); await press(page, 'z'); assert.equal(await view(), v);
  for (const k of ['big', 'huge', 'huge']) { await press(page, '='); assert.equal(await view(), k); } await press(page, '-', '-'); assert.equal(await view(), v);
  await press(page, 'Control+a'); const all = await n(); assert.ok(all > 2); await press(page, '/'); assert.equal(await n(), all - 1); await press(page, 'Control+Shift+d'); assert.equal(await n(), 0); await press(page, 'Control+a', 'Control+d'); await rest(); assert.equal(await page.locator('#grid .cur').count(), 0);
  await press(page, 'Control+f'); assert.equal(await page.evaluate(() => document.activeElement.id), 'findText'); await page.click('#findBtn'); await loose(page);
  // 검색 칸에 g를 적을 수 있고, 거기서 Ctrl+Z는 글자를 되돌린다. 목록의 Ctrl+Z는 연 사진의 보정을 건드리지 않는다. 위쪽 단추로 연 창을 닫은 뒤에도 화살표가 듣는다
  await press(page, 'Control+f'); await page.keyboard.type('jpg'); assert.equal(await page.inputValue('#findText'), 'jpg'); assert.ok(await has(page, 'gridOn')); await press(page, 'Control+z'); assert.notEqual(await page.inputValue('#findText'), 'jpg'); await page.fill('#findText', ''); await page.click('#findBtn'); await loose(page);
  for (const b of ['#helpBtn', '#setBtn']) { await press(page, 'Home'); await page.click(b); await press(page, 'Escape'); await until(page, () => !document.querySelector('dialog[open]')); await page.waitForTimeout(100); await press(page, 'ArrowRight'); assert.equal(await sel(), second, b); }
  // 고른 사진을 열어 바로 자르기로
  await press(page, 'Home', 'r'); await until(page, () => !document.body.matches('.gridOn,.wait') && document.body.dataset.tab === 'crop'); await press(page, 'Enter'); const ev = await page.inputValue('#expN'), to = ev === '1' ? '2' : '1'; await page.evaluate(v => { const e = document.getElementById('expN'); e.value = v; e.dispatchEvent(new Event('change')); }, to); await press(page, 'g'); await until(page, () => document.body.classList.contains('gridOn'));
  await press(page, 'Control+z'); assert.equal(await page.inputValue('#expN'), to, '보이지 않는 사진의 보정을 취소하지 않는다'); assert.ok(await page.isVisible('#keyTip')); await press(page, 'g'); await until(page, () => !document.body.classList.contains('gridOn')); await press(page, 'Control+z'); assert.equal(await page.inputValue('#expN'), ev); await press(page, 'g'); await until(page, () => document.body.classList.contains('gridOn'));
}
const toGrid = async page => { if (!await page.evaluate(() => document.body.classList.contains('gridOn'))) await page.click('#libBtn'); };
async function phone(page) {
  await toGrid(page); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('body>header button')].filter(b => b.offsetWidth && b.scrollWidth > b.clientWidth).map(b => b.id)), [], '위쪽 단추의 글이 잘리지 않는다');
  await page.click('#helpBtn'); await until(page, () => document.getElementById('helpBox').open); await shot(page, '92-휴대폰 설명서'); await page.click('#helpTabs [data-k=keys]'); assert.ok(await page.evaluate(() => document.getElementById('helpBody').scrollWidth <= innerWidth)); await shot(page, '93-휴대폰 단축키'); await page.click('#helpClose'); }
module.exports = { pc, grid, phone };
