"""Đọc Fact Sheet chuẩn DIP (khung 19 mục, cột "Khách": Có / Không / CV) → chỉ phần được nói với khách.

Dùng bởi xuat_kho_academy.py. Quy tắc lọc (cẩn thận, thà bỏ sót còn hơn lộ nội bộ):
- Bỏ hẳn các mục: thẻ nhận dạng, câu chữ được phép/bị cấm, phụ lục nội bộ, mâu thuẫn/câu hỏi mở/lịch sử,
  tự kiểm tra, nguồn gốc đã đọc, đánh giá điều kiện khóa, phụ lục biểu phí.
- Mục "Tóm tắt cho khách": lấy hết (bảng có cột Khách thì chỉ dòng Có).
- Mục FAQ: mỗi câu hỏi một đoạn; bỏ câu có ghi CV.
- Mục "chuyển nhân viên/chuyên viên": một đoạn hướng dẫn chatbot khi nào chuyển người thật.
- Các mục khác chia theo tiêu đề con (### hoặc dòng in đậm "**x.y. …**"); tiêu đề ghi "Khách: Không/CV" → bỏ;
  ghi "Khách: Có" → lấy chữ và bảng; không ghi → chỉ lấy dòng bảng có cột Khách = Có và dòng chữ ghi "Khách: Có".
- Gỡ nhãn [..], mã nội bộ (QD-…, CT-…, SAL-03…), dấu markdown.
"""
import re

BO = re.compile(r'thẻ nhận dạng|câu chữ được phép|phụ lục nội bộ|mâu thuẫn|câu hỏi mở|lịch sử phiên bản|tự kiểm tra|'
                r'nguồn gốc đã đọc|đánh giá điều kiện khóa|^phụ lục [a-z]\b|^bảo hiểm .*– .*đã khóa', re.I)
NOI_BO = re.compile(r'\b(SAL|CUS|STR|DIR|OPS|MKT|KNO)-0\d\b')


def sach(t):
    t = t.replace('\\', '')
    t = re.sub(r'\[[^\]]*\]', '', t)                       # nhãn [XÁC THỰC …], [CEO …], [GIẢ ĐỊNH]
    t = re.sub(r'\((?:QD|CT|CL)-\d{6}-\d+[^)]*\)', '', t)
    t = re.sub(r'CEO (?:quyết|đồng ý|duyệt)\s*[A-Z]?\d*[^:;.]{0,40}[:;]?', '', t)
    t = re.sub(r'[·;,]?\s*Khách:\s*(Có|CV|Không)\b[^·|\n]*', '', t)
    t = re.sub(r'\*\*|(?<!\w)\*(?!\s)|(?<!\s)\*(?!\w)', '', t)
    t = re.sub(r'\(\s*\)', '', t)
    return re.sub(r'\s+', ' ', t).strip(' ·;,-–')


def _o(dong):
    return [c.strip() for c in dong.strip().strip('|').split('|')]


def _bang(dong_bang, lay_het):
    """dong_bang: các dòng '|…|' liên tiếp. Trả về list câu."""
    if len(dong_bang) < 2:
        return []
    dau = [sach(c).lower() for c in _o(dong_bang[0])]
    k = next((i for i, c in enumerate(dau) if c == 'khách'), None)
    ra = []
    for d in dong_bang[2:]:
        o = _o(d)
        if k is not None:
            if k >= len(o) or not sach(o[k]).startswith('Có') and not o[k].strip().startswith('Có'):
                continue
            phan = [sach(x) for x in o[:k]]
            m = re.search(r'Có:\s*["“](.+?)["”]', o[k])
            if m:
                phan.append('Câu nói với khách: "' + m.group(1) + '"')
        elif lay_het:
            phan = [sach(x) for x in o]
        else:
            continue
        phan = [p for p in phan if p]
        if phan and not NOI_BO.search(' '.join(phan)):
            ra.append(' — '.join(phan))
    return ra


def _mk(t):
    """Đọc nhãn 'Khách: Có/Không/CV' (bỏ dấu markdown trước). 'Có … không nêu …' coi như CV."""
    t = t.replace('*', '').replace('\\', '')
    m = re.search(r'Khách:\s*(Có|Không|CV)', t)
    if not m:
        return None
    if m.group(1) == 'Có' and re.search(r'không nêu|chỉ dùng nội bộ', t[m.end():m.end() + 80], re.I):
        return 'CV'
    return m.group(1)


def _don_vi(than, dau_muc_co):
    """Chia một mục thành đơn vị theo ###, dòng in đậm mở đầu '**…**', hoặc dòng nhãn ngắn '… · Khách: X'."""
    dv, ten, buf = [], '', []
    for d in than.split('\n'):
        if d.startswith('### ') or re.match(r'^\*\*[^*|]+\*\*', d):
            dv.append((ten, buf)); ten, buf = d.lstrip('#').strip(), []
        else:
            buf.append(d)
    dv.append((ten, buf))
    ra = []
    for ten, buf in dv:
        mk = _mk(ten)
        co = (mk == 'Có') if mk else dau_muc_co
        if mk and mk != 'Có':
            continue
        cau, bang = [], []
        for d in buf + ['']:
            if d.strip().startswith('|'):
                bang.append(d); continue
            if bang:
                cau += _bang(bang, co); bang = []
            s = d.strip()
            if not s or NOI_BO.search(s):
                continue
            m = _mk(s)
            if m and len(sach(s)) < 110:           # dòng nhãn ngắn: áp cho các dòng sau trong đơn vị
                co = (m == 'Có'); continue
            if m in ('Không', 'CV'):
                continue
            if co or m == 'Có':
                cau.append(sach(s.replace('✅', '')))
        cau = [c for c in cau if len(c) > 3]
        if cau:
            ra.append((sach(re.sub(r'·.*$', '', ten)), cau))
    return ra


def doc_fs_dip(duong_dan, ten_sp):
    s = open(duong_dan, encoding='utf-8').read()
    if 'ĐÃ KHÓA' not in s[:2500]:
        return None, None
    s = re.sub(r'^(\d+\\?\.\s+FAQ[^\n]*)', r'## \1', s, flags=re.M)   # FAQ không có '## ' (FS tai nạn)
    muc, hoi = [], []
    for blk in re.split(r'^## ', s, flags=re.M)[1:]:
        dau, _, than = blk.partition('\n')
        ten = sach(re.sub(r'^\d+\\?\.\s*', '', dau.strip()))
        ten = re.sub(r'\s*\((?:chỉ|mọi|Khách)[^)]*\)', '', ten)   # bỏ ghi chú nội bộ trong tiêu đề
        tl = ten.lower()
        if BO.search(tl) or _mk(dau) in ('Không', 'CV'):
            continue
        if 'faq' in tl:
            dong = [d for d in than.split('\n') if d.strip().startswith('|')]
            if len(dong) > 2:                              # FAQ dạng bảng: # | Câu hỏi | Trả lời | Khách | …
                dau = [sach(c).lower() for c in _o(dong[0])]
                iq = next((i for i, c in enumerate(dau) if 'câu hỏi' in c), None)
                ia = next((i for i, c in enumerate(dau) if 'trả lời' in c), None)
                ik = next((i for i, c in enumerate(dau) if c == 'khách'), None)
                for d in dong[2:]:
                    o = _o(d)
                    if None not in (iq, ia, ik) and max(iq, ia, ik) < len(o) and sach(o[ik]).startswith('Có') and not NOI_BO.search(d):
                        hoi.append({'q': sach(o[iq]), 'a': sach(o[ia])})
                continue
            for m in re.finditer(r'^\d+\.\s+\*\*(.+?)\*\*\s*[–-]\s*(.+?)(?=^\d+\.\s+\*\*|\Z)', than, re.M | re.S):
                q, a = sach(m.group(1)), m.group(2)
                if re.search(r'\(CV\)|\bCV\b\s*$', a.strip()) or _mk(a) in ('CV', 'Không') or NOI_BO.search(a):
                    continue
                hoi.append({'q': q, 'a': sach(a)})
            continue
        if 'chuyển' in tl and ('nhân viên' in tl or 'chuyên viên' in tl):
            ds = [sach(re.sub(r'^\d+\\?\.\s*', '', d)) for d in than.split('\n') if re.match(r'^\d+\\?\.', d.strip())]
            if ds:
                muc.append({'h': ten_sp + ' › Khi nào chuyển chuyên viên (chatbot không tự trả lời, mời khách để lại số)',
                            'x': ' · '.join(x for x in ds if not NOI_BO.search(x))})
            continue
        tom_tat = 'tóm tắt' in tl
        for ten_con, cau in _don_vi(than, tom_tat):
            h = ten + (' › ' + re.sub(r'^\d+(\.\d+)*\.\s*', '', ten_con) if ten_con else '')
            buf = ''
            for c in cau:                                 # gộp câu thành đoạn ≤ 1400 ký tự
                if buf and len(buf) + len(c) > 1400:
                    muc.append({'h': h, 'x': buf}); buf = ''
                buf = (buf + ' · ' + c) if buf else c
            if buf:
                muc.append({'h': h, 'x': buf})
    return muc, hoi


if __name__ == '__main__':
    import sys, json
    m, h = doc_fs_dip(sys.argv[1], 'SP')
    print(len(m), 'đoạn', len(h), 'câu hỏi')
    for x in m:
        print('##', x['h'][:90], '|', x['x'][:220])
    for x in h[:5]:
        print('Q', x['q'], '|', x['a'][:150])
