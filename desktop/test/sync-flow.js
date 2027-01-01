// 여러 장에 보정 붙여넣기(sync.js), 보정 화면 아래의 사진 띠, 고르지 않은 사진이 고른 것처럼 보이지 않는지
const assert = require('node:assert/strict');
const tile = (page, n) => page.locator('#grid button', { has: page.locator('b', { hasText: n }) }), strip = (page, n) => page.locator('#film button', { has: page.locator('b', { hasText: n }) });
const opened = (page, n) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn'), n, { timeout: 60000 });
const value = (page, k) => page.inputValue('#' + k + 'N'), set = (page, k, v) => page.evaluate(([k, v]) => { const e = document.getElementById(k + 'N'); e.value = v; e.dispatchEvent(new Event('change')); }, [k, v]);
const done = (page, t) => page.waitForFunction(t => !document.getElementById('syncDone').hidden && document.getElementById('syncDoneText').textContent.includes(t), t, { timeout: 60000 });
const picks = (page, n) => page.waitForFunction(n => document.querySelectorAll('#grid .pick').length === n, n);

// 사진 띠가 보정 칸 아래, 화면 안에 온전히 있는지. 안드로이드에서는 자판이 닫히며 화면 크기가 바뀌는 동안 잠깐 어긋날 수 있어 5초까지 기다리고, 어긋났으면 크기를 적어 둔다
async function atBottom(page) {
  let last, was;
  for (let i = 0; i < 25; i++) {
    const r = await page.evaluate(() => { const q = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom].map(v => Math.round(v * 10) / 10); }, [st, sb] = q('#strip'), [, pb] = q('#panel'), a = document.activeElement;
      return { ok: sb - st > 40 && sb <= innerHeight + 1 && document.getElementById('strip').getBoundingClientRect().right <= innerWidth + 1 && (innerWidth > 699 || st >= pb - 1 && sb >= innerHeight - 1), strip: [st, sb], panel: q('#panel'), stage: q('#stage'), body: q('body'), inner: innerHeight, view: visualViewport.height, scroll: [scrollY, visualViewport.offsetTop], focus: a?.id || a?.tagName }; });
    last = JSON.stringify(r); if (!r.ok && last !== was) console.log('사진 띠의 자리', i * 200 + 'ms', was = last); if (r.ok) { if (i) console.log('사진 띠가 제자리로', i * 200 + 'ms', last); return; } await page.waitForTimeout(200);
  }
  assert.fail('사진 띠가 화면 맨 밑에 있다: ' + last);
}

// 휴대폰에서 고르기를 시작했을 때: 안내 글이 한 줄이고, 단추들은 그 아래 한 줄에 화면 안으로 들어간다. 설정 단추는 보정 화면에 없다
async function picking(page) {
  const r = await page.evaluate(() => { const q = id => document.getElementById(id).getBoundingClientRect(), i = document.getElementById('stripInfo'), t = document.createRange(), b = ['stripSync', 'stripSave', 'stripAll', 'stripNone'].map(q); t.selectNodeContents(i);
    return { text: i.textContent, lines: new Set([...t.getClientRects()].map(r => Math.round(r.top))).size, row: b.every(r => Math.abs(r.top - b[0].top) < 1 && r.right <= innerWidth && r.top >= q('stripInfo').bottom - 1), set: [...document.querySelectorAll('.setOpen')].filter(b => b.offsetParent).length }; });
  assert.deepEqual(r, { text: '사진을 눌러 골라 주세요', lines: 1, row: true, set: 0 });
  for (const t of ['preset', 'edit']) { await page.click(`#tabs [data-t=${t}]`); assert.equal(await page.evaluate(() => [...document.querySelectorAll('.setOpen')].filter(b => b.offsetParent).length), 0, t); }
}

// 사진이 names 네 장만 보이는 목록에서 시작한다. 끝나면 보정을 모두 지우고 목록으로 돌아온다
async function sync(page, names, shot) {
  const small = await page.evaluate(() => matchMedia('(max-width:699px)').matches), [a, b, c, d] = names, cdp = small && await page.context().newCDPSession(page);
  const touch = async (l, ms) => { await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 3 }] }); if (ms) await page.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const more = async (l, first) => small ? touch(l, first ? 700 : 0) : l.click(first ? {} : { modifiers: ['Control'] }), open = async n => { if (await page.isVisible('#grid')) { if (small) await touch(tile(page, n)); else await tile(page, n).click(); await page.click('#infoOpen'); } else await strip(page, n).click(); await opened(page, n); };
  const grid = async () => { await page.click('#libBtn'); await page.waitForSelector('#grid', { state: 'visible' }); };
  const ring = n => tile(page, n).locator('span').evaluate(s => { const c = getComputedStyle(s); return c.outlineStyle === 'none' || c.outlineWidth === '0px' ? '' : c.outlineColor; });

  if (small) { // 마지막 한 장을 빼면 고르기가 끝나고, 어느 사진에도 테두리가 남지 않는다
    await more(tile(page, a), true); await picks(page, 1); assert.ok(await page.isVisible('#gridPick')); await more(tile(page, a)); await picks(page, 0); await page.waitForSelector('#gridPick', { state: 'hidden' }); for (const n of names) assert.equal(await ring(n), '', n);
    await more(tile(page, a), true); await more(tile(page, b)); await page.click('#pickNone'); await page.waitForSelector('#gridPick', { state: 'hidden' }); await page.waitForTimeout(100); for (const n of names) assert.equal(await ring(n), '', n);
  }
  // 보정한 한 장과 함께 골라 붙여넣는다. 그 사진의 보정을 먼저 권하고, 단추는 맨 앞에 있다
  await open(a); await set(page, 'exp', '1'); await set(page, 'sat', '30'); await page.waitForTimeout(1200);
  await open(c); await set(page, 'con', '20'); await page.waitForTimeout(1200); await grid(); if (small) { await page.waitForTimeout(100); assert.equal(await ring(c), '', '보정하고 돌아와도 고른 것처럼 보이지 않는다'); }
  await more(tile(page, a), true); await more(tile(page, b)); await picks(page, 2); await page.waitForTimeout(200); await shot('80-동기화 단추');
  assert.ok(await page.evaluate(() => { const l = [...document.getElementById('gridPick').children].filter(b => b.offsetParent).map(b => [b.id, b.getBoundingClientRect()]), f = l.find(b => b[0] === 'pickSync')[1]; return l.every(([k, r]) => r.right <= innerWidth && (k === 'pickSync' || r.top >= f.bottom - 1 || r.left >= f.right)); }), '맨 앞에 있고 겹치거나 넘치지 않는다');
  await more(tile(page, c)); await more(tile(page, d)); await picks(page, 4); await page.click('#pickSync'); await page.waitForSelector('#syncBox[open]'); await page.selectOption('#syncFrom', { label: a }); await page.waitForTimeout(100); await shot('81-동기화 창'); assert.match(await page.textContent('#syncNote'), /1장은/); assert.match(await page.textContent('#syncGo'), /3장/);
  assert.ok(await page.evaluate(() => { const r = document.getElementById('syncBox').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
  await page.uncheck('#sync_color'); await page.click('#syncGo'); await done(page, '3장에 보정을'); await page.waitForFunction(() => document.querySelectorAll('#grid .ed').length === 4, null, { timeout: 30000 }); await page.waitForTimeout(1500); await shot('82-동기화 뒤');
  // 고른 항목만 바뀌고, 연 사진과 열지 않은 사진 모두에 들어간다. 열면 실행 취소로 전으로 돌아간다
  await page.click('#syncHide'); if (small) await page.click('#pickNone'); await open(b); assert.deepEqual([await value(page, 'exp'), await value(page, 'sat')], ['1', '0']); await page.click('#undo'); assert.equal(await value(page, 'exp'), '0'); await page.click('#redo'); await page.waitForTimeout(900);
  await open(c); assert.deepEqual([await value(page, 'exp'), await value(page, 'con'), await value(page, 'sat')], ['1', '0', '0'], '같은 묶음의 대비는 새 값으로 바뀐다');
  // AI 노이즈 제거는 따로 고르는 항목이고, 붙여넣은 사진을 열면 그 사진에서 계산한다. 모델은 느려서 계산만 흉내 낸다 안드로이드 앱과 시놀로지에는 없는 기능이다(nofix.js)
  if (await page.evaluate(() => photoAI.fix)) {
  await page.evaluate(() => { const D = PhotoDenoise, run = D.run; self.ran = []; self.unstub = () => { D.run = run; }; D.run = async E => { self.ran.push(document.getElementById('fileName').textContent); E.startRes(D.SCALE); }; });
  const ran = n => page.waitForFunction(n => self.ran.includes(n) && document.getElementById('aiStop').hidden, n, { timeout: 60000 }), send = async (on, note = on) => { await grid(); if (small) { await more(tile(page, a), true); await more(tile(page, b)); await more(tile(page, d)); } else { await tile(page, a).click(); await more(tile(page, b)); await more(tile(page, d)); } await picks(page, 3); await page.click('#pickSync'); await page.waitForSelector('#syncBox[open]'); await page.selectOption('#syncFrom', await page.locator('#syncFrom option', { hasText: a }).first().getAttribute('value'));
    assert.match(await page.textContent('#syncList label:has(#sync_ai)'), /AI 노이즈 제거/); await page.setChecked('#sync_ai', on); if (on) await shot('84-동기화 AI 노이즈 제거'); await page.click('#syncGo'); if (note) { await page.waitForSelector('#whenBox[open]'); await page.click('#whenOpen'); } await done(page, '2장에 보정을'); assert.equal(/AI 노이즈 제거는 사진마다/.test(await page.textContent('#syncDoneText')), note); await page.click('#syncHide'); if (small) await page.click('#pickNone'); };
  await open(a); await set(page, 'ai', '60'); await ran(a); await page.waitForTimeout(1200); await send(false); await open(b); assert.equal(await value(page, 'ai'), '0', '끄면 옮기지 않는다');
  await send(true); await open(b); assert.equal(await value(page, 'ai'), '60'); await ran(b); assert.ok(!(await page.evaluate(n => self.ran.includes(n), d)), '열지 않은 사진은 아직 계산하지 않는다'); await open(a); await set(page, 'ai', '0'); await page.waitForTimeout(900); await send(true, false); await open(b); assert.equal(await value(page, 'ai'), '0', '끈 것도 옮긴다'); await page.evaluate(() => self.unstub());
  }
  // 사진 띠: 복사한 보정을 여러 장에 붙여넣고 되돌린다. 그 뒤에 고친 사진은 그대로 둔다
  await open(a); await atBottom(page); await page.waitForTimeout(300); await shot('83-사진 띠');
  if (small) { await page.click('#appliedBtn'); assert.ok(await page.evaluate(() => Math.abs(document.getElementById('applied').getBoundingClientRect().top - document.querySelector('aside').getBoundingClientRect().top) < 3), '적용한 보정이 보정 칸을 다 덮는다'); await page.click('#appliedClose'); }
  await page.evaluate(() => document.getElementById('copyBtn').click()); await page.check('#part_color'); await page.click('#partGo'); await page.click('#stripBtn'); if (small) await picking(page); await strip(page, b).click(); await strip(page, d).click(); assert.equal(await page.textContent('#stripInfo'), '2장 선택함'); assert.equal(await page.textContent('#fileName'), a, '고르는 동안에는 넘어가지 않는다'); await page.waitForTimeout(200); await shot('84-사진 띠에서 고르기');
  // 선택 취소는 고른 것만 풀고 고르기는 이어진다. 풀 것이 없으면 눌리지 않는다
  await page.click('#stripAll'); assert.equal(await page.textContent('#stripInfo'), '3장 선택함'); await page.click('#stripNone'); assert.equal(await page.textContent('#stripInfo'), '사진을 눌러 골라 주세요'); assert.ok(await page.isDisabled('#stripNone') && await page.isDisabled('#stripSync')); assert.equal(await page.getAttribute('#stripBtn', 'aria-pressed'), 'true'); assert.equal(await page.textContent('#fileName'), a); await strip(page, b).click(); await strip(page, d).click(); assert.equal(await page.textContent('#stripInfo'), '2장 선택함');
  await page.click('#stripSync'); await page.waitForSelector('#syncBox[open]'); assert.match(await page.locator('#syncFrom option').first().textContent(), /복사한 보정/); await page.click('#syncGo'); await done(page, '2장에 보정을'); await page.click('#stripBtn');
  await open(d); assert.equal(await value(page, 'sat'), '30'); await set(page, 'sat', '40'); await page.waitForTimeout(900); await page.click('#syncBack'); await done(page, '그대로 두었어요'); assert.equal(await value(page, 'sat'), '40'); await open(b); assert.deepEqual([await value(page, 'exp'), await value(page, 'sat')], ['1', '0'], '되돌리기'); await page.click('#syncHide');
  for (const n of names) { await open(n); await page.evaluate(() => document.getElementById('resetAll').click()); await page.waitForTimeout(100); } await grid(); await page.waitForFunction(() => !document.querySelector('#grid .ed')); if (small) { await cdp.detach(); }
  console.log('보정 동기화와 사진 띠 확인 완료');
}
module.exports = { sync };
