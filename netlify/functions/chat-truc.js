/* DBV247 — Chat trực tuyến: cán bộ theo dõi bot và vào chat thay bot (QD-261210-01)
   ---------------------------------------------------------------------------
   /.netlify/functions/chat-truc

   Khung chat của khách (công khai — mã phiên 16 ký tự ngẫu nhiên là "chìa"):
     GET  ?sid=&tu=<ms>                → { nguoi: tên cán bộ | null, tin:[{t,ten,chu}] mới hơn tu }

   Cổng quản trị (header x-dashboard-key, mọi tài khoản):
     GET  ?viec=ds                     → các phiên chat hôm nay, mới nhất trên
     GET  ?viec=xem&sid=               → { phien, truc } của một cuộc chat
     GET  ?viec=nguoi                  → tên cán bộ để chọn "ai đang trực"
     POST ?viec=nhan {sid, nguoi}      cán bộ vào chat → bot im
     POST ?viec=tra  {sid, nguoi}      trả cho bot
     POST ?viec=gui  {sid, nguoi, chu} gửi tin cho khách (chưa nhận thì tự nhận)

   Cán bộ im quá NK.HET_PHUT phút thì bot tự trả lời lại (chat.js) — ngoài giờ không ai trực
   thì Gemini vẫn trả lời như cũ.
*/
'use strict';

const NK = require('./lib/nhat-ky.js');
const A = require('./lib/quan-tri-auth.js');

const json = (c, d) => ({ statusCode: c, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(d) });
const MAX_CHU = 1000;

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
    const tr = await NK.docTruc(q.sid).catch(() => null);
    const v = tr && tr.v;
    const ng = NK.dangTruc(v);
    return json(200, {
      nguoi: ng ? ng.ten : null,
      tin: v ? v.tin.filter((m) => !m.loai && m.t > tu).map((m) => ({ t: m.t, ten: m.ten, chu: m.chu })) : [],
    });
  }

  /* ── Cán bộ ── */
  const quyen = await A.kiemQuyen(event);
  if (quyen.loi) return json(quyen.ma, { error: quyen.loi });
  const tk = quyen.nv.ten || 'khoa-chung';

  try {
    if (q.viec === 'nguoi') return json(200, { nguoi: await tenCanBo() });

    if (q.viec === 'ds') {
      const k = NK.kho(); if (!k) return json(503, { error: 'Kho nhật ký chưa sẵn sàng' });
      const ng = NK.ngayVN();
      // shortcut: đọc mọi phiên hôm nay mỗi lần làm mới; khi một ngày vượt vài trăm phiên thì thêm khoá chỉ mục
      const doc = async (tien) => {
        const { blobs } = await k.list({ prefix: tien + ng + '/' });
        const out = {};
        for (let i = 0; i < blobs.length; i += 25) {
          (await Promise.all(blobs.slice(i, i + 25).map((b) => k.get(b.key, { type: 'json' }).catch(() => null))))
            .forEach((v) => { if (v) out[v.sid] = v; });
        }
        return out;
      };
      const [ph, tr] = await Promise.all([doc('phien/'), doc('truc/')]);
      const ds = Object.values(ph).map((p) => tomTat(p, tr[p.sid])).sort((a, b) => b.tCuoi - a.tCuoi).slice(0, 150);
      return json(200, { ds, het: NK.HET_PHUT, bay: Date.now() });
    }

    if (q.viec === 'xem') {
      const ph = await NK.docMotPhien(q.sid);
      if (!ph) return json(404, { error: 'Không tìm thấy cuộc chat' });
      const tr = await NK.docTruc(q.sid);
      const v = tr ? tr.v : { tin: [] };
      const ng = NK.dangTruc(v);
      return json(200, { phien: ph.v, tin: v.tin, truc: ng ? ng.ten : '', trucLuc: ng ? ng.luc : 0, het: NK.HET_PHUT, bay: Date.now() });
    }

    if (event.httpMethod !== 'POST' || ['nhan', 'tra', 'gui'].indexOf(q.viec) < 0) return json(400, { error: 'Việc không hợp lệ' });
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'JSON lỗi' }); }
    if (!NK.sidHopLe(b.sid)) return json(400, { error: 'Thiếu mã phiên' });
    const nguoi = String(b.nguoi || '').trim();
    if (!(await tenCanBo()).includes(nguoi)) return json(400, { error: 'Chọn cán bộ đang trực trước (tên không có trong danh sách nhân viên).' });
    const ph = await NK.docMotPhien(b.sid);
    if (!ph) return json(404, { error: 'Không tìm thấy cuộc chat' });

    const bay = Date.now();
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
