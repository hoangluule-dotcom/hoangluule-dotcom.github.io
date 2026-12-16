/* DBV247 – Nhận số điện thoại khách để lại trong khung chat.
   ---------------------------------------------------------------------------
   Đẩy thẳng vào Netlify Forms dưới tên form "chatbot-lead", nên lead từ chatbot
   chạy chung một đường ống với các form khác và hiện luôn trong dashboard CRM
   mà không phải sửa gì bên đó.

   Netlify chỉ nhận form nào nó "nhìn thấy" trong HTML lúc build — vì vậy trong
   index.html có một form ẩn tên "chatbot-lead" để đăng ký. Xoá form ẩn đó đi là
   lead chatbot mất đường vào.
*/

const SITE_URL = process.env.URL || "https://dbv247.com.vn";
const K = require("./lib/kho-lead");

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(payload),
  };
}

/* Số Việt Nam: 10 số bắt đầu bằng 0, hoặc dạng +84/84. */
function normPhone(raw) {
  let s = String(raw || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+84")) s = "0" + s.slice(3);
  else if (s.startsWith("84") && s.length === 11) s = "0" + s.slice(2);
  return /^0\d{9}$/.test(s) ? s : null;
}

async function goiPhieu(duLieu) {
  const khoa = process.env.PHIEU_SECRET || process.env.ZALO_WEBHOOK_SECRET || process.env.DASHBOARD_KEY;
  if (!khoa) return false;
  const ctrl = new AbortController();
  const hen = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(SITE_URL.replace(/\/$/, "") + "/.netlify/functions/phieu-tu-van-background", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-noi-bo": khoa },
      body: JSON.stringify(duLieu),
      signal: ctrl.signal,
    });
    return r.status === 202 || r.status === 200;
  } catch (err) {
    console.error("chat-lead.js: không gọi được phiếu tư vấn:", err.message);
    return false;
  } finally {
    clearTimeout(hen);
  }
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return json(405, { error: "Chỉ nhận POST." });

  let p;
  try {
    p = JSON.parse(event.body || "{}");
  } catch (err) {
    return json(400, { error: "Body không phải JSON hợp lệ." });
  }

  const phone = normPhone(p.phone);
  if (!phone) {
    return json(400, { error: "Số điện thoại chưa đúng. Anh/chị nhập lại giúp (10 số, bắt đầu bằng 0)." });
  }

  /* Mỗi lượt là một phiếu AI (tốn tiền Gemini) + tin Zalo/Telegram + một bản
     ghi Forms. Chặn script spam: 5 lượt/giờ mỗi SĐT, 20 lượt/giờ mỗi IP. */
  const khoGh = K.moKho("dbv247-gioi-han");
  if (await K.vuotGioiHan(khoGh, "chat-sdt", phone, 5) ||
      await K.vuotGioiHan(khoGh, "chat-ip", K.ipCua(event), 20)) {
    return json(429, { error: "Anh/chị đã gửi số nhiều lần. Gọi giúp 0869 656 561 nhé." });
  }

  const name = String(p.name || "").trim().slice(0, 100);
  const need = String(p.need || "").trim().slice(0, 120);

  // Kèm lại vài lượt chat gần nhất để tư vấn viên biết khách đang quan tâm gì,
  // gọi lại không phải hỏi từ đầu.
  const history = Array.isArray(p.history) ? p.history.slice(-16) : [];
  const dongChat = history
    .map((m) => (m.role === "bot" ? "DBV247: " : "Khách: ") + String(m.text || "").slice(0, 500));
  // Bản đầy đủ cho AI soạn phiếu; bản lưu Forms giữ 3000 ký tự CUỐI (phần mới nhất)
  const transcriptDai = dongChat.join("\n").slice(-6000);
  const transcript = transcriptDai.slice(-3000);

  const form = new URLSearchParams();
  form.set("form-name", "chatbot-lead");
  form.set("name", name || "(khách chat, chưa cho tên)");
  form.set("phone", phone);
  form.set("need", need || "(chưa rõ)");
  form.set("page", String(p.page || "").slice(0, 200));
  form.set("transcript", transcript);

  /* Mã cộng tác viên giới thiệu, do khung chat đọc từ cookie dbv_ctv và gửi
     lên. Giai đoạn 1 chỉ trả hoa hồng cho TNDS — trường này ở lead chat là để
     đo, chưa sinh hoa hồng. Phải khai trong <form name="chatbot-lead"> ẩn ở
     index.html thì Netlify Forms mới lưu. */
  const maCtv = String(p.ctv || "").toUpperCase()
    .replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g, "").slice(0, 4);
  if (maCtv) {
    form.set("ma-ctv", maCtv);
    form.set("nguon-ghi-nhan", "cookie_link");
  }

  /* Phiếu gọi lại do AI soạn (phieu-tu-van-background.js). Gọi TRƯỚC khi lưu
     Forms để biết hàm nền đã nhận việc chưa: nhận rồi thì telegram-notify bỏ qua
     bản tin thô (tránh báo hai lần); chưa nhận thì bản tin thô vẫn đi như cũ. */
  // Ghi số vào cuộc chat cho tư vấn viên thấy và đánh dấu đã để số. quaChat: câu có số kèm câu hỏi
  // đang được chat.js ghi — ghi thêm ở đây là hai hàm giành nhau một bản ghi.
  if (p.quaChat !== true) {
    await require("./lib/nhat-ky.js").ghiLuot({
      sid: String(p.sid || ""), page: String(p.page || ""), nhom: "lead", lead: true,
      q: String(p.cau || "").trim().slice(0, 600) || "Số điện thoại: " + phone,
      a: "Em đã nhận số của anh/chị. Tư vấn viên sẽ gọi lại trong giờ làm việc — trong lúc chờ, anh/chị cứ hỏi tiếp em nhé.",   // như biến cam ở assets/dbv-chatbot.js
    });
  }

  const coPhieu = await goiPhieu({
    phone: phone, name: name, page: String(p.page || "").slice(0, 200),
    ctv: maCtv, transcript: transcriptDai,
  });
  form.set("phieu-ai", coPhieu ? "co" : "khong");

  try {
    const res = await fetch(SITE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!res.ok && res.status !== 200 && res.status !== 303) {
      return await duPhong(form, "HTTP " + res.status, coPhieu);
    }
    return json(200, { ok: true });
  } catch (err) {
    console.error("chat-lead.js:", err);
    return await duPhong(form, "loi-mang", coPhieu);
  }
};

/* Forms từ chối: lưu bản sao để CRM vẫn thấy lead (leads.js đọc du-phong/).
   Phiếu AI đã báo nhóm thì khách coi như đã được nhận; chưa báo thì gửi tin. */
async function duPhong(form, ketQua, coPhieu) {
  const data = Object.fromEntries(form);
  delete data["form-name"];
  try {
    await K.luuDuPhong(K.moKho("dbv247-leads"), "chatbot-lead", data, ketQua);
    if (!coPhieu) {
      const { soanTin, guiTin } = require("./lib/bao-lead");
      await guiTin(soanTin("chatbot-lead", data, "⚠️ *DBV247 — Lead chat qua đường DỰ PHÒNG* (Netlify Forms: " + ketQua + ")"));
    }
    return json(200, { ok: true });
  } catch (err) {
    console.error("chat-lead.js: dự phòng cũng lỗi", err);
    return json(502, { error: "Chưa gửi được thông tin. Anh/chị gọi giúp 0869 656 561 nhé." });
  }
}
