/* Kiểm phiên đăng nhập cổng /quan-tri: nhớ 30 ngày, tự gia hạn, khoá/đổi mật khẩu là mất hiệu lực ngay.
   Chạy: node scripts/test_quan_tri_phien.js   (trong netlify_upload) — kho giả, không đụng dữ liệu thật. */
const assert = require('assert');
process.env.CTV_TOKEN_SECRET = 'x'.repeat(20);
const F = require('path').join(__dirname, '..', 'netlify', 'functions') + '/';
const A = require(F + 'lib/quan-tri-auth.js');
const { handler } = require(F + 'quan-tri.js');
const m = new Map();
A._datKho({ get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); } });
const goi = async (viec, ve, than) => { const r = await handler({ httpMethod: than ? 'POST' : 'GET', headers: { 'x-dashboard-key': ve || '' }, queryStringParameters: { viec }, body: than && JSON.stringify(than) }); return [r.statusCode, JSON.parse(r.body)]; };
const NGAY = 86400000, gioThat = Date.now, toi = (n) => { const t = gioThat() + n * NGAY; Date.now = () => t; };
(async () => {
  const nv = { ten: 'lan', hoTen: 'Chị Lan', vaiTro: 'van-hanh', phien: 1, matKhau: A.bamMatKhau('matkhau1') };
  await A.luuNv(nv);
  const ve = (await goi('dang-nhap', '', { ten: 'lan', matKhau: 'matkhau1' }))[1].ve;
  toi(29); const [c, j] = await goi('toi', ve); assert.strictEqual(c, 200); assert.ok(j.ve);
  toi(31); assert.strictEqual((await goi('toi', ve))[0], 401, 'vé không mở trong 30 ngày phải hết hạn');
  toi(58); assert.strictEqual((await goi('toi', j.ve))[0], 200, 'vé gia hạn ở ngày 29 còn dùng tới ngày 59');
  await A.luuNv(Object.assign({}, nv, { phien: 2 })); assert.strictEqual((await goi('toi', j.ve))[0], 401, 'đổi mật khẩu phải huỷ vé');
  await A.luuNv(Object.assign({}, nv, { biKhoa: true })); assert.strictEqual((await goi('toi', j.ve))[0], 401, 'khoá tài khoản phải huỷ vé');
  console.log('OK phiên đăng nhập: 6/6');
})().catch((e) => { console.error(e); process.exit(1); });
