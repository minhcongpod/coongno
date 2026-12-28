/* ================= QR thanh toán của nhóm (trang Tổng kết, link bill, ảnh xuất ra) =================
   g.qr = mã bản ghi books/bilqr<22 ký tự> = { img: ảnh JPEG dạng data: }. Để riêng, không nhét ảnh vào nhóm: sổ và nhóm chung bị giới hạn 1MB một bản ghi.
   Mã bắt đầu bằng "bil" nên firestore.rules chỉ cho tạo, không cho sửa: không ai tráo được ảnh của một mã đã có. Đổi QR = tạo bản ghi mới rồi trỏ g.qr sang.
   Chỉ người tạo nhóm thêm / đổi / xóa. Người khác, link bill và ảnh xuất ra: có QR thì hiện, không có thì không hiện gì. */
const QR_IMG = new Map(), QR_WAIT = new Map(), QR_ERR = new Set();   // mã → ảnh đã tải / đang tải / vừa tải lỗi
const canQr = () => !BILL && !!G && canDelG(G);
const QR_OK = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;   // dữ liệu từ máy chủ: chỉ nhận đúng ảnh
function qrGet(code){
  if (!code || QR_IMG.has(code)) return Promise.resolve(QR_IMG.get(code) || '');
  if (!QR_WAIT.has(code)) QR_WAIT.set(code, fsGet(code).then(r => { const s = String(r?.data?.img || ''); if (!QR_OK.test(s)) throw 0; QR_IMG.set(code, s); QR_ERR.delete(code); return s; })
    .catch(() => { QR_ERR.add(code); return ''; }).finally(() => { QR_WAIT.delete(code); qrDraw(); }));
  return QR_WAIT.get(code);
}
function qrHTML(){
  const own = canQr(), code = G?.qr, img = code && QR_IMG.get(code);
  if (!code) return own ? `<button class="qradd" data-qrup>${svg('i-share')}Upload QR thanh toán</button>` : '';
  if (!img && !own) return '';
  return `<div class="qrcard">${BILL ? '' : `<div class="qrh"><h2>QR thanh toán</h2>${own ? `<span class="qract"><button data-qrup>Đổi</button><button class="del" data-qrdel>Xóa</button></span>` : ''}</div>`}${img ? `<img src="${img}" alt="QR thanh toán">` : `<p>${QR_ERR.has(code) ? 'Chưa tải được ảnh QR. Kiểm tra mạng rồi mở lại trang này.' : 'Đang tải ảnh QR…'}</p>`}</div>`;
}
const qrBox = () => { const h = qrHTML(); if (G?.qr && !QR_IMG.has(G.qr)) qrGet(G.qr); return `<div class="qrbox" id="qrBox"${h ? '' : ' hidden'}>${h}</div>`; };
function qrDraw(){ const b = $('#qrBox'); if (!b || view !== 'sum') return; const h = qrHTML(); b.innerHTML = h; b.hidden = !h; }   // chỉ vẽ lại khối QR, không đụng phần còn lại của trang
/* thu nhỏ ảnh chọn từ máy; ảnh chụp màn hình app ngân hàng vẫn giữ nguyên khung (tên, số tài khoản) */
async function qrShrink(file){
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    for (const max of [1400, 1000, 700]) {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);   // PNG nền trong suốt: lót trắng để quét được
      const s = c.toDataURL('image/jpeg', .9); if (s.length < 700000) return s;
    }
  } catch(_) {} finally { URL.revokeObjectURL(u); }
  return '';
}
function qrSet(gid, code){   // tìm lại nhóm theo id: đồng bộ có thể đã thay object nhóm trong lúc tải ảnh lên
  const g = root.groups.find(x => x.id === gid); if (!g || !canDelG(g)) return false;
  const had = !!g.qr; if (code) g.qr = code; else delete g.qr;
  logAct(g, code ? 'group' : 'rm', code ? (had ? 'Đổi QR thanh toán' : 'Thêm QR thanh toán') : 'Xóa QR thanh toán', { go: 'sum' });
  g.uat = Date.now(); markShared(g); save(); if (G?.id === gid) qrDraw(); return true;
}
let qrBusy = false;
async function qrUpload(file, gid){
  if (qrBusy) return; qrBusy = true; toast('Đang tải QR lên…');
  try {
    const img = await qrShrink(file); if (!img) { toast('Không đọc được ảnh này, chọn ảnh khác'); return; }
    const code = 'bilqr' + newCode();
    if (!onWeb || await fsPut(code, { img }, Date.now(), 'new') !== 'ok') throw 0;
    QR_IMG.set(code, img); if (qrSet(gid, code)) toast('Đã thêm QR thanh toán');
  } catch(_) { toast('Chưa tải được QR lên, thử lại khi có mạng'); } finally { qrBusy = false; }
}
function qrPick(){
  if (!canQr() || qrBusy) return; const gid = G.id;
  $('#qrFile')?.remove(); const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.id = 'qrFile'; i.hidden = true;
  i.onchange = () => { const f = i.files[0]; i.remove(); if (f) qrUpload(f, gid); };
  document.body.appendChild(i); i.click();   // gắn vào trang: iPhone bỏ qua ô chọn tệp không nằm trong trang
}
