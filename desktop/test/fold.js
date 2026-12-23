// 보정 탭의 항목을 펴는 도우미. only: 다른 항목은 접고 그것만 편다(휴대폰). all: 모두 편다(PC)
async function only(page, s) {
  if (await page.getAttribute('#tabs [data-t=edit]', 'aria-pressed') !== 'true') await page.click('#tabs [data-t=edit]');
  await page.evaluate(s => { for (const b of document.querySelectorAll('.acc .fold[aria-expanded=true]')) if (b.closest('.acc').dataset.s !== s) b.click(); }, s);
  const b = page.locator(`[data-s=${s}] .fold`); if (await b.getAttribute('aria-expanded') !== 'true') await b.click();
}
const all = page => page.evaluate(() => { for (const b of document.querySelectorAll('.acc .fold[aria-expanded=false], .acc .more[aria-expanded=false]')) b.click(); document.getElementById('panel').scrollTop = 0; });
module.exports = { only, all };
