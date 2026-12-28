// Thử QR thanh toán: người tạo nhóm tải lên → link bill → ảnh xuất ra → thành viên khác → xóa. Firestore giả trong bộ nhớ, theo đúng luật "bil… chỉ tạo".
//   node tools/serve.js &   rồi   node tools/qr-test.js <ảnh-qr.png>      (ảnh chụp ở tools/out/qr-*.png)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'out'), QR = process.argv[2], URL0 = 'http://localhost:8123'; fs.mkdirSync(OUT, { recursive: true });
const db = new Map(); let tick = 0, bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'OK  ' : 'LỖI ', n, x); };
async function ctxNew(b){
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.route(/gstatic\.com\/firebasejs/, r => r.abort());
  await ctx.route(/firestore\.googleapis/, r => { const q = r.request(), u = new URL(q.url()), code = u.pathname.split('/').pop(), cur = db.get(code), J = (s, o) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (q.method() === 'GET') return cur ? J(200, cur) : J(404, {});
    const ut = u.searchParams.get('currentDocument.updateTime');
    if (!/^[A-Za-z0-9]{20,40}$/.test(code) || (cur && code.startsWith('bil'))) return J(403, {});
    if (cur && u.searchParams.get('currentDocument.exists') === 'false') return J(409, {}); if (ut && cur?.updateTime !== ut) return J(400, {});
    const d = { fields: JSON.parse(q.postData()).fields, updateTime: new Date(1.8e12 + ++tick).toISOString() }; db.set(code, d); J(200, d); });
  const F = path.join(__dirname, '.fonts'), H = path.join(__dirname, '.html2canvas.min.js');
  if (fs.existsSync(H)) await ctx.route(/html2canvas/, r => r.fulfill({ contentType: 'application/javascript', path: H }));
  if (fs.existsSync(F)) { let css = ''; for (const s of ['latin', 'latin-ext', 'vietnamese']) for (const w of [400, 500, 700]) css += fs.readFileSync(path.join(F, `${s}-${w}.css`), 'utf8');
    await ctx.route(/fonts\.googleapis\.com/, r => r.fulfill({ contentType: 'text/css', body: css.replace(/url\(\.\/files\/([^)]+)\)/g, 'url(https://fonts.gstatic.com/x/$1)') }));
    await ctx.route(/fonts\.gstatic\.com\/x\//, r => r.fulfill({ path: path.join(F, 'files', r.request().url().split('/x/')[1]) })); }
  return ctx;
}
(async () => {
  const b = await chromium.launch(), ctx = await ctxNew(b), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const shot = (n, pg = p) => pg.screenshot({ path: path.join(OUT, `qr-${n}.png`), fullPage: true });
  const save = async (n, pg = p) => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => screenshot(0, document.querySelector('.sumv')))]); await d.saveAs(path.join(OUT, `qr-${n}.png`)); };
  await p.goto(URL0 + '/'); await p.waitForTimeout(800); await p.click('#toCreate'); await p.waitForTimeout(400); await p.fill('#aName', 'Coong'); await p.waitForTimeout(900); await p.click('#onbGo'); await p.waitForTimeout(500);
  await p.keyboard.type('1234'); await p.waitForTimeout(500); await p.keyboard.type('1234'); await p.waitForTimeout(1500);
  await p.click('#newGroup'); await p.fill('#gName', 'Cầu Lông'); for (const n of ['Quân', 'Linh']) { await p.fill('#fName', n); await p.keyboard.press('Enter'); }
  await p.click('#saveGroup'); await p.waitForTimeout(800);
  await p.evaluate(() => { const [a, q, l] = G.members.map(m => m.id); G.exps.push({ id: newId(), at: Date.now(), name: 'Sân', parts: [a, q, l], flows: [{ id: a, role: 'pay', amt: 300000 }], by: myUid() }); save(); go('sum'); }); await p.waitForTimeout(1800);
  ok('chưa có QR: chủ nhóm thấy nút Upload', await p.locator('.qradd').isVisible()); await shot('1-chua-co');
  await save('2-anh-chua-co');
  const bill = await p.evaluate(() => G.bill), v = await (await ctxNew(b)).newPage(); v.on('pageerror', e => errs.push('bill: ' + e.message));
  await v.goto(`${URL0}/bills/${bill}`); await v.waitForTimeout(1500); ok('bill chưa có QR: không hiện gì', await v.locator('.sumv').isVisible() && !(await v.locator('#qrBox').isVisible()));
  const pick = async f => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-qrup]').click()]); await fc.setFiles(f); await p.waitForTimeout(1500); };
  await pick({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('hỏng') }); ok('ảnh hỏng: báo lỗi, không lưu', !(await p.evaluate(() => G.qr)), await p.locator('#toast').innerText());
  await pick(QR); const c1 = await p.evaluate(() => G.qr); ok('tải lên xong', /^bilqr/.test(c1) && await p.locator('.qrcard img').isVisible()); await p.waitForTimeout(2500); await shot('3-co-qr'); await save('4-anh-co-qr');
  ok('sổ không chứa ảnh', ![...db].some(([k, d]) => !k.startsWith('bilqr') && d.fields.data.stringValue.includes('data:image')));
  await v.reload(); await v.waitForTimeout(1500); ok('bill có QR, không có tiêu đề và nút', await v.locator('.qrcard img').isVisible() && !(await v.locator('.qrh, .qradd').count())); await shot('5-bill', v); await save('6-anh-tu-bill', v);
  await p.reload(); await p.waitForTimeout(1500); await p.evaluate(() => { G = root.groups[0]; go('sum'); screenshot(0, document.querySelector('.sumv')); }); ok('xuất ảnh ngay khi QR chưa tải xong', !!(await p.waitForEvent('download')));
  await pick(QR); ok('đổi QR: mã mới', await p.evaluate(c => G.qr !== c, c1));
  ok('gộp nhóm chung giữ QR mới', await p.evaluate(() => { const o = { ...G, qr: undefined, mat: 1 }, n = { ...G, mat: 2 }; return mergeG(o, n).qr === G.qr && mergeG(n, o).qr === G.qr && metaOf(o) !== metaOf(n); }));
  await p.evaluate(() => { G.by = 'nguoi-khac'; rerender(); }); ok('không phải chủ nhóm: thấy QR, không có nút', await p.locator('.qrcard img').isVisible() && !(await p.locator('.qract').count()));
  await p.evaluate(() => { window._q = G.qr; delete G.qr; rerender(); }); ok('không phải chủ nhóm, chưa có QR: không hiện gì', !(await p.locator('#qrBox').isVisible()));
  await p.evaluate(() => { G.by = myUid(); G.qr = window._q; rerender(); }); await p.click('[data-qrdel]'); await p.click('[data-doqrdel]'); await p.waitForTimeout(1500); ok('xóa QR', await p.locator('.qradd').isVisible());
  await v.reload(); await v.waitForTimeout(1500); ok('bill sau khi xóa: không hiện', !(await v.locator('#qrBox').isVisible()));
  ok('không có lỗi JS', !errs.length, errs.join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
})();
