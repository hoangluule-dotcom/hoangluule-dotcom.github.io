/* Kiểm tra: chatbot báo đúng giá xe của website. Chạy: node scripts/test_gia_web_bot.js  (không cần mạng) */
'use strict';
const path = require('path'), fs = require('fs'), assert = require('assert'), Module = require('module');
const GOC = path.join(__dirname, '..');
process.env.TINH_PHI_ROOT = GOC;
const taiCu = Module._load;
Module._load = function (ten) { return ten === '@netlify/blobs' ? { getStore: () => null } : taiCu.apply(this, arguments); };
let traGoogle = 0;
global.fetch = async () => { traGoogle++; throw new Error('không có mạng'); };
const T = require(path.join(GOC, 'netlify/functions/lib/tinh-phi.js'));
const GX = require(path.join(GOC, 'netlify/functions/lib/gia-xe-chung.js'));

(async () => {
  const web = JSON.parse(fs.readFileSync(path.join(GOC, 'assets/gia-xe-tham-khao.js'), 'utf8').match(/window\.DBV_GIA_XE=(\{[\s\S]*\});/)[1]);
  const db = await GX.dbXe();
  let n = 0;
  for (const h in web) for (const d in web[h]) {
    const bot = db.data[h][d].filter((r) => r[0] >= 2017);
    assert.deepStrictEqual(bot.map((r) => [r[0], r[1], r[2]]), web[h][d].map((r) => [r[0], r[1], r[2]]), h + ' ' + d);
    n += bot.length;
  }
  assert(Object.values(web).every((ds) => Object.values(ds).every((rs) => rs.length && rs.every((r) => r[0] >= 2017))), 'file giá website chỉ có xe từ đời 2017, không có dòng xe rỗng');
  const cu = await T.goiHam('tra_gia_xe', { hang: 'Kia', dong: 'Morning', nam: 2014 });   // đời trước 2017: hỏi khách, không báo giá
  assert(!cu.ok && /Hỏi khách giá trị/.test(cu.thong_diep) && traGoogle === 0, 'xe đời 2014 phải hỏi khách giá trị');
  assert(!(await T.goiHam('phi_vat_chat_oto', { hang: 'Kia', dong: 'Morning', nam_dang_ky: 2014 })).ok, 'phí xe đời 2014 chưa có giá trị thì hỏi khách');
  assert((await T.goiHam('phi_vat_chat_oto', { hang: 'Kia', dong: 'Morning', gia_tri_xe: 200e6, nam_dang_ky: 2014 })).phi_goi_day_du, 'khách cho giá trị thì tính được phí xe đời 2014');
  assert(!(await T.goiHam('tra_gia_xe', { hang: 'Daewoo', dong: 'Gentra' })).ok, 'dòng xe chỉ có đời cũ thì hỏi khách');
  const g = await T.goiHam('tra_gia_xe', { hang: 'Kia', dong: 'Morning', nam: 2019 });
  assert(g.ok && /website DBV247/.test(g.nguon) && traGoogle === 0, 'xe có trên web thì không tra Google');
  const moi = await T.goiHam('tra_gia_xe', { hang: 'Toyota', dong: 'Vios', nam: 2099 });
  assert(!moi.ok, 'xe đời mới chưa có giá thì hỏi khách, không lấy đời cũ');
  const phi = async (gt, dien) => (await T.goiHam('phi_vat_chat_oto', { gia_tri_xe: gt, nam_dang_ky: 2026, xe_dien: dien })).phi_goi_day_du;
  const jo = await T.goiHam('phi_vat_chat_oto', { hang: 'Haval', dong: 'Jolion', nam_dang_ky: 2026 });   // Jolion: hybrid
  const gia = web.HAVAL.JOLION.filter((r) => r[0] === 2026).map((r) => r[2]).sort((a, b) => a - b)[0];
  assert.notStrictEqual(await phi(gia, true), await phi(gia, false), 'giá thử phải có phí khác nhau ở hai biểu');
  assert(jo.phi_goi_day_du.includes((await phi(gia, true)).replace('/năm', '')), 'hybrid tính theo biểu xe điện: ' + jo.phi_goi_day_du);
  assert(/giám định xe/.test(jo.luu_y), 'câu trả lời phí phải kèm lưu ý giá trị bảo hiểm');
  /* Nhóm TNDS bị tắt công cụ tra giá (chat.js) → câu hỏi giá trị xe phải vào nhóm vật chất, câu hỏi TNDS giữ nguyên */
  const { nhanDien } = require(path.join(GOC, 'netlify/functions/lib/kich-ban-khai-thac.js'));
  [['Giá trị xe Kia Morning 2014 khoảng bao nhiêu?', 'vat-chat-oto'], ['Giá xe Vios 2020 bao nhiêu', 'vat-chat-oto'], ['Phí bảo hiểm vật chất Fortuner 2020', 'vat-chat-oto'],
    ['Bảo hiểm bắt buộc xe 5 chỗ bao nhiêu', 'tnds'], ['Báo giá xe máy', 'tnds'], ['Bảng giá xe tải 5 tấn TNDS', 'tnds'], ['Báo giá xe ô tô 7 chỗ', 'tnds'], ['Bảo hiểm ô tô bao nhiêu tiền', 'tnds']]
    .forEach(([q, ma]) => assert.strictEqual(nhanDien(q, '').ma, ma, q));
  console.log('ĐẠT:', n, 'dòng giá của bot trùng website');
})().catch((e) => { console.error('LỖI', e); process.exit(1); });
