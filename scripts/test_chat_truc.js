/* Kiểm tra chat trực tuyến (QD-261210-01) bằng kho giả trong bộ nhớ — không gọi Gemini, không đụng dữ liệu thật.
   Chạy: node scripts/test_chat_truc.js   (trong netlify_upload) */
const Module = require('module');
const KHO = {};
const gia = { getStore: (o) => { const n = typeof o === 'string' ? o : o.name; const m = KHO[n] = KHO[n] || new Map();
  return { get: async (k) => m.has(k) ? JSON.parse(m.get(k)) : null, setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); },
    list: async ({ prefix }) => ({ blobs: [...m.keys()].filter((k) => k.startsWith(prefix || '')).map((key) => ({ key })) }),
    delete: async (k) => { m.delete(k); } }; } };
const goc = Module._load;
Module._load = function (y) { return y === '@netlify/blobs' ? gia : goc.apply(this, arguments); };
const assert = require('assert');
process.env.DASHBOARD_KEY = 'khoa-thu'; process.env.GEMINI_API_KEY = 'gia'; process.env.CTV_TOKEN_SECRET = 'x'.repeat(20);
const F = require('path').join(__dirname, '..', 'netlify', 'functions') + '/';
const NK = require(F + 'lib/nhat-ky.js');
const T = require(F + 'chat-truc.js').handler;
const C = require(F + 'chat.js').handler;
gia.getStore('dbv247-quantri').setJSON('nv/lan', { ten: 'lan', hoTen: 'Chị Lan' });
const H = { 'x-dashboard-key': 'khoa-thu' };
const sid = 'abcdefgh12345678';
const g = async (viec, q, body) => { const r = await T({ httpMethod: body ? 'POST' : 'GET', headers: H, body: body && JSON.stringify(body), queryStringParameters: Object.assign(viec ? { viec } : {}, q || {}) }); return [r.statusCode, JSON.parse(r.body)]; };
(async () => {
  await NK.ghiLuot({ sid, page: '/bao-hiem-tnds-oto', q: 'Phí xe 5 chỗ?', a: 'Dạ **480.700đ** ạ', nhom: 'tnds' });
  let [c, j] = await g('ds'); assert.strictEqual(c, 200); assert.strictEqual(j.ds.length, 1); assert.strictEqual(j.ds[0].truc, '');
  [c, j] = await g('nguoi'); assert.deepStrictEqual(j.nguoi, ['Chị Lan']);
  [c, j] = await g('nhan', {}, { sid, nguoi: 'Người lạ' }); assert.strictEqual(c, 400);           // tên ngoài danh sách
  let r = await T({ httpMethod: 'GET', headers: {}, queryStringParameters: { viec: 'ds' } }); assert.strictEqual(r.statusCode, 401); // chưa đăng nhập
  [c, j] = await g('nhan', {}, { sid, nguoi: 'Chị Lan' }); assert.strictEqual(c, 200); assert.strictEqual(j.truc, 'Chị Lan');
  // khách nhắn khi cán bộ đang chat → bot im, câu được ghi
  r = await C({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ message: 'Cho anh mua luôn', sid, history: [] }) });
  j = JSON.parse(r.body); assert.strictEqual(j.reply, ''); assert.strictEqual(j.truc.ten, 'Chị Lan');
  const ph = (await NK.docMotPhien(sid)).v; assert.strictEqual(ph.luot.length, 2); assert.strictEqual(ph.luot[1].tv, 'Chị Lan');
  [c, j] = await g('gui', {}, { sid, nguoi: 'Chị Lan', chu: 'Dạ em làm đơn cho anh ngay ạ' }); assert.strictEqual(c, 200);
  [c, j] = await g('', { sid, tu: '0' }); assert.strictEqual(j.nguoi, 'Chị Lan'); assert.strictEqual(j.tin.length, 1); assert.strictEqual(j.tin[0].ten, 'Chị Lan');
  const t1 = j.tin[0].t; [c, j] = await g('', { sid, tu: String(t1) }); assert.strictEqual(j.tin.length, 0);   // không lặp tin
  [c, j] = await g('xem', { sid }); assert.strictEqual(j.tin.length, 2); assert.strictEqual(j.truc, 'Chị Lan'); // 1 sự kiện "vào chat" + 1 tin
  [c, j] = await g('ds'); assert.strictEqual(j.ds[0].truc, 'Chị Lan'); assert.ok(j.ds[0].coCanBo);
  // cán bộ im quá 15 phút → hết trực, bot trả lời lại
  await NK.suaTruc(sid, NK.ngayVN(), (v) => { v.nguoi.luc -= 16 * 60000; });
  [c, j] = await g('', { sid }); assert.strictEqual(j.nguoi, null);
  [c, j] = await g('nhan', {}, { sid, nguoi: 'Chị Lan' }); [c, j] = await g('tra', {}, { sid, nguoi: 'Chị Lan' }); assert.strictEqual(j.truc, '');
  [c, j] = await g('', { sid }); assert.strictEqual(j.nguoi, null); assert.strictEqual(j.tin.length, 1);         // sự kiện nhận/trả không lộ ra khách
  [c, j] = await g('', { sid: 'sai' }); assert.strictEqual(c, 400);
  assert.strictEqual(await NK.donCu(90), 0);
  console.log('Chat trực tuyến: 17 kiểm tra đạt');
})().catch((e) => { console.error('LỖI', e); process.exit(1); });
