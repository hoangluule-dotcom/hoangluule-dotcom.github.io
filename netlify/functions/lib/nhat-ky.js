/* DBV247 — Nhật ký hội thoại chatbot (Netlify Blobs, store "dbv247-chat-log")
   ===========================================================================
   Mục đích: biết bot trả lời sai/không trả lời được câu gì để bổ sung
   kien-thuc/hoi-dap.md. Báo cáo tuần: chat-bao-cao-background.js.

   Khoá: "phien/<ngày VN>/<mã phiên>" → { sid, ngay, page, lead, luot:[{t,q,a,nhom,cc,kb,vote}] }
   Một phiên chỉ do một trình duyệt ghi tuần tự nên không tranh ghi.
   Khách quay lại trong 7 ngày (trình duyệt giữ mã phiên) → cả cuộc được DỜI sang ngày hôm nay
   (phienHomNay), nên một khách chỉ có một cuộc và luôn nằm ở ngày chat gần nhất.

   Bảo vệ dữ liệu cá nhân (NĐ 13/2023): số điện thoại và email được LƯU để tư vấn viên đọc ở trang
   Chat trực tuyến (anh Hoàng 16/12/2026); dãy số dài khác (CCCD, số tài khoản) che trước khi lưu.
   Mọi đường ra khác — file huấn luyện, báo cáo tuần, Claude gợi ý, tin báo Zalo/Telegram — phải qua che(). Tự xoá sau 90 ngày kể từ ngày chat gần nhất.
   Ghi lỗi không bao giờ làm hỏng câu trả lời cho khách.
*/
'use strict';

const { getStore } = require('@netlify/blobs');
const SITE_ID = 'df7ffacd-8e52-4769-b95b-23c978b36e29';
const STORE = 'dbv247-chat-log';

function kho() {
  try { return getStore({ name: STORE, consistency: 'strong' }); }
  catch (e) {
    const token = process.env.NETLIFY_ACCESS_TOKEN;
    if (!token) return null;
    return getStore({ name: STORE, siteID: process.env.SITE_ID || SITE_ID, token, consistency: 'strong' });
  }
}

function ngayVN(ms) {
  return new Date((ms || Date.now()) + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function che(s, max) {
  return String(s || '')
    .replace(/(\+?\d[\d\s.\-]{7,}\d)/g, (m) => {
      if (/^\d{1,3}([.,]\d{3}){2,}$/.test(m.trim())) return m;   // số tiền dạng 450.000.000 — giữ lại
      return m.replace(/\D/g, '').length >= 8 ? '[số đã ẩn]' : m;
    })
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[email đã ẩn]')
    .slice(0, max || 600);
}

/* Như che() nhưng giữ số điện thoại, email — CHỈ dùng khi ghi kho cho tư vấn viên đọc */
const RE_LIEN_HE = /((?<!\d)(?:0(?:[\s.\-]?\d){9,10}|\+?84(?:[\s.\-]?\d){9})(?!\d)|\b[\w.+-]+@[\w-]+\.[\w.]+\b)/;
const cheGiuLienHe = (s, max) => String(s || '').split(RE_LIEN_HE)
  .map((x, i) => (i % 2 ? x : che(x, 1e4))).join('').slice(0, max);

const sidHopLe = (sid) => /^[a-z0-9]{8,32}$/i.test(String(sid || ''));

/* Dấu hiệu bot không trả lời được — để báo cáo tuần gom lại */
const KHONG_BIET = /(chưa có thông tin|không có thông tin|chưa có dữ liệu|em chưa nắm|chưa thể trả lời|không thể trả lời|ngoài phạm vi)/i;

const NHO_NGAY = 7;      // khách quay lại trong 7 ngày → nối tiếp cuộc cũ (khớp NHO_MS ở assets/dbv-chatbot.js)
const DAI_NGAY = 30;     // cuộc đã kéo dài quá 30 ngày → mở cuộc mới, để dữ liệu cũ còn tới hạn xoá
const TOI_DA_LUOT = 200;

/* Phiên của hôm nay; nếu cuộc chat nằm ở ngày trước thì dời cả phien/, truc/, goiy/ sang hôm nay.
   Chép xong mới xoá bản cũ: lỗi giữa chừng thì thừa bản chứ không mất.
   shortcut: cán bộ gửi tin đúng lúc đang dời (câu đầu của ngày mới) có thể bị sót tin; gặp thật thì ghi có kiểm etag */
async function phienHomNay(k, sid) {
  const nay = ngayVN(), doc = (tien, ng) => k.get(tien + ng + '/' + sid, { type: 'json' });
  const co = await doc('phien/', nay);
  if (co) return co;
  const ngay = Array.from({ length: NHO_NGAY }, (_, i) => ngayVN(Date.now() - (i + 1) * 864e5));
  const cu = await Promise.all(ngay.map((ng) => doc('phien/', ng)));
  const i = cu.findIndex(Boolean);
  if (i < 0) return null;
  const p = cu[i], dau = (p.luot[0] || {}).t || Date.now();
  if (Date.now() - dau > DAI_NGAY * 864e5) return null;
  p.ngay = nay;
  const chuyen = [['phien/', p]];
  for (const tien of ['truc/', 'goiy/']) { const v = await doc(tien, ngay[i]); if (v) chuyen.push([tien, v]); }
  for (const [tien, v] of chuyen) await k.setJSON(tien + nay + '/' + sid, v);
  for (const [tien] of chuyen) await k.delete(tien + ngay[i] + '/' + sid).catch((e) => console.error('nhat-ky doi ngay:', e.message));
  return p;
}

async function ghiLuot(o) {
  if (!sidHopLe(o.sid)) return -1;
  const k = kho(); if (!k) return -1;
  try {
    const key = 'phien/' + ngayVN() + '/' + o.sid;
    const p = (await phienHomNay(k, o.sid)) || { sid: o.sid, ngay: ngayVN(), page: che(o.page, 200), luot: [] };
    if (p.luot.length >= TOI_DA_LUOT) return -1;
    p.luot.push({
      t: Date.now(), q: cheGiuLienHe(o.q, 700), a: cheGiuLienHe(o.a, 6000), nhom: o.nhom || '',
      cc: (o.congCu || []).slice(0, 5), kb: KHONG_BIET.test(o.a || '') ? 1 : 0,
      ...(o.tv ? { tv: String(o.tv).slice(0, 60) } : {}),
    });
    if (o.lead) p.lead = Date.now();
    await k.setJSON(key, p);
    return p.luot.length - 1;
  } catch (e) { console.error('nhat-ky ghi:', e.message); return -1; }
}

async function capNhatPhien(sid, ham) {
  if (!sidHopLe(sid)) return false;
  const k = kho(); if (!k) return false;
  try {
    const p = await phienHomNay(k, sid);
    if (!p || ham(p) === false) return false;
    await k.setJSON('phien/' + ngayVN() + '/' + sid, p);
    return true;
  } catch (e) { console.error('nhat-ky cap nhat:', e.message); return false; }
}

const danhGia = (sid, i, vote, lyDo) => capNhatPhien(sid, (p) => {
  const l = p.luot[i]; if (!l) return false;
  l.vote = vote > 0 ? 1 : -1;
  if (lyDo) l.lyDo = che(lyDo, 300);
});

/* Đọc các phiên trong n ngày gần nhất. Cuộc được dời ngày có cả câu cũ → bỏ câu và lượt để số
   trước kỳ, kẻo báo cáo tuần sau đếm lại của tuần trước (lead = 1 là bản ghi cũ, chưa có giờ). */
async function docPhien(soNgay) {
  const k = kho(); if (!k) return [];
  const out = [];
  for (let d = 0; d < soNgay; d++) {
    const ng = ngayVN(Date.now() - d * 864e5);
    const { blobs } = await k.list({ prefix: 'phien/' + ng + '/' });
    for (let i = 0; i < blobs.length; i += 25) {
      const lo = await Promise.all(blobs.slice(i, i + 25).map((b) => k.get(b.key, { type: 'json' }).catch(() => null)));
      lo.forEach((p) => p && out.push(p));
    }
  }
  const dau = Date.parse(ngayVN(Date.now() - (soNgay - 1) * 864e5) + 'T00:00:00+07:00');
  out.forEach((p) => {
    p.luot = p.luot.filter((l) => l.t >= dau && l.nhom !== 'lead')     // 'lead' = lượt để số, không phải câu hỏi
      .map((l) => ({ ...l, q: che(l.q, 600), a: che(l.a, 1500) }));
    if (p.lead > 1 && p.lead < dau) p.lead = 0;
  });
  return out;
}

/* Xoá nhật ký quá hạn (mặc định 90 ngày) */
async function donCu(giuNgay) {
  const k = kho(); if (!k) return 0;
  const moc = ngayVN(Date.now() - (giuNgay || 90) * 864e5);
  let n = 0;
  for (const tien of ['phien/', 'truc/', 'goiy/']) for (const b of (await k.list({ prefix: tien })).blobs) {
    const ng = b.key.split('/')[1];
    if (ng && ng < moc) { await k.delete(b.key).catch(() => {}); n++; }
  }
  return n;
}

/* ── Chat trực tuyến (QD-261210-01): cán bộ vào chat thay bot ─────────────
   Khoá riêng truc/<ngày bắt đầu phiên>/<sid> — chỉ cán bộ ghi, nên không giành ghi với
   ghiLuot (khách) trên cùng một khoá phien/. { sid, nguoi:{ten,tk,luc}|null, tin:[{t,ten,tk,chu,loai?}] } */
const HET_PHUT = 15;   // cán bộ im quá 15 phút → bot tự trả lời lại, khách không bị bỏ rơi

const ngayHopLe = (ng) => /^\d{4}-\d{2}-\d{2}$/.test(String(ng || ''));
/* Tìm theo ngày được chỉ định trước (cuộc có thể vừa được dời sang hôm nay), rồi hôm nay, hôm qua */
async function timKhoa(tien, sid, ngay) {
  const k = kho(); if (!k || !sidHopLe(sid)) return null;
  for (const ng of new Set([...(ngayHopLe(ngay) ? [ngay] : []), ngayVN(), ngayVN(Date.now() - 864e5)])) {
    const v = await k.get(tien + ng + '/' + sid, { type: 'json' });
    if (v) return { ngay: ng, v };
  }
  return null;
}
const docMotPhien = (sid, ngay) => timKhoa('phien/', sid, ngay);
const docTruc = (sid, ngay) => timKhoa('truc/', sid, ngay);
const dangTruc = (v) => (v && v.nguoi && Date.now() - v.nguoi.luc < HET_PHUT * 60000 ? v.nguoi : null);

/* Sửa bản truc của phiên (tạo mới theo ngày của phiên nếu chưa có) */
async function suaTruc(sid, ngayPhien, ham) {
  const k = kho(); if (!k) throw new Error('Kho nhật ký chưa sẵn sàng');
  const cu = await docTruc(sid);
  const ngay = cu ? cu.ngay : ngayPhien;
  const v = cu ? cu.v : { sid, nguoi: null, tin: [] };
  ham(v);
  if (v.tin.length > 300) v.tin = v.tin.slice(-300);
  await k.setJSON('truc/' + ngay + '/' + sid, v);
  return v;
}

/* Claude gợi ý (QD-261210-01 bước 2): khoá riêng goiy/<ngày>/<sid> = { xin:{t,nguoi}, goiY:{t,chu,choTin} }.
   Tách khỏi truc/ để máy chạy Claude ghi gợi ý không bao giờ giành ghi với tin cán bộ gửi khách. */
const docGoiY = (sid, ngay) => timKhoa('goiy/', sid, ngay);
async function suaGoiY(sid, ngayPhien, ham) {
  const k = kho(); if (!k) throw new Error('Kho nhật ký chưa sẵn sàng');
  const cu = await docGoiY(sid);
  const v = cu ? cu.v : { sid };
  ham(v);
  await k.setJSON('goiy/' + (cu ? cu.ngay : ngayPhien) + '/' + sid, v);
  return v;
}

module.exports = { TOI_DA_LUOT, ghiLuot, danhGia, docPhien, donCu, ngayVN, che, sidHopLe,
  kho, docMotPhien, docTruc, dangTruc, suaTruc, HET_PHUT, docGoiY, suaGoiY, ngayHopLe };
