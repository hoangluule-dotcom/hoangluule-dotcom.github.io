/* DBV247 — Chat trực tuyến: cán bộ theo dõi bot và vào chat thay bot (QD-261210-01)
   ---------------------------------------------------------------------------
   /.netlify/functions/chat-truc

   Khung chat của khách (công khai — mã phiên 16 ký tự ngẫu nhiên là "chìa"):
     GET  ?sid=&tu=<ms>[&ngay=]        → { nguoi: tên cán bộ | null, tin:[{t,ten,chu}] mới hơn tu }

   Cổng quản trị (header x-dashboard-key, mọi tài khoản):
     GET  ?viec=ds[&ngay=YYYY-MM-DD]   → các phiên chat trong ngày (mặc định hôm nay), mới nhất trên
     GET  ?viec=xem&sid=[&ngay=]       → { phien, truc } của một cuộc chat
     GET  ?viec=xuat&ngay=YYYY-MM-DD   → toàn bộ cuộc chat trong ngày dạng văn bản (tài liệu huấn luyện bot)
     GET  ?viec=nguoi                  → tên cán bộ để chọn "ai đang trực"
     POST ?viec=nhan {sid, nguoi}      cán bộ vào chat → bot im
     POST ?viec=tra  {sid, nguoi}      trả cho bot
     POST ?viec=gui  {sid, nguoi, chu} gửi tin cho khách (chưa nhận thì tự nhận)
     POST ?viec=xin-goi-y {sid, nguoi} nhờ Claude soạn gợi ý cho cuộc chat này

   Máy chạy Claude (phần mềm trợ lý trên máy anh Hoàng, header x-goi-y-key = biến CLAUDE_GOI_Y_KEY):
     GET  ?viec=viec-goi-y             → cuộc chat cần gợi ý: cán bộ bấm "Claude gợi ý", hoặc cán bộ
                                         đang chat mà khách vừa gửi tin mới (chờ 8 giây cho khách gõ xong)
     POST ?viec=goi-y {sid, chu, choTin} lưu gợi ý — cán bộ đọc, sửa rồi mới gửi; Claude không nói thẳng với khách

   Cán bộ im quá NK.HET_PHUT phút thì bot tự trả lời lại (chat.js) — ngoài giờ không ai trực
   thì Gemini vẫn trả lời như cũ.
*/
'use strict';

const NK = require('./lib/nhat-ky.js');
const A = require('./lib/quan-tri-auth.js');

const crypto = require('node:crypto');
const json = (c, d) => ({ statusCode: c, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(d) });
const MAX_CHU = 1000;

/* Khoá của máy chạy Claude — so sánh hằng thời gian, khoá ngắn hơn 24 ký tự coi như chưa cấu hình */
function khoaMayDung(event) {
  const mong = String(process.env.CLAUDE_GOI_Y_KEY || '');
  const gui = String((event.headers || {})['x-goi-y-key'] || '');
  if (mong.length < 24 || gui.length !== mong.length) return false;
  return crypto.timingSafeEqual(Buffer.from(gui), Buffer.from(mong));
}

// shortcut: đọc mọi khoá trong một ngày mỗi lần gọi; khi một ngày vượt vài trăm phiên thì thêm khoá chỉ mục
async function docHet(k, tien) {
  const { blobs } = await k.list({ prefix: tien });
  const out = {};
  for (let i = 0; i < blobs.length; i += 25) {
    (await Promise.all(blobs.slice(i, i + 25).map((b) => k.get(b.key, { type: 'json' }).catch(() => null))))
      .forEach((v) => { if (v && v.sid) out[v.sid] = v; });
  }
  return out;
}

/* Gộp câu khách, bot, cán bộ theo thời gian — cho Claude và file huấn luyện nên che số điện thoại, email */
function gopHoiThoai(p, tr) {
  const m = [];
  (p.luot || []).forEach((l) => {
    if (l.q) m.push({ t: l.t, ai: 'khach', chu: NK.che(l.q, 600) });
    if (l.a) m.push({ t: l.t + 1, ai: 'bot', chu: NK.che(l.a, 1500) });
  });
  ((tr && tr.tin) || []).forEach((x) => { if (!x.loai) m.push({ t: x.t, ai: 'tvv', ten: x.ten, chu: x.chu }); });
  return m.sort((a, b) => a.t - b.t);
}

/* Bot hôm nay đã trả lời bao nhiêu lượt so với trần ngày (cùng bộ đếm chat.js dùng để chặn:
   kho "dbv247-chat", khoá "rate-limit", mục __global; ngày tính theo giờ Los Angeles như hạn mức Google) */
async function luotBot() {
  const { getStore } = require('@netlify/blobs');
  let k;
  try { k = getStore({ name: 'dbv247-chat', consistency: 'strong' }); }
  catch (e) {
    if (!process.env.NETLIFY_ACCESS_TOKEN) return null;
    k = getStore({ name: 'dbv247-chat', siteID: process.env.SITE_ID || 'df7ffacd-8e52-4769-b95b-23c978b36e29', token: process.env.NETLIFY_ACCESS_TOKEN, consistency: 'strong' });
  }
  const la = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const ngayLA = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const g = (((await k.get('rate-limit', { type: 'json' })) || {}).__global) || {};
  const conMs = 864e5 - (la.getHours() * 3600e3 + la.getMinutes() * 60e3 + la.getSeconds() * 1e3);
  return { so: g.day === ngayLA ? g.count || 0 : 0, tran: parseInt(process.env.CHAT_MAX_PER_DAY || '150', 10), datLai: Date.now() + conMs };
}

async function tenCanBo() {
  return (await A.dsNv()).filter((n) => !n.biKhoa).map((n) => String(n.hoTen || n.ten)).sort();
}

function tomTat(p, tr) {
  const l = p.luot || [];
  const cuoi = l[l.length - 1] || {};
  const ng = NK.dangTruc(tr);
  const tCuoi = Math.max(cuoi.t || 0, ...((tr && tr.tin) || []).map((m) => m.t));
  return {
    sid: p.sid, ngay: p.ngay, page: p.page, lead: !!p.lead, soLuot: l.length, tCuoi,
    cau: (l.slice().reverse().find((x) => x.q) || {}).q || '',
    che: l.some((x) => x.vote === -1), truc: ng ? ng.ten : '',
    coCanBo: !!(tr && tr.tin && tr.tin.some((m) => !m.loai)),
  };
}

exports.handler = async function (event) {
  const q = event.queryStringParameters || {};

  /* ── Khách: lấy tin của cán bộ ── */
  if (!q.viec) {
    if (event.httpMethod !== 'GET' || !NK.sidHopLe(q.sid)) return json(400, { error: 'Thiếu mã phiên' });
    const tu = Number(q.tu) || 0;
    const tr = await NK.docTruc(q.sid, q.ngay).catch(() => null);
    const v = tr && tr.v;
    const ng = NK.dangTruc(v);
    return json(200, {
      nguoi: ng ? ng.ten : null,
      tin: v ? v.tin.filter((m) => !m.loai && m.t > tu).map((m) => ({ t: m.t, ten: m.ten, chu: m.chu })) : [],
    });
  }

  /* ── Máy chạy Claude ── */
  if (q.viec === 'viec-goi-y' || q.viec === 'goi-y') {
    if (!khoaMayDung(event)) return json(401, { error: 'Sai hoặc thiếu khoá máy gợi ý (CLAUDE_GOI_Y_KEY)' });
    const k = NK.kho(); if (!k) return json(503, { error: 'Kho nhật ký chưa sẵn sàng' });
    const ng = NK.ngayVN(), bay = Date.now();
    const nhip = (await k.get('goiy-nhip', { type: 'json' })) || {};
    const soHomNay = nhip.ngay === ng ? nhip.so || 0 : 0;
    try {
      if (q.viec === 'viec-goi-y') {
        await k.setJSON('goiy-nhip', { t: bay, ngay: ng, so: soHomNay });   // nhịp: cán bộ biết Claude đang chạy
        const [trs, gys] = await Promise.all([docHet(k, 'truc/' + ng + '/'), docHet(k, 'goiy/' + ng + '/')]);
        const dangXin = (gy) => !!(gy && gy.xin && (!gy.goiY || gy.goiY.t < gy.xin.t));
        const sids = new Set(Object.keys(gys).filter((sid) => dangXin(gys[sid]))
          .concat(Object.keys(trs).filter((sid) => NK.dangTruc(trs[sid]))));
        const viec = [];
        for (const sid of sids) {
          const ph = await NK.docMotPhien(sid); if (!ph) continue;
          const tr = trs[sid] || { tin: [] }, gy = gys[sid] || {};
          const hoi = gopHoiThoai(ph.v, tr);
          const khachCuoi = Math.max(0, ...hoi.filter((m) => m.ai === 'khach').map((m) => m.t));
          const cbCuoi = Math.max(0, ...hoi.filter((m) => m.ai === 'tvv').map((m) => m.t));
          const tuDong = NK.dangTruc(tr) && khachCuoi > cbCuoi && khachCuoi > ((gy.goiY && gy.goiY.choTin) || 0) && bay - khachCuoi >= 8000;
          if (dangXin(gy) || tuDong) viec.push({ sid, trang: ph.v.page || '/', choTin: khachCuoi, hoiThoai: hoi.slice(-20) });
        }
        return json(200, { viec: viec.slice(0, 5) });
      }
      let b;
      try { b = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'JSON lỗi' }); }
      if (event.httpMethod !== 'POST' || !NK.sidHopLe(b.sid)) return json(400, { error: 'Thiếu mã phiên' });
      const chu = String(b.chu || '').trim().slice(0, 1500);
      if (!chu) return json(400, { error: 'Gợi ý rỗng' });
      const ph = await NK.docMotPhien(b.sid);
      if (!ph) return json(404, { error: 'Không tìm thấy cuộc chat' });
      await NK.suaGoiY(b.sid, ph.ngay, (v) => { v.goiY = { t: bay, chu, choTin: Number(b.choTin) || 0 }; });
      await k.setJSON('goiy-nhip', { t: bay, ngay: ng, so: soHomNay + 1 });
      return json(200, { ok: true });
    } catch (e) {
      console.error('chat-truc goi-y:', e);
      return json(500, { error: 'Lỗi máy chủ: ' + e.message });
    }
  }

  /* ── Cán bộ ── */
  const quyen = await A.kiemQuyen(event);
  if (quyen.loi) return json(quyen.ma, { error: quyen.loi });
  const tk = quyen.nv.ten || 'khoa-chung';

  try {
    if (q.viec === 'nguoi') return json(200, { nguoi: await tenCanBo() });

    if (q.viec === 'ds') {
      const k = NK.kho(); if (!k) return json(503, { error: 'Kho nhật ký chưa sẵn sàng' });
      const ng = NK.ngayHopLe(q.ngay) ? q.ngay : NK.ngayVN();
      const [ph, tr] = await Promise.all([docHet(k, 'phien/' + ng + '/'), docHet(k, 'truc/' + ng + '/')]);
      const ds = Object.values(ph).map((p) => tomTat(p, tr[p.sid])).sort((a, b) => b.tCuoi - a.tCuoi);
      const bot = await luotBot().catch(() => null);   // lỗi kho thì chỉ thiếu dòng đếm, danh sách vẫn hiện
      return json(200, { ds, ngay: ng, homNay: NK.ngayVN(), het: NK.HET_PHUT, bay: Date.now(), bot });
    }

    if (q.viec === 'xuat') {
      if (!NK.ngayHopLe(q.ngay)) return json(400, { error: 'Thiếu ngày' });
      const k = NK.kho(); if (!k) return json(503, { error: 'Kho nhật ký chưa sẵn sàng' });
      const [ph, tr] = await Promise.all([docHet(k, 'phien/' + q.ngay + '/'), docHet(k, 'truc/' + q.ngay + '/')]);
      const gioVN = (t) => { const s = new Date(t + 7 * 3600e3).toISOString(), ng = s.slice(0, 10);   // câu của ngày trước thì ghi kèm ngày
        return (ng === q.ngay ? '' : ng.slice(8) + '/' + ng.slice(5, 7) + ' ') + s.slice(11, 16); };
      const NHAN = { khach: 'Khách', bot: 'Bot (Gemini)' };
      const ds = Object.values(ph).map((p) => ({ p, hoi: gopHoiThoai(p, tr[p.sid]) }))
        .filter((x) => x.hoi.length).sort((a, b) => a.hoi[0].t - b.hoi[0].t);
      const dong = ['# Lịch sử chat website DBV247 — ngày ' + q.ngay, '',
        'Số cuộc chat: ' + ds.length + '. Số điện thoại, email trong lời khách đã được che. Nội dung nội bộ — dùng để huấn luyện bot, không đăng công khai.', ''];
      ds.forEach((x, i) => {
        dong.push('## Cuộc ' + (i + 1) + ' — ' + gioVN(x.hoi[0].t) + ' — trang ' + (x.p.page || '/') + (x.p.lead ? ' — khách đã để số' : ''), '');
        x.hoi.forEach((m) => dong.push('**' + (m.ai === 'tvv' ? 'Tư vấn viên ' + m.ten : NHAN[m.ai]) + '** (' + gioVN(m.t) + '): ' + String(m.chu).replace(/\s*\n\s*/g, ' / ')));
        (x.p.luot || []).filter((l) => l.vote === -1).forEach((l) => dong.push('', '> Khách bấm 👎' + (l.lyDo ? ': ' + l.lyDo : '') + ' — câu: ' + NK.che(l.q, 600)));
        dong.push('');
      });
      return { statusCode: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' }, body: dong.join('\n') };
    }

    if (q.viec === 'xem') {
      const ph = await NK.docMotPhien(q.sid, q.ngay);
      if (!ph) return json(404, { error: 'Không tìm thấy cuộc chat' });
      const tr = await NK.docTruc(q.sid, ph.ngay);
      const v = tr ? tr.v : { tin: [] };
      const ng = NK.dangTruc(v);
      const gy = ((await NK.docGoiY(q.sid, ph.ngay)) || {}).v || {};
      const nhip = (await NK.kho().get('goiy-nhip', { type: 'json' })) || {};
      return json(200, { phien: ph.v, tin: v.tin, truc: ng ? ng.ten : '', trucLuc: ng ? ng.luc : 0, het: NK.HET_PHUT, bay: Date.now(),
        goiY: gy.goiY || null, dangXin: !!(gy.xin && (!gy.goiY || gy.goiY.t < gy.xin.t)),
        claude: { t: nhip.t || 0, so: nhip.ngay === NK.ngayVN() ? nhip.so || 0 : 0 } });
    }

    if (event.httpMethod !== 'POST' || ['nhan', 'tra', 'gui', 'xin-goi-y'].indexOf(q.viec) < 0) return json(400, { error: 'Việc không hợp lệ' });
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'JSON lỗi' }); }
    if (!NK.sidHopLe(b.sid)) return json(400, { error: 'Thiếu mã phiên' });
    const nguoi = String(b.nguoi || '').trim();
    if (!(await tenCanBo()).includes(nguoi)) return json(400, { error: 'Chọn cán bộ đang trực trước (tên không có trong danh sách nhân viên).' });
    const ph = await NK.docMotPhien(b.sid);
    if (!ph) return json(404, { error: 'Không tìm thấy cuộc chat' });

    const bay = Date.now();
    if (q.viec === 'xin-goi-y') {
      await NK.suaGoiY(b.sid, ph.ngay, (x) => { x.xin = { t: bay, nguoi, tk }; });
      return json(200, { ok: true });
    }
    let chu = '';
    if (q.viec === 'gui') {
      chu = String(b.chu || '').trim().slice(0, MAX_CHU);
      if (!chu) return json(400, { error: 'Chưa có nội dung' });
    }
    const v = await NK.suaTruc(b.sid, ph.ngay, (x) => {
      const dang = NK.dangTruc(x);
      if (q.viec === 'tra') {
        x.nguoi = null;
        x.tin.push({ t: bay, ten: nguoi, tk, chu: '', loai: 'tra' });
        return;
      }
      if (!dang || dang.ten !== nguoi) x.tin.push({ t: bay, ten: nguoi, tk, chu: '', loai: 'nhan' });
      x.nguoi = { ten: nguoi, tk, luc: bay };
      if (chu) x.tin.push({ t: bay + 1, ten: nguoi, tk, chu });
    });
    return json(200, { ok: true, tin: v.tin, truc: NK.dangTruc(v) ? v.nguoi.ten : '', bay });
  } catch (e) {
    console.error('chat-truc:', e);
    return json(500, { error: 'Lỗi máy chủ: ' + e.message });
  }
};
