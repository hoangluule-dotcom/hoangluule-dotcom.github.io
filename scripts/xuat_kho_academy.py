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
}
FAQ = '09 EVALUATION - Kiểm tra@DBV/09.11@DBV Bộ câu hỏi chuẩn/09.11@DBV Bộ câu hỏi chuẩn.csv'
PHI = '11 DATA - TOOLS - Dữ liệu và công cụ/11.01@DBV Bảng tham số phí/11.01@DBV Bảng tham số phí.csv'
BO_MUC = ('Thẻ tài liệu', 'Câu hỏi mở', 'Trạng thái khóa')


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


def main():
    goi = {'built': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'san_pham': [], 'hoi_dap': []}
    for ten, cfg in SAN_PHAM.items():
        fs = doc_fact_sheet(os.path.join(AC, cfg['fact_sheet']))
        if fs is None:
            print('BỎ QUA', ten, '— Fact Sheet chưa khóa hoặc chưa "Được nói với khách"'); continue
        goi['san_pham'].append({'ten': ten, 'trang': cfg['trang'], 'hoi_dap': cfg['hoi_dap'],
                                'trang_chinh': cfg['trang_chinh'], 'khong_ap_dung': cfg.get('khong_ap_dung', []), 'fact_sheet': fs})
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
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(goi, f, ensure_ascii=False, indent=1)
    print('Đã xuất %d sản phẩm, %d câu hỏi đáp → %s' % (len(goi['san_pham']), len(goi['hoi_dap']), OUT))


if __name__ == '__main__':
    main()
