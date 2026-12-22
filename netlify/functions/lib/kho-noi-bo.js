/* DBV247 — Kho kiến thức NỘI BỘ cho Bot DBV247 (Zalo). CHỈ zalo-hoidap-background.js dùng.
   ===========================================================================
   Dữ liệu KHÔNG nằm trong mã nguồn (kho GitHub công khai): máy anh Hoàng chạy
   05_BanGiao/tu-dong/xuat-kho-noi-bo.bat → Netlify Blobs "dbv247-noi-bo", khoá "kho".
   Chatbot website (chat.js) không được require tệp này.

   Ngoài ra lưu trí nhớ ngắn từng người hỏi: khoá "nho/<chat>/<người>", 6 lượt, 30 phút.
*/
'use strict';

const { getStore } = require('@netlify/blobs');
const { KB, lapChiMuc, timTrong } = require('./kien-thuc.js');

const SITE_ID = 'df7ffacd-8e52-4769-b95b-23c978b36e29';
const STORE = 'dbv247-noi-bo';
const LAM_MOI = 10 * 60 * 1000;   // đọc lại kho sau 10 phút → đẩy kho mới không cần deploy
const NHO_LUOT = 6, NHO_HAN = 30 * 60 * 1000;

function kho() {
  try { return getStore({ name: STORE, consistency: 'strong' }); }
  catch (e) {
    if (!process.env.NETLIFY_ACCESS_TOKEN) return null;
    return getStore({ name: STORE, siteID: process.env.SITE_ID || SITE_ID, token: process.env.NETLIFY_ACCESS_TOKEN, consistency: 'strong' });
  }
}

let cache = null;   // { luc, built, I }
async function chiMuc() {
  if (cache && Date.now() - cache.luc < LAM_MOI) return cache;
  let nb = null;
  try { const k = kho(); nb = k && await k.get('kho', { type: 'json' }); }
  catch (e) { console.error('kho-noi-bo đọc:', e.message); }
  // u riêng từng tài liệu: bộ tìm giới hạn số đoạn mỗi nguồn
  const them = nb && Array.isArray(nb.chunks)
    ? nb.chunks.map((c) => ({ u: '#noi-bo/' + c.t, h: c.h, x: c.x, t: c.t, g: c.g, nb: 1 })) : [];
  if (!them.length) console.warn('kho-noi-bo: chưa có kho nội bộ trên Netlify — chỉ dùng kho chung');
  cache = { luc: Date.now(), built: nb && nb.built, soDoan: them.length, I: lapChiMuc(KB.chunks.concat(them)) };
  return cache;
}

/* Tìm trong kho chung + kho nội bộ. o: { k, gioiHan } */
async function timNoiBo(cau, o) {
  const c = await chiMuc();
  return { doan: timTrong(c.I, cau, o), built: c.built, soDoan: c.soDoan };
}

const khoaNho = (chat, nguoi) => 'nho/' + String(chat).slice(0, 80) + '/' + String(nguoi || 'chung').slice(0, 80);

async function docNho(chat, nguoi) {
  try {
    const k = kho(); if (!k) return [];
    const d = await k.get(khoaNho(chat, nguoi), { type: 'json' });
    return d && Date.now() - d.luc < NHO_HAN ? d.ls : [];
  } catch (e) { return []; }
}

async function ghiNho(chat, nguoi, ls) {
  try {
    const k = kho(); if (!k) return;
    await k.setJSON(khoaNho(chat, nguoi), { luc: Date.now(), ls: ls.slice(-NHO_LUOT * 2) });
  } catch (e) { console.error('kho-noi-bo ghi nhớ:', e.message); }
}

module.exports = { timNoiBo, docNho, ghiNho, kho };
