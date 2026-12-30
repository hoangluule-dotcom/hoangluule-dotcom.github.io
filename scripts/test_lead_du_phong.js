/* Kiểm chứng lưới an toàn lead (02/12/2026): lead-du-phong.js, giới hạn số
   lần gửi, và ghép bản sao vào CRM ở leads.js. Chạy: node scripts/test_lead_du_phong.js
   Không cần mạng hay tài khoản Netlify — Blobs và fetch đều được giả lập. */
const assert = require('assert');
const path = require('path');
const Module = require('module');
const F = (f) => path.join(__dirname, '..', 'netlify', 'functions', f);

/* Giả lập @netlify/blobs: mỗi tên kho một Map. */
const kho = {};
function getStore({ name }) {
  const m = kho[name] = kho[name] || new Map();
  return {
    get: async (k, o) => { const v = m.get(k); return v == null ? null : (o && o.type === 'json' ? JSON.parse(v) : v); },
    set: async (k, v) => { m.set(k, String(v)); },
    setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); },
    list: async ({ prefix }) => ({ blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
  };
}
const goc = Module._resolveFilename;
Module._resolveFilename = function (req, ...r) { return req === '@netlify/blobs' ? 'GIA_BLOBS' : goc.call(this, req, ...r); };
require.cache.GIA_BLOBS = { id: 'GIA_BLOBS', filename: 'GIA_BLOBS', loaded: true, exports: { getStore } };

/* Giả lập fetch: ghi lại mọi lời gọi Telegram/Zalo. */
let goi = [];
global.fetch = async (url, o) => { goi.push({ url, body: o && o.body }); return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '' }; };
process.env.TELEGRAM_BOT_TOKEN = 'tk'; process.env.TELEGRAM_CHAT_ID = '1';

const K = require(F('lib/kho-lead.js'));
const H = require(F('lead-du-phong.js')).handler;
const ghep = require(F('leads.js'))._ghepDuPhong;

const ev = (o, ip) => ({ httpMethod: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-nf-client-connection-ip': ip || '1.1.1.1' }, body: new URLSearchParams(o).toString() });
const banSao = () => [...(kho['dbv247-leads'] || new Map()).entries()].filter(([k]) => k.startsWith('du-phong/'));

(async () => {
  // 1. Chuẩn hoá số điện thoại
  assert.strictEqual(K.chuanSdt('+84 901 234 567'), '0901234567');
  assert.strictEqual(K.chuanSdt('84901234567'), '0901234567');
  assert.strictEqual(K.chuanSdt('12345'), null);

  // 2. Bẫy bot: trả ok, không lưu, không báo
  let r = await H(ev({ 'form-name': 'dbv-tuvan', 'dien-thoai': '0901111111', 'bot-field': 'x' }));
  assert.strictEqual(r.statusCode, 200); assert.strictEqual(banSao().length, 0);

  // 3. Số sai → 400
  r = await H(ev({ 'form-name': 'dbv-tuvan', 'dien-thoai': 'abc' }));
  assert.strictEqual(r.statusCode, 400);

  // 4. Forms đã nhận (ok) → lưu bản sao, KHÔNG báo nhóm (telegram-notify đã báo)
  goi = [];
  r = await H(ev({ 'form-name': 'dbv-tuvan', 'dien-thoai': '0902222222', 'loai-hinh': 'Nhà xưởng', 'ket-qua-forms': 'ok' }));
  assert.strictEqual(r.statusCode, 200); assert.strictEqual(banSao().length, 1); assert.strictEqual(goi.length, 0);

  // 5. Forms lỗi → lưu + báo nhóm đường dự phòng, giữ đủ trường
  r = await H(ev({ 'form-name': 'dbv-tuvan', 'ho-ten': 'Lan', 'dien-thoai': '0903333333', 'ket-qua-tinh-phi': '1.200.000đ', 'ket-qua-forms': 'HTTP 404' }));
  assert.strictEqual(r.statusCode, 200);
  const tg = goi.find((g) => /telegram/.test(g.url));
  assert.ok(tg, 'phải báo Telegram'); const txt = JSON.parse(tg.body).text;
  assert.ok(/DỰ PHÒNG/.test(txt) && /0903333333/.test(txt) && /1.200.000/.test(txt));

  // 5b. Link lạ không lọt vào bản tin nhóm; link dbv247 vẫn giữ
  goi = [];
  await H(ev({ 'form-name': 'dbv-tuvan', 'dien-thoai': '0907777777', 'ghi-chu': 'Nhận quà tại https://lua-dao.xyz/abc', trang: 'https://dbv247.com.vn/tai-nan', 'ket-qua-forms': 'HTTP 500' }));
  const t2 = JSON.parse(goi.find((g) => /telegram/.test(g.url)).body).text;
  assert.ok(!/lua-dao/.test(t2) && /đã ẩn đường link/.test(t2) && /dbv247\.com\.vn\/tai-nan/.test(t2));

  // 6. Giới hạn: SĐT thứ 6 trong giờ → 429; IP thứ 31 → 429
  for (let i = 0; i < 4; i++) assert.strictEqual((await H(ev({ 'form-name': 'x', 'dien-thoai': '0904444444', 'ket-qua-forms': 'ok' }, '2.2.2.' + i))).statusCode, 200);
  assert.strictEqual((await H(ev({ 'form-name': 'x', 'dien-thoai': '0904444444', 'ket-qua-forms': 'ok' }, '2.2.2.9'))).statusCode, 200); // lượt 5
  assert.strictEqual((await H(ev({ 'form-name': 'x', 'dien-thoai': '0904444444', 'ket-qua-forms': 'ok' }, '2.2.2.8'))).statusCode, 429); // lượt 6
  let ma = [];
  for (let i = 0; i < 31; i++) ma.push((await H(ev({ 'form-name': 'x', 'dien-thoai': '09100000' + String(i).padStart(2, '0'), 'ket-qua-forms': 'ok' }, '3.3.3.3'))).statusCode);
  assert.strictEqual(ma.filter((m) => m === 200).length, 30); assert.strictEqual(ma[30], 429);
  // giờ sau được gửi lại
  const khoGh = K.moKho('dbv247-gioi-han');
  assert.strictEqual(await K.vuotGioiHan(khoGh, 'lead-sdt', '0904444444', 5, Date.now() + 3600e3), false);

  // 7. Ghép vào CRM: khớp Forms → bù trường thiếu, bỏ bản sao; không khớp → thêm lead
  const t0 = '2026-12-02T03:00:00.000Z';
  const ds = [{ id: 'f1', form_name: 'dbv-tuvan', created_at: t0, data: { 'dien-thoai': '0905555555', 'loai-hinh': '' } }];
  ghep(ds, [
    { id: 'dp-1', form_name: 'dbv-tuvan', created_at: '2026-12-02T03:00:02.000Z', du_phong: true, ket_qua_forms: 'ok', data: { 'dien-thoai': '0905555555', 'loai-hinh': 'Kho hàng', 'ket-qua-tinh-phi': '900.000đ' } },
    { id: 'dp-2', form_name: 'dbv-tuvan', created_at: t0, du_phong: true, ket_qua_forms: 'ok', data: { 'dien-thoai': '0906666666' } },
    { id: 'dp-3', form_name: 'dbv-tuvan', created_at: '2026-12-02T05:00:00.000Z', du_phong: true, ket_qua_forms: 'HTTP 500', data: { 'dien-thoai': '0905555555' } },
  ]);
  assert.strictEqual(ds.length, 3, 'dp-1 gộp vào f1; dp-2 và dp-3 (quá 30 phút) thành lead riêng');
  assert.strictEqual(ds[0].data['loai-hinh'], 'Kho hàng'); assert.strictEqual(ds[0].data['ket-qua-tinh-phi'], '900.000đ');
  assert.ok(/dự phòng/.test(ds[1].data['nguon-luu']));

  // 8. Đơn TNDS: 3 lượt cùng mã đơn → 1 dòng CRM, giữ trạng thái mới nhất và địa chỉ giao
  const don = (ma, tt, them) => H(ev(Object.assign({ 'form-name': 'dbv-capdon-tnds', 'ma-don': ma, sdt: '0908888888', 'so-khung': 'Y922654', 'trang-thai': tt, 'ket-qua-forms': 'ok' }, them), '4.4.4.4'));
  await don('TNDS261230ABCD', 'Chờ xác nhận');
  await don('TNDS261230ABCD', 'Khách gửi đăng ký');
  await don('TNDS261230ABCD', 'Chờ xác nhận');          // tới muộn, không được kéo lùi
  await don('TNDS261230ABCD', 'Đăng ký nhận bản giấy', { 'dia-chi-giao': 'Hà Nội', 'so-khung': '' });
  const donLuu = banSao().filter(([, v]) => /TNDS261230ABCD/.test(v)).map(([, v]) => JSON.parse(v));
  assert.strictEqual(donLuu.length, 1);
  assert.strictEqual(donLuu[0].data['trang-thai'], 'Đăng ký nhận bản giấy');
  assert.strictEqual(donLuu[0].data['dia-chi-giao'], 'Hà Nội'); assert.strictEqual(donLuu[0].data['so-khung'], 'Y922654');
  // khách đăng ký tiếp 3 xe nữa bằng cùng số điện thoại: không bị chặn
  for (const ma of ['TNDS261230AAAA', 'TNDS261230BBBB', 'TNDS261230CCCC'])
    for (const tt of ['Chờ xác nhận', 'Khách gửi đăng ký']) assert.strictEqual((await don(ma, tt)).statusCode, 200);
  const crm = []; ghep(crm, donLuu);
  assert.strictEqual(crm.length, 1); assert.ok(/Đăng ký TNDS trên website/.test(crm[0].data['nguon-luu']));

  console.log('OK — test_lead_du_phong: 8 nhóm kiểm tra đều đạt');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
