/* ============================================================================
   DBV247 — ĐO LƯỜNG CHUYỂN ĐỔI (GA4 · Google Ads · Facebook Pixel)
   ----------------------------------------------------------------------------
   File này gắn một lần cho toàn bộ website. KHÔNG sửa code cũ của từng trang.

   Cách hoạt động: mọi form trên site đều gửi lead bằng lệnh fetch('/') tới
   Netlify Forms. File này "đứng chờ" ở đó, và mỗi khi có một lead gửi đi
   thành công thì báo cho Google/Facebook biết. Vì việc kiểm tra số điện thoại
   đã chạy TRƯỚC lệnh gửi, nên chỉ lead hợp lệ mới được tính.

   ===========  CẦN ĐIỀN 3 MÃ SỐ BÊN DƯỚI KHI CÓ TÀI KHOẢN  ===================
   Chưa điền cũng không sao — phần GA4 vẫn chạy bình thường ngay từ bây giờ.
   ============================================================================ */

var DBV_CAUHINH = {

  // (1) Google Ads — lấy trong Google Ads > Mục tiêu > Chuyển đổi
  //     Dạng: 'AW-1234567890'  và  'AbCdEfGhIj'
  googleAdsId:        '',      // ← điền mã tài khoản Google Ads
  googleAdsNhanLead:  '',      // ← điền nhãn chuyển đổi "gửi form"
  googleAdsNhanGoi:   '',      // ← điền nhãn chuyển đổi "bấm gọi" (không bắt buộc)

  // (2) Facebook Pixel — lấy trong Trình quản lý sự kiện Facebook
  //     Dạng: '1234567890123456'
  facebookPixelId:    '',      // ← điền mã Pixel

  // (3) Bật/tắt ghi log ra Console để kiểm tra khi cần
  batCheDoKiemTra:    false
};

/* ========================================================================== */
/*  Từ đây trở xuống KHÔNG cần sửa                                            */
/* ========================================================================== */
(function () {
  'use strict';

  function log() {
    if (DBV_CAUHINH.batCheDoKiemTra && window.console) {
      console.log.apply(console, ['[DBV-đo-lường]'].concat([].slice.call(arguments)));
    }
  }

  /* ---------- Bảo đảm gtag tồn tại, kể cả khi trang chưa gắn GA4 ---------- */
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function () { window.dataLayer.push(arguments); };
  }

  /* ---------- Gửi sự kiện đi đúng đường ----------------------------------
     GA4 của site được nạp QUA GTM chứ không gắn thẳng vào trang. Trong tình
     huống đó, lệnh gtag('event', ...) không tới được GA4 — đã kiểm chứng:
     báo cáo Thời gian thực chỉ thấy page_view, session_start, first_visit,
     còn click_phone và generate_lead thì không bao giờ xuất hiện.

     Đường đúng là đẩy vào dataLayer để GTM bắt được, rồi GTM chuyển tiếp
     sang GA4. Vẫn gọi thêm gtag() vì Google Ads được nạp trực tiếp bởi
     chính file này, không đi qua GTM.                                      */
  function guiSuKien(ten, thamSo) {
    var data = thamSo || {};

    // (1) Cho GTM → GA4
    var payload = { event: ten };
    for (var k in data) {
      if (Object.prototype.hasOwnProperty.call(data, k)) payload[k] = data[k];
    }
    window.dataLayer.push(payload);

    // (2) Cho Google Ads (nếu đã điền mã) — không ảnh hưởng nếu chưa có
    gtag('event', ten, data);

    log('SỰ KIỆN →', ten, data);
  }

  /* ---------- Nạp Google Ads (chỉ khi đã điền mã) ---------- */
  if (DBV_CAUHINH.googleAdsId) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + DBV_CAUHINH.googleAdsId;
    document.head.appendChild(s);
    gtag('config', DBV_CAUHINH.googleAdsId);
    log('Đã nạp Google Ads:', DBV_CAUHINH.googleAdsId);
  }

  /* ---------- Nạp Facebook Pixel (chỉ khi đã điền mã) ---------- */
  if (DBV_CAUHINH.facebookPixelId) {
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', DBV_CAUHINH.facebookPixelId);
    fbq('track', 'PageView');
    log('Đã nạp Facebook Pixel:', DBV_CAUHINH.facebookPixelId);
  }

  function fb(tenSuKien, thamSo) {
    if (typeof window.fbq === 'function') fbq('track', tenSuKien, thamSo || {});
  }

  /* ====================================================================== */
  /*  0. NGUỒN KHÁCH — khách này đến từ đâu?                                */
  /*     ------------------------------------------------------------------ */
  /*     Vấn đề đang giải quyết: lead đổ về CRM chỉ có số điện thoại, không  */
  /*     biết khách đến từ quảng cáo Google, từ tìm kiếm tự nhiên hay từ     */
  /*     Facebook. Không biết nguồn thì không tính được chi phí thật cho mỗi */
  /*     lead, cũng không biết từ khoá nào ra khách.                         */
  /*                                                                        */
  /*     Cách làm: đọc tham số trên URL ngay khi khách vào site, cất vào     */
  /*     localStorage, rồi gắn kèm vào mọi form khách gửi sau đó — kể cả khi */
  /*     khách đã đi qua nhiều trang hoặc quay lại sau vài ngày.             */
  /*                                                                        */
  /*     Mô hình quy công: LẦN CHẠM GẦN NHẤT CÓ NGUỒN (last non-direct).     */
  /*     Chọn mô hình này để số liệu khớp với cách Google Ads và GA4 tính,   */
  /*     nhờ vậy đối chiếu ba nơi không bị lệch.                             */
  /* ====================================================================== */

  var KHOA_LUU_NGUON = 'dbv_nguon_khach';
  var SO_NGAY_GIU_NGUON = 90;          // bằng cửa sổ quy công của Google Ads

  /* Các máy tìm kiếm — để phân biệt "tìm kiếm tự nhiên" với "trang giới thiệu" */
  var MAY_TIM_KIEM = /(^|\.)(google|bing|yahoo|duckduckgo|coccoc|yandex|baidu|naver)\./i;

  function tenMienGioiThieu() {
    try {
      if (!document.referrer) return '';
      var h = new URL(document.referrer).hostname;
      return (h === location.hostname) ? '' : h;   // bỏ qua điều hướng nội bộ
    } catch (e) { return ''; }
  }

  /* Đọc tham số nguồn trên URL. Trả về null nếu URL không có tham số nào. */
  function docNguonTrenURL() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return null; }

    var kq = {}, coThamSo = false;

    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']
      .forEach(function (k) {
        var v = q.get(k);
        if (v) { kq[k] = v.slice(0, 150); coThamSo = true; }
      });

    /* gclid là của Google Ads. Trên iOS, Google thay bằng gbraid/wbraid khi
       không có quyền theo dõi — gộp chung một chỗ cho đỡ phải nhớ ba tên. */
    var gclid = q.get('gclid') || q.get('gbraid') || q.get('wbraid');
    if (gclid) { kq.gclid = gclid.slice(0, 150); coThamSo = true; }

    /* Mã click của Facebook (fbclid — gắn cả vào link bài đăng thường, không
       chỉ quảng cáo) và TikTok Ads (ttclid). Giữ lại để sau này gửi kết quả
       chốt đơn ngược về nền tảng (Conversions API / Events API). */
    var fbclid = q.get('fbclid');
    if (fbclid) { kq.fbclid = fbclid.slice(0, 200); coThamSo = true; }
    var ttclid = q.get('ttclid');
    if (ttclid) { kq.ttclid = ttclid.slice(0, 200); coThamSo = true; }

    if (!coThamSo) return null;

    /* Khách bấm quảng cáo nhưng chưa chắc đã gắn UTM — điền mặc định để
       không bao giờ có lead thiếu nguồn. */
    if (kq.gclid && !kq.utm_source) { kq.utm_source = 'google'; kq.utm_medium = 'cpc'; }
    if (kq.ttclid && !kq.utm_source) { kq.utm_source = 'tiktok'; kq.utm_medium = 'cpc'; }
    if (kq.fbclid && !kq.utm_source) { kq.utm_source = 'facebook'; kq.utm_medium = 'mang-xa-hoi'; }

    kq['trang-vao-dau']    = location.pathname;
    kq['nguon-gioi-thieu'] = tenMienGioiThieu();
    return kq;
  }

  /* Không có tham số trên URL thì suy ra nguồn từ trang giới thiệu. */
  function suyRaNguon() {
    var tenMien = tenMienGioiThieu();
    if (!tenMien) {
      return {
        utm_source: '(truc-tiep)',
        utm_medium: '(khong-xac-dinh)',
        'trang-vao-dau': location.pathname,
        'nguon-gioi-thieu': ''
      };
    }
    /* Đến từ mạng xã hội mà không có tham số (link trong bio, bình luận…). */
    var mxh = /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com|instagram\.com)$/i.test(tenMien) ? 'facebook'
            : /(^|\.)(tiktok\.com|tiktokv\.com)$/i.test(tenMien) ? 'tiktok' : '';
    if (mxh) {
      return { utm_source: mxh, utm_medium: 'mang-xa-hoi', 'trang-vao-dau': location.pathname, 'nguon-gioi-thieu': tenMien };
    }
    return {
      utm_source: tenMien,
      utm_medium: MAY_TIM_KIEM.test(tenMien) ? 'tim-kiem-tu-nhien' : 'trang-gioi-thieu',
      'trang-vao-dau': location.pathname,
      'nguon-gioi-thieu': tenMien
    };
  }

  function luuNguon(nguon) {
    try {
      localStorage.setItem(KHOA_LUU_NGUON, JSON.stringify({ d: nguon, t: Date.now() }));
    } catch (e) { /* trình duyệt chặn localStorage — bỏ qua, lead vẫn gửi được */ }
  }

  function layNguon() {
    try {
      var raw = localStorage.getItem(KHOA_LUU_NGUON);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.t || !o.d) return null;
      if (Date.now() - o.t > SO_NGAY_GIU_NGUON * 86400000) {
        localStorage.removeItem(KHOA_LUU_NGUON);   // quá hạn quy công
        return null;
      }
      return o.d;
    } catch (e) { return null; }
  }

  /* Chạy ngay khi nạp trang.
     - Có tham số trên URL  → ghi đè (đây là "lần chạm gần nhất có nguồn").
     - Không có, và chưa lưu gì → suy ra từ trang giới thiệu.
     - Không có, nhưng đã lưu rồi → giữ nguyên, không đè bằng "(truc-tiep)". */
  (function ghiNhanNguon() {
    var nguonMoi = docNguonTrenURL();
    if (nguonMoi) { luuNguon(nguonMoi); log('NGUỒN (từ URL) →', nguonMoi); return; }
    if (!layNguon()) { var n = suyRaNguon(); luuNguon(n); log('NGUỒN (suy ra) →', n); }
  })();

  /* Đổi nguồn đang lưu thành chuỗi để nối vào body của form. */
  function chuoiThamSoNguon() {
    var n = layNguon();
    if (!n) return '';
    var s = '';
    for (var k in n) {
      if (Object.prototype.hasOwnProperty.call(n, k) && n[k]) {
        s += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(n[k]);
      }
    }
    return s;
  }

  /* ── Cộng tác viên giới thiệu ─────────────────────────────────────────
     Khách vào site bằng link /r/<MÃ> thì hàm máy chủ ctv-ref.js đặt cookie
     dbv_ctv ở cấp tên miền, sống 30 ngày. Mọi lead gửi đi sau đó — ở bất kỳ
     trang sản phẩm nào — đều gắn kèm mã đó.

     GIAI ĐOẠN 1 CHỈ TRẢ HOA HỒNG CHO TNDS. Mã gắn vào lead sản phẩm khác là
     để NHÌN THẤY và ĐO, chưa sinh hoa hồng. Đo một mùa rồi mới quyết có mở
     rộng phạm vi hay không — hứa trước rồi rút lại là cách nhanh nhất làm mất
     lòng tin của cộng tác viên.

     Netlify Forms CHỈ lưu những trường đã khai trong thẻ <form> ẩn. Thêm
     trường ở đây mà quên khai trong form là dữ liệu bị bỏ lặng lẽ. */

  var COOKIE_CTV = 'dbv_ctv';

  function docCookieCtv() {
    try {
      var m = document.cookie.match(/(?:^|; )dbv_ctv=([^;]*)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  function chuanHoaMaCtv(v) {
    return String(v || '').toUpperCase()
      .replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g, '').slice(0, 4);
  }

  function chuoiThamSoCtv(bodyHienTai) {
    /* Trang cấp đơn TNDS tự gắn ma-ctv vào payload của nó, và ở đó khách có
       thể đã SỬA mã trong ô "Mã giới thiệu". Nối thêm một lần nữa ở đây sẽ
       đè mã khách tự nhập bằng mã trong cookie — sai người nhận đơn. */
    if (String(bodyHienTai || '').indexOf('ma-ctv=') !== -1) return '';

    var ma = '';
    var nguon = '';
    try {
      var q = chuanHoaMaCtv(new URLSearchParams(location.search).get('ctv'));
      if (q) { ma = q; nguon = 'tham_so_url'; }
    } catch (e) {}
    if (!ma) {
      var c = chuanHoaMaCtv(docCookieCtv());
      if (c) { ma = c; nguon = 'cookie_link'; }
    }
    if (!ma) return '';

    log('LEAD gắn mã CTV →', ma, '(' + nguon + ')');
    return '&ma-ctv=' + encodeURIComponent(ma)
         + '&nguon-ghi-nhan=' + encodeURIComponent(nguon);
  }

  /* ====================================================================== */
  /*  1. LEAD — bắt mọi form gửi đi trên toàn site                          */
  /* ====================================================================== */

  var PHIEN_BAN_CHINH_SACH = 'v1.0 (28/07/2026)';

  var fetchGoc = window.fetch;
  if (typeof fetchGoc === 'function') {
    window.fetch = function (duongDan, tuyChon) {
      try {
        var laLead = tuyChon
          && String(tuyChon.method || '').toUpperCase() === 'POST'
          && String(tuyChon.body || '').indexOf('form-name=') !== -1;
        if (laLead) {
          // Ghi lại bằng chứng đồng ý — yêu cầu của Luật 91/2025/QH15.
          // Mỗi lead trong Netlify Forms sẽ kèm thời điểm và phiên bản chính sách
          // đã hiển thị cho khách tại thời điểm họ bấm gửi.
          tuyChon.body = String(tuyChon.body || '')
            + '&dong-y-chinh-sach=' + encodeURIComponent('Đã hiển thị thông báo ' + PHIEN_BAN_CHINH_SACH + ' và người dùng chủ động bấm gửi')
            + '&thoi-diem-dong-y=' + encodeURIComponent(new Date().toISOString())
            // Nguồn khách — để CRM biết lead này đến từ đâu.
            + chuoiThamSoNguon()
            // Cộng tác viên giới thiệu — xem ghi chú ở hàm chuoiThamSoCtv().
            + chuoiThamSoCtv(tuyChon.body);
          /* Chỉ báo chuyển đổi khi Netlify nhận được thật (HTTP 2xx). Trước
             07/10/2026 lead được báo ngay lúc bấm gửi, nên lượt gửi hỏng (mất
             mạng, vượt hạn mức Forms) vẫn bị GA4/Google Ads tính là lead.
             Đặt mốc ngay từ lúc gửi để bộ dự phòng 'submit' bên dưới không
             đếm trùng trong khi chờ máy chủ trả lời. */
          var bodyLead = String(tuyChon.body);
          mocBaoLeadCuoi = Date.now();
          /* LƯỚI AN TOÀN (02/12/2026): mọi lead gửi thêm một bản sao tới
             lead-du-phong. Forms lỗi → chờ bản sao; lưu được thì trả "200" cho
             trang (lead đã an toàn, nhóm vận hành được báo), không lưu được thì
             hiện hộp hotline/Zalo — 22 trang báo "thành công" mà không xem
             Netlify trả lời gì, nên không có hộp này khách sẽ chờ trong vô vọng. */
          return fetchGoc.apply(this, arguments).then(function (r) {
            if (r && r.ok) { baoLead(bodyLead, true); guiDuPhong(bodyLead, 'ok'); return r; }
            log('Netlify Forms từ chối lead. HTTP', r && r.status);
            return cuuLead(bodyLead, 'HTTP ' + (r && r.status), r, null);
          }, function (e) {
            log('Gửi lead lỗi mạng:', e);
            return cuuLead(bodyLead, 'loi-mang', null, e);
          });
        }
      } catch (e) { log('lỗi khi đọc lead:', e); }
      return fetchGoc.apply(this, arguments);
    };
    log('Đã sẵn sàng bắt sự kiện gửi form.');
  }

  function guiDuPhong(body, ketQua) {
    try {
      return fetchGoc.call(window, '/.netlify/functions/lead-du-phong', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body + '&ket-qua-forms=' + encodeURIComponent(ketQua)
      }).then(function (r) { return !!(r && r.ok); }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }

  function cuuLead(body, ketQua, phanHoi, loi) {
    return guiDuPhong(body, ketQua).then(function (daLuu) {
      if (daLuu) {
        baoLead(body, true);
        return new Response('', { status: 200 });
      }
      hienHopCuuHo();
      if (phanHoi) return phanHoi;
      throw loi;
    });
  }

  /* Cả Forms lẫn đường dự phòng đều hỏng: nói thật với khách và đưa đường
     liên hệ trực tiếp, đè lên thông báo "thành công" mà trang có thể đã hiện. */
  function hienHopCuuHo() {
    if (document.getElementById('dbv-cuu-ho')) return;
    var hop = document.createElement('div');
    hop.id = 'dbv-cuu-ho';
    hop.setAttribute('role', 'alertdialog');
    hop.setAttribute('aria-label', 'Chưa gửi được thông tin');
    hop.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Be Vietnam Pro",sans-serif';
    hop.innerHTML = '<div style="background:#fff;border-radius:16px;max-width:380px;width:100%;padding:24px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25)">'
      + '<div style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px">Chưa gửi được thông tin</div>'
      + '<div style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:18px">Đường truyền đang gặp sự cố nên thông tin của anh/chị chưa tới được DBV247. Anh/chị liên hệ trực tiếp giúp, chuyên viên sẽ hỗ trợ ngay.</div>'
      + '<a href="tel:0869656561" style="display:block;background:#16a34a;color:#fff;text-decoration:none;border-radius:10px;padding:12px;font-weight:700;margin-bottom:10px">📞 Gọi 0869 656 561</a>'
      + '<a href="https://zalo.me/1283738895804393564" style="display:block;background:#0068ff;color:#fff;text-decoration:none;border-radius:10px;padding:12px;font-weight:700;margin-bottom:12px">Nhắn Zalo DBV247</a>'
      + '<button type="button" style="background:none;border:0;color:#64748b;font-size:13px;cursor:pointer;padding:6px">Đóng</button></div>';
    hop.querySelector('button').onclick = function () { hop.parentNode.removeChild(hop); };
    document.body.appendChild(hop);
  }

  /* Mốc thời gian lần báo lead gần nhất — dùng để chống đếm trùng.
     Lý do cần: form ở trang chủ (hero-form, lead-form) vừa gọi fetch() vừa
     phát sự kiện submit. Listener submit bên dưới chạy TRƯỚC fetch (do dùng
     capture), nên nếu không chặn thì một lead bị đếm thành hai. Đây chính là
     nguyên nhân GA4 báo generate_lead nhiều hơn form_start. */
  var mocBaoLeadCuoi = 0;
  function vuaBaoLead() { return (Date.now() - mocBaoLeadCuoi) < 3000; }

  function baoLead(body, daXacNhan) {
    if (!daXacNhan && vuaBaoLead()) { log('Bỏ qua — lead này vừa được báo rồi'); return; }
    mocBaoLeadCuoi = Date.now();

    var duLieu = {};
    try {
      new URLSearchParams(body).forEach(function (v, k) { duLieu[k] = v; });
    } catch (e) { /* trình duyệt cũ — bỏ qua, vẫn tính là 1 lead */ }

    var sanPham = duLieu['san-pham'] || tenSanPhamTheoTrang();
    var nguon   = duLieu['nguon'] || duLieu['form-name'] || 'không rõ';
    var ng      = layNguon() || {};

    guiSuKien('generate_lead', {
      san_pham: sanPham,
      vi_tri_form: nguon,
      trang: location.pathname,
      // Nguồn khách — để báo cáo GA4 tách được lead từ quảng cáo và lead tự nhiên
      nguon_utm:     ng.utm_source   || '',
      kenh_utm:      ng.utm_medium   || '',
      chien_dich_utm: ng.utm_campaign || '',
      tu_khoa_utm:   ng.utm_term     || '',
      co_gclid:      ng.gclid ? 'co' : 'khong',
      currency: 'VND',
      value: 0
    });
    log('LEAD →', sanPham, '|', nguon, '| nguồn:', ng.utm_source || 'không rõ');

    if (DBV_CAUHINH.googleAdsId && DBV_CAUHINH.googleAdsNhanLead) {
      gtag('event', 'conversion', {
        send_to: DBV_CAUHINH.googleAdsId + '/' + DBV_CAUHINH.googleAdsNhanLead
      });
    }
    fb('Lead', { content_name: sanPham, content_category: nguon });
  }

  /* Dự phòng: nếu trang nào dùng <form> gửi thẳng (không qua fetch).

     Phải chờ rồi mới báo. Listener này dùng capture nên chạy TRƯỚC hàm
     onsubmit của trang — mà chính hàm đó mới là nơi gọi fetch(). Nếu báo
     ngay lập tức thì form nào cũng bị đếm hai lần: một lần ở đây, một lần
     trong lớp bọc fetch. Chờ 800ms rồi kiểm tra lại: nếu fetch đã báo rồi
     thì thôi, chưa báo thì đây đúng là form gửi thẳng. */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    if (f.hasAttribute('hidden') || f.getAttribute('name') === null) return;
    if (f.dataset.dbvDaBao === '1') return;
    f.dataset.dbvDaBao = '1';
    setTimeout(function () { f.dataset.dbvDaBao = ''; }, 3000);

    var tenForm = f.getAttribute('name') || 'form';
    setTimeout(function () {
      if (vuaBaoLead()) { log('Bỏ qua form gửi thẳng — fetch đã báo lead:', tenForm); return; }
      mocBaoLeadCuoi = Date.now();
      var ng = layNguon() || {};
      guiSuKien('generate_lead', {
        san_pham: tenSanPhamTheoTrang(),
        vi_tri_form: tenForm,
        trang: location.pathname,
        nguon_utm:      ng.utm_source   || '',
        kenh_utm:       ng.utm_medium   || '',
        chien_dich_utm: ng.utm_campaign || '',
        tu_khoa_utm:    ng.utm_term     || '',
        co_gclid:       ng.gclid ? 'co' : 'khong'
      });
      log('LEAD (form gửi thẳng) →', tenForm);
    }, 800);
  }, true);

  /* ====================================================================== */
  /*  2. BẤM GỌI ĐIỆN & BẤM ZALO                                            */
  /* ====================================================================== */

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';

    if (href.indexOf('tel:') === 0) {
      guiSuKien('click_phone', {
        so_dien_thoai: href.replace('tel:', ''),
        trang: location.pathname
      });
      if (DBV_CAUHINH.googleAdsId && DBV_CAUHINH.googleAdsNhanGoi) {
        gtag('event', 'conversion', {
          send_to: DBV_CAUHINH.googleAdsId + '/' + DBV_CAUHINH.googleAdsNhanGoi
        });
      }
      fb('Contact', { method: 'phone' });
      log('BẤM GỌI →', href);
      return;
    }

    if (href.indexOf('zalo.me') !== -1) {
      guiSuKien('click_zalo', { trang: location.pathname });
      fb('Contact', { method: 'zalo' });
      log('BẤM ZALO');
      return;
    }

    if (href.indexOf('m.me') !== -1 || href.indexOf('messenger.com') !== -1) {
      guiSuKien('click_messenger', { trang: location.pathname });
      fb('Contact', { method: 'messenger' });
    }
  }, true);

  /* ====================================================================== */
  /*  3. ĐỘ SÂU ĐỌC TRANG — biết khách đọc bao nhiêu trước khi rời đi        */
  /* ====================================================================== */

  var moc = { 25: false, 50: false, 75: false, 90: false };
  var dangCho = false;

  function kiemTraCuon() {
    var cao = document.documentElement.scrollHeight - window.innerHeight;
    if (cao <= 0) return;
    var phanTram = (window.pageYOffset / cao) * 100;
    [25, 50, 75, 90].forEach(function (m) {
      if (!moc[m] && phanTram >= m) {
        moc[m] = true;
        guiSuKien('scroll_' + m, { trang: location.pathname });
        log('CUỘN', m + '%');
      }
    });
  }

  window.addEventListener('scroll', function () {
    if (dangCho) return;
    dangCho = true;
    setTimeout(function () { kiemTraCuon(); dangCho = false; }, 300);
  }, { passive: true });

  /* ====================================================================== */
  /*  4. THÔNG BÁO ĐỒNG Ý XỬ LÝ DỮ LIỆU CÁ NHÂN                             */
  /*     Tự chèn một dòng ghi chú kèm liên kết Chính sách bảo mật ngay dưới  */
  /*     mỗi nút gửi. Không đụng vào code cũ; nếu không tìm thấy nút thì      */
  /*     lặng lẽ bỏ qua, không ảnh hưởng gì tới trang.                       */
  /* ====================================================================== */

  var LIEN_KET_CS = '<a href="/chinh-sach-bao-mat" target="_blank" rel="noopener">' +
                    'Chính sách bảo vệ dữ liệu cá nhân</a>';

  /* Tìm khối bao ngoài của form: đi ngược lên từ nút gửi cho tới thẻ <form>,
     hoặc tới khối chứa ô nhập nhưng KHÔNG phải hàng ngang (flex/grid).
     Nhờ vậy dòng thông báo luôn nằm DƯỚI form, không bao giờ chen vào
     cùng hàng với nút bấm. */
  function timKhoiForm(nut) {
    var n = nut;
    for (var i = 0; i < 8 && n && n.parentNode; i++) {
      n = n.parentNode;
      if (n.nodeType !== 1) return null;
      if (n.tagName === 'FORM') return n;
      if (n.tagName === 'BODY') return null;
      var coONhap = n.querySelector && n.querySelector('input:not([type="hidden"]), select, textarea');
      if (!coONhap) continue;
      var hienThi = '';
      try { hienThi = String(getComputedStyle(n).display || ''); } catch (e) { }
      if (hienThi.indexOf('flex') === -1 && hienThi.indexOf('grid') === -1) return n;
    }
    return null;
  }

  function chenThongBaoDongY() {
    var CSS_ID = 'dbv-css-dongy';
    if (!document.getElementById(CSS_ID)) {
      var st = document.createElement('style');
      st.id = CSS_ID;
      st.textContent =
        '.dbv-dongy{font-size:11.5px;line-height:1.5;color:var(--c-text-muted,#4A5568);margin-top:8px;' +
        'text-align:center;max-width:460px;margin-left:auto;margin-right:auto;' +
        'flex-basis:100%;width:100%;order:99}' +   /* phòng khi rơi vào khung flex */
        '.dbv-dongy a{color:#007437;text-decoration:underline}' +
        '.dbv-dongy-ngan a{color:inherit;text-decoration:underline}';
      document.head.appendChild(st);
    }

    var nut = [].slice.call(document.querySelectorAll(
      'button[onclick*="submit" i], a[onclick*="submit" i], ' +
      'button[type="submit"], input[type="submit"], [onclick*="Lead" i]'
    ));

    var daXuLy = [];
    var daChen = 0, daGan = 0;

    nut.forEach(function (b) {
      /* (30/09/2026) Bỏ qua ô tìm kiếm — không gửi thông tin cá nhân nên
         không cần thông báo đồng ý (trước đây dòng này hiện dưới ô tìm kiếm
         ở trang chủ, danh mục sản phẩm, tin tức, mạng lưới). Bỏ qua cả form đã
         có ô tích "đồng ý" riêng, tránh hiện hai lần. */
      var f = b.form || (b.closest ? b.closest('form') : null);
      /* (20/10/2026) Form có data-khong-dong-y (ví dụ ô hỏi Trợ lý AI trên
         banner trang chủ) không gửi thông tin liên hệ → không chèn dòng này. */
      if (f && f.hasAttribute('data-khong-dong-y')) return;
      if (f && (f.getAttribute('role') === 'search' ||
                f.querySelector('input[type="search"]'))) return;
      if (f && f.querySelector('input[type="checkbox"]') &&
          /đồng ý/i.test(f.textContent || '')) return;
      var khoi = timKhoiForm(b) || b.parentNode;
      if (!khoi || daXuLy.indexOf(khoi) !== -1) return;
      daXuLy.push(khoi);

      var cha = khoi.parentNode;
      if (!cha) return;
      if (cha.querySelector && cha.querySelector('.dbv-dongy, .dbv-dongy-ngan')) return;

      /* Nếu ngay dưới form đã có sẵn một dòng ghi chú nhắc tới bảo mật
         (ví dụ "Miễn phí · Bảo mật thông tin" ở form banner trang chủ),
         thì gắn liên kết vào đúng dòng đó thay vì thêm một dòng mới —
         giữ nguyên bố cục thiết kế sẵn có. */
      var ghiChuSan = null;
      var e = khoi.nextElementSibling;
      for (var k = 0; k < 2 && e; k++) {
        if (/bảo mật|bao mat/i.test(e.textContent || '') && (e.textContent || '').length < 90) {
          ghiChuSan = e; break;
        }
        e = e.nextElementSibling;
      }

      if (ghiChuSan) {
        ghiChuSan.classList.add('dbv-dongy-ngan');
        var them = document.createElement('span');
        them.innerHTML = ' · Xem ' + LIEN_KET_CS;
        ghiChuSan.appendChild(them);
        daGan++;
        return;
      }

      var p = document.createElement('p');
      p.className = 'dbv-dongy';
      p.innerHTML = 'Bằng việc gửi thông tin, bạn đồng ý để DBV247 liên hệ tư vấn và ' +
                    'xử lý dữ liệu theo ' + LIEN_KET_CS + '.';
      if (khoi.nextSibling) cha.insertBefore(p, khoi.nextSibling);
      else cha.appendChild(p);
      daChen++;
    });
    log('Thông báo đồng ý: chèn mới', daChen, '· gắn vào ghi chú sẵn có', daGan);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', chenThongBaoDongY);
  } else {
    chenThongBaoDongY();
  }

  /* ====================================================================== */
  /*  5. CHỐNG TRÀN BẢNG TRÊN ĐIỆN THOẠI                                    */
  /*     Bọc mọi bảng vào một khung cuộn ngang. Trên máy tính không đổi gì;  */
  /*     trên điện thoại, bảng rộng sẽ cuộn được thay vì tràn ra ngoài.      */
  /* ====================================================================== */

  function bocBang() {
    var CSS_ID = 'dbv-css-bang';
    if (!document.getElementById(CSS_ID)) {
      var st = document.createElement('style');
      st.id = CSS_ID;
      st.textContent =
        '.dbv-bang-cuon{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}' +
        '.dbv-bang-cuon>table{min-width:100%}';
      document.head.appendChild(st);
    }
    var dem = 0;
    [].slice.call(document.querySelectorAll('table')).forEach(function (t) {
      var cha = t.parentNode;
      if (!cha || cha.nodeType !== 1) return;
      if (String(cha.className || '').indexOf('dbv-bang-cuon') !== -1) return;
      // bỏ qua bảng đã được bọc sẵn bằng khung cuộn trong code gốc
      if (/overflow-x\s*:\s*auto/i.test(cha.getAttribute('style') || '')) return;
      var khung = document.createElement('div');
      khung.className = 'dbv-bang-cuon';
      cha.insertBefore(khung, t);
      khung.appendChild(t);
      dem++;
    });
    log('Đã bọc', dem, 'bảng để cuộn ngang trên điện thoại.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bocBang);
  } else {
    bocBang();
  }

  /* ====================================================================== */
  /*  6. TIỆN ÍCH                                                           */
  /* ====================================================================== */

  function tenSanPhamTheoTrang() {
    var t = (document.title || '').split(/[|—–]/)[0].trim();
    return t || location.pathname;
  }

  /* Cho phép gọi thủ công từ bất kỳ đâu: DBV.baoSuKien('ten_su_kien', {...}) */
  window.DBV = window.DBV || {};
  window.DBV.baoSuKien = function (ten, thamSo) {
    guiSuKien(ten, thamSo || {});
    log('SỰ KIỆN THỦ CÔNG →', ten, thamSo);
  };

  log('Đã khởi động xong.');
})();
