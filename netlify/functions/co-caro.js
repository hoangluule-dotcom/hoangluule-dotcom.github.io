/* DBV247 — Máy chủ CỜ CARO ĐẤU VỚI BẠN (Phòng Trải nghiệm DBV, sảnh tầng 1 văn phòng 3D)
   ===========================================================================
   Người chơi 1 tạo ván → nhận mã ván + link /van-phong-3d/?caro=MÃ gửi cho bạn.
   Người chơi 2 mở link → vào ván. Hai bên lần lượt đánh; trình duyệt đang chờ đối thủ hỏi lại
   gần như liên tục (một yêu cầu nối tiếp một yêu cầu), lúc tới lượt mình thì 4 giây một lần.
   Dữ liệu: kho Netlify Blobs "co-caro" — "van/<MÃ>" (bàn cờ), "co-mat/<MÃ>/<x|o>" (lần
   cuối mỗi bên còn mở ván, để báo "bạn đã rời"). Ván bỏ quá 2 ngày coi như hết hạn.

   Gọi: POST /.netlify/functions/co-caro  { hanh_dong, ... }
     tao  {ten}              → {id, tok, ben:'x', van}
     vao  {id, ten, tok?}    → {tok, ben, van}       (tok cũ trùng thì vào lại đúng bên cũ)
     xem  {id, tok, ver}     → {van} hoặc {giong:true} khi chưa có gì mới
     di   {id, tok, o}       → {van}                 (o = chỉ số ô 0..224)
     moi  {id, tok}          → {van}                 (ván mới khi ván trước đã xong; bên thua đi trước)
*/
'use strict';

const crypto = require('crypto');
const { getStore } = require('@netlify/blobs');

const SITE_ID = 'df7ffacd-8e52-4769-b95b-23c978b36e29';
const N = 15;                                   // bàn 15 × 15, 5 quân liền hàng là thắng
const HET_HAN = 2 * 24 * 3600 * 1000;
const MAT_KET_NOI = 25 * 1000;                  // quá 25 giây không hỏi lại = đã rời ván

function kho() {
  try { return getStore({ name: 'co-caro', consistency: 'strong' }); }
  catch (e) {
    if (!process.env.NETLIFY_ACCESS_TOKEN) return null;
    try { return getStore({ name: 'co-caro', siteID: process.env.SITE_ID || SITE_ID, token: process.env.NETLIFY_ACCESS_TOKEN, consistency: 'strong' }); }
    catch (e2) { return null; }
  }
}
async function doc(k) { const s = kho(); if (!s) throw new Error('Không mở được kho lưu'); try { return await s.get(k, { type: 'json' }); } catch (e) { return null; } }
async function ghi(k, v) { const s = kho(); if (!s) throw new Error('Không mở được kho lưu'); await s.setJSON(k, v); }

const tra = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const sach = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const MA_CHU = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const maVan = () => Array.from(crypto.randomBytes(6), (b) => MA_CHU[b % MA_CHU.length]).join('');
const maTok = () => crypto.randomBytes(12).toString('hex');
const hopLeId = (id) => /^[A-Z2-9]{6}$/.test(String(id || ''));

function thang(b, i, p) {
  const r = Math.floor(i / N), c = i % N;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const o = [i];
    for (const s of [1, -1]) { let k = 1; for (;;) { const rr = r + dr * k * s, cc = c + dc * k * s; if (rr < 0 || cc < 0 || rr >= N || cc >= N || b[rr * N + cc] !== p) break; o.push(rr * N + cc); k++; } }
    if (o.length >= 5) return o;
  }
  return null;
}
function benCua(v, tok) { if (!tok) return null; if (v.p.x && v.p.x.tok === tok) return 'x'; if (v.p.o && v.p.o.tok === tok) return 'o'; return null; }
async function coMat(id, ben) {
  const [x, o] = await Promise.all([doc('co-mat/' + id + '/x'), doc('co-mat/' + id + '/o')]);
  const now = Date.now(), cm = { x: !!(x && now - x < MAT_KET_NOI), o: !!(o && now - o < MAT_KET_NOI), _x: x, _o: o };
  if (ben) cm[ben] = true;
  return cm;
}
const gonCm = (cm) => ({ x: cm.x, o: cm.o });
async function danhDau(id, ben) { if (ben) { try { await ghi('co-mat/' + id + '/' + ben, Date.now()); } catch (e) { /* bỏ qua */ } } }
// phần trạng thái gửi cho trình duyệt (không lộ mã của bên kia)
function congKhai(v, ben, cm) {
  return { id: v.id, n: N, b: v.b, luot: v.luot, kq: v.kq, thang: v.thang, cuoi: v.cuoi, van: v.so, diem: v.diem, ver: v.ver,
    ten: { x: v.p.x ? v.p.x.ten : '', o: v.p.o ? v.p.o.ten : '' }, du: !!v.p.o, ben, co_mat: cm || null };
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return tra(405, { loi: 'Chỉ nhận POST' });
  let d = {};
  try { d = JSON.parse(event.body || '{}'); } catch (e) { return tra(400, { loi: 'Dữ liệu không hợp lệ' }); }
  const hd = String(d.hanh_dong || '');
  try {
    if (hd === 'tao') {
      const ten = sach(d.ten, 24) || 'Người chơi 1';
      let id = maVan(); for (let k = 0; k < 3 && (await doc('van/' + id)); k++) id = maVan();
      const tok = maTok(), now = Date.now();
      const v = { id, b: '.'.repeat(N * N), luot: 'x', dau: 'x', kq: null, thang: null, cuoi: -1, so: 1, diem: { x: 0, o: 0 }, ver: 1, t: now, p: { x: { tok, ten }, o: null } };
      await ghi('van/' + id, v); await danhDau(id, 'x');
      return tra(200, { ok: true, id, tok, ben: 'x', van: congKhai(v, 'x') });
    }

    const id = String(d.id || '').toUpperCase();
    if (!hopLeId(id)) return tra(400, { loi: 'Mã ván không đúng.' });
    const v = await doc('van/' + id);
    if (!v || Date.now() - v.t > HET_HAN) return tra(404, { loi: 'Ván cờ này không còn nữa. Rủ bạn tạo ván mới nhé.', mat: true });
    let ben = benCua(v, String(d.tok || ''));

    if (hd === 'vao') {
      if (!ben) {
        if (v.p.o) return tra(409, { loi: 'Ván này đã đủ 2 người chơi.' });
        const tok = maTok(); v.p.o = { tok, ten: sach(d.ten, 24) || 'Người chơi 2' }; v.ver++; v.t = Date.now(); ben = 'o';
        const [, , cm] = await Promise.all([ghi('van/' + id, v), danhDau(id, 'o'), coMat(id, 'o')]);
        return tra(200, { ok: true, tok, ben, van: congKhai(v, ben, gonCm(cm)) });
      }
      const [, cm] = await Promise.all([danhDau(id, ben), coMat(id, ben)]);
      return tra(200, { ok: true, tok: v.p[ben].tok, ben, van: congKhai(v, ben, gonCm(cm)) });
    }
    if (!ben) return tra(403, { loi: 'Bạn không ở trong ván này.' });

    if (hd === 'xem') {
      const cm = await coMat(id, ben), cu = cm['_' + ben];
      if (!cu || Date.now() - cu > 8000) await danhDau(id, ben);
      if (Number(d.ver) === v.ver) return tra(200, { ok: true, giong: true, co_mat: gonCm(cm) });
      return tra(200, { ok: true, van: congKhai(v, ben, gonCm(cm)) });
    }

    if (hd === 'di') {
      const o = Number(d.o);
      if (!v.p.o) return tra(409, { loi: 'Bạn của bạn chưa vào ván.' });
      if (v.kq) return tra(409, { loi: 'Ván đã kết thúc.' });
      if (v.luot !== ben) return tra(409, { loi: 'Chưa tới lượt của bạn.', van: congKhai(v, ben) });
      if (!Number.isInteger(o) || o < 0 || o >= N * N || v.b[o] !== '.') return tra(400, { loi: 'Ô này không đánh được.' });
      v.b = v.b.slice(0, o) + ben + v.b.slice(o + 1); v.cuoi = o;
      const w = thang(v.b, o, ben);
      if (w) { v.kq = ben; v.thang = w; v.diem[ben]++; }
      else if (v.b.indexOf('.') < 0) v.kq = 'hoa';
      else v.luot = ben === 'x' ? 'o' : 'x';
      v.ver++; v.t = Date.now();
      const [, , cm] = await Promise.all([ghi('van/' + id, v), danhDau(id, ben), coMat(id, ben)]);
      return tra(200, { ok: true, van: congKhai(v, ben, gonCm(cm)) });
    }

    if (hd === 'moi') {
      if (!v.kq) return tra(200, { ok: true, van: congKhai(v, ben, gonCm(await coMat(id, ben))) });
      const dau = v.kq === 'hoa' ? (v.dau === 'x' ? 'o' : 'x') : (v.kq === 'x' ? 'o' : 'x'); // bên thua đi trước
      Object.assign(v, { b: '.'.repeat(N * N), luot: dau, dau, kq: null, thang: null, cuoi: -1, so: v.so + 1, ver: v.ver + 1, t: Date.now() });
      const [, , cm] = await Promise.all([ghi('van/' + id, v), danhDau(id, ben), coMat(id, ben)]);
      return tra(200, { ok: true, van: congKhai(v, ben, gonCm(cm)) });
    }

    return tra(400, { loi: 'Hành động không hợp lệ' });
  } catch (e) {
    console.error('co-caro', hd, e);
    return tra(500, { loi: 'Máy chủ đang bận, thử lại sau ít giây nhé.' });
  }
};
