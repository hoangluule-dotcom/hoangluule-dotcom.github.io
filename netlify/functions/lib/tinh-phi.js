/* DBV247 — Công cụ tính phí cho chatbot (Gemini function calling)
   ===========================================================================
   Nguyên tắc: AI KHÔNG tự tính. AI chỉ gom thông tin khách nói, gọi hàm ở đây,
   rồi đọc lại kết quả. Mọi con số lấy từ CHÍNH các tệp công cụ tính phí trên
   website — sửa biểu phí trên web là bot tự theo, không có bản thứ hai để lệch:

     TNDS            /assets/cap-don-tnds.js      (qua lib/bieu-phi-tnds.js)
     Vật chất ô tô   /assets/bieu-phi-dbv.js      (QĐ 598/2026, Phụ lục 01 xe xăng, Phụ lục 02 xe điện)
     Giá trị xe      /data/gia-xe-db.json         (CSDL giá xe DBV247)
     Cháy nổ         /assets/chay-no.js           (Phụ lục VI–VII NĐ 105/2025)
     Hàng nội địa    /assets/vc.js                (Biểu phí PL4/2026 mục II.A)
     Hàng XNK        /assets/xnk-calc.js          (Biểu phí PL4/2026 mục II.B)

   Kết quả trả cho AI chỉ có MỨC PHÍ — không có tỷ lệ giảm, hệ số, đơn giá m²
   (những thứ trang web cũng không hiển thị).
*/
'use strict';

const { bangPhiTnds } = require('./bieu-phi-tnds');

const SONG = 30 * 60 * 1000;
const cache = {};

/* Tải tệp từ website (hoặc từ ổ đĩa khi chạy thử: TINH_PHI_ROOT=...) */
async function taiTep(duong) {
  const c = cache[duong];
  if (c && Date.now() - c.luc < SONG) return c.noiDung;
  let s;
  if (process.env.TINH_PHI_ROOT) {
    s = require('fs').readFileSync(require('path').join(process.env.TINH_PHI_ROOT, duong), 'utf8');
  } else {
    const goc = (process.env.URL || 'https://dbv247.com.vn').replace(/\/$/, '');
    const r = await fetch(goc + duong, { headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new Error('Không tải được ' + duong + ': ' + r.status);
    s = await r.text();
  }
  cache[duong] = { noiDung: s, luc: Date.now() };
  return s;
}

/* Cắt một khối mã từ dấu mở tới dấu đóng tương ứng (đếm ngoặc, bỏ qua chuỗi) */
function catKhoi(s, batDau) {
  const i = s.indexOf(batDau);
  if (i < 0) throw new Error('Không thấy "' + batDau + '"');
  let j = i + batDau.length;
  while (/\s/.test(s[j])) j++;
  const mo = s[j], dong = mo === '{' ? '}' : ']';
  let sau = 0, chuoi = null;
  for (let k = j; k < s.length; k++) {
    const ch = s[k];
    if (chuoi) { if (ch === '\\') { k++; continue; } if (ch === chuoi) chuoi = null; continue; }
    if (ch === '"' || ch === "'") { chuoi = ch; continue; }
    if (ch === mo) sau++;
    else if (ch === dong) { sau--; if (sau === 0) return s.slice(j, k + 1); }
  }
  throw new Error('Khối "' + batDau + '" không đóng');
}
const giaTri = (src) => new Function('return (' + src + ');')();
const soTrongDong = (s, ten) => {
  const m = s.match(new RegExp('\\b' + ten + '\\s*=\\s*([0-9.]+)'));
  if (!m) throw new Error('Không thấy hằng ' + ten);
  return Number(m[1]);
};

function boDau(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
}
const tu = (s) => boDau(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 1);
function diemKhop(cau, mau) {
  const a = tu(cau), b = ' ' + tu(mau).join(' ') + ' ';
  if (!a.length) return 0;
  let d = 0;
  a.forEach((w) => { if (b.includes(' ' + w + ' ')) d += 1; else if (b.includes(' ' + w)) d += 0.5; });
  return d / a.length;
}
const VND = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ';
const so = (x) => { const n = Number(String(x == null ? '' : x).replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0; };

/* ── 1. TNDS ─────────────────────────────────────────────────────────────── */
async function bieu_phi_tnds() {
  return { bieu_phi: await bangPhiTnds(), luu_y: 'Chép đúng con số trong bảng, không tự nhân chia ngoài việc nhân số năm.' };
}

/* ── 2. Giá trị xe ───────────────────────────────────────────────────────── */
/* Giá trị xe: bộ tra giá dùng chung lib/gia-xe-chung.js (giá Google 48h đã
   kiểm dịch → phân bổ theo phiên bản trong CSDL; không có thì CSDL). */
const GX = require('./gia-xe-chung');
let CHE_DO_GIA = 'nen';   // 'nen' cho chatbot web (phải nhanh) | 'ngay' cho bot Zalo chạy nền
function datCheDoTraGia(m) { CHE_DO_GIA = m === 'ngay' ? 'ngay' : 'nen'; }
const ngayVN = (iso) => { try { return new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }); } catch (e) { return ''; } };
const tron100k = (x) => Math.round(x / 1e5) * 1e5;

async function tra_gia_xe(a) {
  if (!String(a.dong || '').trim()) return { ok: false, thong_diep: 'Cần tên dòng xe (vd Vios, CR-V, VF 5).' };
  const x = await GX.timDongXe(a.hang, a.dong);
  if (!x) return { ok: false, thong_diep: 'Không tìm thấy dòng xe này trong cơ sở dữ liệu giá xe. Hỏi khách giá trị xe ước tính hoặc giá mua.' };
  const { hang, dong } = x;
  const nam = parseInt(a.nam, 10) || 0;
  let rows = x.rows.filter((r) => r[0] >= GX.NAM_WEB);
  if ((nam && nam < GX.NAM_WEB) || !rows.length) {   // giá xe đời cũ không còn cập nhật (anh Hoàng 30/12/2026)
    return { ok: false, thong_diep: 'Không có giá tham khảo cho ' + hang + ' ' + dong + ' trước đời ' + GX.NAM_WEB + '. KHÔNG tự ước lượng. Hỏi khách giá trị xe hiện tại (hoặc giá mua gần đây), có giá trị rồi thì tính phí theo năm đăng ký.' };
  }
  const moiNhat = Math.max.apply(null, rows.map((r) => r[0]));
  if (nam > moiNhat && rows.some((r) => r[9] === 'web')) {   // không lấy giá đời cũ hơn thay cho xe mới: sẽ thấp hơn thực tế
    return { ok: false, thong_diep: 'Chưa có giá tham khảo cho ' + hang + ' ' + dong + ' đời ' + nam + '. Hỏi khách giá mua hoặc giá trị xe ước tính.' };
  }
  if (nam) {
    const gan = rows.reduce((m, r) => Math.min(m, Math.abs(r[0] - nam)), 99);
    rows = rows.filter((r) => Math.abs(r[0] - nam) === gan);
  } else {
    const moi = Math.max.apply(null, rows.map((r) => r[0]));
    rows = rows.filter((r) => r[0] >= moi - 2);
  }

  /* Giá thị trường theo từng năm (tra song song) → tỷ lệ điều chỉnh từng năm */
  const cacNam = Array.from(new Set(rows.map((r) => r[0])));
  const thiTruong = {};
  await Promise.all(cacNam.map(async (y) => {
    if (rows.some((r) => r[0] === y && r[9] === 'web')) return;   // đã có giá website
    try {
      const g = await GX.giaThiTruong(hang, dong, y, CHE_DO_GIA);
      if (!g) return;
      const rowsNam = x.rows.filter((r) => r[0] === y);
      const kd = GX.kiemDich(g.trung_vi, rowsNam);       // kiểm lại phòng cache cũ ghi trước khi có kiểm dịch
      if (kd.hop_le && kd.ty_le) thiTruong[y] = { ty_le: kd.ty_le, ngay: ngayVN(g.doc_luc), trung_vi: g.trung_vi };
    } catch (e) { console.error('tra_gia_xe thị trường:', e.message); }
  }));

  const pb = rows.slice(0, 10).map((r) => {
    const t = thiTruong[r[0]];
    const v = t ? tron100k(r[2] * t.ty_le) : r[2];
    const lo = t ? tron100k(r[3] * t.ty_le) : r[3], hi = t ? tron100k(r[4] * t.ty_le) : r[4];
    return { nam: r[0], phien_ban: r[1], gia_tri_tham_khao: VND(v), gia_tri_so: v, khoang: lo === hi ? undefined : VND(lo) + ' – ' + VND(hi),
      nhien_lieu: r[5], so_ghe: r[6], nguon_gia: t ? 'thi_truong' : r[9] || 'csdl' };
  });
  const coTT = Object.keys(thiTruong).length;
  const ngayTT = coTT ? Object.values(thiTruong).map((t) => t.ngay).sort().pop() : '';
  return {
    ok: true, hang, dong,
    nguon: rows.every((r) => r[9] === 'web') ? x.meta.nguon_web : coTT
      ? 'Giá thị trường xe cũ tra qua Google ngày ' + ngayTT + ', phân bổ theo phiên bản từ CSDL giá xe DBV247' +
        (coTT < cacNam.length ? ' (một số năm chưa có giá thị trường, dùng CSDL)' : '')
      : (x.meta && x.meta.nguon) || 'CSDL giá xe DBV247',
    phien_ban: pb,
    luu_y: (nam && rows.length && rows[0][0] !== nam ? 'Không có đúng năm ' + nam + ', đang dùng năm gần nhất. ' : '') +
      'Giá trị tham khảo thị trường; giá trị bảo hiểm chính thức xác định khi giám định xe.',
    dong_khac: x.khac,
  };
}

/* ── 3. Vật chất ô tô ────────────────────────────────────────────────────── */
let BIEU_VC = null;
async function bieuVc() {
  if (!BIEU_VC) {
    const js = await taiTep('/assets/bieu-phi-dbv.js');
    const m = { exports: {} };
    new Function('module', 'window', js)(m, undefined);
    BIEU_VC = m.exports && m.exports.tinhPhi ? m.exports : globalThis.BieuPhiDBV;
  }
  return BIEU_VC;
}
async function phi_vat_chat_oto(a) {
  /* Khách chỉ nói "xe gì, đời năm nào": tự tra giá xe rồi tính cho mọi phiên bản,
     trả về khoảng phí thấp–cao — bot không phải hỏi thêm phiên bản hay giá trị. */
  if (!so(a.gia_tri_xe) && a.dong) {
    const g = await tra_gia_xe({ hang: a.hang, dong: a.dong, nam: a.nam_dang_ky || a.nam });
    if (!g.ok) return g;
    const kq = [];
    for (const pb of g.phien_ban.slice(0, 8)) {
      const r = await phi_vat_chat_oto(Object.assign({}, a, { gia_tri_xe: pb.gia_tri_so, nam_dang_ky: pb.nam, dong: null,
        xe_dien: a.xe_dien || /đi[eệ]n|hybrid/i.test(pb.nhien_lieu || '') }));   // hybrid, cả hybrid nhẹ, theo biểu xe điện (Quy tắc 597 Đ1 k1.7–1.8)
      if (r.ok) kq.push({ phien_ban: pb.nam + ' ' + pb.phien_ban, gia_tri_xe: pb.gia_tri_tham_khao, phi: r.phi_goi_day_du, so: r._phi, toi_thieu: r.ap_phi_toi_thieu });
      else return r;
    }
    if (!kq.length) return { ok: false, thong_diep: 'Không tính được — hỏi khách giá trị xe ước tính.' };
    kq.sort((x, y) => x.so - y.so);
    const thap = kq[0], cao = kq[kq.length - 1];
    return {
      ok: true, xe: g.hang + ' ' + g.dong + (a.nam_dang_ky ? ' ' + a.nam_dang_ky : ''),
      phi_goi_day_du: thap.so === cao.so ? thap.phi : 'từ ' + thap.phi.replace('/năm', '') + ' đến ' + cao.phi,
      theo_phien_ban: kq.slice(0, 4).map((x) => x.phien_ban + ' (giá trị ~' + x.gia_tri_xe + '): ' + x.phi),
      ap_phi_toi_thieu: kq.some((x) => x.toi_thieu),
      gia_dinh: (a.muc_dich === 'kinh_doanh' ? 'Xe kinh doanh' : 'Xe gia đình') + ', gói đầy đủ điều khoản bổ sung, giá trị xe theo giá thị trường tham khảo.',
      nguon_gia_xe: g.nguon,   // nêu nguồn giá cho người hỏi
      luu_y: g.luu_y + (g.phien_ban.some((x) => /đi[eệ]n|hybrid/i.test(x.nhien_lieu || '')) ? '' : ' Nếu đăng ký xe ghi hybrid (kể cả hybrid nhẹ) thì áp dụng biểu phí riêng.') +
        ' Phí tham khảo (đã gồm VAT). Nêu khoảng phí, KHÔNG hỏi khách phiên bản. Phí chính thức sau khi tư vấn viên xem đăng ký/đăng kiểm.',
    };
  }
  const B = await bieuVc();
  const nhom = { gia_dinh: 'nkd', kinh_doanh: 'kd', pickup_van: 'pv' }[a.muc_dich] || 'nkd';
  const p = {
    nhom_xe: nhom, gia_tri_xe: so(a.gia_tri_xe), nam_dang_ky: parseInt(a.nam_dang_ky, 10),
    khu_vuc: 'khac',  // chatbot không áp/không nói ưu đãi Hà Nội (QD-261209-13)
    xe_dien: !!a.xe_dien,  // xe điện → biểu QĐ 598 PL02 (QD-261209-18)
  };
  const day = B.tinhPhi(Object.assign({}, p, { bs01: true, bs02: true, bs06: true }));
  if (!day.ok) return { ok: false, thong_diep: day.thong_diep || day.ly_do };
  const coBan = B.tinhPhi(Object.assign({}, p, { bs01: false, bs02: false, bs06: false }));
  return {
    ok: true,
    nhom_xe: day.ten_nhom, tuoi_xe: day.ten_nhom_tuoi, gia_tri_xe: VND(day.gia_tri_xe),
    phi_goi_day_du: VND(day.phi) + '/năm',
    goi_day_du_gom: 'Thay mới không khấu hao, sửa garage chính hãng' + (day.dkbs.bs02.chon ? '' : ' (không áp dụng cho tuổi xe này)') + ', thủy kích',
    phi_goi_co_ban: coBan.ok ? VND(coBan.phi) + '/năm' : null,
    ap_phi_toi_thieu: day.ap_phi_toi_thieu,
    _phi: day.phi,
    luu_y: (day.ap_phi_toi_thieu ? 'Đang áp phí tối thiểu 6.000.000đ cho gói đầy đủ. ' : '') +
      (p.xe_dien && nhom === 'nkd' && day.gia_tri_xe >= 400e6 && day.gia_tri_xe < 800e6 ? 'Xe điện, hybrid gia đình 400 – dưới 800 triệu là xe mới 100% hoặc đi không quá 3.600 km/tháng (có ảnh ODO rõ số) có thể được áp mức phí ưu đãi theo km: ' + VND(B.tinhPhi(Object.assign({}, p, { bs01: true, bs02: true, bs06: true, giam_km: true })).phi) + '/năm. ' : '') +
      'Phí tham khảo (đã gồm VAT) theo biểu phí DBV; phí chính thức sau khi tư vấn viên xem đăng ký/đăng kiểm và có thể giám định xe.',
  };
}

/* ── 4. Cháy nổ ──────────────────────────────────────────────────────────── */
let CN = null;
async function duLieuCn() {
  if (!CN) {
    const js = await taiTep('/assets/chay-no.js');
    const D = giaTri(catKhoi(js, 'const D='));
    const ds = [];
    Object.values(D.items).forEach((it) => it.v.forEach(([k, vn, rate]) =>
      ds.push({ k, ten: (vn ? it.n + ' — ' + vn : it.n), muc: it.m, nguong: it.all ? 'mọi quy mô' : it.th, rate })));
    CN = { ds, donGia: soTrongDong(js, 'UNIT_BUILD') };
  }
  return CN;
}
/* Khách không nói theo tên Phụ lục ("cơ sở sản xuất hạng C") mà nói "nhà xưởng may".
   Mở rộng câu của khách bằng từ đồng nghĩa trước khi so khớp. */
const DONG_NGHIA_CN = [
  [/nha xuong|xuong|nha may|san xuat|che bien/, 'co so san xuat cong nghiep nganh san xuat'],
  [/may mac|quan ao|det|soi|vai/, 'det may'],
  [/giay dep|da giay/, 'giay dep'],
  [/kho|nha kho|kho bai/, 'kho hang tong hop'],
  [/cua hang|tap hoa|shop|buon ban|ban le|ho kinh doanh/, 'kinh doanh hang hoa de chay'],
  [/chung cu|can ho/, 'nha chung cu'],
  [/van phong|tru so|cong ty/, 'tru so nha lam viec doanh nghiep'],
  [/khach san|nha nghi|homestay|nha tro/, 'khach san nha nghi co so luu tru'],
  [/nha hang|quan an|cafe|ca phe|quan nhau/, 'nha hang dich vu an uong'],
  [/truong hoc|truong/, 'truong'],
  [/gara|garage|sua xe|rua xe/, 'sua chua bao duong phuong tien co gioi'],
  [/sieu thi|trung tam thuong mai|tttm|cho\b/, 'cho trung tam thuong mai sieu thi'],
  [/phong kham|nha thuoc|benh vien/, 'phong kham benh vien'],
];
const BO_QUA_CN = new Set(['nha', 'co', 'so', 'cua', 'toi', 'minh', 'cho', 'la', 'va', 'cac', 'loai', 'khac', 'hang', 'kinh', 'doanh']);
function khopCn(cau, ten) {
  let q = boDau(cau);
  DONG_NGHIA_CN.forEach(([re, them]) => { if (re.test(q)) q += ' ' + them; });
  const a = Array.from(new Set(tu(q))).filter((w) => !BO_QUA_CN.has(w));
  const b = ' ' + tu(ten).join(' ') + ' ';
  let d = 0;
  a.forEach((w) => { if (b.includes(' ' + w + ' ')) d += 1; });
  return d;
}
async function phi_chay_no(a) {
  const { ds, donGia } = await duLieuCn();
  const xep = ds.map((x) => ({ x, d: khopCn(a.loai_co_so, x.ten) })).filter((y) => y.d > 0)
    .sort((p, q) => q.d - p.d || p.x.ten.length - q.x.ten.length);
  if (!xep.length || xep[0].d < 2) {
    return { ok: false, thong_diep: 'Chưa xác định được loại cơ sở. Hỏi khách cơ sở dùng để làm gì (vd nhà xưởng may, kho hàng, cửa hàng tạp hóa, chung cư).',
      goi_y: xep.slice(0, 5).map((y) => y.x.ten) };
  }
  const v = xep[0].x;
  const v0 = xep[0].x, duoi = (t) => t.split(' — ')[1] || '';
  // Chỉ coi là "nhiều loại" khi cùng một mục, hoặc cùng ngành nhưng khác hạng nguy hiểm
  const cung = xep.filter((y) => y.d === xep[0].d && (y.x.muc === v0.muc || (duoi(y.x.ten) && duoi(y.x.ten) === duoi(v0.ten))))
    .slice(0, 4).map((y) => y.x);
  const ketQua = { ok: true, loai_co_so: v.ten, muc_phu_luc: 'Mục ' + v.muc + ' Phụ lục VII NĐ 105/2025', nguong_bat_buoc: v.nguong,
    loai_gan_giong: cung.slice(1).map((x) => x.ten),
    ghi_chu_phan_loai: cung.length > 1 ? 'Có nhiều loại khớp (thường do hạng nguy hiểm cháy nổ A,B / C / D,E tùy vật liệu sản xuất, lưu trữ) — chuyên viên xác định hạng chính xác; nêu cho khách mức phí theo từng hạng.' : undefined };
  const gtxd = so(a.gia_tri_xay_dung), dt = so(a.dien_tich_m2);
  const build = gtxd || dt * donGia;
  const tong = build + so(a.tai_san) + so(a.hang_hoa);
  if (!v.rate) return Object.assign(ketQua, { phi: null, thong_diep: 'Loại cơ sở này chưa có tỷ lệ phí cố định — chuyên viên báo phí theo hồ sơ.' });
  if (!tong) return Object.assign(ketQua, { phi: null, thong_diep: 'Cần diện tích (m²) hoặc giá trị xây dựng, cộng giá trị máy móc/tài sản và hàng hóa (nếu có) để ước tính phí.' });
  if (tong >= 1e12) return Object.assign(ketQua, { phi: null, thong_diep: 'Tổng giá trị từ 1.000 tỷ: thỏa thuận phí riêng, chuyên viên tư vấn.' });
  const tinh = (r) => ({ chua_vat: VND(tong * r / 100), gom_vat: VND(tong * r / 100 * 1.1) });
  let phi;
  if (v.rate.s) {
    if (a.chua_chay_tu_dong === true) phi = { co_chua_chay_tu_dong: tinh(v.rate.s[0]) };
    else if (a.chua_chay_tu_dong === false) phi = { khong_co_chua_chay_tu_dong: tinh(v.rate.s[1]) };
    else phi = { neu_co_chua_chay_tu_dong: tinh(v.rate.s[0]), neu_khong_co: tinh(v.rate.s[1]) };
  } else phi = tinh(v.rate.r[0]);
  if (cung.length > 1) {
    const theoHang = {};
    cung.forEach((x) => { if (x.rate) theoHang[x.ten] = x.rate.s ? { neu_co_chua_chay_tu_dong: tinh(x.rate.s[0]), neu_khong_co: tinh(x.rate.s[1]) } : tinh(x.rate.r[0]); });
    if (Object.keys(theoHang).length) phi = theoHang;
  }
  return Object.assign(ketQua, {
    tong_gia_tri_bao_hiem: VND(tong) + (gtxd || !dt ? '' : ' (giá trị xây dựng đang ước tính theo diện tích)'),
    phi_nam: phi,
    luu_y: 'Phí tham khảo/năm theo biểu phí NĐ 105/2025. KHÔNG nêu cách ước tính giá trị theo m². Cháy nổ bắt buộc không có khuyến mại.',
  });
}

/* ── 5. Hàng hóa vận chuyển nội địa ──────────────────────────────────────── */
let VC = null;
async function duLieuVc() {
  if (!VC) {
    const js = await taiTep('/assets/vc.js');
    VC = { HE_SO: giaTri(catKhoi(js, 'var HE_SO=')), PT: giaTri(catKhoi(js, 'var PT=')), HANG: giaTri(catKhoi(js, 'var HANG=')),
      VAT: soTrongDong(js, 'VAT'), MIN: soTrongDong(js, 'MIN') };
  }
  return VC;
}
async function phi_hang_hoa_noi_dia(a) {
  const C = await duLieuVc();
  const v = so(a.gia_tri);
  const pt = C.PT[a.phuong_thuc] || C.PT.bo;
  let hk = null, d = 0;
  Object.keys(C.HANG).forEach((k) => { const x = diemKhop(a.nhom_hang || '', C.HANG[k].ten); if (x > d) { d = x; hk = k; } });
  const h = d >= 0.34 ? C.HANG[hk] : null;
  if (h && h.lienHe) return { ok: true, nhom_hang: h.ten, phi: null, thong_diep: 'Nhóm hàng này chào phí riêng — chuyên viên tư vấn.' };
  if (!v) return { ok: false, thong_diep: 'Cần giá trị lô hàng (hoặc tổng giá trị vận chuyển dự kiến cả năm).' };
  const heSo = a.thuong_xuyen ? C.HE_SO.thang : C.HE_SO.chuyen;
  const rate = Math.max(pt.r, (h && h.r) || 0) * heSo;
  const tong = Math.round(v * rate / 100 * (1 + C.VAT) / 1000) * 1000;
  return {
    ok: true, phuong_thuc: pt.ten, hinh_thuc: a.thuong_xuyen ? 'Vận chuyển thường xuyên' : 'Từng chuyến',
    nhom_hang: h ? h.ten : 'Hàng thông thường', gia_tri: VND(v),
    phi: VND(Math.max(tong, C.MIN)) + ' (đã gồm VAT)', ap_phi_toi_thieu: tong < C.MIN,
    luu_y: [h && h.canhBao, h && h.luu, 'Phí tham khảo; chưa gồm điều khoản mở rộng (xếp dỡ, ướt hàng, lưu kho...). KHÔNG nêu % giảm hay công thức.'].filter(Boolean).join(' '),
  };
}

/* ── 6. Hàng hóa xuất nhập khẩu ──────────────────────────────────────────── */
let XNK = null;
async function duLieuXnk() {
  if (!XNK) {
    const js = await taiTep('/assets/xnk-calc.js');
    XNK = { NHOM: giaTri(catKhoi(js, 'var NHOM=')), MIN: giaTri(catKhoi(js, 'MIN=')), MIN_VND: soTrongDong(js, 'MIN_VND_NGUONG'),
      B: soTrongDong(js, 'RATE_B'), C: soTrongDong(js, 'RATE_C') };
  }
  return XNK;
}
async function phi_hang_hoa_xnk(a) {
  const X = await duLieuXnk();
  const cur = String(a.tien_te || 'VND').toUpperCase() === 'USD' ? 'USD' : 'VND';
  const v = so(a.gia_tri);
  let g = null, it = null, best = 0;
  X.NHOM.forEach((n) => {
    const d = diemKhop(a.nhom_hang || '', n.ten + ' ' + (n.vd || '') + ' ' + (n.kw || ''));
    if (d > best) { best = d; g = n; it = null; }
    (n.items || []).forEach((x) => { const e = diemKhop(a.nhom_hang || '', x.n + ' ' + (x.kw || '')); if (e > best) { best = e; g = n; it = x; } });
  });
  if (!g || best < 0.34) return { ok: false, thong_diep: 'Chưa xác định được nhóm hàng. Hỏi khách cụ thể mặt hàng.', goi_y: X.NHOM.map((n) => n.ten) };
  if (g.lienHe) return { ok: true, nhom_hang: g.ten, phi: null, thong_diep: 'Nhóm hàng này chào phí riêng — chuyên viên tư vấn.' };
  if (!v) return { ok: false, nhom_hang: g.ten, thong_diep: 'Cần giá trị hóa đơn lô hàng (VND hoặc USD).' };
  const stbh = v * 1.1;
  const tinh = (r) => {
    // Tỷ lệ gốc biểu phí, không hệ số giảm, không cộng VAT; dưới mức tối thiểu → 10 USD (không quy đổi tiền đồng)
    let p = stbh * r / 100;
    p = cur === 'VND' ? Math.round(p / 1000) * 1000 : Math.round(p * 100) / 100;
    if (p < (cur === 'VND' ? X.MIN_VND : X.MIN.USD)) return 'phí tối thiểu ' + X.MIN.USD + ' USD/đơn (đã gồm VAT)';
    return (cur === 'VND' ? VND(p) : p.toFixed(2) + ' USD') + ' (tỷ lệ ' + String(r).replace('.', ',') + '%)';
  };
  const out = { ok: true, nhom_hang: it ? g.ten + ' / ' + it.n : g.ten, so_tien_bao_hiem: (cur === 'VND' ? VND(stbh) : stbh.toFixed(2) + ' USD') + ' (110% giá trị hóa đơn)', phi_tham_khao: {} };
  if (g.chiC) out.phi_tham_khao.dieu_kien_C = tinh(g.c);
  else {
    out.phi_tham_khao.dieu_kien_A_toan_dien = it ? tinh(it.r)
      : Array.isArray(g.a) ? (tinh(g.a[0]) === tinh(g.a[1]) ? tinh(g.a[0]) : tinh(g.a[0]) + ' đến ' + tinh(g.a[1]) + ' tùy mặt hàng (hỏi khách mặt hàng cụ thể)') : tinh(g.a);
    if (!g.chiA) { out.phi_tham_khao.dieu_kien_B = tinh(X.B); out.phi_tham_khao.dieu_kien_C = tinh(X.C); }
  }
  out.luu_y = [g.luu, it && it.note, g.thamDinh ? 'Cần thẩm định phương án xếp dỡ trước khi chốt phí.' : '',
    'Bảo hiểm phải có hiệu lực trước khi hàng khởi hành. Phí tham khảo theo tỷ lệ gốc biểu phí, chưa gồm thuế; thuế VAT (nếu có) thể hiện trên bản chào phí; phí chính thức theo bản chào phí. KHÔNG nêu % giảm hay hệ số.'].filter(Boolean).join(' ');
  return out;
}

/* ── Khai báo cho Gemini ─────────────────────────────────────────────────── */
const S = (d, e) => (e ? { type: 'STRING', description: d, enum: e } : { type: 'STRING', description: d });
const N = (d) => ({ type: 'NUMBER', description: d });
const BL = (d) => ({ type: 'BOOLEAN', description: d });
const KHAI_BAO = [
  { name: 'bieu_phi_tnds', description: 'Biểu phí TNDS bắt buộc ô tô, xe máy, xe tải... theo NĐ 67/2023 (đã tính VAT). Gọi khi khách hỏi phí TNDS/bảo hiểm bắt buộc xe.',
    parameters: { type: 'OBJECT', properties: { loai_xe: S('Loại xe khách hỏi, vd "ô tô 7 chỗ không kinh doanh"') } } },
  { name: 'tra_gia_xe', description: 'Tra giá trị thị trường tham khảo của xe ô tô theo hãng, dòng, năm sản xuất (CSDL giá xe DBV247). Gọi trước phi_vat_chat_oto khi khách chưa biết giá trị xe.',
    parameters: { type: 'OBJECT', properties: { hang: S('Hãng xe, vd Toyota'), dong: S('Dòng xe, vd Vios'), nam: N('Năm sản xuất') }, required: ['dong'] } },
  { name: 'phi_vat_chat_oto', description: 'Ước tính phí bảo hiểm vật chất (thân vỏ) ô tô theo biểu phí DBV. Chỉ cần DÒNG XE (+ năm nếu khách nói; không có năm thì tính theo các đời mới nhất) — công cụ tự tra giá xe và trả khoảng phí theo các phiên bản), hoặc giá trị xe + năm nếu khách đã nói giá trị.',
    parameters: { type: 'OBJECT', properties: {
      hang: S('Hãng xe, vd VinFast, Toyota'), dong: S('Dòng xe, vd VF6, Vios — dùng khi khách chưa nói giá trị xe'),
      gia_tri_xe: N('Giá trị xe, số VNĐ đầy đủ (vd 450000000) — chỉ khi khách nói'), nam_dang_ky: N('Năm sản xuất / đăng ký lần đầu'),
      muc_dich: S('Mục đích sử dụng', ['gia_dinh', 'kinh_doanh', 'pickup_van']), xe_dien: BL('Xe điện hoặc hybrid (kể cả hybrid nhẹ)') } } },
  { name: 'phi_chay_no', description: 'Ước tính phí bảo hiểm cháy nổ bắt buộc theo loại cơ sở và giá trị (NĐ 105/2025). Cũng cho biết ngưỡng thuộc diện bắt buộc.',
    parameters: { type: 'OBJECT', properties: {
      loai_co_so: S('Loại cơ sở, vd "nhà xưởng may mặc", "kho hàng", "căn hộ chung cư", "cửa hàng tạp hóa"'),
      gia_tri_xay_dung: N('Giá trị xây dựng nhà/công trình (VNĐ) nếu khách biết'), dien_tich_m2: N('Tổng diện tích sàn m² nếu khách không biết giá trị xây dựng'),
      tai_san: N('Giá trị máy móc, thiết bị, tài sản cố định (VNĐ)'), hang_hoa: N('Giá trị hàng hóa tồn kho (VNĐ)'), chua_chay_tu_dong: BL('Có hệ thống chữa cháy tự động (sprinkler) không') },
      required: ['loai_co_so'] } },
  { name: 'phi_hang_hoa_noi_dia', description: 'Ước tính phí bảo hiểm hàng hóa vận chuyển trong nước.',
    parameters: { type: 'OBJECT', properties: {
      gia_tri: N('Giá trị lô hàng (VNĐ), hoặc tổng giá trị dự kiến cả năm nếu vận chuyển thường xuyên'),
      phuong_thuc: S('Phương thức', ['bo', 'sat', 'thuy', 'da']), thuong_xuyen: BL('Vận chuyển thường xuyên (hợp đồng cả năm) thay vì từng chuyến'),
      nhom_hang: S('Loại hàng, vd "máy móc", "nông sản", "hàng dễ vỡ"') }, required: ['gia_tri'] } },
  { name: 'phi_hang_hoa_xnk', description: 'Ước tính phí bảo hiểm hàng hóa xuất nhập khẩu theo nhóm hàng, điều kiện A/B/C.',
    parameters: { type: 'OBJECT', properties: {
      gia_tri: N('Giá trị hóa đơn lô hàng'), tien_te: S('Đơn vị', ['VND', 'USD']), nhom_hang: S('Mặt hàng, vd "cà phê", "máy móc", "sắt thép"') },
      required: ['gia_tri', 'nhom_hang'] } },
];
const HAM = { bieu_phi_tnds, tra_gia_xe, phi_vat_chat_oto, phi_chay_no, phi_hang_hoa_noi_dia, phi_hang_hoa_xnk };

async function goiHam(ten, thamSo) {
  const f = HAM[ten];
  if (!f) return { ok: false, thong_diep: 'Không có công cụ ' + ten };
  try { return await f(thamSo || {}); }
  catch (e) { console.error('tinh-phi', ten, e.message); return { ok: false, thong_diep: 'Công cụ tính phí tạm lỗi — mời khách để lại số để tư vấn viên báo phí.' }; }
}

module.exports = { KHAI_BAO, goiHam, HAM, datCheDoTraGia };
