/* DBV247 — Công cụ tính phí bảo hiểm hàng hóa XNK (#tinh-phi).
   Nguồn tỷ lệ: Biểu phí PL4 (2025), mục II.B — tỷ lệ phí GỐC, chưa gồm thuế. ICC A theo mặt hàng (mục 3, trang PL4-4 đến 9/13);
   B 0,10%, C 0,07% (trang PL4-4/13). Mỗi mặt hàng ghi số thứ tự trong biểu phí (// #STT).
   Phí hiển thị = STBH × tỷ lệ gốc (tham khảo). KHÔNG nhân hệ số giảm: mức giảm tối đa 40% (mục I.3) là quyền nội bộ, không chào khách.
   Thuế VAT (nếu có) để bản chào phí thể hiện — công cụ không cộng thuế.
   Phí tối thiểu: 10 USD/đơn đã gồm VAT (mục II.C). Biểu phí ghi tiền đồng lệch nhau ("hai trăm ba mươi nghìn" / 250.000) nên
   không hiện số tiền đồng: lô tính bằng VNĐ dưới MIN_VND_NGUONG (lấy mức cao hơn trong hai cách đọc) thì hiện chữ "Phí tối thiểu 10 USD".
   STBH = 110% giá trị hóa đơn khi ô "Cộng 10% lãi dự tính" bật (mặc định bật).
   Hàng chở xá/hầm hàng, xăng dầu, than quặng, xi măng, vỏ container, hàng hạn chế, siêu trường siêu trọng: không tính — chào phí riêng.
   netlify/functions/lib/tinh-phi.js (chatbot) đọc NHOM, MIN, MIN_VND_NGUONG, RATE_B, RATE_C từ tệp này — đổi tên biến thì sửa cả bên đó.
   Lead gửi Netlify form dbv-tuvan bằng fetch('/'); assets/dbv-tracking.js tự gắn nguồn khách, mã CTV
   và tự báo generate_lead — KHÔNG gọi lại generate_lead ở đây kẻo đếm trùng. */
(function(){
'use strict';
var root=document.getElementById('tinh-phi'); if(!root) return;
var MIN={USD:10}, MIN_VND_NGUONG=250000;
var RATE_B=0.10, RATE_C=0.07;

var NHOM=[
 {id:'nong-san', ten:'Nông sản, thực phẩm', vd:'cà phê, gạo, hạt điều, bánh kẹo, đồ uống', a:[0.12,0.18],
  luu:'Nông sản, thực phẩm khô: loại trừ thối mốc do hấp hơi, đổ mồ hôi nếu không do tai nạn trong hành trình.',
  items:[
   {n:'Gạo, cà phê, tiêu, điều, ngũ cốc, đường, chè, thuốc lá đóng bao', r:0.15, kw:'gao ca phe tieu ho tieu hat dieu dieu ca cao hat dau dau kho dau nanh hat lua mi dong bao ngo bap ngu coc yen mach lua mach duong che tra thuoc la tinh bot san khoai mi bot mi mach nha'}, // #1,2,6,7,8,10,13,14,16
   {n:'Mì ăn liền, bánh tráng, sữa bột, bột ngọt, muối', r:0.15, kw:'mi an lien banh trang banh phong tom sua bot bot ngot mi chinh muoi'}, // #9,11,12,15
   {n:'Rượu bia, nước giải khát, nước mắm', r:0.15, kw:'ruou bia nuoc giai khat nuoc ngot do uong nuoc mam'}, // #17,25
   {n:'Hải sản khô, rau quả khô, gia vị khô, mật ong', r:0.15, kw:'hai san kho ca kho muc kho tom kho rau qua kho long nhan vai kho ot kho toi hanh kho gia vi gung nghe moc nhi nam huong mat ong rau cu qua dong hop'}, // #19,32,33,34,98,99,115,116
   {n:'Nguyên liệu thức ăn chăn nuôi (bã đậu nành, cám)', r:0.18, kw:'thuc an chan nuoi thuc an gia suc ba dau nanh cam gao cam co ba cai'}, // #4
   {n:'Bánh kẹo, sô cô la, mứt, nước ép đóng hộp, giấm', r:0.18, kw:'banh keo socola so co la ca cao che pham mut o mai nuoc ep nuoc hoa qua dong hop nuoc sot giam'}, // #117-120
   {n:'Thịt cá hộp, sữa hộp, dầu ăn đóng thùng', r:0.12, kw:'do hop thit hop ca hop sua hop dau an dau thuc vat dau mo'} // #24,26
  ]},
 {id:'dong-lanh', ten:'Hàng đông lạnh, hàng mát', vd:'thủy sản, thịt đông lạnh, trái cây container mát', a:[0.17,0.22], chiA:true,
  luu:'Áp dụng điều khoản riêng cho hàng đông lạnh (Institute Frozen Meat/Food Clauses); chuyên viên sẽ tư vấn yêu cầu nhiệt độ container lạnh.',
  items:[
   {n:'Tôm, cá, thịt, thực phẩm chế biến đông lạnh (container lạnh)', r:0.17, kw:'dong lanh thuy san tom ca muc thit thuc pham che bien container lanh'}, // #27,28,30
   {n:'Trái cây trong container mát', r:0.17, kw:'trai cay tuoi hoa qua tuoi container mat'}, // #29
   {n:'Củ giống trong container mát', r:0.22, kw:'cu giong'} // #31
  ]},
 {id:'may-moc', ten:'Máy móc, điện tử, xe', vd:'thiết bị, linh kiện, máy tính, ô tô mới', a:[0.12,0.20],
  luu:'Thiết bị thí nghiệm có thủy tinh, bóng đèn: loại trừ bể vỡ không do tai nạn. Xe mới: loại trừ trầy xước sơn, mất phụ tùng không khai báo trên vận đơn.',
  items:[
   {n:'Máy móc thiết bị đóng thùng carton, kiện gỗ, pallet', r:0.12, kw:'may moc thiet bi may cnc day chuyen kien go pallet'}, // #48
   {n:'Máy móc thiết bị giá trị cao, đóng gói đặc biệt trong container', r:0.18, kw:'may moc gia tri cao dong goi dac biet'}, // #45
   {n:'Hàng điện tử, máy tính, linh kiện', r:0.15, kw:'dien tu may tinh linh kien ban dan may in may fax photocopy dien thoai'}, // #35,36
   {n:'Dây điện, cáp điện, cáp quang và phụ kiện', r:0.12, kw:'day dien cap dien cap quang', note:'Dây, cáp điện: loại trừ container trần (flat-rack, open top).'}, // #43
   {n:'Thiết bị thí nghiệm có ống nghiệm thủy tinh', r:0.20, kw:'thiet bi thi nghiem ong nghiem'}, // #46
   {n:'Bóng đèn, cáp điện cao thế (container kín)', r:0.20, kw:'bong den bong dien den led cap cao the'}, // #44,47
   {n:'Ô tô, xe máy nguyên chiếc mới', r:0.18, kw:'o to xe hoi xe may xe co gioi xe moi'}, // #37,38
   {n:'Xe đạp, phụ tùng xe đạp', r:0.15, kw:'xe dap phu tung xe dap'}, // #39
   {n:'Săm lốp, sản phẩm cao su, dụng cụ cầm tay, máy khâu', r:0.12, kw:'sam lop cao su dung cu cam tay dung cu co khi may khau'} // #40,41,42,94
  ]},
 {id:'tieu-dung', ten:'Dệt may, giày dép, tiêu dùng', vd:'vải, quần áo, mỹ phẩm, đồ nhựa', a:[0.12,0.20],
  items:[
   {n:'Quần áo, vải, sợi, len, khăn', r:0.15, kw:'det may vai quan ao soi chi bong len khan toc gia'}, // #60,72
   {n:'Giày dép, túi xách, hàng da, găng tay, vợt thể thao', r:0.15, kw:'giay dep tui xach hang da gia da gang tay vot the thao'}, // #56,61,62,63
   {n:'Mỹ phẩm, nước hoa, dầu gội, sản phẩm dưỡng da', r:0.15, kw:'my pham nuoc hoa dau goi kem duong duong da kem danh rang'}, // #64,71
   {n:'Đồ nhựa gia dụng, đồ chơi nhựa', r:0.15, kw:'do nhua do choi nhua gia dung'}, // #56
   {n:'Xà phòng, bột giặt, đồ dùng gia đình, bút, văn phòng phẩm', r:0.12, kw:'xa phong bot giat do dung gia dinh noi tro but van phong pham bong ban cau long'}, // #67,68,69,70,121
   {n:'Tranh ảnh, phim ảnh, tranh sơn dầu', r:0.20, kw:'tranh anh phim anh tranh son dau', note:'Tranh ảnh: phải có tài liệu chứng minh giá trị hàng hóa.'} // #50
  ]},
 {id:'hoa-chat', ten:'Hóa chất, dược phẩm, phân bón', vd:'tân dược, hạt nhựa, sơn, thuốc nhuộm', a:[0.14,0.18],
  luu:'Hóa chất lỏng, sơn, tinh dầu, keo, mực in: loại trừ cháy nổ tự nhiên.',
  items:[
   {n:'Tân dược, nguyên liệu sản xuất tân dược', r:0.15, kw:'duoc pham tan duoc nguyen lieu thuoc'}, // #59
   {n:'Nhựa poly, hạt nhựa đóng bao', r:0.15, kw:'hat nhua nhua poly'}, // #55
   {n:'Phân bón đóng bao', r:0.15, kw:'phan bon'}, // #18
   {n:'Tinh dầu, hương liệu, keo dán, mực in', r:0.15, kw:'tinh dau huong lieu keo dan muc in'}, // #54
   {n:'Hóa chất lỏng đóng thùng, vécni', r:0.14, kw:'hoa chat long vecni'}, // #52
   {n:'Sơn các loại đóng thùng', r:0.15, kw:'son'}, // #76
   {n:'Thuốc trừ sâu, thuốc nhuộm', r:0.16, kw:'thuoc tru sau bao ve thuc vat thuoc nhuom'}, // #53,58
   {n:'Sô đa hóa chất đóng bao', r:0.18, kw:'soda so da hoa chat'} // #57
  ]},
 {id:'sat-thep', ten:'Sắt thép, vật liệu xây dựng', vd:'thép cuộn, tôn, gạch ốp lát, gỗ nguyên liệu', a:[0.12,0.18],
  luu:'Sắt thép, tôn: loại trừ ô-xy hóa, gỉ sét, biến màu tự nhiên nếu không do tai nạn.',
  items:[
   {n:'Sắt thép dạng kiện, cuộn, thanh; tôn; kim loại màu', r:0.12, kw:'sat thep ton thep cuon kim loai mau nhom dong'}, // #80,81,82
   {n:'Que hàn', r:0.15, kw:'que han'}, // #77
   {n:'Gạch, đá ốp lát đóng thùng carton', r:0.18, kw:'gach da op lat'}, // #78
   {n:'Nhựa đường đóng phuy', r:0.12, kw:'nhua duong'}, // #79
   {n:'Gỗ nguyên liệu dạng thanh, tấm, miếng', r:0.15, kw:'go nguyen lieu go thanh go tam go xe', note:'Gỗ nguyên liệu: loại trừ gãy, nứt, cong vênh, trầy xước nếu không do tai nạn.'} // #89
  ]},
 {id:'do-go', ten:'Đồ gỗ, mây tre, thủ công', vd:'nội thất, ván sàn, mây tre đan, thảm', a:[0.12,0.25],
  luu:'Đồ gỗ, ván sàn: loại trừ gãy, nứt, cong vênh, trầy xước không do tai nạn. Mây tre, nhang: loại trừ nấm mốc do hấp hơi.',
  items:[
   {n:'Đồ gỗ nội thất tháo rời, đóng gói trong bao kiện', r:0.22, kw:'do go noi that ban ghe tu giuong sofa thao roi'}, // #92
   {n:'Đồ gỗ chạm trổ đã lắp thành bàn, ghế, tủ (chèn lót kỹ)', r:0.25, kw:'do go cham tro tram tro da lap'}, // #91
   {n:'Gỗ ván sàn', r:0.16, kw:'van san san go'}, // #90
   {n:'Mây tre đan, đũa, tăm, guốc', r:0.12, kw:'may tre dan tre nua song may dua tam guoc'}, // #83,84,85,87,88
   {n:'Hương (nhang)', r:0.15, kw:'huong nhang'}, // #86
   {n:'Thảm, chiếu cói, hàng thêu ren, đồ bạc', r:0.15, kw:'tham chieu coi theu ren to tam do bac thu cong my nghe hoa gia'} // #107,109,110,111,113
  ]},
 {id:'de-vo', ten:'Hàng dễ vỡ', vd:'gốm sứ, thủy tinh, sơn mài, kính tấm', a:[0.30,2.00],
  luu:'Hàng dễ vỡ: loại trừ bể vỡ không do tai nạn; một số mặt hàng có mức khấu trừ riêng.',
  items:[
   {n:'Ly, tách, chén thủy tinh, sành sứ – đóng thùng carton', r:1.00, kw:'ly tach chen thuy tinh sanh su bat dia carton', note:'Mức khấu trừ tối thiểu 1%.'}, // #74
   {n:'Ly, tách, chén thủy tinh, sành sứ – carton chèn lót kỹ, đóng kiện gỗ', r:0.30, kw:'ly tach chen thuy tinh sanh su bat dia kien go', note:'Mức khấu trừ tối thiểu 0,5%.'}, // #75
   {n:'Đồ sành sứ thủ công mỹ nghệ', r:0.40, kw:'gom su my nghe binh lo sanh su thu cong'}, // #112
   {n:'Sừng, ngà, sơn mài, đồi mồi', r:0.70, kw:'sung nga son mai doi moi'}, // #108
   {n:'Kính tấm đóng kiện', r:2.00, kw:'kinh tam kinh xay dung guong', note:'Mức khấu trừ tối thiểu 2%.'} // #73
  ]},
 {id:'giay', ten:'Giấy, bao bì', vd:'giấy cuộn, carton, bao tải', a:[0.12,0.15],
  luu:'Giấy, bao bì: loại trừ ướt mốc do hấp hơi, nhiễm bẩn nếu không do tai nạn.',
  items:[
   {n:'Giấy cuộn, giấy các loại, bao bì carton, nguyên liệu giấy', r:0.12, kw:'giay giay cuon carton bao bi thung hop vo hop bot giay nguyen lieu giay'}, // #102,103,105,106
   {n:'Bao tải đay, gai', r:0.15, kw:'bao tai day gai'} // #104
  ]},
 {id:'da-dung', ten:'Hàng cũ, phế liệu, tạm nhập', vd:'máy cũ, sắt phế liệu, tạm nhập tái xuất', chiC:true, c:0.07,
  luu:'Hàng đã qua sử dụng, phế liệu, tạm nhập tái xuất chỉ nhận bảo hiểm điều kiện C; có thể mua thêm rủi ro phụ.',
  kw:'hang cu qua su dung second hand may cu phe lieu sat phe lieu tam nhap tai xuat tam xuat tai nhap'},
 {id:'sieu-truong', ten:'Hàng siêu trường, siêu trọng', vd:'cẩu, cánh quạt điện gió, thiết bị dự án', lienHe:true,
  lh:'Hàng siêu trường, siêu trọng cần chuyên viên thẩm định phương án xếp dỡ, chằng buộc và hành trình trước khi báo phí.',
  kw:'sieu truong sieu trong cau gian cau truc canh quat dien gio thiet bi du an hang qua kho'},
 {id:'dac-biet', ten:'Hàng rời & hàng đặc biệt', vd:'chở xá, xăng dầu, than quặng, vỏ container, đồ cổ, đá quý', lienHe:true,
  kw:'hang roi cho xa ham tau ham hang xang dau gas khi hoa long than quang khoang san xi mang clinker thach cao da voi cat dat set phoi thep go tron go long do co tac pham nghe thuat dong vat song da quy vang ngoc trai trien lam hang ca nhan do dung ca nhan chuyen nha vo container container rong'}
];

var $=function(id){return document.getElementById(id)};
var st={g:null, item:null, cur:'USD', v:0, k110:true};
var fold=function(s){return (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ').trim()};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var ga=function(ev,p){ if(typeof window.gtag==='function') window.gtag('event',ev,p); };
function nhom(id){ for(var i=0;i<NHOM.length;i++) if(NHOM[i].id===id) return NHOM[i]; return null; }

/* ô nhóm hàng */
var tiles=$('cargo-calc-tiles'), q=$('cargo-calc-q'), sg=$('cargo-calc-sugg');
NHOM.forEach(function(g){
  var b=document.createElement('button');
  b.type='button'; b.className='cargo-calc-tile'; b.dataset.g=g.id; b.setAttribute('aria-pressed','false');
  b.innerHTML='<b>'+esc(g.ten)+'</b><span>'+esc(g.vd)+'</span>';
  b.addEventListener('click',function(){ q.value=''; chonNhom(g.id,null); });
  tiles.appendChild(b);
});

function chonNhom(id,itemIdx){
  st.g=id; st.item=(itemIdx==null?null:itemIdx);
  [].forEach.call(tiles.children,function(t){ t.setAttribute('aria-pressed',t.dataset.g===id?'true':'false'); });
  var g=nhom(id), box=$('cargo-calc-items'), chips=$('cargo-calc-chips');
  chips.innerHTML='';
  if(g.items){
    g.items.forEach(function(it,i){
      var c=document.createElement('button'); c.type='button'; c.className='cargo-calc-chip';
      c.textContent=it.n; c.setAttribute('aria-pressed',st.item===i?'true':'false');
      c.addEventListener('click',function(){ chonNhom(id, st.item===i?null:i); });
      chips.appendChild(c);
    });
    box.hidden=false;
  } else box.hidden=true;
  ga('hh_xnk_chon_nhom',{nhom:id});
  tinh();
}

/* tìm kiếm theo tên hàng (bỏ dấu) */
var idx=[];
NHOM.forEach(function(g){
  idx.push({g:g.id, i:null, label:g.ten, sub:g.vd, hay:fold(g.ten+' '+g.vd+' '+(g.kw||''))});
  (g.items||[]).forEach(function(it,i){ idx.push({g:g.id, i:i, label:it.n, sub:'Nhóm '+g.ten, hay:fold(it.n+' '+it.kw)}); });
});
var hits=[], cursor=-1;
function dong(){ sg.hidden=true; q.setAttribute('aria-expanded','false'); q.removeAttribute('aria-activedescendant'); cursor=-1; }
q.addEventListener('input',function(){
  var t=fold(q.value); if(t.length<2){ dong(); return; }
  var words=t.split(' ');
  hits=idx.map(function(e){
    var h=' '+e.hay, s=0, du=true;
    words.forEach(function(w){ if(h.indexOf(' '+w)>-1) s+=2; else du=false; });
    if(h.indexOf(' '+t)>-1) s+=3;
    if(e.i!==null) s+=0.5;
    return {e:e, s:du?s:0};
  }).filter(function(x){return x.s>0}).sort(function(a,b){return b.s-a.s});
  if(hits.length){ var top=hits[0].s; hits=hits.filter(function(x){return x.s>=top-2.5}).slice(0,6); }
  sg.innerHTML = hits.length
    ? hits.map(function(h,k){return '<li role="option" id="cargo-calc-o'+k+'" data-k="'+k+'" aria-selected="false">'+esc(h.e.label)+'<small>'+esc(h.e.sub)+'</small></li>'}).join('')
    : '<li role="option" id="cargo-calc-o0" data-k="-1" aria-selected="false">Chưa có trong danh sách<small>Chọn “Hàng rời & hàng đặc biệt” hoặc để lại số điện thoại để được báo phí</small></li>';
  sg.hidden=false; q.setAttribute('aria-expanded','true'); cursor=-1;
});
function chonGoiY(k){
  var tu=q.value;
  if(k<0||!hits[k]) chonNhom('dac-biet',null);
  else { chonNhom(hits[k].e.g, hits[k].e.i); q.value=hits[k].e.label; }
  dong();
  ga('hh_xnk_tim_hang',{tu_khoa:tu});
}
sg.addEventListener('mousedown',function(ev){ var li=ev.target.closest('li'); if(li){ ev.preventDefault(); chonGoiY(+li.dataset.k); } });
q.addEventListener('keydown',function(ev){
  if(sg.hidden) return; var n=sg.children.length;
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
    ev.preventDefault(); cursor=(cursor+(ev.key==='ArrowDown'?1:-1)+n)%n;
    [].forEach.call(sg.children,function(li,i){ li.setAttribute('aria-selected',i===cursor?'true':'false'); });
    q.setAttribute('aria-activedescendant',sg.children[cursor].id);
  } else if(ev.key==='Enter'){ ev.preventDefault(); chonGoiY(+sg.children[cursor<0?0:cursor].dataset.k); }
  else if(ev.key==='Escape') dong();
});
q.addEventListener('blur',function(){ setTimeout(dong,150); });

/* giá trị & đơn vị tiền */
var vIn=$('cargo-calc-v');
function dinhDang(n){ return st.cur==='USD' ? n.toLocaleString('en-US') : n.toLocaleString('vi-VN'); }
vIn.addEventListener('input',function(){
  var raw=vIn.value.replace(/[^\d]/g,'').replace(/^0+/,'').slice(0,15);
  st.v=raw?parseInt(raw,10):0;
  vIn.value=raw?dinhDang(st.v):'';
  tinh();
});
var curBtns=root.querySelectorAll('.cargo-calc-cur button');
[].forEach.call(curBtns,function(b){
  b.addEventListener('click',function(){
    st.cur=b.dataset.cur;
    [].forEach.call(curBtns,function(x){ x.setAttribute('aria-pressed',x===b?'true':'false'); });
    vIn.placeholder=st.cur==='USD'?'VD: 50,000':'VD: 1.200.000.000';
    if(st.v) vIn.value=dinhDang(st.v);
    tinh();
  });
});
$('cargo-calc-110').addEventListener('change',function(){ st.k110=this.checked; tinh(); });

/* tính phí */
/* p = STBH × tỷ lệ gốc. Dưới phí tối thiểu: USD → 10; VNĐ → p=null (hiện "10 USD", không quy đổi tiền đồng). */
function phi(rate,stbh){
  var p=stbh*rate/100;
  p = st.cur==='VND' ? Math.round(p/1000)*1000 : Math.round(p*100)/100;
  if(st.cur==='USD') return p<MIN.USD ? {p:MIN.USD, min:true} : {p:p, min:false};
  return p<MIN_VND_NGUONG ? {p:null, min:true} : {p:p, min:false};
}
function tien(n){
  return st.cur==='VND' ? Math.round(n).toLocaleString('vi-VN')+'đ'
    : n.toLocaleString('en-US',{minimumFractionDigits:(n%1?2:0),maximumFractionDigits:2})+' USD';
}
function soPhi(x){ return x.p==null ? MIN.USD+' USD' : tien(x.p); }
function pct(r){ return r.toLocaleString('vi-VN',{maximumFractionDigits:2})+'%'; }

var DK={
  A:{ten:'Điều kiện A – Toàn diện', mo:'Mọi rủi ro gây mất mát, hư hỏng hàng hóa, trừ các loại trừ ghi trong điều khoản.'},
  B:{ten:'Điều kiện B – Mở rộng', mo:'Rủi ro của điều kiện C, thêm động đất, sét đánh, nước biển, nước sông tràn vào tàu, container, kho.'},
  C:{ten:'Điều kiện C – Cơ bản', mo:'Cháy nổ, tàu mắc cạn, chìm, lật, đâm va, ném hàng khỏi tàu, tổn thất chung.'}
};
var ICON_OK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
var ICON_I='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>';

function dongDK(key,html,cls){
  return '<div class="cargo-calc-row '+(cls||'')+'"><h4>'+DK[key].ten+(key==='A'&&cls==='is-rec'?'<span class="cargo-calc-tag">L/C thường yêu cầu</span>':'')+'</h4>'+html+'<p>'+DK[key].mo+'</p></div>';
}
function khongApDung(t){ return '<div class="cargo-calc-price"><small>'+t+'</small></div>'; }
function giaHtml(r1,r2,stbh){
  var a=phi(r1,stbh);
  if(r2==null||r2===r1){
    return '<div class="cargo-calc-price">'+soPhi(a)+(a.min?'<span class="cargo-calc-min">Phí tối thiểu (đã gồm VAT)</span>':'')+'<small>Tỷ lệ phí tham khảo '+pct(r1)+'</small></div>';
  }
  var b=phi(r2,stbh);
  if(a.p===b.p) return giaHtml(r1,null,stbh);
  return '<div class="cargo-calc-price">'+soPhi(a)+' – '+soPhi(b)+'<small>Tỷ lệ phí tham khảo '+pct(r1)+' – '+pct(r2)+', tùy mặt hàng</small></div>';
}

var tomTat='', quanTam='';
window.dbvXnkTinhPhi=function(){ return {quanTam:quanTam, tomTat:tomTat}; };
function baoThayDoi(){ try{ document.dispatchEvent(new CustomEvent('xnk-tinh-phi')); }catch(e){} }
function tinh(){ tinhPhi(); baoThayDoi(); }
function tinhPhi(){
  var out=$('cargo-calc-out'), notes=$('cargo-calc-notes'), g=st.g?nhom(st.g):null;
  notes.innerHTML='';
  $('cargo-calc-lead-h').textContent='Nhận bản chào phí chính thức';
  quanTam = g ? g.ten : '';
  if(g && g.lienHe){ veLienHe(g); return; }
  if(!g || !st.v){
    out.innerHTML='<div class="cargo-calc-empty">'+(g?'Nhập giá trị lô hàng để xem phí của <b>'+esc(g.ten)+'</b>.':'Chọn loại hàng và nhập giá trị lô hàng,<br>phí của 3 điều kiện bảo hiểm sẽ hiện ở đây.')+'</div>';
    tomTat = g ? 'Nhóm hàng: '+g.ten : '';
    return;
  }
  var stbh=st.v*(st.k110?1.1:1);
  var it=(g.items && st.item!=null) ? g.items[st.item] : null;
  if(it) quanTam=g.ten+' / '+it.n;
  var rA1,rA2;
  if(it){ rA1=rA2=it.r; }
  else if(Array.isArray(g.a)){ rA1=g.a[0]; rA2=g.a[1]; }
  else { rA1=rA2=g.a; }

  var html='', rChinh=g.chiC?g.c:rA1;
  if(g.chiC){
    html+=dongDK('A',khongApDung('Không áp dụng'),'is-off');
    html+=dongDK('B',khongApDung('Không áp dụng'),'is-off');
    html+=dongDK('C',giaHtml(g.c,null,stbh),'is-rec');
  } else {
    html+=dongDK('A',giaHtml(rA1,rA2,stbh),'is-rec');
    if(g.chiA){
      html+=dongDK('B',khongApDung('Dùng điều khoản đông lạnh riêng'),'is-off');
      html+=dongDK('C',khongApDung('Dùng điều khoản đông lạnh riêng'),'is-off');
    } else {
      html+=dongDK('B',giaHtml(RATE_B,null,stbh));
      html+=dongDK('C',giaHtml(RATE_C,null,stbh));
    }
  }
  var chinh=phi(rChinh,stbh), anyMin=chinh.min;
  var stbhHien = st.cur==='VND' ? Math.round(stbh) : Math.round(stbh*100)/100;
  html+='<p class="cargo-calc-protect">Số tiền bảo hiểm <b>'+tien(stbhHien)+'</b>. Phí tham khảo theo tỷ lệ phí gốc của biểu phí. Phí chính thức theo bản chào phí.</p>';
  out.innerHTML=html;

  var n=[];
  if(anyMin) n.push(['warn','Lô hàng nhỏ đang tính ở mức phí tối thiểu cho một giấy chứng nhận. Nếu doanh nghiệp có nhiều lô trong năm, hãy hỏi chuyên viên phương án bảo hiểm cả năm thay vì cấp lẻ từng lô.']);
  n.push(['ok','Nhập khẩu theo giá CIF? Người bán chỉ bắt buộc mua điều kiện C, mức bảo hiểm tối thiểu. Mua điều kiện A trong nước giúp bạn tự chủ phạm vi bảo hiểm và làm hồ sơ bồi thường ngay tại Việt Nam.']);
  n.push(['ok','Bảo hiểm phải có hiệu lực trước khi hàng bắt đầu được vận chuyển. Gửi yêu cầu sớm để kịp ngày tàu chạy hoặc chuyến bay cất cánh.']);
  var ln=(it&&it.note)?it.note+' ':'';
  if(g.luu||ln) n.push(['info','Lưu ý nhóm hàng: '+ln+(g.luu||'')+' Chuyên viên sẽ giải thích rõ phạm vi trước khi cấp đơn.']);
  notes.innerHTML=n.map(function(x){ return '<li'+(x[0]==='warn'?' class="is-warn"':'')+'>'+(x[0]==='ok'?ICON_OK:ICON_I)+'<span>'+x[1]+'</span></li>'; }).join('');

  var phiA = g.chiC ? '—' : soPhi(phi(rA1,stbh))+' ('+pct(rA1)+')'+(rA2!==rA1?' – '+soPhi(phi(rA2,stbh))+' ('+pct(rA2)+')':'');
  var phiB = (g.chiC||g.chiA) ? '—' : soPhi(phi(RATE_B,stbh))+' ('+pct(RATE_B)+')';
  var phiC = g.chiA ? '—' : soPhi(phi(g.chiC?g.c:RATE_C,stbh))+' ('+pct(g.chiC?g.c:RATE_C)+')';
  tomTat='Nhóm hàng: '+g.ten+(it?' / '+it.n:'')+' | Giá trị hóa đơn: '+dinhDang(st.v)+' '+st.cur+' | STBH: '+tien(stbhHien)+(st.k110?' (110%)':' (100%)')+' | Phí tham khảo theo tỷ lệ gốc biểu phí, chưa gồm thuế (tối thiểu 10 USD đã gồm VAT) A: '+phiA+' · B: '+phiB+' · C: '+phiC;
  ga('hh_xnk_xem_phi',{nhom:g.id, tien_te:st.cur});
}
function veLienHe(g){
  var mo=g.lh||'Hàng chở xá trong hầm tàu, xăng dầu, than quặng, xi măng, vỏ container và hàng hạn chế (đồ cổ, đá quý, động vật sống…) được chào phí theo điều khoản và hành trình cụ thể.';
  $('cargo-calc-out').innerHTML='<div class="cargo-calc-contact"><b>Nhóm hàng này cần chào phí riêng</b>'+esc(mo)+' Chuyên viên sẽ báo phí sau khi trao đổi ngắn với bạn.</div>';
  $('cargo-calc-lead-h').textContent='Để lại số điện thoại để nhận báo phí';
  tomTat='Nhóm hàng: '+g.ten+' (cần chào phí riêng)'+(st.v?' | Giá trị hóa đơn: '+dinhDang(st.v)+' '+st.cur:'')+(q.value?' | Mô tả: '+q.value:'');
}

/* gửi lead – Netlify Forms dbv-tuvan */
var form=$('cargo-calc-form'), tel=$('cargo-calc-tel'), err=$('cargo-calc-err'), btn=$('cargo-calc-send'), busy=false;
function baoLoi(t){ err.textContent=t; err.hidden=false; }
tel.addEventListener('input',function(){ err.hidden=true; });
form.addEventListener('submit',function(ev){
  ev.preventDefault(); if(busy) return;
  if(form.elements['bot-field'].value) return;
  var so=tel.value.replace(/[\s().\-]/g,'').replace(/^\+?84/,'0');
  if(!/^0[35789]\d{8}$/.test(so)){ baoLoi('Số điện thoại chưa đúng. Ví dụ: 0912 345 678'); tel.focus(); return; }
  err.hidden=true; busy=true; btn.disabled=true; btn.textContent='Đang gửi…';
  var body=new URLSearchParams({
    'form-name':'dbv-tuvan',
    'san-pham':'Bảo Hiểm Hàng Hóa Xuất Nhập Khẩu',
    'dien-thoai':so,
    'muc-quan-tam':quanTam||'Chưa chọn nhóm hàng',
    'nhu-cau':tomTat||'Chưa chọn nhóm hàng, chưa nhập giá trị',
    'trang':location.href,
    'nguon':'Máy tính phí – Hàng hóa XNK'
  }).toString();
  /* Xem trước trên máy (localhost): không gửi thật, chỉ ghi payload ra Console. */
  var xemTruoc=['localhost','127.0.0.1',''].indexOf(location.hostname)>-1;
  var gui;
  if(xemTruoc){ window.__xnkCalcPayload=body; if(window.console) console.info('[xnk-calc] Bản xem trước, chưa gửi:',body); gui=Promise.resolve({ok:true}); }
  else gui=fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:body});
  gui.then(function(r){
    if(!r.ok) throw new Error(r.status);
    $('cargo-calc-formwrap').hidden=true;
    var ok=$('cargo-calc-ok');
    ok.innerHTML='<b>Đã nhận số '+esc(so)+'.</b><br>Chuyên viên DBV sẽ gọi lại trong giờ làm việc để xác nhận lô hàng và gửi bản chào phí. Cần gấp, gọi ngay 0869 656 561.'+(xemTruoc?'<br><small>(Bản xem trước trên máy: thông tin chưa được gửi thật.)</small>':'');
    ok.hidden=false; ok.focus({preventScroll:true});
  }).catch(function(){
    baoLoi('Chưa gửi được. Vui lòng thử lại hoặc gọi 0869 656 561.');
    busy=false; btn.disabled=false; btn.textContent='Nhận bản chào phí';
  });
});
})();
