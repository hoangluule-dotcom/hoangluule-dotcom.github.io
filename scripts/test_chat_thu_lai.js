/* Chatbot tự thử lại khi Google lỗi. Chạy: node scripts/test_chat_thu_lai.js (không gọi mạng thật) */
const assert = require("assert");
process.env.GEMINI_API_KEY = "gia"; delete process.env.GEMINI_MODEL; delete process.env.GEMINI_MODEL_DU_PHONG;
const Module = require("module"), napGoc = Module._load;   // máy này không cài @netlify/blobs
Module._load = function (t) { return t === "@netlify/blobs" ? {} : napGoc.apply(this, arguments); };
const { hoiGemini } = require("../netlify/functions/chat.js")._noiBo;
const tl = (t) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: "STOP", content: t ? { parts: [{ text: t }] } : {} }] }) });
const loi = (ma) => ({ ok: false, status: ma, text: async () => "loi " + ma });
async function chay(kichBan, conLai) {
  const goi = [];
  globalThis.fetch = async (u) => {
    goi.push(/lite/.test(u) ? "phu" : "chinh");
    const k = kichBan.shift();
    if (k instanceof Error) throw k;
    return k;
  };
  try { return { text: (await hoiGemini("", [], "hỏi", { hetHan: Date.now() + (conLai || 23000), choChinh: 9000 })).text, goi }; }
  catch (e) { return { loi: e.message, goi }; }
}
(async () => {
  console.warn = () => {};
  let r = await chay([tl("ok")]);
  assert.deepStrictEqual(r, { text: "ok", goi: ["chinh"] });                       // bình thường: một lượt gọi
  r = await chay([loi(503), loi(503), tl("ok")]);
  assert.deepStrictEqual(r, { text: "ok", goi: ["chinh", "phu", "phu"] });          // cả hai model bận → thử lại
  r = await chay([tl(""), tl("ok")]);
  assert.deepStrictEqual(r, { text: "ok", goi: ["chinh", "phu"] });                 // trả lời rỗng
  r = await chay([new TypeError("fetch failed"), tl("ok")]);
  assert.strictEqual(r.text, "ok");                                                // rớt mạng
  r = await chay([tl("các luật\u5e08"), tl("các luật sư")]);
  assert.strictEqual(r.text, "các luật sư");                                        // lẫn chữ Hán
  r = await chay([tl("các luật\u5e08"), loi(503), loi(503)]);
  assert.strictEqual(r.text, "các luật\u5e08");                                     // thử lại hỏng → vẫn dùng bản đầu
  r = await chay([tl(""), tl("")]);
  assert.ok(/không trả về nội dung/.test(r.loi) && r.goi.length === 2);              // chỉ thử lại một lần
  r = await chay([tl("")], 3000);
  assert.ok(r.loi && r.goi.length === 1);                                           // sắp hết giờ → không thử lại
  console.log("OK — test_chat_thu_lai: 8 tình huống đều đạt");
})().catch((e) => { console.error(e); process.exit(1); });
