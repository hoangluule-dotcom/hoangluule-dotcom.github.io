/* DBV247 — Cấp / thu quyền hỏi Bot DBV247 ngay trong Zalo (22/12/2026)
   ===========================================================================
   Quản trị viên (ZALO_ADMIN_ID) nhắn cho bot:
     cấp quyền: <mã> <tên>     vd: cấp quyền: 8f3a2c1b Nguyễn Lan
     thu quyền: <mã hoặc số thứ tự trong danh sách>
     ds quyền                   → xem danh sách
   Nhân viên lấy <mã> bằng cách chat riêng với bot và nhắn "id".
   Danh sách lưu Netlify Blobs "dbv247-noi-bo", khoá "quyen". Biến ZALO_HOI_DAP_CHO
   cũ vẫn dùng được song song (nơi khai trong biến thì không thu quyền bằng lệnh được).
*/
'use strict';

const { kho } = require('./kho-noi-bo');
const { boDau } = require('./kien-thuc');

const KHOA = 'quyen';
const TOI_DA = 500;

async function docDs() {
  try { const k = kho(); return (k && (await k.get(KHOA, { type: 'json' }))) || []; }
  catch (e) { console.error('quyen-bot đọc:', e.message); return []; }
}

async function coQuyen(chatId) {
  return !!chatId && (await docDs()).some((x) => x.id === chatId);
}

/* Trả về câu trả lời nếu là lệnh quyền, null nếu không phải.
   guiDen: hàm gửi Zalo (để chào người vừa được cấp, đồng thời thử mã đúng hay sai). */
async function xuLyLenhQuyen(cau, { laAdmin, tenAdmin, guiDen }) {
  const c = String(cau || '').trim();
  const kd = boDau(c);
  const cap = /^cap quyen\b/.test(kd), thu = /^thu quyen\b/.test(kd), xem = /^(ds|danh sach) quyen\s*$/.test(kd);
  if (!cap && !thu && !xem) return null;
  if (!laAdmin) return 'Chỉ quản trị viên mới cấp hoặc thu quyền được ạ.';

  const ds = await docDs();
  if (xem) {
    if (!ds.length) return 'Chưa cấp quyền cho ai qua lệnh. Cú pháp: cấp quyền: <mã> <tên>';
    return 'Đang có ' + ds.length + ' người/nhóm được hỏi bot:\n' +
      ds.map((x, i) => (i + 1) + '. ' + (x.ten || '(chưa ghi tên)') + ' — ' + x.id).join('\n') +
      '\n\nThu quyền: thu quyền: <số thứ tự hoặc mã>';
  }

  // phần sau "cấp quyền"/"thu quyền", có hoặc không có dấu ":"
  const than = c.replace(/^\s*\S+\s+\S+\s*:?\s*/, '').trim();
  const [ma, ...tenTach] = than.split(/\s+/);
  const ten = tenTach.join(' ').slice(0, 80);

  if (thu) {
    if (!ma) return 'Thiếu mã. Cú pháp: thu quyền: <số thứ tự hoặc mã>. Nhắn "ds quyền" để xem.';
    const i = /^\d{1,3}$/.test(ma) ? Number(ma) - 1 : ds.findIndex((x) => x.id === ma);
    if (i < 0 || i >= ds.length) return 'Không thấy "' + ma + '" trong danh sách. Nhắn "ds quyền" để xem.';
    const bo = ds.splice(i, 1)[0];
    await kho().setJSON(KHOA, ds);
    return 'Đã thu quyền ✓ ' + (bo.ten || bo.id) + '. Người này không hỏi bot được nữa.' +
      (String(process.env.ZALO_HOI_DAP_CHO || '').includes(bo.id) ? '\n⚠️ Mã này còn nằm trong biến ZALO_HOI_DAP_CHO trên Netlify — xoá ở đó nữa rồi Trigger deploy.' : '');
  }

  if (!/^[\w-]{6,64}$/.test(ma || '')) {
    return 'Mã chưa đúng. Cú pháp: cấp quyền: <mã> <tên>\nvd: cấp quyền: 8f3a2c1b Nguyễn Lan\n(Nhân viên chat riêng với bot, nhắn "id" để lấy mã.)';
  }
  const cu = ds.find((x) => x.id === ma);
  if (cu) {
    if (ten) { cu.ten = ten; await kho().setJSON(KHOA, ds); return 'Mã này đã có quyền, đã cập nhật tên: ' + ten; }
    return 'Mã này đã có quyền (' + (cu.ten || 'chưa ghi tên') + ').';
  }
  if (ds.length >= TOI_DA) return 'Danh sách đã đủ ' + TOI_DA + ' người. Thu bớt quyền người đã nghỉ trước.';
  ds.push({ id: ma, ten, luc: new Date().toISOString(), nguoi: tenAdmin || '' });
  await kho().setJSON(KHOA, ds);
  const daGui = guiDen ? await guiDen(ma, 'Chào ' + (ten || 'anh/chị') + ', anh/chị đã được cấp quyền hỏi Bot DBV247 ✓\n' +
    'Nhắn thẳng câu hỏi tại đây, ví dụ:\n- đào tạo cho em về bảo hiểm TNDS ô tô\n- phí TNDS xe 7 chỗ không kinh doanh') : true;
  return 'Đã cấp quyền ✓ ' + (ten || ma) + ' (số ' + ds.length + ').' +
    (daGui ? ' Bot đã nhắn chào người này.' : '\n⚠️ Bot chưa nhắn được tới mã này — có thể mã sai. Kiểm tra lại, sai thì: thu quyền: ' + ds.length);
}

module.exports = { coQuyen, xuLyLenhQuyen };
