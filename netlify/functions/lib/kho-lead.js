/* DBV247 – Kho lead dự phòng + giới hạn số lần gửi (02/12/2026).
   ---------------------------------------------------------------------------
   Vì sao có file này: lead website đi thẳng vào Netlify Forms. Khi Forms từ
   chối (vượt hạn mức gói Free, lỗi mạng, Netlify sự cố) hoặc lọc nhầm vào Spam,
   lead mất mà không ai biết. Mỗi lead nay được lưu thêm một bản ở Netlify
   Blobs (kho "dbv247-leads", khoá du-phong/<id>) — leads.js gộp vào CRM.

   Giới hạn: đếm theo giờ ở kho "dbv247-gioi-han", khoá <loai>/<id>/<giờ>.
   shortcut: Blobs không có phép cộng nguyên tử nên hai lượt cùng mili-giây có
   thể đếm thiếu 1 — chấp nhận được với mục đích chặn spam hàng loạt.
   shortcut: khoá đếm không tự xoá; mỗi giờ một khoá nhỏ / SĐT — dọn khi kho lớn. */

const crypto = require("node:crypto");
const SITE_ID = "df7ffacd-8e52-4769-b95b-23c978b36e29";

function moKho(ten) {
  const { getStore } = require("@netlify/blobs");
  try {
    return getStore({ name: ten, consistency: "strong" });
  } catch (err) {
    const token = process.env.NETLIFY_ACCESS_TOKEN;
    if (!token) throw err;
    return getStore({ name: ten, siteID: process.env.SITE_ID || SITE_ID, token, consistency: "strong" });
  }
}

/* SĐT Việt Nam về dạng 0xxxxxxxxx; sai thì trả null. */
function chuanSdt(raw) {
  let s = String(raw || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+84")) s = "0" + s.slice(3);
  else if (/^84\d{9}$/.test(s)) s = "0" + s.slice(2);
  return /^0\d{9,10}$/.test(s) ? s : null;
}

function sdtCuaLead(data) {
  return chuanSdt(data["dien-thoai"] || data.phone || data.sdt);
}

/* true = đã vượt (lượt này phải bị từ chối). Lỗi kho thì cho qua — thà
   nhận thêm spam còn hơn chặn nhầm khách thật vì Blobs trục trặc. */
async function vuotGioiHan(kho, loai, id, toiDa, bayGio) {
  if (!id) return false;
  const gio = new Date(bayGio || Date.now()).toISOString().slice(0, 13);
  const khoa = loai + "/" + String(id).replace(/[^\w.:-]/g, "_") + "/" + gio;
  try {
    const n = Number(await kho.get(khoa)) || 0;
    if (n >= toiDa) return true;
    await kho.set(khoa, String(n + 1));
  } catch (err) {
    console.error("kho-lead: không đếm được giới hạn", err.message);
  }
  return false;
}

function ipCua(event) {
  const h = event.headers || {};
  return h["x-nf-client-connection-ip"] || String(h["x-forwarded-for"] || "").split(",")[0].trim() || "";
}

async function luuDuPhong(kho, formName, data, ketQuaForms) {
  /* Đơn TNDS gửi 2–3 lượt cùng một mã đơn (xem lại → gửi đăng ký → nhận bản
     giấy). Khoá theo mã đơn để CRM chỉ có MỘT dòng, lượt sau bù vào lượt trước.
     shortcut: hai lượt ghi đúng cùng lúc thì lượt sau thắng — mỗi lượt đều chứa
     đủ thông tin khách nên không mất lead. */
  const maDon = /^TNDS[A-Z0-9]{6,20}$/.test(data["ma-don"] || "") ? data["ma-don"] : "";
  const id = "dp-" + (maDon || Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex"));
  const cu = maDon ? await kho.get("du-phong/" + id, { type: "json" }) : null;
  if (cu) {
    const moi = Object.assign({}, data);
    if (moi["trang-thai"] === "Chờ xác nhận") delete moi["trang-thai"];   // lượt đầu tới muộn không kéo lùi trạng thái
    Object.keys(moi).forEach((k) => { if (String(moi[k]).trim() !== "") cu.data[k] = moi[k]; });
    await kho.setJSON("du-phong/" + id, cu);
    return cu;
  }
  const lead = {
    id, form_name: formName || "khong-ro", created_at: new Date().toISOString(),
    du_phong: true, ket_qua_forms: String(ketQuaForms || "").slice(0, 80), data,
  };
  await kho.setJSON("du-phong/" + id, lead);
  return lead;
}

module.exports = { moKho, chuanSdt, sdtCuaLead, vuotGioiHan, ipCua, luuDuPhong };
