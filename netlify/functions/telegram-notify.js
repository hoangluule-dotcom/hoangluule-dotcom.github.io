/* DBV247 – Gửi thông báo Telegram mỗi khi có khách hàng gửi form.

   CÁCH NETLIFY GỌI HÀM NÀY — có đúng hai cách, phải chọn một:
   (a) Đổi tên tệp thành `submission-created.js` → Netlify tự gọi, không cần cấu hình.
   (b) Giữ tên này và vào Netlify → Forms → Form notifications → Add notification
       → Outgoing webhook, URL: https://dbv247.com.vn/.netlify/functions/telegram-notify
   Nếu chưa làm (a) hoặc (b) thì hàm này không bao giờ chạy.

   Cần 2 biến môi trường: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
*/

const { soanTin, guiTin } = require('./lib/bao-lead');  // mẫu tin + gửi Zalo/Telegram dùng chung

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method not allowed" };

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const coZalo = !!(process.env.ZALO_BOT_TOKEN && process.env.ZALO_CHAT_ID);
  if ((!token || !chatId) && !coZalo) {
    return { statusCode: 500, body: "Thiếu TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID và ZALO_BOT_TOKEN/ZALO_CHAT_ID." };
  }

  let sub;
  try { sub = JSON.parse(event.body); }
  catch (err) { return { statusCode: 400, body: "Payload không hợp lệ." }; }

  const data = sub.data || {};
  const formName = sub.form_name || "";

  /* Đơn cấp TNDS đã có submission-created.js lo (tự chạy, không cần cấu hình,
     và in ra bản tin riêng đầy đủ số khung/số máy/nội dung đối soát).
     Nếu hàm này gửi thêm thì mỗi đơn bị báo hai lần trên Telegram. */
  if (formName === "dbv-capdon-tnds") {
    return { statusCode: 200, body: "skipped: submission-created.js đã xử lý" };
  }
  /* Lead chatbot đã có phiếu gọi lại do AI soạn (phieu-tu-van-background.js
     gửi Zalo + Telegram, kèm SĐT). Gửi thêm bản thô ở đây là báo hai lần.
     Chỉ bỏ qua khi chat-lead.js xác nhận hàm phiếu đã nhận việc. */
  if (formName === "chatbot-lead" && data["phieu-ai"] === "co") {
    return { statusCode: 200, body: "skipped: phieu-tu-van-background.js đã xử lý" };
  }
  return guiTin(soanTin(formName, data));
};
