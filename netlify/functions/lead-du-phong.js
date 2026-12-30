/* DBV247 – Lưới an toàn cho lead website (02/12/2026).
   ---------------------------------------------------------------------------
   assets/dbv-tracking.js gửi bản sao của MỌI lead (cùng nội dung gửi Netlify
   Forms) tới đây, kèm "ket-qua-forms" = ok | HTTP <mã> | loi-mang.
   - Luôn lưu bản sao vào Blobs → CRM (leads.js) thấy lead kể cả khi Forms
     lặng lẽ bỏ (vượt hạn mức) hoặc lọc nhầm Spam.
   - Chỉ khi Forms báo lỗi mới bắn tin Zalo/Telegram — Forms nhận rồi thì
     telegram-notify đã báo, gửi nữa là báo hai lần.
   - Giới hạn: 5 lượt/giờ mỗi SĐT, 30 lượt/giờ mỗi IP — chặn script spam
     làm ngập nhóm vận hành. */

const K = require("./lib/kho-lead");
const { soanTin, guiTin } = require("./lib/bao-lead");

const TOI_DA_SDT = 5;
const TOI_DA_SDT_DON = 15;   // đơn TNDS gửi tới 3 lượt mỗi xe; bằng trần của gas-don.js
const TOI_DA_IP = 30;
const HOTLINE = "0869 656 561";

function json(statusCode, payload) {
  return { statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(payload) };
}

function docDuLieu(event) {
  const kieu = String((event.headers || {})["content-type"] || "");
  const tho = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
  if (kieu.includes("application/json")) {
    try { return JSON.parse(tho) || {}; } catch (e) { return null; }
  }
  return Object.fromEntries(new URLSearchParams(tho));
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return json(405, { error: "Chỉ nhận POST." });
  const tho = docDuLieu(event);
  if (!tho || typeof tho !== "object") return json(400, { error: "Nội dung không đọc được." });

  // Bẫy bot của các form (netlify-honeypot). Trả ok để bot không dò ra.
  if (String(tho["bot-field"] || tho["hf-bot"] || "").trim()) return json(200, { ok: true });

  const ketQuaForms = String(tho["ket-qua-forms"] || "khong-ro");
  const formName = String(tho["form-name"] || "khong-ro").slice(0, 60);
  const data = {};
  Object.keys(tho).slice(0, 80).forEach((k) => {
    if (k === "ket-qua-forms" || k === "form-name" || k === "bot-field" || k === "hf-bot") return;
    data[String(k).slice(0, 60)] = String(tho[k] == null ? "" : tho[k]).slice(0, 3000);
  });

  const sdt = K.sdtCuaLead(data);
  if (!sdt) return json(400, { error: "Số điện thoại chưa đúng." });

  const khoGh = K.moKho("dbv247-gioi-han");
  if (await K.vuotGioiHan(khoGh, data["ma-don"] ? "don-tnds-sdt" : "lead-sdt", sdt, data["ma-don"] ? TOI_DA_SDT_DON : TOI_DA_SDT) ||
      await K.vuotGioiHan(khoGh, "lead-ip", K.ipCua(event), TOI_DA_IP)) {
    return json(429, { error: "Anh/chị gửi nhiều lần quá. Gọi giúp " + HOTLINE + " nhé." });
  }

  try {
    await K.luuDuPhong(K.moKho("dbv247-leads"), formName, data, ketQuaForms);
  } catch (err) {
    console.error("lead-du-phong: không lưu được", err);
    return json(500, { error: "Chưa lưu được. Gọi giúp " + HOTLINE + " nhé." });
  }

  if (ketQuaForms !== "ok") {
    const tieuDe = "⚠️ *DBV247 — Lead qua đường DỰ PHÒNG* (Netlify Forms: " + ketQuaForms.replace(/[*_`\[\]]/g, "") + ")";
    /* Cửa này công khai: không để kẻ xấu mượn nó chèn link lừa đảo vào nhóm.
       Bản tin chỉ giữ link của chính dbv247.com.vn; bản lưu CRM vẫn đủ. */
    const sach = {};
    Object.keys(data).forEach((k) => {
      const v = data[k];
      sach[k] = /https?:\/\/|www\.|\.[a-z]{2,}\//i.test(v) && !/^https:\/\/(www\.)?dbv247\.com\.vn(\/|$)/.test(v) ? "[đã ẩn đường link]" : v;
    });
    const kq = await guiTin(soanTin(formName, sach, tieuDe)).catch((e) => ({ statusCode: 500, body: String(e) }));
    if (kq.statusCode !== 200) console.error("lead-du-phong: báo nhóm lỗi", kq.body);
  }
  return json(200, { ok: true });
};
