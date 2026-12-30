# KHÔNG chạy lại từ 29/12/2026: sẽ ghi đè giá mới. Giá hằng tháng do dua_gia_len_web.py (thư mục dinh-gia-xe trong Academy) cập nhật.
# Tạo assets/gia-xe-tham-khao.js cho ô chọn xe trên trang Tính phí vật chất ô tô (DBV247).
# Chạy trong thư mục netlify_upload: python3 data/tao-gia-xe-tham-khao.py
# Nguồn 1: data/gia-xe-db.json (giá trị xe tham khảo 05/2026, bỏ dòng ước tính, chỉ năm SX từ 2011).
# Nguồn 2: data/gia-niem-yet-122026.csv (giá niêm yết 12/2026, giaxeoto.vn và bài tổng hợp xe mới tháng 7/2026).
#   Mỗi mẫu có trong CSV: thay toàn bộ dòng năm SX 2026 trở lên bằng giá niêm yết, ghi năm 2026, cờ 1.
import json, csv, re

ALIAS = {('HYUNDAI', 'GRANDI10'): 'I10', ('MAZDA', 'MAZDA2'): '2', ('MAZDA', 'MAZDA3'): '3',
         ('MG', 'MG5'): '5', ('MG', 'MG7'): '7', ('TOYOTA', 'LANDCRUISERPRADO'): 'PRADO'}
NEW_YEAR = 2026

# Nhiên liệu (cột 5 của file xuất): 0 xăng/dầu, 1 điện, 2 hybrid. Trang chủ tách xe cho tab xe xăng và tab ô tô điện, hybrid.
FUEL = {'Điện': 1, 'Hybrid': 2}

def fuel_csv(brand, model, version):
    t = (model + ' ' + version).upper()
    if re.search(r'HEV|HYBRID|E-BOXER', t): return 2  # gồm cả PHEV, e:HEV
    if re.search(r'\bEV\b', t) or (n(brand) == 'VINFAST' and (n(model).startswith('VF') or 'GREEN' in t)): return 1
    return 0

def n(s):
    return re.sub(r'[^A-Z0-9]', '', s.upper())

src = json.load(open('data/gia-xe-db.json', encoding='utf-8'))
out = {}
for h, models in src['data'].items():
    for m, rows in models.items():
        keep = [[r[0], r[1], r[2], FUEL.get(r[5], 0)] for r in rows if not (len(r) > 8 and r[8] == 1) and r[0] >= 2011 and r[2]]
        if keep:
            out.setdefault(h, {})[m] = keep

# Ước tính giá xe cũ tại 12/2026 (anh Hoàng duyệt 16/12/2026): mỗi tuổi xe lấy trung vị tỷ lệ giảm giữa hai năm SX liền nhau
# của cùng mẫu, cùng phiên bản trong CSDL; giảm theo 7 tháng (05 -> 12/2026). Dòng được ước tính mang cờ 2.
# Hiệu chỉnh 16/12/2026 theo giá rao bán bonbanh.com (8 mẫu phổ biến, so cùng phiên bản): xe 3-5 năm tuổi x0,97, từ 6 năm x0,95.
# Anh Hoàng duyệt 16/12/2026: giảm chung thêm 5% cho mọi xe đã qua sử dụng (cờ 2), để sát giá mua bán thực tế hơn giá rao.
import statistics
MONTHS = 7
steps = {}
for models in out.values():
    for rows in models.values():
        v = {(r[0], r[1].upper()): r[2] for r in rows}
        for (y, ver), p in v.items():
            q = v.get((y + 1, ver))
            if q:
                steps.setdefault(NEW_YEAR - (y + 1), []).append(p / q)
rate = {age: statistics.median(r) for age, r in steps.items()}
overall = statistics.median([x for r in steps.values() for x in r])
for models in out.values():
    for rows in models.values():
        for r in rows:
            age = NEW_YEAR - r[0]
            k = rate.get(age, overall) ** (MONTHS / 12) * (1 if age <= 2 else 0.97 if age <= 5 else 0.95) * 0.95
            r[2] = round(r[2] * k, -5)
            r.insert(3, 2)
print('Giảm bình quân/năm: %.1f%%, 7 tháng: %.1f%%' % ((1 - overall) * 100, (1 - overall ** (MONTHS / 12)) * 100))

brands = {n(k): k for k in out}
done = set()
added_models = []
for r in csv.DictReader(open('data/gia-niem-yet-122026.csv', encoding='utf-8')):
    bk = brands.get(n(r['brand'])) or r['brand'].upper()
    brands.setdefault(n(r['brand']), bk)
    models = out.setdefault(bk, {})
    mkey = ALIAS.get((n(bk), n(r['model'])))
    if not mkey:
        mkey = {n(m): m for m in models}.get(n(r['model']), r['model'].upper())
    if mkey not in models:
        added_models.append(bk + ' ' + mkey)
    if (bk, mkey) not in done:
        models[mkey] = [x for x in models.get(mkey, []) if x[0] < NEW_YEAR]
        done.add((bk, mkey))
    models[mkey].append([NEW_YEAR, r['version'], int(r['list_price_vnd']), 1, fuel_csv(r['brand'], r['model'], r['version'])])

# Tự kiểm tra: Vios 1.5E CVT 2026 phải là giá niêm yết 488 triệu.
assert [x for x in out['TOYOTA']['VIOS'] if x[0] == 2026 and x[1] == '1.5E CVT'][0][2] == 488000000
assert [x for x in out['TOYOTA']['VIOS'] if x[0] == 2026][0][4] == 0 and [x for x in out['VINFAST']['VF8'] if x[0] == 2026][0][4] == 1
assert [x for x in out['TOYOTA']['COROLLA CROSS'] if x[0] == 2026 and 'HEV' in x[1]][0][4] == 2

hdr = ('/* Giá trị xe tham khảo cho ô chọn xe, trang Tính phí vật chất ô tô (tạo bằng data/tao-gia-xe-tham-khao.py).\n'
       ' Cột: [năm SX, phiên bản, giá trị (đồng), cờ, nhiên liệu 0 xăng/dầu 1 điện 2 hybrid]. Cờ 1 = giá niêm yết tháng 12/2026 (giaxeoto.vn); '
       'cờ 2 = giá ước tính 12/2026, lấy giá tham khảo 05/2026 (' + src['meta']['nguon'] + ') trừ mức giảm theo tuổi xe trong 7 tháng. */\n')
open('assets/gia-xe-tham-khao.js', 'w', encoding='utf-8').write(
    hdr + 'window.DBV_GIA_XE=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('Mẫu xe mới thêm:', len(added_models), '|', ', '.join(added_models))
print('Mẫu xe có giá niêm yết 12/2026:', len(done))
