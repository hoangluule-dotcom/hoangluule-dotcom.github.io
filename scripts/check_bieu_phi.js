#!/usr/bin/env node
/* Canh lệch biểu phí giữa các bản đang tồn tại trong site
   ---------------------------------------------------------------------------
   Biểu phí QĐ 598/2026 hiện nằm ở hai nơi:
     1. assets/bieu-phi-dbv.js       — nguồn chung: tính phí nội bộ, chatbot, và công cụ
        assets/tinh-phi-oto.js trên trang chủ + hai trang Vật chất ô tô, Ô tô điện
     2. tinh-phi-vat-chat-oto.html   — công cụ tính phí cho khách (xăng/dầu), chép riêng

   Chạy:  node scripts/check_bieu_phi.js
   Trả mã thoát 1 khi phát hiện lệch — cắm được vào bước kiểm tra trước deploy.
*/

"use strict";
const fs = require("fs");
const path = require("path");

const GOC = path.join(__dirname, "..");

function docTariffTuTrang(tenFile) {
  const p = path.join(GOC, tenFile);
  if (!fs.existsSync(p)) return { loi: "không tìm thấy file" };
  const s = fs.readFileSync(p, "utf8");
  const i = s.indexOf("var TARIFF=");
  if (i < 0) return { loi: "không thấy khai báo TARIFF" };

  /* Cắt từ "var TARIFF=" tới dấu "};" cân bằng ngoặc đầu tiên. */
  let j = s.indexOf("{", i), sau = 0, k = j;
  for (; k < s.length; k++) {
    if (s[k] === "{") sau++;
    else if (s[k] === "}") { sau--; if (sau === 0) break; }
  }
  const bieuThuc = s.slice(j, k + 1);
  try {
    return { ok: new Function("return (" + bieuThuc + ")")() };
  } catch (e) {
    return { loi: "không đọc được: " + e.message };
  }
}

/* So sánh chỉ các trường ảnh hưởng tới số tiền — bỏ qua tên hiển thị. */
function rutGon(t) {
  const ra = {};
  for (const k of Object.keys(t).sort()) {
    const c = t[k];
    ra[k] = {
      thuan: c.thuan,
      bs01: c.bs01,
      bs06: c.bs06,
      bands: (c.bands || []).map((b) => ({
        max: b.max === Infinity ? "vo_cuc" : b.max,
        base: b.base,
        bs02: b.bs02,
        thuan: b.thuan || null
      }))
    };
  }
  return ra;
}

function soSanh(a, b, nhanA, nhanB) {
  const sa = JSON.stringify(rutGon(a), null, 1);
  const sb = JSON.stringify(rutGon(b), null, 1);
  if (sa === sb) return null;

  const da = sa.split("\n"), db = sb.split("\n");
  const khac = [];
  for (let i = 0; i < Math.max(da.length, db.length); i++) {
    if (da[i] !== db[i]) {
      khac.push(`  dòng ${i + 1}\n    ${nhanA}: ${(da[i] || "(thiếu)").trim()}\n    ${nhanB}: ${(db[i] || "(thiếu)").trim()}`);
      if (khac.length >= 8) break;
    }
  }
  return khac.join("\n");
}

/* ── Chạy ─────────────────────────────────────────────────────────────── */
const modun = require(path.join(GOC, "assets", "bieu-phi-dbv.js"));
const trangTinhPhi = docTariffTuTrang("tinh-phi-vat-chat-oto.html");

let loi = 0;
console.log("Canh lệch biểu phí — nguồn:", modun.nguon);
console.log("");

for (const [ten, kq] of [["tinh-phi-vat-chat-oto.html", trangTinhPhi]]) {
  process.stdout.write(("  " + ten).padEnd(44));
  if (kq.loi) { console.log("LỖI — " + kq.loi); loi++; continue; }
  const d = soSanh(modun.TARIFF, kq.ok, "module", "trang");
  if (!d) { console.log("KHỚP"); }
  else { console.log("LỆCH"); console.log(d); loi++; }
}

/* Bảng phí viết sẵn trên trang (xe gia đình, đủ BS01+BS02+BS06) phải khớp TARIFF. */
const bang = [...fs.readFileSync(path.join(GOC, "bao-hiem-vat-chat-oto.html"), "utf8").matchAll(/<table data-tuoi="(\d)">([\s\S]*?)<\/table>/g)];
const nkd = modun.TARIFF.nkd;
const bangKhop = bang.length === 2 && bang.every(([, g, t]) => {
  const web = [...t.matchAll(/<td>([\d,]+)%<\/td>/g)].map((m) => m[1]).join(" ");
  const dung = nkd.bands.map((b) => (b.base[g] + nkd.bs01[g] + b.bs02[g] + nkd.bs06[g]).toFixed(2).replace(".", ",")).join(" ");
  return web === dung;
});
console.log("  bảng phí trên bao-hiem-vat-chat-oto.html".padEnd(44) + (bangKhop ? "KHỚP" : "LỆCH"));
if (!bangKhop) loi++;

/* Ba trang dùng công cụ chung phải tải đủ biểu phí + công cụ, và không giữ biểu phí riêng. */
for (const ten of ["index.html", "bao-hiem-vat-chat-oto.html", "bao-hiem-oto-dien.html"]) {
  const t = fs.readFileSync(path.join(GOC, ten), "utf8");
  const dung = /src="\/assets\/bieu-phi-dbv\.js"/.test(t) && /src="\/assets\/tinh-phi-oto\.js/.test(t) && t.includes('id="hg-cc-oto"') && !t.includes("var TARIFF=");
  console.log(("  " + ten).padEnd(44) + (dung ? "DÙNG CÔNG CỤ CHUNG" : "THIẾU CÔNG CỤ CHUNG"));
  if (!dung) loi++;
}

console.log("");
console.log(loi ? `KẾT LUẬN: có ${loi} vấn đề cần xử lý.` : "KẾT LUẬN: các bản biểu phí đang khớp nhau.");
process.exit(loi ? 1 : 0);
