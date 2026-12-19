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
  // ── Claude gợi ý (bước 2) ──
  process.env.CLAUDE_GOI_Y_KEY = 'k'.repeat(30);
  const may = async (viec, body, khoa) => { const r = await T({ httpMethod: body ? 'POST' : 'GET', headers: { 'x-goi-y-key': khoa || 'k'.repeat(30) }, body: body && JSON.stringify(body), queryStringParameters: { viec } }); return [r.statusCode, JSON.parse(r.body)]; };
  [c, j] = await may('viec-goi-y', null, 'sai'.repeat(10)); assert.strictEqual(c, 401);                          // sai khoá máy
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 0);                                       // chưa ai nhờ
  [c, j] = await g('xin-goi-y', {}, { sid, nguoi: 'Chị Lan' }); assert.strictEqual(c, 200);
  [c, j] = await g('xem', { sid }); assert.ok(j.dangXin); assert.ok(j.claude.t > 0);                            // Claude vừa báo nhịp
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 1); assert.ok(j.viec[0].hoiThoai.some((m) => m.ai === 'tvv' && m.ten === 'Chị Lan'));
  [c, j] = await may('goi-y', { sid, chu: 'Dạ, gợi ý thử', choTin: j.viec[0].choTin }); assert.strictEqual(c, 200);
  [c, j] = await g('xem', { sid }); assert.ok(!j.dangXin); assert.strictEqual(j.goiY.chu, 'Dạ, gợi ý thử'); assert.strictEqual(j.claude.so, 1);
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 0);                                       // xong thì không soạn lại
  // cán bộ đang chat + khách gửi tin mới (đã quá 8 giây) → tự soạn gợi ý, không cần bấm
  [c, j] = await g('nhan', {}, { sid, nguoi: 'Chị Lan' });
  await C({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ message: 'Nhà anh 4 người', sid, history: [{ role: 'user', text: 'x' }] }) });
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 0);                                       // chưa đủ 8 giây
  await new Promise((ok) => setTimeout(ok, 8200));                                                         // chờ thật 8 giây
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 1);
  [c, j] = await may('goi-y', { sid, chu: 'Dạ, gợi ý 2', choTin: j.viec[0].choTin });
  [c, j] = await may('viec-goi-y'); assert.strictEqual(j.viec.length, 0);
  // ── Lịch sử theo ngày + tải file ──
  const ngHn = NK.ngayVN();
  [c, j] = await g('ds', { ngay: ngHn }); assert.strictEqual(j.ds.length, 1); assert.strictEqual(j.ngay, ngHn);
  [c, j] = await g('ds', { ngay: '2020-01-01' }); assert.strictEqual(j.ds.length, 0);                          // ngày không có chat
  [c, j] = await g('xem', { sid, ngay: ngHn }); assert.strictEqual(c, 200);
  r = await T({ httpMethod: 'GET', headers: H, queryStringParameters: { viec: 'xuat', ngay: ngHn } });
  assert.strictEqual(r.statusCode, 200); assert.match(r.body, /\*\*Khách\*\*/); assert.match(r.body, /\*\*Bot \(Gemini\)\*\*/); assert.match(r.body, /\*\*Tư vấn viên Chị Lan\*\*/);
  r = await T({ httpMethod: 'GET', headers: H, queryStringParameters: { viec: 'xuat', ngay: 'sai' } }); assert.strictEqual(r.statusCode, 400);
  // ── Đếm lượt bot hôm nay (cùng bộ đếm chặn lượt của chat.js) ──
  const ngLA = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  await gia.getStore('dbv247-chat').setJSON('rate-limit', { __global: { day: ngLA, count: 12 } });
  [c, j] = await g('ds'); assert.strictEqual(j.bot.so, 12); assert.strictEqual(j.bot.tran, 150);
  assert.ok(j.bot.datLai > Date.now() && j.bot.datLai <= Date.now() + 864e5);
  await gia.getStore('dbv247-chat').setJSON('rate-limit', { __global: { day: '2020-01-01', count: 99 } });
  [c, j] = await g('ds'); assert.strictEqual(j.bot.so, 0);                                                      // ngày cũ → về 0
  assert.strictEqual(await NK.donCu(90), 0);
  // ── Khách quay lại ngày khác → nối tiếp cuộc cũ, dời sang hôm nay ──
  const kho = gia.getStore('dbv247-chat-log'), NGAY = 864e5, lui = (n) => NK.ngayVN(Date.now() - n * NGAY);
  const gieo = async (s, n, them) => { await kho.setJSON('phien/' + lui(n) + '/' + s, Object.assign({ sid: s, ngay: lui(n), page: '/cu', lead: 0, luot: [{ t: Date.now() - n * NGAY, q: 'Câu cũ', a: 'Đáp cũ' }] }, them)); };
  const s3 = 'quaylai300000000';
  await gieo(s3, 3, { lead: Date.now() - 3 * NGAY });
  await kho.setJSON('truc/' + lui(3) + '/' + s3, { sid: s3, nguoi: null, tin: [{ t: Date.now() - 3 * NGAY + 9, ten: 'Chị Lan', chu: 'Em gửi báo giá ạ' }] });
  [c, j] = await g('', { sid: s3, tu: '0', ngay: lui(3) }); assert.strictEqual(j.tin.length, 1);                // tin nhắn lúc khách đã rời trang vẫn lấy được
  assert.strictEqual(await NK.ghiLuot({ sid: s3, page: '/moi', q: 'Câu mới', a: 'Đáp mới' }), 1);             // câu thứ hai của CÙNG cuộc
  assert.strictEqual(await kho.get('phien/' + lui(3) + '/' + s3), null); assert.strictEqual(await kho.get('truc/' + lui(3) + '/' + s3), null);
  [c, j] = await g('ds'); let d3 = j.ds.filter((x) => x.sid === s3); assert.strictEqual(d3.length, 1); assert.strictEqual(d3[0].soLuot, 2); assert.ok(d3[0].lead && d3[0].coCanBo);
  [c, j] = await g('xem', { sid: s3, ngay: lui(3) }); assert.strictEqual(c, 200); assert.strictEqual(j.tin.length, 1);   // đang mở ngày cũ vẫn xem được
  let bc = (await NK.docPhien(1)).find((p) => p.sid === s3); assert.strictEqual(bc.luot.length, 1); assert.strictEqual(bc.lead, 0); // báo cáo không đếm lại câu cũ
  const s8 = 'quaylai800000000'; await gieo(s8, 8); assert.strictEqual(await NK.ghiLuot({ sid: s8, q: 'x', a: 'y' }), 0);       // quá 7 ngày → cuộc mới
  const s31 = 'quaylai310000000'; await gieo(s31, 1, { luot: [{ t: Date.now() - 31 * NGAY, q: 'rất cũ', a: '' }] });
  assert.strictEqual(await NK.ghiLuot({ sid: s31, q: 'x', a: 'y' }), 0); assert.ok(await kho.get('phien/' + lui(1) + '/' + s31));  // kéo dài quá 30 ngày → cuộc mới, bản cũ còn nguyên
  const s2 = 'quaylai200000000'; await gieo(s2, 2); global.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' });        // không gửi đi đâu thật
  const L = async (o) => (await require(F + 'chat-lead.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(o) })).statusCode;
  assert.strictEqual(await L({ phone: '0912345678', sid: s2, cau: 'số em 0912 345 678' }), 200);                  // quay lại chỉ để số
  let v2 = (await NK.docMotPhien(s2)).v; assert.ok(v2.lead > 1); assert.strictEqual(v2.luot.length, 2);
  // ── Tư vấn viên thấy đủ số; mọi đường ra khác vẫn che ──
  [c, j] = await g('xem', { sid: s2 }); assert.strictEqual(j.phien.luot[1].q, 'số em 0912 345 678');
  const s9 = 'hiendu0000000000'; assert.strictEqual(await L({ phone: '0987654321', sid: s9 }), 200);              // qua ô để số
  assert.match((await NK.docMotPhien(s9)).v.luot[0].q, /0987654321/);
  assert.strictEqual(await L({ phone: '0987654321', sid: s9, cau: 'x', quaChat: true }), 200); assert.strictEqual((await NK.docMotPhien(s9)).v.luot.length, 1); // chat.js ghi, không ghi đôi
  await g('nhan', {}, { sid: s9, nguoi: 'Chị Lan' });
  await C({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ message: 'Gọi [đã gửi số] báo phí xe tải nhé', sdt: '0987.654.321', sid: s9 }) });
  assert.strictEqual((await NK.docMotPhien(s9)).v.luot[1].q, 'Gọi 0987.654.321 báo phí xe tải nhé');
  await g('tra', {}, { sid: s9, nguoi: 'Chị Lan' });
  global.fetch = async () => { throw new Error('mất mạng'); };                                                  // Gemini lỗi → câu hỏi vẫn được ghi
  r = await C({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ message: 'Bot có đó không?', sid: s9, history: [{ role: 'user', text: 'x' }] }) });
  assert.strictEqual(r.statusCode, 502); v2 = (await NK.docMotPhien(s9)).v.luot[2]; assert.strictEqual(v2.q, 'Bot có đó không?'); assert.match(v2.a, /đường truyền/);
  const s7 = 'chekhac000000000';
  await NK.ghiLuot({ sid: s7, q: 'CCCD 001234567890, stk 19012345678901, sđt +84 912 345 678, a.b@gmail.com, xe 450.000.000', a: 'x'.repeat(3000) });
  v2 = (await NK.docMotPhien(s7)).v.luot[0]; assert.strictEqual(v2.q, 'CCCD [số đã ẩn], stk [số đã ẩn], sđt +84 912 345 678, a.b@gmail.com, xe 450.000.000'); assert.strictEqual(v2.a.length, 3000);
  const RO = /0912 345 678|0987|912 345|a\.b@gmail/;
  r = await T({ httpMethod: 'GET', headers: H, queryStringParameters: { viec: 'xuat', ngay: ngHn } }); assert.ok(!RO.test(r.body));
  assert.ok(!RO.test(JSON.stringify(await NK.docPhien(7))));
  await g('xin-goi-y', {}, { sid: s9, nguoi: 'Chị Lan' }); [c, j] = await may('viec-goi-y'); assert.ok(j.viec.some((x) => x.sid === s9)); assert.ok(!RO.test(JSON.stringify(j.viec)));
  console.log('Chat trực tuyến + Claude gợi ý + lịch sử + khách quay lại: đạt hết');
})().catch((e) => { console.error('LỖI', e); process.exit(1); });
