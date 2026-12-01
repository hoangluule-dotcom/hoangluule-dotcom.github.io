/* DBV247 — PHÒNG TRẢI NGHIỆM DBV (sảnh tầng 1, văn phòng 3D): Cờ caro · Lật thẻ bảo hiểm
   ===========================================================================
   Tải khi khách bấm vào phòng (hoặc mở link mời đấu ?caro=MÃ). Mở bằng window.PTN.mo(man, tuyChon).
     man: 'menu' | 'caro' | 'latthe' | 'moi' (vào ván bạn mời, tuyChon.id)
     tuyChon: { logo, av:{de,tb,ct}, api, go(phong), onClose }
   Cờ caro đấu bạn: máy chủ /.netlify/functions/co-caro (hỏi lại mỗi 1,5 giây).
   Cờ caro đấu nhân viên DBV và Lật thẻ: chạy hoàn toàn trên trình duyệt. */
(function () {
  'use strict';
  const F = '"Be Vietnam Pro",system-ui,sans-serif';
  let O = { api: '/.netlify/functions/co-caro', av: {} }, ov = null, body = null, timers = [], pollT = null, AC = null, cleanup = null;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } } };
  function beep(f, d, type, vol) { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); const o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.value = vol || .05; g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + (d || .08)); o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (d || .08) + .02); } catch (e) { /* không có âm thanh */ } }
  const ICX = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

  /* ======================= GIAO DIỆN CHUNG ======================= */
  const CSS = `
#ptn{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:10px;background:rgba(3,20,14,.6);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);font-family:${F}}
#ptn.open{display:flex}#ptn *{box-sizing:border-box}
@media (pointer:coarse){#ptn{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(3,20,14,.86)}}
#ptn .pw{position:relative;width:min(760px,100%);max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px);overflow:auto;overscroll-behavior:contain;border-radius:26px;color:#fff;padding:18px 18px 16px;animation:ptnIn .4s cubic-bezier(.2,.9,.3,1.1);
  background:radial-gradient(90% 50% at 50% -6%,rgba(255,196,90,.26),transparent 60%),radial-gradient(130% 90% at 50% 0%,#127A50 0%,#084C38 50%,#042A1F 100%);box-shadow:0 30px 90px rgba(0,0,0,.5),inset 0 0 0 1px rgba(246,196,83,.38)}
@keyframes ptnIn{from{opacity:0;transform:translateY(20px) scale(.97)}to{opacity:1;transform:none}}
#ptn .px,#ptn .pb{position:absolute;top:12px;width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:3}
#ptn .px{right:12px}#ptn .pb{left:12px}#ptn .px svg,#ptn .pb svg{width:18px;height:18px}#ptn .px:hover,#ptn .pb:hover{background:rgba(255,255,255,.22)}
#ptn .ph{text-align:center;padding:0 40px 12px}
#ptn .plg{display:inline-flex;background:#fff;border-radius:10px;padding:5px 10px;margin-bottom:8px;box-shadow:0 4px 14px rgba(0,0,0,.18)}#ptn .plg img{height:20px;display:block}
#ptn .ph h2{margin:0;font-size:26px;line-height:1.15;font-weight:900;background:linear-gradient(180deg,#FFF3C4,#F6C453 55%,#E39A1E);-webkit-background-clip:text;background-clip:text;color:transparent}
#ptn .ph p{margin:5px 0 0;font-size:13.5px;color:#CDEBDB}
#ptn .pbd{position:relative}
#ptn .btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:44px;padding:0 20px;border-radius:22px;border:0;cursor:pointer;font:800 14.5px ${F};color:#3b2500;background:linear-gradient(180deg,#FFE08A,#F6B53D);box-shadow:0 4px 0 #a86c0b,0 8px 18px rgba(0,0,0,.25)}
#ptn .btn:active{transform:translateY(3px);box-shadow:0 1px 0 #a86c0b}
#ptn .btn.gh{background:rgba(255,255,255,.1);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
#ptn .btn[disabled]{opacity:.5;cursor:default}
#ptn .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px}
#ptn .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
#ptn .tile{position:relative;text-align:left;border:0;cursor:pointer;border-radius:20px;padding:16px;color:#fff;font-family:${F};background:linear-gradient(160deg,rgba(255,255,255,.13),rgba(255,255,255,.04));box-shadow:inset 0 0 0 1px rgba(246,196,83,.3);transition:transform .2s,box-shadow .2s;display:flex;flex-direction:column;gap:6px}
#ptn .tile:hover{transform:translateY(-3px);box-shadow:inset 0 0 0 1px rgba(246,196,83,.7),0 10px 24px rgba(0,0,0,.25)}
#ptn .tile b{font-size:18px;font-weight:900;color:#FFE7A3}#ptn .tile span{font-size:13px;color:#CDEBDB;line-height:1.45}#ptn .tile small{font-size:12px;color:#8ED1A9;font-weight:700}
#ptn .tile .ill{height:92px;border-radius:14px;margin-bottom:4px;display:flex;align-items:center;justify-content:center;gap:6px;background:radial-gradient(circle at 50% 30%,rgba(255,224,138,.25),rgba(0,0,0,.15))}
#ptn .tile .av{width:72px;height:72px;border-radius:50%;object-fit:cover;object-position:50% 18%;background:#E9F3EE;box-shadow:0 0 0 3px #F6C453}
#ptn .tile .lv,#ptn .lv{display:inline-flex;align-self:flex-start;padding:3px 10px;border-radius:12px;font-size:11.5px;font-weight:800;background:#E7F8F0;color:#0B6E48}
#ptn .tile .lv.tb{background:#FFF1D6;color:#9A5B00}#ptn .tile .lv.ct{background:#FFE1DC;color:#B42318}
#ptn .in{width:100%;height:46px;border-radius:14px;border:0;padding:0 14px;font:600 15px ${F};color:#063A2A;background:#fff}
#ptn .lbl{font-size:13px;color:#CDEBDB;margin:12px 0 6px;font-weight:600}
#ptn .card{background:rgba(0,0,0,.18);border-radius:18px;padding:14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
#ptn .msg{font-size:13px;color:#FFD3C9;min-height:18px;margin-top:6px;text-align:center}
/* cờ caro */
#ptn .cbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
#ptn .pl{display:flex;align-items:center;gap:8px;min-width:0;padding:6px 10px 6px 6px;border-radius:30px;background:rgba(255,255,255,.08);transition:box-shadow .2s,background .2s}
#ptn .pl.on{background:rgba(255,224,138,.18);box-shadow:0 0 0 2px #F6C453}
#ptn .pl i{flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 18px ${F};font-style:normal;background:#fff;overflow:hidden}
#ptn .pl i img{width:100%;height:100%;object-fit:cover;object-position:50% 18%}
#ptn .pl.x i{color:#0B6E48}#ptn .pl.o i{color:#E8740A}
#ptn .pl div{min-width:0}#ptn .pl b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}#ptn .pl small{font-size:11.5px;color:#9fcdb6}
#ptn .sc{font:900 20px ${F};color:#FFE7A3;flex:none}
#ptn .bwrap{position:relative;margin:0 auto;width:min(100%,560px,calc(100vh - 250px));width:min(100%,560px,calc(100dvh - 250px));min-width:260px}
#ptn canvas.bd{display:block;width:100%;height:auto;border-radius:14px;touch-action:manipulation;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.35)}
#ptn .st{text-align:center;font-size:14px;font-weight:700;color:#FFE7A3;margin:10px 0 0;min-height:20px}
#ptn .say{position:relative;margin:0 auto 10px;max-width:560px;font-size:13px;line-height:1.4;color:#063A2A;background:#fff;border-radius:14px;padding:8px 12px;min-height:20px}
#ptn .say:after{content:"";position:absolute;left:24px;top:-7px;border:7px solid transparent;border-top:0;border-bottom-color:#fff}
#ptn .over{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border-radius:14px;background:rgba(4,36,25,.72);text-align:center;padding:16px;animation:ptnIn .35s}
#ptn .over h3{margin:0;font-size:30px;font-weight:900;background:linear-gradient(180deg,#FFF3C4,#F6C453 60%,#E39A1E);-webkit-background-clip:text;background-clip:text;color:transparent}
#ptn .over p{margin:0;font-size:14px;color:#CDEBDB}
#ptn .share{display:flex;gap:8px;align-items:center;background:#fff;border-radius:14px;padding:6px 6px 6px 12px;margin-top:8px}
#ptn .share code{flex:1;min-width:0;font:600 13px ui-monospace,monospace;color:#063A2A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ptn .share .btn{height:36px;padding:0 14px;font-size:13px}
#ptn .code{font:900 30px ui-monospace,monospace;letter-spacing:6px;color:#FFE7A3;text-align:center;margin:4px 0}
/* lật thẻ */
#ptn .mst{display:flex;justify-content:center;gap:10px;margin-bottom:10px;flex-wrap:wrap}
#ptn .mst span{background:rgba(255,255,255,.1);border-radius:14px;padding:6px 12px;font-size:13px;color:#CDEBDB}#ptn .mst b{color:#FFE7A3}
#ptn .grid{display:grid;gap:var(--g,10px);margin:0 auto;width:100%;max-width:var(--mw,560px)}
#ptn .mc{position:relative;aspect-ratio:3/4;perspective:700px;cursor:pointer;border:0;padding:0;background:none}
#ptn .mc .fl{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .45s cubic-bezier(.3,1.3,.5,1)}
#ptn .mc.up .fl,#ptn .mc.ok .fl{transform:rotateY(180deg)}
#ptn .mc .fa,#ptn .mc .ba{position:absolute;inset:0;border-radius:var(--r,12px);backface-visibility:hidden;-webkit-backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center}
#ptn .mc .ba{background:radial-gradient(circle at 50% 35%,#18915F,#0A5A3D 70%,#063A2A);box-shadow:inset 0 0 0 2px #E7B24A,inset 0 0 0 6px rgba(231,178,74,.18),0 4px 10px rgba(0,0,0,.3);overflow:hidden}
#ptn .mc .ba:before{content:"";position:absolute;inset:8%;border-radius:8px;background-image:linear-gradient(45deg,rgba(246,196,83,.13) 25%,transparent 25%,transparent 75%,rgba(246,196,83,.13) 75%),linear-gradient(45deg,rgba(246,196,83,.13) 25%,transparent 25%,transparent 75%,rgba(246,196,83,.13) 75%);background-size:14px 14px;background-position:0 0,7px 7px}
#ptn .mc .ba em{position:relative;background:#fff;border-radius:8px;padding:4px 6px;display:flex;width:64%;box-shadow:0 2px 8px rgba(0,0,0,.25)}#ptn .mc .ba em img{width:100%;display:block}
#ptn .mc .fa{transform:rotateY(180deg);background:#FFFDF7;box-shadow:inset 0 0 0 2px #F2D9A6,0 4px 10px rgba(0,0,0,.3);padding:6%;color:#063A2A;text-align:center}
#ptn .mc .fa .ic{width:58%;aspect-ratio:1;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c)}
#ptn .mc .fa .ic svg{width:64%;height:64%}
#ptn .mc .fa b{margin-top:7%;font-size:var(--fs,12px);line-height:1.15;font-weight:800}
#ptn .mc.ok .fa{box-shadow:inset 0 0 0 3px #3CCB86,0 0 16px rgba(60,203,134,.55)}
#ptn .mc.bad .fl{animation:ptnShake .35s}
@keyframes ptnShake{25%{transform:rotateY(180deg) translateX(-5px)}75%{transform:rotateY(180deg) translateX(5px)}}
#ptn .plist{display:flex;flex-direction:column;gap:8px;margin-top:10px;text-align:left}
#ptn .pi{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.08);border-radius:14px;padding:8px 10px}
#ptn .pi .ic{flex:none;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c)}#ptn .pi .ic svg{width:22px;height:22px}
#ptn .pi div{flex:1;font-size:13px;color:#CDEBDB}#ptn .pi div b{display:block;color:#fff;font-size:14px}
#ptn .pi button{flex:none;height:32px;padding:0 12px;border-radius:16px;border:0;cursor:pointer;font:700 12.5px ${F};background:#fff;color:#063A2A}
#ptn .toast{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:#fff;color:#063A2A;font-size:13px;font-weight:700;padding:8px 14px;border-radius:16px;box-shadow:0 8px 20px rgba(0,0,0,.3);z-index:5;animation:ptnIn .3s}
@media (max-width:520px){#ptn .pw{padding:14px 12px 14px;border-radius:22px}#ptn .ph h2{font-size:22px}#ptn .ph{padding:0 38px 10px}#ptn .pl b{max-width:84px}#ptn .tile .ill{height:76px}}`;

  function ensure() {
    if (ov) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    ov = document.createElement('div'); ov.id = 'ptn'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Phòng Trải nghiệm DBV');
    ov.innerHTML = '<div class="pw" id="ptnW"></div>'; document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) dong(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov.classList.contains('open')) dong(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && pollT && pollT.kick) pollT.kick(); });
  }
  function reset() { timers.forEach(clearTimeout); timers = []; if (pollT) { clearTimeout(pollT.t); pollT = null; } if (cleanup) { const c = cleanup; cleanup = null; c(); } }
  function khung(title, sub, back) {
    reset();
    const W = $('ptnW');
    W.innerHTML = `${back ? `<button class="pb" id="ptnB" aria-label="Quay lại">${ICB}</button>` : ''}<button class="px" id="ptnX" aria-label="Đóng">${ICX}</button>
      <div class="ph">${O.logo ? `<span class="plg"><img src="${O.logo}" alt="Bảo hiểm DBV"></span>` : ''}<h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="pbd" id="ptnBd"></div>`;
    $('ptnX').onclick = dong; if (back) $('ptnB').onclick = back;
    W.scrollTop = 0; body = $('ptnBd'); return body;
  }
  function toast(t) { const W = $('ptnW'); if (!W) return; const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; W.appendChild(d); setTimeout(() => d.remove(), 2600); }
  function dong() { reset(); if (ov) ov.classList.remove('open'); window.__ptnOpen = false; if (O.onClose) O.onClose(); }

  function menu() {
    const B = khung('Phòng Trải nghiệm DBV', 'Thử tài cùng chuyên viên Bảo hiểm DBV · Chi nhánh Thành Đô');
    const av = [O.av.de, O.av.tb, O.av.ct].filter(Boolean).slice(0, 2).map((s) => `<img class="av" src="${s}" alt="" style="width:58px;height:58px">`).join('');
    B.innerHTML = `<div class="tiles">
      <button class="tile" id="tCaro"><div class="ill">${caroMini()}${av}</div><b>Cờ caro</b><span>Rủ bạn bè đấu qua đường link, hoặc thử sức với 3 chuyên viên DBV từ dễ đến cao thủ.</span><small>Bàn 15 × 15 · 5 quân liền hàng là thắng</small></button>
      <button class="tile" id="tMem"><div class="ill">${memMini()}</div><b>Lật thẻ bảo hiểm</b><span>Lật và ghép đúng các cặp thẻ sản phẩm bảo hiểm. Càng khó càng nhiều cặp.</span><small>3 cấp độ · ${PROD.length} sản phẩm bảo hiểm</small></button></div>`;
    $('tCaro').onclick = caroMenu; $('tMem').onclick = memMenu;
  }
  const caroMini = () => `<svg viewBox="0 0 80 80" width="74" height="74"><rect x="2" y="2" width="76" height="76" rx="10" fill="#F3E3C3"/><g stroke="#b8956a" stroke-width="1.4">${[18, 34, 50, 66].map((v) => `<path d="M${v} 4v72M4 ${v}h72"/>`).join('')}</g><g stroke="#0B6E48" stroke-width="4" stroke-linecap="round"><path d="M21 21l10 10M31 21l-10 10M37 37l10 10M47 37l-10 10"/></g><g fill="none" stroke="#E8740A" stroke-width="4"><circle cx="58" cy="26" r="6"/><circle cx="26" cy="58" r="6"/></g></svg>`;
  const memMini = () => [PROD[0], PROD[4], PROD[7]].map((p, i) => `<span style="width:52px;height:68px;border-radius:9px;display:flex;align-items:center;justify-content:center;transform:rotate(${(i - 1) * 9}deg);background:${i === 1 ? 'linear-gradient(#18915F,#063A2A)' : '#FFFDF7'};box-shadow:0 4px 10px rgba(0,0,0,.3),inset 0 0 0 2px #E7B24A">${i === 1 ? '<b style="color:#F6C453;font:900 15px ' + F + '">DBV</b>' : `<span style="width:34px;height:34px;border-radius:50%;background:${p.c};display:flex;align-items:center;justify-content:center">${svgIc(p, 22)}</span>`}</span>`).join('');

  /* ======================= CỜ CARO: LUẬT + MÁY ======================= */
  const N = 15, NN = N * N;
  const WINS = [], CW = Array.from({ length: NN }, () => []);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const er = r + dr * 4, ec = c + dc * 4; if (er < 0 || er >= N || ec < 0 || ec >= N) continue;
    const w = []; for (let k = 0; k < 5; k++) w.push((r + dr * k) * N + c + dc * k); const wi = WINS.push(w) - 1; w.forEach((i) => CW[i].push(wi));
  }
  function line5(b, i, p) {
    const r = Math.floor(i / N), c = i % N;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const o = [i]; for (const s of [1, -1]) { let k = 1; for (;;) { const rr = r + dr * k * s, cc = c + dc * k * s; if (rr < 0 || cc < 0 || rr >= N || cc >= N || b[rr * N + cc] !== p) break; o.push(rr * N + cc); k++; } } if (o.length >= 5) return o; }
    return null;
  }
  const A = [1, 12, 140, 1600, 1e6];          // giá trị ô theo số quân mình đã có trong một cửa sổ 5 ô (chưa bị chặn)
  function cellVal(b, i, p) { const q = p === 'x' ? 'o' : 'x'; let s = 0; for (const wi of CW[i]) { let n = 0, bl = false; for (const j of WINS[wi]) { const v = b[j]; if (v === p) n++; else if (v === q) { bl = true; break; } } if (!bl) s += A[n]; } return s; }
  const V = [0, 2, 24, 300, 4000, 1e7];
  function evalB(b, p) { const q = p === 'x' ? 'o' : 'x'; let s = 0; for (const w of WINS) { let a = 0, o = 0; for (const j of w) { const v = b[j]; if (v === p) a++; else if (v === q) o++; } if (a && !o) s += V[a]; else if (o && !a) s -= V[o] * 1.25; } return s; }
  function cands(b, p, lim) {
    const q = p === 'x' ? 'o' : 'x', out = [];
    let any = false;
    for (let i = 0; i < NN; i++) {
      if (b[i]) { any = true; continue; }
      const r = Math.floor(i / N), c = i % N; let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < N && cc < N && b[rr * N + cc]) { near = true; break; } }
      if (!near) continue;
      const at = cellVal(b, i, p), df = cellVal(b, i, q); out.push({ i, at, df, s: at + df * .95 });
    }
    if (!any) return [{ i: 7 * N + 7, at: 0, df: 0, s: 0 }];
    out.sort((a, b2) => b2.s - a.s); return lim ? out.slice(0, lim) : out;
  }
  function negamax(b, p, d, al, be, last, t0) {
    const q = p === 'x' ? 'o' : 'x';
    if (last >= 0 && line5(b, last, q)) return -1e9 - d;
    if (d === 0 || performance.now() - t0 > 900) return evalB(b, p);
    const cs = cands(b, p, d >= 3 ? 8 : 7); if (!cs.length) return 0;
    let best = -Infinity;
    for (const c of cs) { b[c.i] = p; const v = -negamax(b, q, d - 1, -be, -al, c.i, t0); b[c.i] = null; if (v > best) best = v; if (v > al) al = v; if (al >= be) break; }
    return best;
  }
  function aiMove(b, p, lv) {
    const q = p === 'x' ? 'o' : 'x', cs = cands(b, p);
    if (cs.length === 1 && !b.some(Boolean)) return cs[0].i;
    const win = cs.find((c) => c.at >= 1e6), blk = cs.find((c) => c.df >= 1e6);
    if (lv === 'de') {
      if (win && Math.random() < .75) return win.i;
      if (blk && Math.random() < .55) return blk.i;
      const top = cs.map((c) => ({ i: c.i, s: c.at + c.df * .35 })).sort((a, b2) => b2.s - a.s).slice(0, 6);
      return top[Math.floor(Math.pow(Math.random(), 1.6) * top.length)].i;
    }
    if (win) return win.i; if (blk) return blk.i;
    if (lv === 'tb') { const t = cs.slice(0, 4).filter((c) => c.s >= cs[0].s * .85); return t[Math.floor(Math.random() * t.length)].i; }
    // cao thủ: dò trước 5 nước trên 10 nước tốt nhất
    const t0 = performance.now(), top = cs.slice(0, 10); let bi = top[0].i, bv = -Infinity;
    for (const c of top) { b[c.i] = p; const v = -negamax(b, q, 4, -Infinity, -bv, c.i, t0) + c.s * .02; b[c.i] = null; if (v > bv) { bv = v; bi = c.i; } }
    return bi;
  }

  /* ---- vẽ bàn cờ (canvas) ---- */
  function Board(wrapEl, onPick) {
    const cv = document.createElement('canvas'); cv.className = 'bd'; wrapEl.appendChild(cv);
    const x = cv.getContext('2d'); let st = { b: Array(NN).fill(null), last: -1, win: null, hover: -1 }, S = 0, P = 0;
    function size() { const w = Math.max(240, Math.round(wrapEl.clientWidth || 340)), dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = w * dpr; cv.height = w * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); P = Math.round(w * .025) + 2; S = (w - P * 2) / N; draw(); }
    function draw() {
      const w = S * N + P * 2;
      const g = x.createLinearGradient(0, 0, w, w); g.addColorStop(0, '#F6E7C8'); g.addColorStop(1, '#EBD3A6'); x.fillStyle = g; x.fillRect(0, 0, w, w);
      x.strokeStyle = 'rgba(150,110,60,.55)'; x.lineWidth = 1;
      for (let k = 0; k <= N; k++) { x.beginPath(); x.moveTo(P, P + k * S); x.lineTo(P + N * S, P + k * S); x.stroke(); x.beginPath(); x.moveTo(P + k * S, P); x.lineTo(P + k * S, P + N * S); x.stroke(); }
      x.fillStyle = 'rgba(150,110,60,.6)'; [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(([r, c]) => { x.beginPath(); x.arc(P + (c + .5) * S, P + (r + .5) * S, Math.max(1.5, S * .07), 0, 7); x.fill(); });
      if (st.hover >= 0 && !st.b[st.hover]) { x.fillStyle = 'rgba(11,110,72,.12)'; x.fillRect(P + (st.hover % N) * S, P + Math.floor(st.hover / N) * S, S, S); }
      if (st.last >= 0) { x.fillStyle = 'rgba(232,146,10,.22)'; x.fillRect(P + (st.last % N) * S + 1, P + Math.floor(st.last / N) * S + 1, S - 2, S - 2); }
      if (st.win) { x.fillStyle = 'rgba(60,203,134,.45)'; st.win.forEach((i) => x.fillRect(P + (i % N) * S + 1, P + Math.floor(i / N) * S + 1, S - 2, S - 2)); }
      x.lineCap = 'round';
      for (let i = 0; i < NN; i++) { const v = st.b[i]; if (!v) continue; const cx = P + (i % N + .5) * S, cy = P + (Math.floor(i / N) + .5) * S, r = S * .3; x.lineWidth = Math.max(2.2, S * .13);
        if (v === 'x') { x.strokeStyle = '#0B6E48'; x.beginPath(); x.moveTo(cx - r, cy - r); x.lineTo(cx + r, cy + r); x.moveTo(cx + r, cy - r); x.lineTo(cx - r, cy + r); x.stroke(); }
        else { x.strokeStyle = '#E8740A'; x.beginPath(); x.arc(cx, cy, r * 1.05, 0, 7); x.stroke(); } }
      if (st.win) { const a = st.win.map((i) => [P + (i % N + .5) * S, P + (Math.floor(i / N) + .5) * S]).sort((p1, p2) => p1[0] - p2[0] || p1[1] - p2[1]); x.strokeStyle = 'rgba(200,16,46,.75)'; x.lineWidth = Math.max(2, S * .1); x.beginPath(); x.moveTo(a[0][0], a[0][1]); x.lineTo(a[a.length - 1][0], a[a.length - 1][1]); x.stroke(); }
    }
    const cell = (e) => { const r = cv.getBoundingClientRect(), k = (r.width) / (S * N + P * 2); const cx = (e.clientX - r.left) / k - P, cy = (e.clientY - r.top) / k - P; const c = Math.floor(cx / S), rr = Math.floor(cy / S); return c < 0 || rr < 0 || c >= N || rr >= N ? -1 : rr * N + c; };
    cv.addEventListener('click', (e) => { const i = cell(e); if (i >= 0 && !st.b[i]) onPick(i); });
    cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const i = cell(e); if (i !== st.hover) { st.hover = i; draw(); } });
    cv.addEventListener('pointerleave', () => { st.hover = -1; draw(); });
    const ro = window.ResizeObserver ? new ResizeObserver(() => size()) : null; if (ro) ro.observe(wrapEl); else addEventListener('resize', size);
    size();
    return { set(o) { Object.assign(st, o); draw(); }, get b() { return st.b; }, stop() { if (ro) ro.disconnect(); } };
  }

  /* ======================= CỜ CARO: CHỌN CHẾ ĐỘ ======================= */
  const STAFF = [
    { k: 'de', ten: 'Ngọc Ánh', cap: 'Dễ', mo: 'Mới tập chơi, đôi khi quên chặn nước của bạn.', chao: 'Chào anh/chị! Em mới tập chơi thôi, nhẹ tay với em nhé.', thua: 'Anh/chị giỏi quá! Ván sau em sẽ chú ý chặn hơn.', thang: 'Ôi em thắng rồi, may mắn thôi ạ!' },
    { k: 'tb', ten: 'Việt Dũng', cap: 'Trung bình', mo: 'Biết công biết thủ, chặn kịp các thế bốn.', chao: 'Chào anh/chị, mình đấu một ván cho vui nhé!', thua: 'Hay lắm! Anh/chị thử sức với Thành Nam xem sao.', thang: 'Ván này anh may mắn. Làm ván nữa nhé!' },
    { k: 'ct', ten: 'Thành Nam', cap: 'Cao thủ', mo: 'Tính trước nhiều nước. Thắng được Nam là cao thủ thật!', chao: 'Chào anh/chị. Em không nương tay đâu, chuẩn bị tinh thần nhé!', thua: 'Phục anh/chị thật sự! Rất ít người thắng được em.', thang: 'Thế cờ này em đã tính từ mấy nước trước rồi ạ.' }];
  const RECK = 'ptn_caro_ai';
  function caroMenu() {
    const B = khung('Cờ caro', 'Bàn 15 × 15 · 5 quân liền hàng ngang, dọc hoặc chéo là thắng', menu), rec = LS.get(RECK, {});
    B.innerHTML = `<div class="lbl" style="margin-top:0">Chơi với bạn</div>
      <button class="tile" id="cBan" style="width:100%;flex-direction:row;align-items:center;gap:14px"><div class="ill" style="height:64px;width:64px;flex:none;margin:0"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#FFE7A3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14c3 0 5 2.4 5 5.5"/></svg></div>
        <div style="display:flex;flex-direction:column;gap:4px"><b>Rủ bạn vào đấu</b><span>Tạo ván và gửi đường link cho bạn qua Zalo, Messenger… Bạn mở link là vào đấu ngay.</span></div></button>
      <div class="lbl">Chơi với chuyên viên DBV</div><div class="tiles">${STAFF.map((s) => { const r = rec[s.k] || { w: 0, l: 0 };
        return `<button class="tile" data-k="${s.k}"><div class="ill">${O.av[s.k] ? `<img class="av" src="${O.av[s.k]}" alt="${s.ten}">` : ''}</div><span class="lv ${s.k}">${s.cap}</span><b>${s.ten}</b><span>${s.mo}</span><small>Bạn thắng ${r.w} · thua ${r.l}</small></button>`; }).join('')}</div>`;
    $('cBan').onclick = () => banTao();
    B.querySelectorAll('.tile[data-k]').forEach((t) => (t.onclick = () => caroAI(t.dataset.k)));
  }

  /* ---- đấu với chuyên viên ---- */
  function caroAI(k, so) {
    const s = STAFF.find((z) => z.k === k); so = so || 1;
    const B = khung('Cờ caro', `Đấu với ${s.ten} · cấp ${s.cap}`, caroMenu);
    const toi = 'x', may = 'o', mayDau = so % 2 === 0;
    B.innerHTML = `<div class="cbar"><div class="pl x" id="pX"><i>X</i><div><b>Bạn</b><small>Quân X</small></div></div><div class="sc" id="sc"></div>
      <div class="pl o" id="pO"><div style="text-align:right"><b>${s.ten}</b><small>${s.cap} · quân O</small></div><i>${O.av[k] ? `<img src="${O.av[k]}" alt="">` : 'O'}</i></div></div>
      <div class="say" id="say">${s.chao}</div><div class="bwrap" id="bw"></div><div class="st" id="st"></div>`;
    const rec = LS.get(RECK, {}); rec[k] = rec[k] || { w: 0, l: 0 }; $('sc').textContent = `${rec[k].w} : ${rec[k].l}`;
    let over = false, busy = false;
    const say = (t) => { $('say').textContent = t; };
    const turn = (who) => { $('pX').classList.toggle('on', who === toi); $('pO').classList.toggle('on', who === may); $('st').textContent = who === toi ? 'Lượt của bạn' : `${s.ten} đang nghĩ…`; };
    const bd = Board($('bw'), (i) => { if (over || busy) return; play(i, toi); if (!over) machine(); });
    cleanup = () => bd.stop();
    function play(i, p) { const b = bd.b.slice(); b[i] = p; const w = line5(b, i, p); bd.set({ b, last: i, win: w }); beep(p === toi ? 520 : 400, .05);
      if (w || !b.includes(null)) end(w ? p : null); }
    function machine() { busy = true; turn(may); later(() => { const b = bd.b.slice(), t0 = performance.now(); const i = aiMove(b, may, k); later(() => { play(i, may); busy = false; if (!over) turn(toi); }, Math.max(0, (k === 'de' ? 450 : 600) - (performance.now() - t0))); }, 60); }
    function end(who) {
      over = true; const r = LS.get(RECK, {}); r[k] = r[k] || { w: 0, l: 0 }; if (who === toi) r[k].w++; else if (who === may) r[k].l++; LS.set(RECK, r); $('sc').textContent = `${r[k].w} : ${r[k].l}`;
      say(who === toi ? s.thua : who === may ? s.thang : 'Hòa rồi, ván sau phân thắng bại nhé!'); $('st').textContent = '';
      if (who === toi) [660, 880, 1100].forEach((f, n) => later(() => beep(f, .12), n * 120)); else if (who === may) beep(220, .3, 'triangle');
      later(() => { const d = document.createElement('div'); d.className = 'over';
        d.innerHTML = `<h3>${who === toi ? 'Bạn thắng!' : who === may ? `${s.ten} thắng` : 'Hòa'}</h3><p>${who === toi ? `Bạn đã thắng ${s.ten} (cấp ${s.cap}).` : 'Thử lại nhé, ván sau bạn đi ' + (mayDau ? 'trước.' : 'sau.')}</p>
          <div class="row"><button class="btn" id="aN">Ván mới</button><button class="btn gh" id="aD">Đổi đối thủ</button></div>`;
        $('bw').appendChild(d); $('aN').onclick = () => caroAI(k, so + 1); $('aD').onclick = caroMenu; }, 900);
    }
    if (mayDau) machine(); else turn(toi);
  }

  /* ---- đấu với bạn (qua máy chủ) ---- */
  const TENK = 'ptn_ten', VANK = 'ptn_caro_van';
  async function api(body) {
    try { const r = await fetch(O.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) return { loi: j.loi || 'Không kết nối được máy chủ. Thử lại nhé.', mat: j.mat, van: j.van }; return j; }
    catch (e) { return { loi: 'Mất kết nối mạng. Kiểm tra mạng rồi thử lại nhé.', mang: true }; }
  }
  const linkVan = (id) => location.origin + '/van-phong-3d/?caro=' + id;
  function banTao() {
    const B = khung('Rủ bạn đấu cờ caro', 'Tạo ván rồi gửi đường link cho bạn', caroMenu);
    B.innerHTML = `<div class="card"><div class="lbl" style="margin-top:0">Tên của bạn (hiện cho đối thủ thấy)</div><input class="in" id="bTen" maxlength="24" placeholder="Ví dụ: Anh Tuấn" value="${esc(LS.get(TENK, ''))}">
      <div class="row"><button class="btn" id="bTao">Tạo ván & lấy link mời</button></div><div class="msg" id="bM"></div></div>
      <div class="card" style="margin-top:12px"><div class="lbl" style="margin-top:0">Bạn đã có mã ván? Nhập mã để vào</div><div style="display:flex;gap:8px"><input class="in" id="bMa" maxlength="6" placeholder="Mã 6 ký tự" style="text-transform:uppercase;letter-spacing:3px"><button class="btn gh" id="bVao" style="flex:none">Vào</button></div></div>`;
    $('bTao').onclick = async () => { const ten = $('bTen').value.trim(); LS.set(TENK, ten); $('bTao').disabled = true; $('bM').textContent = '';
      const j = await api({ hanh_dong: 'tao', ten }); $('bTao') && ($('bTao').disabled = false);
      if (j.loi) { if ($('bM')) $('bM').textContent = j.loi; return; } const v = LS.get(VANK, {}); v[j.id] = j.tok; LS.set(VANK, v); banChoi(j.id, j.van); };
    $('bVao').onclick = () => { const ma = $('bMa').value.trim().toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(ma)) { $('bM').textContent = 'Mã ván gồm 6 ký tự.'; return; } LS.set(TENK, $('bTen').value.trim()); banMoi(ma); };
  }
  async function banMoi(id) {
    const tok = LS.get(VANK, {})[id];
    if (tok) { khung('Cờ caro', 'Đang vào ván…', caroMenu); const j = await api({ hanh_dong: 'vao', id, tok }); if (!j.loi) return banChoi(id, j.van); }
    const B = khung('Lời mời đấu cờ caro', 'Bạn của bạn đang chờ ở Phòng Trải nghiệm DBV', caroMenu);
    B.innerHTML = `<div class="card" style="text-align:center"><div class="lbl" style="margin-top:0">Mã ván</div><div class="code">${esc(id)}</div>
      <div class="lbl" style="text-align:left">Tên của bạn</div><input class="in" id="mTen" maxlength="24" placeholder="Ví dụ: Chị Hoa" value="${esc(LS.get(TENK, ''))}">
      <div class="row"><button class="btn" id="mVao">Vào đấu ngay</button></div><div class="msg" id="mM"></div></div>`;
    $('mVao').onclick = async () => { const ten = $('mTen').value.trim(); LS.set(TENK, ten); $('mVao').disabled = true; const j = await api({ hanh_dong: 'vao', id, ten });
      if (j.loi) { if ($('mVao')) { $('mVao').disabled = false; $('mM').textContent = j.loi; } return; } const v = LS.get(VANK, {}); v[id] = j.tok; LS.set(VANK, v); banChoi(id, j.van); };
  }
  function banChoi(id, van0) {
    const tok = LS.get(VANK, {})[id], toi = van0.ben, ban = toi === 'x' ? 'o' : 'x';
    const B = khung('Cờ caro', `Ván ${id} · ${toi === 'x' ? 'bạn cầm X' : 'bạn cầm O'}`, caroMenu);
    B.innerHTML = `<div class="cbar"><div class="pl ${toi}" id="pT"><i>${toi.toUpperCase()}</i><div><b>Bạn</b><small id="tT"></small></div></div><div class="sc" id="sc"></div>
      <div class="pl ${ban}" id="pB"><div style="text-align:right"><b id="nB"></b><small id="tB"></small></div><i>${ban.toUpperCase()}</i></div></div>
      <div id="shr"></div><div class="bwrap" id="bw"></div><div class="st" id="st"></div>`;
    let V = van0, sending = false, overShown = 0;
    const bd = Board($('bw'), async (i) => {
      if (sending || !V.du || V.kq || V.luot !== toi) { if (!V.du) toast('Chờ bạn của bạn vào ván đã nhé'); else if (V.luot !== toi && !V.kq) toast('Chưa tới lượt của bạn'); return; }
      sending = true; const b = bd.b.slice(); b[i] = toi; bd.set({ b, last: i }); beep(520, .05); $('st').textContent = 'Đang gửi nước đi…';
      const j = await api({ hanh_dong: 'di', id, tok, o: i }); sending = false;
      if (j.loi) { toast(j.loi); if (j.van) apply(j.van); else apply(V, true); return; } apply(j.van); soon();
    });
    cleanup = () => bd.stop();
    function shareBox() {
      const S = $('shr'); if (!S) return;
      if (V.du) { S.innerHTML = ''; return; }
      const url = linkVan(id);
      S.innerHTML = `<div class="card" style="margin-bottom:10px;text-align:center"><b style="color:#FFE7A3">Gửi link này cho bạn để vào đấu</b><div class="share"><code>${esc(url)}</code><button class="btn" id="sC">Sao chép</button></div>
        <div class="row" style="margin-top:8px">${navigator.share ? '<button class="btn gh" id="sS">Chia sẻ qua Zalo, Messenger…</button>' : ''}</div><div style="font-size:12.5px;color:#9fcdb6;margin-top:6px">Hoặc đọc mã ván cho bạn: <b style="color:#FFE7A3;letter-spacing:2px">${id}</b></div></div>`;
      $('sC').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Đã sao chép đường link'); } catch (e) { toast('Không sao chép được, hãy chọn và sao chép thủ công'); } };
      if ($('sS')) $('sS').onclick = async () => { try { await navigator.share({ title: 'Đấu cờ caro với mình nhé!', text: `${V.ten[toi] || 'Bạn của bạn'} mời bạn đấu cờ caro ở Phòng Trải nghiệm DBV.`, url }); } catch (e) { /* bỏ qua */ } };
    }
    function apply(v, force) {
      const moiVan = V && v.van !== V.van; V = v;
      bd.set({ b: Array.from(v.b, (c) => (c === '.' ? null : c)), last: v.cuoi, win: v.thang });
      $('nB').textContent = v.ten[ban] || (v.du ? 'Bạn của bạn' : 'Đang chờ…'); $('sc').textContent = `${v.diem[toi]} : ${v.diem[ban]}`;
      const onl = v.co_mat ? v.co_mat[ban] : true;
      $('tB').textContent = !v.du ? 'Chưa vào ván' : onl ? 'Quân ' + ban.toUpperCase() : 'Đang tạm rời ván'; $('tT').textContent = 'Quân ' + toi.toUpperCase();
      $('pT').classList.toggle('on', v.du && !v.kq && v.luot === toi); $('pB').classList.toggle('on', v.du && !v.kq && v.luot === ban);
      $('st').textContent = !v.du ? 'Đang chờ bạn của bạn mở link…' : v.kq ? '' : v.luot === toi ? 'Lượt của bạn' : `Chờ ${v.ten[ban] || 'bạn của bạn'} đánh…`;
      shareBox();
      const ex = $('bw').querySelector('.over'); if (ex && (!v.kq || moiVan)) ex.remove();
      if (v.kq && overShown !== v.van) { overShown = v.van; const winMe = v.kq === toi;
        if (winMe) [660, 880, 1100].forEach((f, n) => later(() => beep(f, .12), n * 120)); else if (v.kq !== 'hoa') beep(220, .3, 'triangle');
        later(() => { if (!V.kq || $('bw').querySelector('.over')) return; const d = document.createElement('div'); d.className = 'over';
          d.innerHTML = `<h3>${winMe ? 'Bạn thắng!' : v.kq === 'hoa' ? 'Hòa' : `${esc(v.ten[ban] || 'Bạn của bạn')} thắng`}</h3><p>Tỉ số ${v.diem[toi]} : ${v.diem[ban]} · ${winMe ? 'ván sau bạn của bạn đi trước' : 'ván sau bạn đi trước'}</p><div class="row"><button class="btn" id="bN">Ván mới</button><button class="btn gh" id="bR">Thoát</button></div>`;
          $('bw').appendChild(d); $('bN').onclick = async () => { $('bN').disabled = true; const j = await api({ hanh_dong: 'moi', id, tok }); if (j.loi) { toast(j.loi); if ($('bN')) $('bN').disabled = false; } else { apply(j.van); soon(); } }; $('bR').onclick = caroMenu; }, 700); }
      if (moiVan && !v.kq) toast(`Ván ${v.van} bắt đầu · ${v.luot === toi ? 'bạn đi trước' : 'bạn của bạn đi trước'}`);
      if (!force && v.du && !v.kq && v.luot === toi && v.cuoi >= 0 && Array.from(v.b).filter((c) => c !== '.').length > 0) beep(400, .05);
    }
    // hỏi lại máy chủ: đang chờ đối thủ thì hỏi nối tiếp (mỗi lần mất ~0,5 giây), tới lượt mình thì 4 giây một lần.
    // Chỉ một yêu cầu chạy tại một thời điểm; bỏ những trả lời cũ hơn bàn cờ đang có.
    let fails = 0, lastAct = Date.now(), busyP = false;
    const tick = async () => {
      if (!pollT || busyP) return; if (document.hidden) { pollT.t = setTimeout(tick, 3000); return; }
      busyP = true; const j = await api({ hanh_dong: 'xem', id, tok, ver: V.ver }); busyP = false; if (!pollT) return;
      if (j.loi) { fails++; if (j.mat) { $('st').textContent = j.loi; return; } }
      else { fails = 0; if (j.giong) { if (j.co_mat && V.co_mat && j.co_mat[ban] !== V.co_mat[ban]) { V.co_mat = j.co_mat; apply(V, true); } } else if (!sending && j.van.ver > V.ver) { lastAct = Date.now(); apply(j.van); } }
      const myTurn = V.du && !V.kq && V.luot === toi, quiet = Date.now() - lastAct;
      const ms = fails ? Math.min(10000, 1500 * fails) : myTurn ? 4000 : !V.du ? 1000 : quiet < 90000 ? 150 : quiet < 600000 ? 1500 : 5000;
      pollT.t = setTimeout(tick, ms);
    };
    apply(V, true); pollT = { t: setTimeout(tick, 600), kick() { clearTimeout(this.t); if (!busyP) this.t = setTimeout(tick, 50); } };
    const soon = () => { lastAct = Date.now(); if (pollT) pollT.kick(); };
  }

  /* ======================= LẬT THẺ BẢO HIỂM ======================= */
  const PROD = [
    { k: 'oto', ten: 'Vật chất ô tô', c: '#0B6E48', p: 'xe', d: 'M7 31v-6l4-8.5h19l6.5 8.5H40c1 0 1.5.7 1.5 1.5V31M7 31h4m6 0h14m6 0h4.5M11 25h30M17 17v8', o: '<circle cx="14" cy="31" r="3.6"/><circle cx="34" cy="31" r="3.6"/>' },
    { k: 'tnds', ten: 'TNDS bắt buộc xe', c: '#2E9CDB', p: 'xe', d: 'M24 7l13 5v10c0 8.5-5.6 14-13 18-7.4-4-13-9.5-13-18V12zM18 24l4.5 4.5L31 19' },
    { k: 'xemay', ten: 'Xe máy', c: '#E8740A', p: 'xe', d: 'M12 32l7-11h9l7 11M28 21l2.5-6h5M17 21h-5', o: '<circle cx="12" cy="32" r="5.5"/><circle cx="36" cy="32" r="5.5"/>' },
    { k: 'otodien', ten: 'Ô tô điện', c: '#12A2A0', p: 'xe', d: 'M26 6l-10 15h8l-3 13 11-16h-8l2-12zM10 40h28' },
    { k: 'suckhoe', ten: 'Sức khỏe', c: '#E9536F', p: 'suckhoe', d: 'M24 39S10 30.5 10 20.5a7.5 7.5 0 0 1 14-3.8 7.5 7.5 0 0 1 14 3.8C38 30.5 24 39 24 39zM14 24h6l2-4 4 8 2-4h6' },
    { k: 'tainan', ten: 'Tai nạn con người', c: '#D6455D', p: 'suckhoe', d: 'M12.4 30.5l18-18a5.7 5.7 0 0 1 8 8l-18 18a5.7 5.7 0 0 1-8-8zM19 23l8 8', o: '<circle cx="22" cy="26" r="1" fill="#fff"/><circle cx="26" cy="22" r="1" fill="#fff"/>' },
    { k: 'dulich', ten: 'Du lịch', c: '#4C6EF5', p: 'suckhoe', d: 'M8 29l13-4 9-12c1.2-1.6 3.6-.9 3.4 1L31 26l9 3v3l-10-1-3 7h-3l1.5-7.5L9 32z' },
    { k: 'nha', ten: 'Nhà tư nhân', c: '#B8925A', p: 'taisan', d: 'M7 24L24 10l17 14M12 21v17h24V21M21 38v-9h6v9' },
    { k: 'chayno', ten: 'Cháy nổ', c: '#E8452C', p: 'taisan', d: 'M24 40c-6.6 0-11-4.6-11-10.5 0-6.8 5.6-9.6 6.8-16.5 4 3 6 6.2 6 10 1.8-1 3-3 3.2-5 4 3.2 6 7.6 6 11.5C35 35.4 30.6 40 24 40z' },
    { k: 'doanhnghiep', ten: 'Tài sản doanh nghiệp', c: '#7A5AF8', p: 'taisan', d: 'M7 39V23l8 5v-5l8 5v-5l8 5V11h7v28zM12 33h3m5 0h3m5 0h3' },
    { k: 'xaydung', ten: 'Xây dựng – lắp đặt', c: '#F59E0B', p: 'taisan', d: 'M8 33h32M11 33a13 13 0 0 1 26 0M20.5 20.5V15h7v5.5M14 38h20' },
    { k: 'maymoc', ten: 'Máy móc thiết bị', c: '#64748B', p: 'taisan', d: 'M24 12v-4m0 32v-4m12-12h4M8 24h4m20.5-8.5l2.8-2.8M12.7 35.3l2.8-2.8m17 0l2.8 2.8M12.7 12.7l2.8 2.8', o: '<circle cx="24" cy="24" r="8.5"/><circle cx="24" cy="24" r="3"/>' },
    { k: 'hanghoa', ten: 'Hàng hóa vận chuyển', c: '#0F766E', p: 'hanghoa', d: 'M8 16l16-8 16 8v16l-16 8-16-8zM8 16l16 8 16-8M24 24v16M16 12l16 8' },
    { k: 'tau', ten: 'Thân tàu thủy', c: '#1554F0', p: 'hanghoa', d: 'M6 29h36l-5 8H11zM14 29v-8h20v8M24 21v-9l7 4-7 3M6 42c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2 3 2 6 2' },
    { k: 'trachnhiem', ten: 'Trách nhiệm công cộng', c: '#344054', p: 'congtrinh', d: 'M24 8v30M15 38h18M10 14h28M10 14l-5 10a5 5 0 0 0 10 0zM38 14l-5 10a5 5 0 0 0 10 0z' }];
  const PHONG = { xe: 'Phòng Xe cơ giới', suckhoe: 'Phòng Sức khỏe', taisan: 'Phòng Tài sản – Xây dựng', hanghoa: 'Phòng Hàng hóa', congtrinh: 'Phòng Trách nhiệm' };
  function svgIc(p, size) { return `<svg viewBox="0 0 48 48" ${size ? `width="${size}" height="${size}"` : ''} fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${p.d}"/>${p.o || ''}</svg>`; }
  const LV = { de: { ten: 'Dễ', cap: 6, cols: [4, 3] }, tb: { ten: 'Trung bình', cap: 10, cols: [5, 4] }, kho: { ten: 'Khó', cap: 15, cols: [6, 5] } };
  const MEMK = 'ptn_latthe';
  function memMenu() {
    const B = khung('Lật thẻ bảo hiểm', 'Lật 2 thẻ mỗi lượt · ghép đúng cặp sản phẩm bảo hiểm', menu), rec = LS.get(MEMK, {});
    B.innerHTML = `<div class="tiles">${Object.entries(LV).map(([k, l]) => { const r = rec[k];
      return `<button class="tile" data-k="${k}"><span class="lv ${k === 'de' ? 'de' : k === 'tb' ? 'tb' : 'ct'}">${l.ten}</span><b>${l.cap} cặp thẻ</b><span>${l.cap * 2} thẻ · ${k === 'de' ? 'làm quen cách chơi' : k === 'tb' ? 'cần nhớ tốt hơn' : 'đủ ' + PROD.length + ' sản phẩm, thử thách trí nhớ'}</span><small>${r ? `Kỷ lục: ${r.m} lượt · ${r.s} giây` : 'Chưa có kỷ lục'}</small></button>`; }).join('')}</div>
      <p style="text-align:center;font-size:12.5px;color:#9fcdb6;margin:12px 0 0">Mỗi thẻ là một sản phẩm bảo hiểm của DBV. Chơi xong, bấm vào sản phẩm để hỏi chuyên viên phòng phụ trách.</p>`;
    B.querySelectorAll('.tile[data-k]').forEach((t) => (t.onclick = () => mem(t.dataset.k)));
  }
  function mem(k) {
    const L = LV[k], B = khung('Lật thẻ bảo hiểm', `Cấp ${L.ten} · tìm ${L.cap} cặp`, memMenu);
    const pick = PROD.slice().sort(() => Math.random() - .5).slice(0, L.cap);
    const deck = pick.concat(pick).map((p, i) => ({ p, i })); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const narrow = (body.clientWidth || 600) < 480, cols = L.cols[narrow ? 1 : 0], rows = Math.ceil(deck.length / cols);
    const availH = Math.max(320, (window.innerHeight || 800) - (narrow ? 250 : 270)), cardW = Math.min(118, (availH - (rows - 1) * 8) / rows * .75);
    const mw = Math.min(body.clientWidth || 600, cols * cardW + (cols - 1) * 8);
    const fs = cardW < 64 ? 9 : cardW < 80 ? 10.5 : 12;
    B.innerHTML = `<div class="mst"><span>Lượt: <b id="mL">0</b></span><span>Đã ghép: <b id="mD">0</b>/${L.cap}</span><span>Thời gian: <b id="mT">0</b> giây</span></div>
      <div class="grid" id="mg" style="grid-template-columns:repeat(${cols},1fr);--mw:${Math.round(mw)}px;--g:8px;--fs:${fs}px;--r:${cardW < 70 ? 9 : 12}px">${deck.map((d, n) => `<button class="mc" data-n="${n}" aria-label="Thẻ ${n + 1}"><span class="fl"><span class="ba">${O.logo ? `<em><img src="${O.logo}" alt=""></em>` : '<b style="color:#F6C453">DBV</b>'}</span><span class="fa"><span class="ic" style="--c:${d.p.c}">${svgIc(d.p)}</span><b>${d.p.ten}</b></span></span></button>`).join('')}</div>`;
    let open = [], lock = false, luot = 0, xong = 0, t0 = 0, tick = null;
    const els = Array.from(B.querySelectorAll('.mc'));
    cleanup = () => clearInterval(tick);
    els.forEach((el) => (el.onclick = () => {
      if (lock || el.classList.contains('up') || el.classList.contains('ok')) return;
      if (!t0) { t0 = Date.now(); tick = setInterval(() => { const t = $('mT'); if (t) t.textContent = Math.floor((Date.now() - t0) / 1000); }, 500); }
      el.classList.add('up'); open.push(el); beep(620, .03);
      if (open.length < 2) return;
      luot++; $('mL').textContent = luot; lock = true; const [a, b] = open; open = [];
      if (deck[a.dataset.n].p.k === deck[b.dataset.n].p.k) {
        later(() => { a.classList.add('ok'); b.classList.add('ok'); a.classList.remove('up'); b.classList.remove('up'); xong++; $('mD').textContent = xong; beep(880, .1); lock = false; if (xong === L.cap) done(); }, 380);
      } else later(() => { a.classList.add('bad'); b.classList.add('bad'); later(() => { [a, b].forEach((e) => e.classList.remove('up', 'bad')); lock = false; }, 380); }, 650);
    }));
    function done() {
      clearInterval(tick); const s = Math.max(1, Math.round((Date.now() - t0) / 1000)); const r = LS.get(MEMK, {}), old = r[k];
      const ky = !old || luot < old.m || (luot === old.m && s < old.s); if (ky) { r[k] = { m: luot, s }; LS.set(MEMK, r); }
      [660, 880, 1100, 1320].forEach((f, n) => later(() => beep(f, .12), n * 110));
      later(() => {
        const B2 = khung('Hoàn thành!', `Cấp ${L.ten} · ${luot} lượt · ${s} giây${ky ? ' · kỷ lục mới trên máy này' : ''}`, memMenu);
        const toiUu = L.cap; const sao = luot <= toiUu * 1.4 ? 3 : luot <= toiUu * 2 ? 2 : 1;
        B2.innerHTML = `<div style="text-align:center;font-size:34px;letter-spacing:6px;color:#F6C453">${'★'.repeat(sao)}<span style="color:rgba(255,255,255,.2)">${'★'.repeat(3 - sao)}</span></div>
          <div class="row"><button class="btn" id="rA">Chơi lại</button>${k !== 'kho' ? `<button class="btn gh" id="rK">Thử cấp ${k === 'de' ? 'Trung bình' : 'Khó'}</button>` : ''}</div>
          <div class="lbl" style="text-align:center;margin-top:16px">Các sản phẩm bạn vừa ghép — bấm để hỏi chuyên viên</div><div class="plist">${pick.map((p) => `<div class="pi"><span class="ic" style="--c:${p.c}">${svgIc(p)}</span><div><b>Bảo hiểm ${p.ten.replace(/^Bảo hiểm /, '')}</b>${PHONG[p.p]}</div>${O.go ? `<button data-p="${p.p}">Tìm hiểu</button>` : ''}</div>`).join('')}</div>`;
        $('rA').onclick = () => mem(k); if ($('rK')) $('rK').onclick = () => mem(k === 'de' ? 'tb' : 'kho');
        B2.querySelectorAll('.pi button').forEach((b) => (b.onclick = () => { const p = b.dataset.p; dong(); O.go(p); }));
      }, 700);
    }
  }

  /* ======================= MỞ ======================= */
  function mo(man, o) {
    O = Object.assign({}, O, o || {}); O.av = Object.assign({}, O.av, (o && o.av) || {});
    ensure(); ov.classList.add('open'); window.__ptnOpen = true;
    if (man === 'caro') caroMenu(); else if (man === 'latthe') memMenu(); else if (man === 'moi' && o && o.id) banMoi(String(o.id).toUpperCase()); else menu();
  }
  window.PTN = { mo, dong, _ai: { aiMove, line5, N } };
})();
