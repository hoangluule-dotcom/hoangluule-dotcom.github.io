/* Đối chiếu phí tự nguyện và bắt buộc trên trang bao-hiem-xay-dung.html với Phụ lục A
   của hai Fact Sheet (xây dựng, lắp đặt), rồi thử vài ca tính phí. Chạy: node scripts/test_phi_xay_dung.js */
const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','bao-hiem-xay-dung.html'),'utf8');
const lay=t=>JSON.parse(html.match(new RegExp('var '+t+'=(.*);'))[1]);
const TN=lay('BIEU_PHI'),BB=lay('PHI_BB'),KT=lay('KHAU_TRU_BB');
const goc=path.join(__dirname,'..','..','DBV247 ACADEMY V1.0','06.01 DBV - Sản phẩm','05 Kỹ thuật');
const so=x=>parseFloat(String(x).replace(/\*/g,'').replace(',','.'));
function bang(sp,heSo){ // mã → {bb ‰, tn %, kt}
  const d=path.join(goc,sp,'05_TaiLieuBanHang'),f=fs.readdirSync(d).filter(x=>/^02_FS/.test(x)).sort().pop(),r={};
  const t=fs.readFileSync(path.join(d,f),'utf8');
  t.slice(t.search(/^## Phụ lục A/m)).split('\n').forEach(l=>{const c=l.split('|').map(x=>x.trim());const ma=(c[1]||'').replace(' ','.');
    if(/^\d+(\.\d+)+$/.test(ma)&&!(ma in r)&&so(c[3])>0)r[ma]={bb:+(so(c[3])*heSo).toFixed(3),tn:so(heSo===1?c[4]:c[5]),kt:c[6]};});
  return r;
}
const FS={1:bang('Mọi rủi ro xây dựng',1),2:bang('Mọi rủi ro lắp đặt',10)};
// Mục trên trang → các mã trong Phụ lục A (mỗi phần tử = một mức tầng hầm)
const MA={1:{'0-0':['1.1.1','1.1.2','1.1.3'],'0-1':['1.2.1.1 1.2.2.1 1.2.4.1','1.2.1.2 1.2.2.2 1.2.4.2','1.2.1.3 1.2.2.3 1.2.4.3'],
 '0-2':['1.2.5.1 1.2.6.1 1.2.7.1 1.2.8.1','1.2.5.2 1.2.6.2 1.2.7.2 1.2.8.2','1.2.5.3 1.2.6.3 1.2.7.3 1.2.8.3'],'0-3':['1.2.3.2'],'0-4':['1.2.3.1'],
 '1-0':['2.7.1.1 2.7.1.5 2.7.1.6'],'1-1':['2.7.5.2 2.7.5.3'],'1-2':['2.7.5.1'],'1-3':['2.7.3.1 2.7.3.3 2.7.4.1 2.7.4.2'],'1-4':['2.2.6 2.2.9'],
 '1-5':['2.6.2.1 2.6.2.3 2.6.2.4'],'1-6':['2.5.6'],'1-7':['2.1.3'],'1-8':['2.4.2'],'1-9':['2.5.1 2.5.2'],'1-10':['2.5.3'],'1-11':['2.5.4'],'1-12':['2.5.5'],
 '2-0':['4.1.2'],'2-1':['4.1.1'],'2-2':['4.3.1'],'2-3':['4.2.1'],'2-5':['3.6.1'],'2-6':['3.6.2'],'2-7':['3.1.1 3.2.3'],'2-8':['4.6.1 4.6.2'],'2-9':['4.7.1'],
 '3-0':['5.1.1'],'3-1':['5.1.2'],'3-2':['5.1.3 5.2']},
 2:{'0-0':['1.1 1.3 1.4'],'0-1':['1.6'],'0-2':['1.8 1.9'],'1-0':['2.7.1.1 2.7.1.11'],'1-1':['2.7.1.6 2.7.1.7'],'1-2':['2.7.5.1 2.7.5.8'],'1-3':['2.7.3.1'],'1-4':['2.7.4.1'],
 '1-5':['2.6.2.1 2.6.2.5 2.6.3'],'1-6':['2.6.2.2'],'1-7':['2.5.16'],'1-8':['2.2.1.1 2.2.1.4'],'1-9':['2.1.1'],'1-10':['2.1.2'],'2-0':['2.5.17'],'2-1':['2.5.12.1'],
 '2-2':['2.5.12.2'],'2-3':['2.5.15'],'2-4':['2.5.13.1'],'3-0':['3.1.3'],'3-1':['3.2.3'],'3-2':['3.4.6'],'3-3':['4.1.1 4.1.2']}};
let n=0;
for(const L of ['1','2']){
  assert.deepStrictEqual(Object.keys(BB[L]).sort(),Object.keys(MA[L]).sort());
  TN[L].forEach((g,gi)=>g[1].forEach((m,mi)=>{const k=gi+'-'+mi;if(!BB[L][k]){assert.strictEqual(m[0],'Hầm, tàu điện ngầm');return;}
    MA[L][k].forEach((ds,h)=>{const d=ds.split(' ').map(c=>{assert(FS[L][c],L+' '+c);return FS[L][c];}),bb=d.map(x=>x.bb);
      const muc=[].concat(BB[L][k][0][h]);
      assert.deepStrictEqual([muc[0],muc[muc.length-1]],[Math.min(...bb),Math.max(...bb)],m[0]+' bắt buộc');
      const tn=d.map(x=>x.tn),r=m[1][h];if(r[0])assert.deepStrictEqual([r[0],r[r.length-1]],[Math.min(...tn),Math.max(...tn)],m[0]+' tự nguyện');
      if(BB[L][k][1])d.forEach(x=>assert.strictEqual(x.kt,BB[L][k][1],m[0]+' khấu trừ'));
      else assert(new Set(d.map(x=>x.kt)).size>1);n++;});
  }));
}
// Khấu trừ: ví dụ của Nghị định, công trình 15 tỷ → M 150/30, N 200/40
assert.deepStrictEqual(KT.find(d=>15<d[0]).slice(1),[150,30,200,40]);
assert.deepStrictEqual(KT,[[10,100,20,150,40],[20,150,30,200,40],[100,200,60,300,80],[600,300,80,500,150],[700,500,100,700,200],[1000,700,200,1000,400]]);
console.log('ĐẠT: '+n+' mức phí khớp Fact Sheet');
