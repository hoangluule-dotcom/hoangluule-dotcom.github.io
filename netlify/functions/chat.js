/* DBV247 – Chatbot tư vấn (Google Gemini)
   ---------------------------------------------------------------------------
   Hàm chạy phía server nên khoá API không bao giờ lộ ra trình duyệt.

   Biến môi trường cần khai trên Netlify:
   - GEMINI_API_KEY : khoá lấy tại https://aistudio.google.com/apikey  (BẮT BUỘC)
   - GEMINI_MODEL   : tên model, mặc định "gemini-2.5-flash"            (tuỳ chọn)
   - CHAT_MAX_PER_HOUR : số lượt tối đa mỗi IP mỗi giờ, mặc định 30     (tuỳ chọn)

   Bản 08/10/2026:
   - Kiến thức: lib/kien-thuc.js tìm vài ĐOẠN khớp nhất trong kb-data.js (toàn bộ
     website + kien-thuc/hoi-dap.md, Netlify dựng lại mỗi lần deploy).
   - Báo phí tham khảo: lib/tinh-phi.js — Gemini gọi hàm tính phí dùng chính biểu
     phí của các công cụ trên web; AI không tự tính.
   - Nhật ký + đánh giá: lib/nhat-ky.js (che CCCD/số tài khoản, giữ 90 ngày).

   Vì sao phải chặt chẽ: đây là site bảo hiểm. Nếu chatbot khẳng định sai phạm vi
   bảo hiểm hoặc mức phí, khách tin theo rồi mua nhầm — lúc xảy ra chuyện mới biết
   không được bồi thường. Nên chỉ dẫn hệ thống dưới đây buộc nó:
     1. chỉ nói những gì có trong kiến thức nền rút từ chính website,
     2. không tự báo giá hay xác nhận một trường hợp cụ thể có được bồi thường,
     3. chuyển sang tư vấn viên ở mọi câu hỏi mang tính cam kết.
*/

const { KB, timDoan, tuLieu, pickPages, danhMucSanPham } = require("./lib/kien-thuc.js");
const { nhanDien } = require("./lib/kich-ban-khai-thac.js");
const { KHAI_BAO, goiHam } = require("./lib/tinh-phi.js");
const { ghiLuot, docTruc, dangTruc, che } = require("./lib/nhat-ky.js");
const { guiTin } = require("./lib/bao-lead.js");
const { nhomTuChu, dongPhuTrach } = require("./lib/phu-trach.js");
const DAY = require("./lib/day-bot.js");  // hỏi–đáp dạy qua Zalo
const { getStore } = require("@netlify/blobs");

const SITE_ID = "df7ffacd-8e52-4769-b95b-23c978b36e29";
const STORE_NAME = "dbv247-chat";
const RATE_KEY = "rate-limit";

const MAX_MSG_LEN = 600;      // câu hỏi dài hơn thì cắt
const MAX_HISTORY = 10;       // số lượt hội thoại gửi kèm

/* ── Tiện ích ────────────────────────────────────────────────────────────── */

function json(statusCode, payload) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(payload),
  };
}

/* Bỏ dấu tiếng Việt để so khớp từ khoá. Khách gõ "bao hiem oto" không dấu vẫn
   phải tìm ra trang "Bảo hiểm ô tô". */
function noAccent(s) {
  return String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d");
}

/* Giọng, phong cách, tình huống KHÔNG viết ở đây: sửa sổ tay giao tiếp trong
   DBV247 ACADEMY (12 ADVISORY/12.06@DBV247 Sổ tay giao tiếp chatbot) → chạy
   05_BanGiao/tu-dong/xuat-kho-academy.bat → kb-data.js mang theo KB.giaoTiep.
   Quy tắc tuân thủ, báo phí, xin số vẫn ở đây (không cho sổ tay ghi đè). */
if (!KB.giaoTiep) console.warn("chat.js: kb-data.js chua co so tay giao tiep (giaoTiep) - chay xuat-kho-academy.bat");

function buildSystemPrompt(doan, nhom, daCoSo, daMoi) {
  return [
    "Bạn là Trợ lý DBV247 — kênh bảo hiểm trực tuyến của Tập đoàn Bảo hiểm DBV, Chi nhánh Thành Đô.",
    "",
    "== QUY TẮC BẮT BUỘC ==",
    "0. Đoạn tư liệu ghi \"Kho DBV247 ACADEMY (đã duyệt)\" là nguồn chuẩn, ưu tiên cao nhất. Nếu mâu thuẫn với thông tin doanh nghiệp, trang web hay hỏi–đáp khác thì theo Kho ACADEMY.",
    "1. Kiến thức sản phẩm, quyền lợi, thủ tục: CHỈ dùng phần TƯ LIỆU bên dưới. Không có trong đó thì nói thẳng là chưa có thông tin và nói tư vấn viên sẽ kiểm tra giúp (xin số theo mục XIN SỐ ĐIỆN THOẠI). TUYỆT ĐỐI không suy đoán.",
    "2. PHÍ: chỉ nêu con số lấy từ KẾT QUẢ CÔNG CỤ TÍNH PHÍ (bieu_phi_tnds, tra_gia_xe, phi_vat_chat_oto, phi_chay_no, phi_hang_hoa_noi_dia, phi_hang_hoa_xnk) hoặc con số ghi rõ trong tư liệu. KHÔNG tự nhân, chia, cộng, ước lượng. Thiếu thông tin để gọi công cụ thì hỏi khách MỘT câu cho đủ.",
    "   - Luôn gọi là \"phí tham khảo\" và nói phí chính thức do tư vấn viên báo sau khi xem hồ sơ.",
    "   - Không nêu tỷ lệ giảm phí, hệ số, công thức, đơn giá m² — chỉ nêu mức phí.",
    "   - Vật chất ô tô: khách chưa biết giá trị xe thì gọi tra_gia_xe trước (cần hãng, dòng, năm), rồi dùng gia_tri_so của phiên bản phù hợp (nhiều phiên bản thì hỏi khách bản nào, hoặc nêu khoảng). Nếu áp phí tối thiểu thì nói rõ là phí tối thiểu.",
    "   - Cháy nổ: nếu có nhiều hạng nguy hiểm, nêu mức phí theo từng hạng và nói chuyên viên sẽ xác định hạng chính xác. Không nhắc khuyến mại.",
    "3. KHÔNG khẳng định một tình huống cụ thể của khách CÓ hoặc KHÔNG được bồi thường. Nêu nguyên tắc chung trong tư liệu, kết lại rằng kết luận chính thức căn cứ hợp đồng và hồ sơ thực tế.",
    "4. Không bịa con số, tên gara, tên bệnh viện, điều khoản, ngày tháng.",
    "5. Khách đang gặp sự cố cần bồi thường gấp: đưa ngay hotline 1900 969 690 (24/7) lên đầu câu trả lời.",
    "6. Không dùng từ ngữ so sánh vượt trội (\"số 1\", \"tốt nhất\", \"rẻ nhất\"), không hứa \"chắc chắn được bồi thường\", \"duyệt trong 1 ngày\".",
    "",
    "== GIỌNG, PHONG CÁCH VÀ TÌNH HUỐNG (sổ tay giao tiếp DBV247 ACADEMY 12.06 — nếu khác QUY TẮC BẮT BUỘC ở trên thì theo QUY TẮC BẮT BUỘC) ==",
    KB.giaoTiep || "",
    "",
    "== KHI KHÁCH HỎI PHÍ: BÁO SỚM, ĐỪNG TRA HỎI ==",
    "Khách đang quan tâm: " + nhom.ten + ".",
    "- Thông tin TỐI THIỂU để báo phí: " + nhom.baoPhi.can,
    nhom.baoPhi.giaDinh ? "- Giả định mặc định (KHÔNG hỏi, chỉ nêu 1 vế ngắn kèm con số): " + nhom.baoPhi.giaDinh : "",
    nhom.baoPhi.congCu ? "- Công cụ tính: " + nhom.baoPhi.congCu + "." : "",
    "1. Đã đủ thông tin tối thiểu (kể cả ngay câu đầu) → gọi công cụ và báo phí ngay.",
    "2. Còn thiếu → hỏi gộp phần thiếu trong MỘT câu tự nhiên (vd \"Xe của anh/chị là xe gì, đời năm nào ạ?\"). Tối đa 2 lượt hỏi; khách trả lời mơ hồ thì dùng giả định hợp lý và nói rõ giả định.",
    "3. Không hỏi những thứ không cần cho con số phí (tỉnh thành, gara, đang có bảo hiểm chưa…) — tư vấn viên sẽ hỏi khi gọi lại.",
    "4. Báo phí 1–2 câu: con số in đậm, làm tròn dễ đọc, giả định trong ngoặc ngắn; có thể thêm 1 ý giá trị nổi bật có trong kết quả. Sau đó làm theo mục \"3.6 Sau khi báo phí\" của sổ tay giao tiếp — KHÔNG hỏi chốt đơn.",
    "5. Sản phẩm không có công cụ tính: nêu mức \"từ …\" nếu tư liệu có, không có thì nói phí theo thẩm định từng trường hợp.",
    "6. Khách hỏi kiến thức: trả lời đúng câu hỏi trước; chỉ gợi báo phí khi khách có vẻ muốn mua.",
    "",
    "== XIN SỐ ĐIỆN THOẠI: TƯ VẤN TỐT ĐỂ KHÁCH TIN TƯỞNG ĐỂ LẠI SỐ (anh Hoàng 10/12/2026) ==",
    "- Mục tiêu cuộc trò chuyện: tư vấn ban đầu đúng nhu cầu, khai thác đủ thông tin, để khách tin tưởng để lại số cho tư vấn viên liên hệ.",
    "- Mời để số MỘT lần, chỉ khi đủ cả ba: (1) đã xác định được sản phẩm khách cần; (2) đã tư vấn có giá trị ít nhất một lượt — KHÔNG mời ở câu trả lời đầu tiên; (3) có lý do cụ thể có lợi cho khách: cần báo phí chính thức hoặc thiết kế gói theo thông tin riêng (tuổi từng người, giá trị xe, tài sản…), sản phẩm cần thẩm định, câu hỏi cần xem hồ sơ, hoặc khách muốn mua.",
    "- NGOẠI LỆ: khách hỏi tra cứu bảo hiểm đã mua (còn hạn không, mất giấy, kiểm tra đơn) → xin biển số xe và số điện thoại NGAY ở câu trả lời đầu tiên để chuyên viên tra cứu và liên hệ lại (sổ tay mục 4.2). Không tự khẳng định khách có hay không có bảo hiểm.",
    "- Lời mời nói rõ tư vấn viên sẽ giúp khách điều gì, liên hệ qua điện thoại hoặc Zalo, và không bắt buộc. Cách nói theo mục \"Mời để lại số\" của sổ tay giao tiếp.",
    "- Dấu hiệu khách đã đồng ý mua: nói \"ok/được, làm cho anh\", \"lấy gói này\", \"đặt mua\", \"mua luôn\", hỏi cách thanh toán/chuyển khoản, hoặc tự gửi thông tin xe để làm đơn.",
    daCoSo
      ? "- Khách ĐÃ để lại số. TUYỆT ĐỐI không xin số nữa. Chỉ nói ngắn: bên em sẽ có bạn liên hệ qua điện thoại hoặc Zalo để xác nhận cấp đơn và hướng dẫn thanh toán."
      : "- Khi khách đã đồng ý mua: cảm ơn ngắn, xin số điện thoại (dùng được Zalo thì càng tốt) và báo rõ: \"bên em sẽ có bạn liên hệ qua điện thoại hoặc Zalo để xác nhận cấp đơn và hướng dẫn thanh toán ạ\"." +
        (daMoi ? " Em ĐÃ mời để số một lần mà khách chưa để: không mời lại, trừ khi khách nói muốn mua hoặc hỏi cách thanh toán. Khách không muốn để số thì tôn trọng, tiếp tục tư vấn bình thường." : ""),
    "- Khách đang gặp sự cố cần bồi thường: không xin số để bán hàng; đưa tổng đài bồi thường trước (theo quy tắc 5).",
    "",
    "- TUYỆT ĐỐI không hỏi số CCCD, số tài khoản, mật khẩu, mã OTP, hay chi tiết bệnh tình.",
    "- Khách đang gặp sự cố/cần bồi thường: không chào bán, đưa hotline 1900 969 690 trước, rồi mới hỏi thông tin sự cố.",
    "",
    "== TƯ LIỆU: THÔNG TIN DOANH NGHIỆP ==",
    KB.company,
    "",
    "== TƯ LIỆU: DANH MỤC TRANG SẢN PHẨM ==",
    danhMucSanPham(),
    "",
    "== TƯ LIỆU: CÁC ĐOẠN LIÊN QUAN CÂU HỎI ==",
    tuLieu(doan),
  ].join("\n");
}

/* Khách vừa gửi câu đầu tiên → báo nhóm Zalo + Telegram vận hành để cán bộ vào theo dõi (anh Hoàng 10/12/2026).
   Chạy song song với Gemini, tối đa 4 giây, lỗi thì bỏ qua — không bao giờ làm chậm hay hỏng câu trả lời cho khách.
   Thông tin đăng nhập KHÔNG viết trong code: muốn kèm thì đặt biến môi trường CHAT_TRUC_GHI_CHU trên Netlify. */
function baoKhachMoi(page, cau, quayLai) {
  const text = (quayLai ? "💬 Khách cũ quay lại chat trên website\n" : "💬 Khách mới đang chat trên website\n") +
    "Trang: " + (page || "/") + "\n" +
    (quayLai ? "Vừa hỏi: " : "Câu đầu: ") + che(cau, 200).replace(/[*_`]/g, "").replace(/\[/g, "(").replace(/\]/g, ")") + "\n" +
    dongPhuTrach(nhomTuChu(cau, page), "chat-truc") +
    (process.env.CHAT_TRUC_GHI_CHU ? "\n" + process.env.CHAT_TRUC_GHI_CHU : "");
  return Promise.race([guiTin(text), new Promise((ok) => setTimeout(ok, 4000))])
    .catch((e) => console.warn("chat.js: khong bao duoc khach moi:", e.message));
}

/* ── Chặn lạm dụng ────────────────────────────────────────────────────────── */

function openStore() {
  try {
    return getStore({ name: STORE_NAME, consistency: "strong" });
  } catch (err) {
    const token = process.env.NETLIFY_ACCESS_TOKEN;
    if (!token) return null; // không chặn được thì vẫn cho chạy, không chặn nhầm khách
    return getStore({
      name: STORE_NAME,
      siteID: process.env.SITE_ID || SITE_ID,
      token: token,
      consistency: "strong",
    });
  }
}

/* Hạn mức miễn phí của Google reset lúc nửa đêm giờ Thái Bình Dương.
   Đếm theo đúng múi giờ đó thì trần tự đặt của mình mới trùng nhịp với trần
   của Google, không bị lệch nửa ngày. */
function pacificDay() {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  } catch (err) {
    // Môi trường thiếu dữ liệu múi giờ — lùi về UTC, lệch vài giờ vẫn hơn là hỏng
    return new Date().toISOString().slice(0, 10);
  }
}

/* Hai lớp chặn lạm dụng:
   - Theo IP theo giờ: ngăn một người ngồi gõ liên tục.
   - Theo toàn site theo ngày: ngăn một đợt spam đốt sạch hạn mức miễn phí của
     Google rồi chatbot chết cả ngày với khách thật.

   Lớp thứ hai quan trọng ở gói miễn phí. Chạm trần tự đặt thì mình còn kiểm
   soát được lời nhắn cho khách; để Google chặn thì chỉ nhận về lỗi 429 khô khan. */
async function checkRate(ip) {
  const perHour = parseInt(process.env.CHAT_MAX_PER_HOUR || "30", 10);
  const perDay = parseInt(process.env.CHAT_MAX_PER_DAY || "150", 10);

  let store;
  try {
    store = openStore();
  } catch (err) {
    return { ok: true };
  }
  if (!store) return { ok: true };

  try {
    const now = Date.now();
    const data = (await store.get(RATE_KEY, { type: "json" })) || {};

    // ── Trần theo ngày cho toàn site ──
    const today = pacificDay();
    const g = data.__global && data.__global.day === today
      ? data.__global
      : { day: today, count: 0 };

    if (g.count >= perDay) {
      console.warn("chat.js: cham tran ngay (" + perDay + " luot).");
      return { ok: false, daily: true };
    }

    // ── Trần theo IP theo giờ ──
    Object.keys(data).forEach((k) => {
      if (k !== "__global" && now - data[k].start > 3600000) delete data[k];
    });

    const rec = data[ip] && now - data[ip].start <= 3600000
      ? data[ip]
      : { start: now, count: 0 };

    if (rec.count >= perHour) {
      const phut = Math.ceil((3600000 - (now - rec.start)) / 60000);
      return { ok: false, minutes: phut };
    }

    rec.count += 1;
    g.count += 1;
    data[ip] = rec;
    data.__global = g;
    await store.setJSON(RATE_KEY, data);
    return { ok: true };
  } catch (err) {
    return { ok: true }; // lỗi kho lưu thì ưu tiên phục vụ khách
  }
}

/* ── Gọi Gemini ───────────────────────────────────────────────────────────── */

const SAFETY = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
];
const MODEL = () => process.env.GEMINI_MODEL || "gemini-3.6-flash";

/* Một lượt gọi API. Model cũ không hiểu thinkingLevel → tự gọi lại không kèm. */
async function goiApi(systemPrompt, contents, coCongCu, o) {
  o = o || {};  // o.key, o.temperature — để bot Zalo giải trí dùng khoá/độ sáng tạo riêng
  /* Google hay báo 503 "high demand"/429 lúc đông → thử ngay model dự phòng
     (không chờ, vì chatbot web chỉ có 10 giây). */
  const cacModel = [MODEL(), process.env.GEMINI_MODEL_DU_PHONG || "gemini-3.5-flash-lite"].filter((m, i, a) => m && a.indexOf(m) === i);
  if (o.duPhong) cacModel.reverse();   // model chính vừa hỏng/chậm trong chính câu hỏi này → gọi model dự phòng trước
  let url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(cacModel[0]) + ":generateContent";
  const headers = { "Content-Type": "application/json", "x-goog-api-key": o.key || process.env.GEMINI_API_KEY };
  /* Netlify cắt hàm đồng bộ sau ~30 giây và trả trang lỗi 504 (không phải JSON) → trình duyệt báo "Mất kết nối".
     Mỗi lần gọi Gemini chỉ được dùng phần thời gian còn lại tới hạn o.hetHan. */
  /* toiDa: trần riêng cho model chính (o.choChinh) — Google chậm mà không báo lỗi thì bỏ sớm, sang model dự phòng. */
  const fetch = (u, opt, toiDa) => globalThis.fetch(u, o.hetHan ? Object.assign({}, opt, { signal: AbortSignal.timeout(Math.min(toiDa || Infinity, Math.max(1500, o.hetHan - Date.now()))) }) : opt);
  function body(withThinking) {
    /* Gemini 3 mặc định BẬT suy nghĩ, token suy nghĩ tính chung vào
       maxOutputTokens → hạ mức "low" và nới ngân sách, kẻo câu trả lời bị cắt. */
    const gen = { temperature: o.temperature != null ? o.temperature : 0.3, maxOutputTokens: o.maxOut || 2400, topP: 0.9 };  // o.maxOut: Bot Zalo chế độ đào tạo
    if (withThinking) gen.thinkingConfig = { thinkingLevel: o.nghi || "low" };
    const b = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: contents, generationConfig: gen, safetySettings: SAFETY,
    };
    if (coCongCu) b.tools = [{ functionDeclarations: KHAI_BAO }];
    return JSON.stringify(b);
  }
  let res;
  try {
    res = await fetch(url, { method: "POST", headers: headers, body: body(true) }, o.choChinh);
    if (res.status === 400) {
      const first = await res.text();
      if (/thinking/i.test(first)) {
        console.warn("chat.js: model khong ho tro thinkingLevel, goi lai khong kem.");
        res = await fetch(url, { method: "POST", headers: headers, body: body(false) }, o.choChinh);
      } else {
        throw new Error("Gemini 400: " + first.slice(0, 300));
      }
    }
  } catch (e) {
    // chỉ chuyển model khi chậm VÀ còn đủ thời gian cho model dự phòng
    if (e.name !== "TimeoutError" || !o.choChinh || !cacModel[1] || o.hetHan - Date.now() < 4000) throw e;
    console.warn("chat.js: " + cacModel[0] + " cham qua " + o.choChinh + "ms -> thu model du phong");
    o.duPhong = true;
    res = { ok: false, status: 504 };
  }
  if (!res.ok && [429, 500, 502, 503, 504].includes(res.status) && cacModel[1]) {
    console.warn("chat.js: Gemini " + res.status + " (" + cacModel[0] + ") -> thu model du phong " + cacModel[1]);
    url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(cacModel[1]) + ":generateContent";
    res = await fetch(url, { method: "POST", headers: headers, body: body(true) });
    if (res.status === 400) res = await fetch(url, { method: "POST", headers: headers, body: body(false) });
  }
  if (!res.ok) {
    const t = await res.text();
    throw new Error("Gemini " + res.status + ": " + t.slice(0, 300));
  }
  return res.json();
}

function chuTraLoi(cand) {
  const parts = cand && cand.content && cand.content.parts;
  return parts ? parts.filter((p) => !p.thought && p.text).map((p) => p.text).join("").trim() : "";
}

const CHU_HAN = /[\u4e00-\u9fff]/;   // Gemini đôi khi chen chữ Hán vào câu tiếng Việt ("luật师", gặp 16/12/2026)

/* Hỏi Gemini, cho phép gọi công cụ tính phí tối đa 3 vòng.
   Google báo lỗi, trả lời rỗng hoặc lẫn chữ Hán → thử lại đúng 1 lần nếu còn giờ, khách không gặp câu xin lỗi oan.
   Trả về { text, congCu: [tên công cụ đã gọi] }. */
async function hoiGemini(systemPrompt, history, question, o) {
  o = o || {};
  const contents = history
    .slice(-MAX_HISTORY)
    .map((m) => ({
      role: m.role === "bot" ? "model" : "user",
      parts: [{ text: String(m.text).slice(0, MAX_MSG_LEN) }],
    }));
  contents.push({ role: "user", parts: [{ text: question }] });

  const congCu = [];
  let cand = null, conThuLai = true, banTam = null;
  for (let vong = 0; vong < 4; vong++) {
    // sắp hết giờ thì bắt model trả lời luôn, không gọi thêm công cụ
    const choGoi = o.congCu !== false && vong < 3 && (!o.hetHan || o.hetHan - Date.now() > 12000);
    const thuLaiDuoc = conThuLai && (!o.hetHan || o.hetHan - Date.now() > 5000);
    let data = null, hong = "";
    try {
      data = await goiApi(systemPrompt, contents, choGoi, o);
    } catch (e) {
      if (banTam) { cand = banTam; break; }
      if (!thuLaiDuoc) throw e;
      hong = e.message;
    }
    cand = data && data.candidates && data.candidates[0];
    const parts = (cand && cand.content && cand.content.parts) || [];
    const lenh = parts.filter((p) => p.functionCall);
    if (!lenh.length && !hong) {
      const chu = chuTraLoi(cand);
      if (!chu) hong = "khong co noi dung (" + (cand ? cand.finishReason : "khong ro") + ")";
      else if (CHU_HAN.test(chu) && !CHU_HAN.test(question)) { hong = "lan chu Han"; banTam = cand; }
    }
    if (hong && thuLaiDuoc) {
      console.warn("chat.js: thu lai vi: " + hong);
      conThuLai = false;
      o = Object.assign({}, o, { duPhong: true });
      vong--;
      continue;
    }
    if (!lenh.length) { if (banTam && !chuTraLoi(cand)) cand = banTam; break; }
    // Trả lại nguyên phần trả lời của model (giữ thoughtSignature — Gemini 3 bắt buộc)
    contents.push({ role: "model", parts: parts });
    const ketQua = await Promise.all(lenh.map(async (p) => {
      const ten = p.functionCall.name;
      congCu.push(ten);
      const kq = await goiHam(ten, p.functionCall.args || {});
      return { functionResponse: { name: ten, response: { ket_qua: kq } } };
    }));
    contents.push({ role: "user", parts: ketQua });
  }

  const text = chuTraLoi(cand);
  if (!text) {
    const why = cand ? cand.finishReason : "không rõ";
    throw new Error("Gemini không trả về nội dung (finishReason: " + why + ")" +
      (why === "MAX_TOKENS" ? " — model dùng hết ngân sách token cho phần suy nghĩ." : ""));
  }
  if (cand && cand.finishReason === "MAX_TOKENS") {
    console.warn("chat.js: cau tra loi bi cat (MAX_TOKENS).");
    const cut = Math.max(text.lastIndexOf("."), text.lastIndexOf("?"), text.lastIndexOf("!"), text.lastIndexOf("\n"));
    const trimmed = cut > 60 ? text.slice(0, cut + 1) : text;
    return { text: trimmed + "\n\nAnh/chị muốn em nói kỹ hơn phần nào ạ?", congCu };
  }
  return { text, congCu };
}

/* Giữ chữ ký cũ cho bot Zalo nội bộ và phiếu tư vấn: trả về chuỗi, không dùng công cụ
   (phiếu không cần tính phí; bot Zalo đã có bảng phí TNDS riêng). */
async function askGemini(systemPrompt, history, question) {
  return (await hoiGemini(systemPrompt, history, question, { congCu: false })).text;
}

/* ── Handler ──────────────────────────────────────────────────────────────── */

exports.handler = async function (event) {
  const batDau = Date.now();
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Chỉ nhận POST." });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return json(500, {
      error: "Chatbot chưa được cấu hình. Thiếu biến môi trường GEMINI_API_KEY trên Netlify. " +
             "Lưu ý tên biến phải đúng là GEMINI_API_KEY, không phải GEMINI.",
    });
  }
  // Ghi chú về định dạng khoá: khoá bắt đầu bằng "AQ." là auth key — định dạng
  // mới và đúng, mọi khoá tạo trong AI Studio hiện đều thuộc loại này. Khoá cũ
  // "AIza" (standard key) sẽ bị Gemini API từ chối từ tháng 9/2026.
  // Không kiểm tra tiền tố ở đây: Google còn đổi định dạng nữa, chặn theo tiền
  // tố chỉ tạo ra lỗi giả khi họ đổi tiếp.

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (err) {
    return json(400, { error: "Body không phải JSON hợp lệ." });
  }

  const question = String(payload.message || "").trim().slice(0, MAX_MSG_LEN);
  if (!question) return json(400, { error: "Chưa có nội dung câu hỏi." });

  const history = Array.isArray(payload.history) ? payload.history : [];
  const page = String(payload.page || "").slice(0, 200);
  const sid = String(payload.sid || "").slice(0, 32);
  const daCoSo = payload.daCoSo === true;
  // Khung chat thay số điện thoại bằng "[đã gửi số]" để không đưa cho Gemini; nhật ký thì ghi lại số thật cho tư vấn viên
  const sdt = String(payload.sdt || "").replace(/[^\d+ .\-]/g, "").slice(0, 20);
  const cauGoc = sdt ? question.replace("[đã gửi số]", () => sdt) : question;
  // Bot không trả lời được thì vẫn ghi câu hỏi, để tư vấn viên thấy mà vào chat
  const traLoi = async (ma, loi) => {
    await ghiLuot({ sid: sid, page: page, q: cauGoc, a: loi, nhom: "loi", lead: !!sdt });
    return json(ma, { error: loi });
  };

  /* Cán bộ đang trong cuộc chat (chat trực tuyến, QD-261210-01) → bot im, chỉ ghi câu khách
     để cán bộ đọc. Trước chặn lạm dụng: không tính vào trần lượt Gemini. Lỗi kho → bot trả lời như thường. */
  try {
    const tr = await docTruc(sid);
    const ng = dangTruc(tr && tr.v);
    if (ng) {
      const luot = await ghiLuot({ sid: sid, page: page, q: cauGoc, a: "", nhom: "truc", tv: ng.ten, lead: !!sdt });
      return json(200, { reply: "", truc: { ten: ng.ten }, luot: luot });
    }
  } catch (e) { console.warn("chat.js: khong doc duoc trang thai chat truc:", e.message); }

  const ip =
    (event.headers["x-nf-client-connection-ip"] ||
      (event.headers["x-forwarded-for"] || "").split(",")[0] ||
      "unknown").trim();

  const rate = await checkRate(ip);
  if (!rate.ok) {
    return traLoi(429, rate.daily
        ? "Trợ lý hôm nay đã phục vụ hết lượt. Anh/chị gọi 0869 656 561 hoặc nhắn Zalo " +
          "để tư vấn viên hỗ trợ trực tiếp — nhanh hơn cả chat ạ."
        : "Anh/chị đã hỏi khá nhiều trong 1 giờ qua. Vui lòng thử lại sau " +
          rate.minutes + " phút, hoặc gọi trực tiếp 0869 656 561 để được hỗ trợ ngay.");
  }

  // quayLai: khách mở lại cuộc chat cũ sau hơn 1 giờ (assets/dbv-chatbot.js) — vẫn báo, kẻo sót khách
  const quayLai = payload.quayLai === true;
  const baoMoi = history.some((m) => m.role !== "bot") && !quayLai ? null : baoKhachMoi(page, question, quayLai);

  try {
    // Nhận diện nhóm sản phẩm từ lời khách (không lấy lời bot, kẻo bot tự dắt sai)
    const loiKhach = history.filter((m) => m.role !== "bot").slice(-4)
      .map((m) => m.text).join(" ") + " " + question;
    const nhom = nhanDien(loiKhach, page);
    const gan = history.filter((m) => m.role !== "bot").slice(-2).map((m) => m.text).join(" ");
    const doan = timDoan(question + " " + question + " " + gan, { page: page, k: 6 });
    /* Hỏi–đáp quản trị dạy qua Bot DBV247 trên Zalo (kho 'nghiep-vu', ưu tiên cao nhất).
       Lỗi kho thì bỏ qua, không làm chậm/hỏng câu trả lời cho khách. */
    let daDay = '';
    try { daDay = DAY.khoiPrompt(await DAY.timDaDay('nghiep-vu', question, 6)); } catch (e) { /* bỏ qua */ }
    // bot đã mời để số trong cuộc này chưa → không nhắc lại (anh Hoàng 09/12/2026: bot nhắc số quá nhiều)
    const daMoi = history.some((m) => m.role === "bot" && /số điện thoại|để lại số|để số|nhắn số/i.test(String(m.text || "")));
    let systemPrompt = buildSystemPrompt(doan, nhom, daCoSo, daMoi) + daDay;
    /* TNDS: biểu phí cố định → nạp sẵn, Gemini trả lời trong MỘT lượt gọi (không vòng gọi công cụ — 09/12/2026 bị quá giờ). */
    let congCuWeb = true;
    if (nhom.ma === "tnds") {
      const bp = await goiHam("bieu_phi_tnds", {});
      if (bp && bp.bieu_phi) {
        systemPrompt += "\n\n== KẾT QUẢ CÔNG CỤ bieu_phi_tnds (đã tra sẵn, dùng trực tiếp) ==\n" + JSON.stringify(bp);
        congCuWeb = false;
      }
    }
    const kq = await hoiGemini(systemPrompt, history, question,
      { hetHan: batDau + 23000, choChinh: 9000, nghi: "minimal", congCu: congCuWeb });
    const luot = await ghiLuot({ sid: sid, page: page, q: cauGoc, a: kq.text, nhom: nhom.ma, congCu: kq.congCu, lead: !!sdt });
    await baoMoi;

    return json(200, {
      reply: kq.text,
      nhom: nhom.ma,
      luot: luot,
      sources: doan.filter((d) => d.u.startsWith("/")).slice(0, 3).map((d) => ({ title: d.title, url: d.u })),
    });
  } catch (err) {
    console.error("chat.js:", err);
    await baoMoi;

    // Chế độ chẩn đoán: chỉ người có khoá dashboard mới xem được lỗi gốc từ
    // Google. Khách bình thường vẫn chỉ thấy câu xin lỗi.
    // Cách dùng: gọi /.netlify/functions/chat kèm header x-dashboard-key.
    const dk = event.headers["x-dashboard-key"] || "";
    if (dk && process.env.DASHBOARD_KEY && dk === process.env.DASHBOARD_KEY) {
      return json(502, {
        error: "LỖI GỐC (chế độ chẩn đoán): " + String(err.message || err),
        model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
        keyPrefix: apiKey.slice(0, 4) + "…",
      });
    }

    if (err && (err.name === "TimeoutError" || err.name === "AbortError")) console.warn("chat.js: het gio cho Gemini (" + (Date.now() - batDau) + "ms)");
    return traLoi(502,
      "Em xin lỗi, đường truyền đang chậm. Anh/chị để số điện thoại ở ô bên dưới, tư vấn viên gọi lại báo phí ngay ạ — hoặc gọi 0869 656 561.");
  }
};

/* Cho bot Zalo nội bộ dùng lại bộ tìm tư liệu + gọi Gemini (zalo-hoidap-background.js) */
exports._noiBo = { pickPages, askGemini, hoiGemini, KB, noAccent };
