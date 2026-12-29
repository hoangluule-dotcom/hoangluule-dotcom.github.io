/* DBV247 — Người phụ trách theo sản phẩm, gắn vào mọi tin báo nhóm Zalo/Telegram (anh Hoàng chốt 29/12/2026)
   ---------------------------------------------------------------------------
   Zalo Bot API chính thức không tag thật được (không có tham số mention) → ghi "@Tên" dạng chữ
   ở cuối tin, kèm đường dẫn vào cổng quản trị để người phụ trách vào xác nhận khách.

   ĐỔI NGƯỜI PHỤ TRÁCH: sửa tên ở bảng PHU_TRACH dưới đây rồi deploy. Mã nhóm sản phẩm lấy theo
   lib/kich-ban-khai-thac.js (nhận diện từ lời khách / trang khách đang xem).
*/
'use strict';

const { nhanDien } = require('./kich-ban-khai-thac');

const PHU_TRACH = {
  'tnds': 'Nông Huy Hoàng',            // bảo hiểm xe
  'vat-chat-oto': 'Nông Huy Hoàng',    // bảo hiểm xe
  'du-lich': 'Nông Huy Hoàng',
  'trach-nhiem': 'Mai Văn Ngọc',
  'tai-san': 'Mai Văn Ngọc',           // cháy nổ, hỏa hoạn, mọi rủi ro tài sản
  'hang-hoa': 'Trần Xuân Lộc',
  'con-nguoi': 'Nguyễn Thị Hằng',      // sức khỏe, tai nạn con người
  'cong-trinh': 'Phạm Thị Thanh Kiều', // xây dựng, lắp đặt
  // chưa phân công: 'tau' (thân tàu), 'boi-thuong' (khách báo sự cố), 'chung' (chưa rõ sản phẩm)
};

const web = () => (process.env.URL || 'https://dbv247.com.vn').replace(/\/$/, '');

/* Mã nhóm sản phẩm từ chữ (tên sản phẩm, nhu cầu, lời khách) + trang khách đang xem (đường dẫn hoặc URL đầy đủ) */
function nhomTuChu(chu, trang) {
  const duongDan = String(trang || '').replace(/^https?:\/\/[^/]+/i, '');
  return nhanDien(String(chu || ''), duongDan).ma;
}

/* Hai dòng cuối tin báo. muc = mục trong /quan-tri: 'khach-hang' (lead), 'don-web' (đơn TNDS), 'chat-truc' (khách đang chat) */
function dongPhuTrach(maNhom, muc) {
  const ten = PHU_TRACH[maNhom] || '';
  const link = web() + '/quan-tri#' + (muc || 'khach-hang');
  const viec = muc === 'chat-truc' ? 'Vui lòng vào theo dõi cuộc chat' : 'Vui lòng vào xác nhận khách trên hệ thống';
  return (ten ? '👉 Phụ trách: @' + ten : '👉 Chưa rõ sản phẩm — trưởng nhóm phân công người phụ trách') +
    '\n' + viec + ': ' + link;
}

module.exports = { PHU_TRACH, nhomTuChu, dongPhuTrach };
