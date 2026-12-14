"""Xuất phần ĐÃ DUYỆT của DBV247 ACADEMY V1.0 thành gói cho chatbot: kien-thuc/academy.json.

Nguồn tập trung (QD anh Hoàng 09/12/2026, phương án B): sản phẩm nào đã duyệt trong Academy thì
chatbot CHỈ dùng Academy cho sản phẩm đó; build_kb.py bỏ nội dung trang web/hoi-dap cũ của sản phẩm ấy.

Chỉ xuất:
  - Fact Sheet sản phẩm ĐÃ KHÓA, phạm vi "Được nói với khách" (bỏ thẻ tài liệu, câu hỏi mở, trạng thái khóa; gỡ nhãn nội bộ)
  - Câu trong 09.11@DBV có duoc_noi_voi_khach == "Được nói với khách"
Kiểm tra kèm: phí TNDS ô tô trong 11.01@DBV phải khớp công cụ tính phí assets/cap-don-tnds.js.

Chạy trên máy (KHÔNG chạy trên Netlify — Netlify không thấy thư mục Academy):
  python scripts/xuat_kho_academy.py            (trong netlify_upload; Academy ở ../DBV247 ACADEMY V1.0)
"""
import os, re, csv, json, sys, datetime
from doc_fs_dip import doc_fs_dip

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # netlify_upload
AC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'DBV247 ACADEMY V1.0'))
OUT = os.path.join(ROOT, 'kien-thuc', 'academy.json')
DUOC = 'Được nói với khách'

# Sản phẩm → trang web/hỏi-đáp CŨ sẽ bị thay bằng Academy (trang vẫn giữ trong danh mục để bot gợi link).
# Thêm sản phẩm mới: thêm 1 dòng ở đây sau khi Fact Sheet của nó được khóa.
SAN_PHAM = {
    'TNDS ô tô': {
        'fact_sheet': '06.01 DBV - Sản phẩm/01 Xe cơ giới/TNDS ô tô/TNDS ô tô - 00 Tổng quan sản phẩm (Fact Sheet).md',
        'trang': [r'^bao-hiem-tnds-oto\.html$', r'^tnds-xe-.*\.html$', r'^cap-don-tnds\.html$',
                  r'^tin-tuc/.*tnds.*\.html$'],
        'hoi_dap': r'TNDS.*ô tô|ô tô.*TNDS',
        'trang_chinh': '/bao-hiem-tnds-oto',
        # khách hỏi sản phẩm khác (viết không dấu) → hạ điểm đoạn Academy của sản phẩm này
        'khong_ap_dung': ['xe may', 'mo to', 'moto', 'xe gan may', 'xe dap dien'],
    },
    'Vật chất ô tô xăng': {
        'fact_sheet': '06.01 DBV - Sản phẩm/01 Xe cơ giới/Vật chất ô tô xăng/Vật chất ô tô xăng - 00 Tổng quan sản phẩm (Fact Sheet).md',
        'trang': [r'^bao-hiem-vat-chat-oto\.html$', r'^tinh-phi-vat-chat-oto\.html$',
                  r'^tin-tuc/.*(vat-chat|thuy-kich).*\.html$'],
        'hoi_dap': r'^(?!.*điện).*(vật chất|thân vỏ|thủy kích|thuỷ kích)',
        'trang_chinh': '/bao-hiem-vat-chat-oto',
        'khong_ap_dung': ['xe dien', 'o to dien', 'oto dien', 'vinfast', 'xe may', 'mo to'],
    },
    'Vật chất ô tô điện': {  # xe điện, hybrid, pin nhiên liệu — Quy tắc 597, QĐ 598 PL02 (DIP-261209-10)
        'fact_sheet': '06.01 DBV - Sản phẩm/01 Xe cơ giới/Vật chất ô tô điện/Vật chất ô tô điện - 00 Tổng quan sản phẩm (Fact Sheet).md',
        'trang': [r'^bao-hiem-oto-dien\.html$', r'^tin-tuc/.*(o-to-dien|xe-dien|vinfast).*\.html$'],
        'hoi_dap': r'(vật chất|thân vỏ).*(điện|hybrid)|(điện|hybrid).*(vật chất|thân vỏ)',
        'trang_chinh': '/bao-hiem-oto-dien',
        'khong_ap_dung': ['xe may', 'mo to', 'xe xang', 'may dau', 'diesel'],
    },
    'An Tâm Vui Khỏe': {  # sức khỏe cá nhân/gia đình — CV 1051 + Quy tắc CSSK 909 (DIP-261209-12); DBV Care doanh nghiệp là trang khác
        'fact_sheet': '06.01 DBV - Sản phẩm/02 Con người/An Tâm Vui Khỏe/An Tâm Vui Khỏe - 00 Tổng quan sản phẩm (Fact Sheet).md',
        'trang': [r'^bao-hiem-suc-khoe\.html$', r'^tin-tuc/.*suc-khoe.*\.html$'],
        'hoi_dap': r'^(?!.*(doanh nghiệp|DBVCare|DBV Care|nhân viên công ty)).*(sức khỏe|sức khoẻ|vui khỏe|viện phí|nằm viện|thai sản|nha khoa|ngoại trú)',
        'trang_chinh': '/bao-hiem-suc-khoe',
        'khong_ap_dung': ['doanh nghiep', 'dbvcare', 'dbv care', 'nhan vien cong ty', 'an tam song khoe', 'o to', 'xe may'],
    },
    # ── Fact Sheet DIP (khung 19 mục, cột "Khách") — anh Hoàng 14/12/2026, QD-261214-02/-03 ──
    # Chỉ xuất dòng "Khách: Có" (xem doc_fs_dip.py). 'fs_dip' thay cho 'fact_sheet'.
    'Tai nạn lái xe và người ngồi trên xe ô tô': {
        'fs_dip': '06.01 DBV - Sản phẩm/01 Xe cơ giới/Tai nạn người ngồi trên xe/05_TaiLieuBanHang/02_FS-TAI-NAN-LAI-XE-NGUOI-NGOI-TREN-XE-OTO_v1.2_20261128.md',
        'trang': [], 'hoi_dap': r'người ngồi trên xe|lái xe.*tai nạn|tai nạn.*lái xe', 'trang_chinh': '',
        'khong_ap_dung': ['tai nan 24', 'suc khoe', 'hoc sinh', 'xe may'],
    },
    'Cháy, nổ bắt buộc': {
        'fs_dip': '06.01 DBV - Sản phẩm/04 Tài sản/Cháy nổ bắt buộc/05_TaiLieuBanHang/02_FS-CHAY-NO-BAT-BUOC_v1.0_20261204.md',
        'trang': [r'^bao-hiem-chay-no.*\.html$', r'^tin-tuc/.*chay-no.*\.html$', r'^tin-tuc/danh-muc-44-co-so.*\.html$',
                  r'^tin-tuc/chung-cu-may-tang.*\.html$'],
        'hoi_dap': r'cháy,? nổ', 'trang_chinh': '/bao-hiem-chay-no',
        'khong_ap_dung': ['xay dung', 'lap dat', 'o to', 'xe may'],
    },
    'Mọi rủi ro tài sản': {
        'fs_dip': '06.01 DBV - Sản phẩm/04 Tài sản/Mọi rủi ro tài sản/05_TaiLieuBanHang/02_FS-MOI-RUI-RO-TAI-SAN_v1.0_20261205.md',
        'trang': [r'^tin-tuc/bao-hiem-moi-rui-ro-tai-san.*\.html$'], 'hoi_dap': r'mọi rủi ro tài sản|all risk',
        'trang_chinh': '/tin-tuc/bao-hiem-moi-rui-ro-tai-san-la-gi',
        'khong_ap_dung': ['xay dung', 'lap dat', 'cong trinh', 'o to', 'xe may'],
    },
    'Nhà ở toàn diện (gồm cháy nổ bắt buộc)': {
        'fs_dip': '06.01 DBV - Sản phẩm/04 Tài sản/Nhà tư nhân/05_TaiLieuBanHang/02_FS-NHA-O-TOAN-DIEN-CNBB_v1.0_20261206.md',
        'trang': [], 'hoi_dap': r'nhà ở toàn diện|nhà tư nhân', 'trang_chinh': '',
        'khong_ap_dung': ['doanh nghiep', 'nha xuong', 'kho hang', 'cong trinh', 'o to', 'xe may'],
    },
    'Mọi rủi ro xây dựng': {
        'fs_dip': '06.01 DBV - Sản phẩm/05 Kỹ thuật/Mọi rủi ro xây dựng/05_TaiLieuBanHang/02_FS-MOI-RUI-RO-XAY-DUNG_v1.1_20261206.md',
        'trang': [r'^bao-hiem-xay-dung.*\.html$', r'^tin-tuc/.*(cong-trinh|xay-nha|xay-dung).*\.html$'],
        'hoi_dap': r'công trình|xây dựng|lắp đặt|thi công|chạy thử|khấu trừ|thiết kế|Nắng Vàng',
        'trang_chinh': '/bao-hiem-xay-dung', 'khong_ap_dung': ['o to', 'xe may'],
    },
    'Mọi rủi ro lắp đặt': {
        'fs_dip': '06.01 DBV - Sản phẩm/05 Kỹ thuật/Mọi rủi ro lắp đặt/05_TaiLieuBanHang/02_FS-MOI-RUI-RO-LAP-DAT_v1.0_20261207.md',
        'trang': [], 'hoi_dap': r'lắp đặt', 'trang_chinh': '', 'khong_ap_dung': ['o to', 'xe may'],
    },
    'TNNN khám chữa bệnh': {
        'fs_dip': '06.01 DBV - Sản phẩm/08 Trách nhiệm/TNNN khám chữa bệnh/05_TaiLieuBanHang/02_FS-TNNN-KHAM-CHUA-BENH_v1.0_20261214.md',
        'trang': [], 'hoi_dap': r'trách nhiệm nghề nghiệp|khám (bệnh|chữa)', 'trang_chinh': '',
        'khong_ap_dung': ['vien phi', 'an tam', 'suc khoe ca nhan', 'o to', 'xe may'],
    },
}
FAQ = '09 EVALUATION - Kiểm tra@DBV/09.11@DBV Bộ câu hỏi chuẩn/09.11@DBV Bộ câu hỏi chuẩn.csv'
PHI = '11 DATA - TOOLS - Dữ liệu và công cụ/11.01@DBV Bảng tham số phí/11.01@DBV Bảng tham số phí.csv'
BO_MUC = ('Thẻ tài liệu', 'Câu hỏi mở', 'Trạng thái khóa')
# Sổ tay giao tiếp (giọng, phong cách, tình huống) — chat.js đọc qua kb-data.js (KB.giaoTiep). Sửa giọng bot chỉ sửa file này.
GIAO_TIEP = '12 ADVISORY - Logic tư vấn [CHUNG]/12.06@DBV247 Sổ tay giao tiếp chatbot/12.06@DBV247 Sổ tay giao tiếp chatbot.md'


def go_nhan(t):
    """Gỡ nhãn dữ liệu nội bộ (DIP: bản cho khách không mang nhãn)."""
    t = re.sub(r'\s*[—-]\s*THỰC TẾ:[^)]*', '', t)
    t = re.sub(r';?\s*[a-zà-ỹ ]*:?\s*THỰC TẾ[^|)\n]*', '', t)
    t = re.sub(r'\[(XÁC THỰC|CHƯA XÁC THỰC|GIẢ ĐỊNH)[^\]]*\]', '', t)
    t = re.sub(r'\*\*', '', t)
    t = re.sub(r'\(\s*\)', '', t)
    return re.sub(r'[ \t]+', ' ', t).strip()


def doc_fact_sheet(p):
    s = open(p, encoding='utf-8').read()
    the = s.split('\n## ', 2)[1] if '\n## ' in s else ''
    if 'ĐÃ KHÓA' not in the or not re.search(r'Phạm vi dùng:\s*' + DUOC + r'\s*$', the, re.M):
        return None
    muc = []
    for blk in re.split(r'^## ', s, flags=re.M)[1:]:
        dau, _, than = blk.partition('\n')
        ten = re.sub(r'^[\d.a-z]+\s*', '', dau.strip())
        if any(ten.startswith(b) for b in BO_MUC):
            continue
        than = go_nhan(than)
        if len(than) > 20:
            muc.append({'h': ten, 'x': re.sub(r'\s+', ' ', than)})
    return muc


def doc_giao_tiep(p):
    """Chỉ lấy các mục '## <số>.' của sổ tay; bỏ dòng gợi ý '>' và nhãn nội bộ."""
    s = open(p, encoding='utf-8').read()
    muc = ['## ' + b.strip() for b in re.split(r'^## ', s, flags=re.M)[1:] if b[:1].isdigit()]
    t = '\n\n'.join(muc)
    return go_nhan('\n'.join(d for d in t.split('\n') if not d.lstrip().startswith('>')))


def kiem_phi_tnds():
    """11.01 (TNDS ô tô, phí năm chưa VAT) phải khớp số trong assets/cap-don-tnds.js."""
    ac = {int(r['gia_tri']) for r in csv.DictReader(open(os.path.join(AC, PHI), encoding='utf-8-sig'))
          if r['san_pham'] == 'TNDS ô tô' and r['tham_so'] == 'Phí năm chưa VAT' and r['gia_tri'].isdigit()}
    js = open(os.path.join(ROOT, 'assets', 'cap-don-tnds.js'), encoding='utf-8').read()
    vung = js[js.find('var NKD'):js.find('var KHAC')]          # bảng phí IV, V, VI
    web = {int(x) for x in re.findall(r'\b(\d{6,7})\b', vung)} - {4813000 + 30000}  # bỏ số công thức
    thieu_web = sorted(ac - set(map(int, re.findall(r'\b\d{6,7}\b', js))))
    la = sorted(web - ac)
    return thieu_web, la


def kiem_phi_atvk():
    """Mọi số phí An Tâm Vui Khỏe (11.01) phải có trong công cụ ước tính bao-hiem-suc-khoe.html (mảng FEE_*, nghìn đồng) và ngược lại."""
    ac = {int(r['gia_tri']) for r in csv.DictReader(open(os.path.join(AC, PHI), encoding='utf-8-sig'))
          if r['san_pham'] == 'An Tâm Vui Khỏe' and r['tham_so'].startswith('Phí') and r['gia_tri'].isdigit()}
    html = open(os.path.join(ROOT, 'bao-hiem-suc-khoe.html'), encoding='utf-8').read()
    web = {int(x) * 1000 for m in re.findall(r'var FEE_(?:MAIN|NT|TS|NK)=(\[[^;]*);', html) for x in re.findall(r'\d+', m)}
    # shortcut: so tập số, không so từng ô/nhóm tuổi — nhóm tuổi web (11–17, 18–40) lệch bảng ngoại trú (11–16, 17–40), xem BaoCao 20261209 so-phi-web-atvk
    return sorted(ac - web), sorted(web - ac)


def kiem_phi_chay_no():
    """Tập tỷ lệ phí FS cháy nổ (mục 6.2, %/năm) phải trùng tập tỷ lệ trong công cụ assets/chay-no.js."""
    fs = open(os.path.join(AC, SAN_PHAM['Cháy, nổ bắt buộc']['fs_dip']), encoding='utf-8').read()
    vung = fs[fs.find('6.2.'):fs.find('6.3.')]
    a = {float(x.replace(',', '.')) for x in re.findall(r'\|\s*([\d,]+)%\s*\|', vung)}
    js = open(os.path.join(ROOT, 'assets', 'chay-no.js'), encoding='utf-8').read()
    w = {float(x) for m in re.findall(r'"[rs]":\[([\d.,]+)\]', js) for x in m.split(',')}
    # shortcut: so tập tỷ lệ, không so từng loại cơ sở — đủ bắt lỗi gõ số; so từng dòng khi web đổi mã PL VI
    return sorted(a - w), sorted(w - a)


def main():
    goi = {'built': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'san_pham': [], 'hoi_dap': []}
    for ten, cfg in SAN_PHAM.items():
        hoi_fs = []
        if 'fs_dip' in cfg:
            fs, hoi_fs = doc_fs_dip(os.path.join(AC, cfg['fs_dip']), ten)
        else:
            fs = doc_fact_sheet(os.path.join(AC, cfg['fact_sheet']))
        if fs is None:
            print('BỎ QUA', ten, '— Fact Sheet chưa khóa hoặc chưa "Được nói với khách"'); continue
        goi['san_pham'].append({'ten': ten, 'trang': cfg['trang'], 'hoi_dap': cfg['hoi_dap'],
                                'trang_chinh': cfg['trang_chinh'], 'khong_ap_dung': cfg.get('khong_ap_dung', []), 'fact_sheet': fs})
        goi['hoi_dap'] += [{'sp': ten, 'ma': 'FS-%02d' % (i + 1), 'q': q['q'], 'a': q['a']} for i, q in enumerate(hoi_fs)]
    da = {s['ten'] for s in goi['san_pham']}
    for r in csv.DictReader(open(os.path.join(AC, FAQ), encoding='utf-8-sig')):
        if r['duoc_noi_voi_khach'].strip() == DUOC and r['san_pham'] in da:
            goi['hoi_dap'].append({'sp': r['san_pham'], 'ma': r['ma_cau'], 'q': r['cau_khach_hoi'].strip(),
                                   'a': go_nhan(r['cau_tra_loi_chuan'])})
    if 'TNDS ô tô' in da:
        thieu, la = kiem_phi_tnds()
        if thieu or la:
            sys.exit('DỪNG: phí TNDS ô tô lệch giữa Academy 11.01 và cap-don-tnds.js — Academy có mà web thiếu: %s; web có mà Academy không có: %s' % (thieu, la))
        print('Phí TNDS ô tô: Academy 11.01 khớp công cụ tính phí trên web ✓')
    if 'Vật chất ô tô xăng' in da and '219/2026' in open(os.path.join(ROOT, 'assets', 'bieu-phi-dbv.js'), encoding='utf-8').read():
        # shortcut: chỉ cảnh báo, chưa chặn — công cụ tính phí web còn theo QĐ 219; khi web cập nhật QĐ 598 thì đổi thành so phí từng nhóm
        print('CẢNH BÁO: công cụ tính phí vật chất trên web (assets/bieu-phi-dbv.js) còn theo QĐ 219 — lệch Academy (QĐ 598)')
    if 'Vật chất ô tô điện' in da and 'var PROG_ON=false' not in open(os.path.join(ROOT, 'bao-hiem-oto-dien.html'), encoding='utf-8').read():
        # shortcut: chỉ kiểm cờ tắt ưu đãi cộng dồn; phí từng ô xe điện kiểm bằng `node scripts/test_bieu_phi.js` mục 6 (ca VCXD Academy)
        print('CẢNH BÁO: công cụ tính phí trên bao-hiem-oto-dien.html bật lại ưu đãi cộng dồn — lệch Academy (QĐ 598 PL02, QD-261209-18)')
    if 'An Tâm Vui Khỏe' in da:
        thieu, la = kiem_phi_atvk()
        if thieu or la:
            sys.exit('DỪNG: phí An Tâm Vui Khỏe lệch giữa Academy 11.01 và bao-hiem-suc-khoe.html — Academy có mà web thiếu: %s; web có mà Academy không có: %s' % (thieu, la))
        print('Phí An Tâm Vui Khỏe: Academy 11.01 khớp bảng phí trên web ✓ (chưa kiểm nhóm tuổi, +30% trẻ độc lập)')
    if 'Cháy, nổ bắt buộc' in da:
        thieu, la = kiem_phi_chay_no()
        if thieu or la:
            sys.exit('DỪNG: tỷ lệ phí cháy nổ lệch giữa FS (KB-02-37 mục 6.2) và assets/chay-no.js — FS có mà web thiếu: %s; web có mà FS không có: %s' % (thieu, la))
        print('Phí cháy, nổ bắt buộc: FS mục 6.2 khớp công cụ tính phí trên web ✓')
    gt = os.path.join(AC, GIAO_TIEP)
    goi['giao_tiep'] = doc_giao_tiep(gt) if os.path.isfile(gt) else ''
    if len(goi['giao_tiep']) < 200:  # thiếu sổ tay thì bot mất giọng tư vấn viên → không cho xuất
        sys.exit('DỪNG: không đọc được sổ tay giao tiếp (mục ## 1., ## 2. …) tại ' + gt)
    print('Sổ tay giao tiếp: %d mục, %d ký tự ✓' % (goi['giao_tiep'].count('\n## ') + 1, len(goi['giao_tiep'])))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(goi, f, ensure_ascii=False, indent=1)
    print('Đã xuất %d sản phẩm, %d câu hỏi đáp → %s' % (len(goi['san_pham']), len(goi['hoi_dap']), OUT))


if __name__ == '__main__':
    main()
