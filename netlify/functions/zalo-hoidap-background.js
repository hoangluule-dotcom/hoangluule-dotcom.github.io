/* DBV247 — Bot Zalo nội bộ: tra phí nhanh TNDS + hỏi đáp nghiệp vụ
   ===========================================================================
   Hàm NỀN (tên kết thúc bằng -background): Netlify trả 202 ngay cho
   zalo-webhook.js rồi chạy tiếp tối đa 15 phút — đủ thời gian gọi AI.
   Chỉ nhận lời gọi từ zalo-webhook.js (header x-noi-bo = ZALO_WEBHOOK_SECRET).

   Nguồn trả lời:
   - Phí TNDS: lib/bieu-phi-tnds.js (đọc thẳng từ công cụ cấp đơn trên web,
     đã tính sẵn VAT) → con số luôn khớp với giá khách thấy trên web.
   - Nghiệp vụ: kho chung kb-data.js (như chatbot web) + KHO NỘI BỘ Academy
     (lib/kho-noi-bo.js, Netlify Blobs — chatbot web không đọc được).
   - 22/12/2026: chế độ ĐÀO TẠO (câu "giải thích, đào tạo, tổng quan…" → lấy nhiều
     tư liệu, trả lời dài theo mục) + nhớ 6 lượt gần nhất của từng người trong 30 phút.
   Dùng chung GEMINI_API_KEY với chatbot web.
*/

'use strict';

const { guiDen } = require('./lib/zalo');
const { bangPhiTnds } = require('./lib/bieu-phi-tnds');
const { hoiGemini, KB } = require('./chat.js')._noiBo;
const { timNoiBo, docNho, ghiNho } = require('./lib/kho-noi-bo');
const { boDau } = require('./lib/kien-thuc');
const QUY_TAC_PHI = require('./lib/quy-tac-phi');
const DAY = require('./lib/day-bot');  // dùng chung với chatbot web → cùng con số
// Bot chạy nền, chờ được → tra giá xe qua Google ngay nếu chưa có (chatbot web thì nhờ hàm nền)
require('./lib/tinh-phi').datCheDoTraGia('ngay');

/* Câu hỏi học/đào tạo → lấy nhiều tư liệu, trả lời dài theo mục */
const DAO_TAO = /\b(dao tao|day (toi|em|minh)|hoc ve|giai thich|trinh bay|tong quan|tom tat|chi tiet|huong dan|so sanh|liet ke|gioi thieu|nhung gi can biet|nam vung)\b/g;

function khoiTuLieu(doan) {
  if (!doan.length) return '(Không có tư liệu nào khớp rõ với câu hỏi này.)';
  return doan.map((d) => '### ' + d.title + (d.h ? ' — ' + d.h : '') +
    (d.u.startsWith('/') ? ' (https://dbv247.com.vn' + d.u + ')' : '') + '\n' + d.x).join('\n\n');
}

function promptNoiBo(bangPhi, doan, daoTao) {
  const detail = khoiTuLieu(doan);

  return [
    'Bạn là trợ lý nội bộ của nhóm vận hành DBV247 (Tập đoàn Bảo hiểm DBV — Chi nhánh Thành Đô), trả lời trong nhóm Zalo.',
    'Người hỏi là nhân viên/tư vấn viên, KHÔNG phải khách hàng. Xưng "em", gọi "anh/chị". Trả lời thẳng vào việc.',
    '',
    '== QUY TẮC BẮT BUỘC ==',
    '1. Hỏi phí TNDS bắt buộc: CHỈ lấy số từ BIỂU PHÍ TNDS bên dưới, chép đúng con số, không tự nhân chia. Luôn ghi: phí chưa VAT, VAT, tổng/năm. Hỏi nhiều năm thì nhân tổng/năm với số năm và ghi rõ phép nhân.',
    '2. Thiếu thông tin để chọn đúng dòng (không rõ kinh doanh hay không, bao nhiêu chỗ, bao nhiêu tấn) thì liệt kê ngắn các khả năng và hỏi lại — không đoán.',
    '3. Sản phẩm khác (vật chất xe, cháy nổ, hàng hóa...) và mọi câu hỏi về PHÍ: tuân theo QUY TẮC BÁO PHÍ bên dưới. Kiến thức (quyền lợi, thủ tục) chỉ dùng TƯ LIỆU.',
    '4. Không có trong tư liệu thì nói "chưa có thông tin trong dữ liệu của bot" — TUYỆT ĐỐI không bịa con số, điều khoản, quy định.',
    '5. Không dùng từ ngữ so sánh vượt trội ("số 1", "tốt nhất", "rẻ nhất").',
    '6. Tư liệu "Kho nội bộ ACADEMY" là tài liệu NỘI BỘ cho nhân viên. Được giải thích đầy đủ cho nhân viên, nhưng ý nào có phạm vi "Chỉ nội bộ" thì nhắc thêm: không nói nguyên văn với khách.',
    '7. Ý lấy từ tư liệu ghi CHƯA XÁC THỰC hoặc GIẢ ĐỊNH thì ghi rõ "(chưa xác thực)" ngay sau ý đó. Hai tư liệu nói khác nhau thì nêu cả hai và nói nên hỏi lại cán bộ nghiệp vụ.',
    '8. Câu hỏi nối tiếp (vd "thế còn loại trừ?") hiểu theo sản phẩm đang nói trong các lượt trước.',
    '',
    '== QUY TẮC BÁO PHÍ (giống chatbot web) ==',
    QUY_TAC_PHI,
    '',
    '== ĐỊNH DẠNG (Zalo không hiển thị markdown) ==',
    '- Chữ thường, KHÔNG dùng **, #, bảng. Gạch đầu dòng bằng "- ".',
    daoTao
      ? '- Đây là câu hỏi HỌC/ĐÀO TẠO: trình bày đầy đủ theo mục (vd: sản phẩm là gì · đối tượng · quyền lợi chính · loại trừ quan trọng · phí và cách tính · hồ sơ/bồi thường · lưu ý khi tư vấn), mỗi mục vài gạch đầu dòng, tối đa khoảng 40 dòng. Cuối bài ghi 1 dòng "nguồn: …" nêu tên tài liệu đã dùng. Viết trọn câu cuối.'
      : '- Câu tra cứu: ngắn gọn, tối đa khoảng 12 dòng. Viết trọn câu cuối.',
    '- Có trang web liên quan thì kèm 1 đường link đầy đủ https://dbv247.com.vn/... ở cuối.',
    '',
    '== BIỂU PHÍ TNDS ==',
    bangPhi || '(Tạm thời không tải được biểu phí — nếu được hỏi phí TNDS, báo nhân viên xem công cụ cấp đơn trên web.)',
    '',
    '== TƯ LIỆU: THÔNG TIN DOANH NGHIỆP ==',
    KB.company,
    '',
    '== TƯ LIỆU LIÊN QUAN CÂU HỎI ==',
    detail,
  ].join('\n');
}

exports.handler = async function (event) {
  const secret = process.env.ZALO_WEBHOOK_SECRET;
  const h = event.headers || {};
  if (!secret || h['x-noi-bo'] !== secret) {
    console.error('zalo-hoidap: lời gọi không hợp lệ');
    return { statusCode: 403 };
  }

  let d = {};
  try { d = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400 }; }
  const chatId = d.chatId;
  const cau = String(d.cau || '').slice(0, 600);
  if (!chatId || !cau) return { statusCode: 400 };

  if (!process.env.GEMINI_API_KEY) {
    await guiDen(chatId, 'Bot chưa được cấu hình AI (thiếu GEMINI_API_KEY trên Netlify).');
    return { statusCode: 200 };
  }

  try {
    const nho = await docNho(chatId, d.idNguoi);
    const kd = boDau(cau);
    const daoTao = kd.search(DAO_TAO) >= 0;
    // bỏ chữ chỉ ý định ("đào tạo", "giải thích"...) khỏi câu tìm, kẻo kéo về tài liệu "quy trình đào tạo"
    const cauTim = daoTao ? kd.replace(DAO_TAO, ' ') : cau;
    // câu hỏi nối tiếp ngắn: tìm kèm 2 câu hỏi trước để biết đang nói sản phẩm nào
    const gan = nho.filter((m) => m.role !== 'bot').slice(-2).map((m) => m.text).join(' ');
    const [bangPhi, tim] = await Promise.all([bangPhiTnds(),
      timNoiBo(cauTim + ' ' + cauTim + ' ' + gan, daoTao ? { k: 14, gioiHan: 24000, nguong: 0.12, moiNguon: 8, uuTien: /Fact Sheet|FS-/i } : { k: 8, gioiHan: 10000 })]);
    // Bật công cụ tính phí (như chatbot web) để phí vật chất, cháy nổ, hàng hóa... khớp với web
    const daDay = DAY.khoiPrompt(await DAY.timDaDay('nghiep-vu', cau, 8));   // điều quản trị đã dạy
    let traLoi;
    try {
      traLoi = (await hoiGemini(promptNoiBo(bangPhi, tim.doan, daoTao) + daDay, nho, cau,
        { congCu: true, maxOut: daoTao ? 8000 : 3000 })).text;
    } catch (e1) {
      // lần 1 hỏng → thử lại gọn như chatbot web: 6 đoạn, không trí nhớ
      console.error('zalo-hoidap lan 1:', e1.message);
      traLoi = (await hoiGemini(promptNoiBo(bangPhi, tim.doan.slice(0, 6), false) + daDay, [], cau,
        { congCu: true, maxOut: 2400 })).text;
    }
    console.log('zalo-hoidap:', daoTao ? 'dao-tao' : 'tra-cuu', '| kho noi bo', tim.soDoan, 'doan (' + (tim.built || 'chua co') + ') | dung',
      tim.doan.filter((x) => x.nb).length + '/' + tim.doan.length, 'doan noi bo');
    const dau = d.nguoi ? d.nguoi + ' ơi, ' : '';
    await guiDen(chatId, dau + traLoi);
    await ghiNho(chatId, d.idNguoi, nho.concat({ role: 'user', text: cau }, { role: 'bot', text: traLoi.slice(0, 1500) }));
  } catch (e) {
    console.error('zalo-hoidap:', e.message);
    // bot nội bộ: kèm mã lỗi ngắn (không chứa khoá) để quản trị biết nguyên nhân — Netlify không giữ log hàm nền
    const ma = String(e.message || '').replace(/key=\S+|AIza[\w-]+/g, '').slice(0, 120);
    await guiDen(chatId, 'Bot chưa trả lời được câu này (lỗi AI). Anh/chị thử lại sau ít phút hoặc tra trực tiếp trên dbv247.com.vn nhé.\n(mã lỗi: ' + ma + ')');
  }
  return { statusCode: 200 };
};
