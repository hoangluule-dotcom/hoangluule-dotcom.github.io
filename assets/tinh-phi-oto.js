/* Công cụ tính phí ô tô, dùng chung: trang chủ, /bao-hiem-vat-chat-oto, /bao-hiem-oto-dien (kiểu dáng: tinh-phi-oto.css).
   Biểu phí: assets/bieu-phi-dbv.js (QĐ 598/2026). Giá xe: assets/gia-xe-tham-khao.js.
   Tab nào có aria-selected=true trong HTML thì mở trước. Kết quả gần nhất nằm ở window.DBV_TINH_PHI để form của trang gửi kèm. */
(function(){
  var $=function(i){return document.getElementById(i)};
  if(!$('hg-cc-oto')) return;
  var dang='', TRANG={tnds:'/bao-hiem-tnds-oto',xang:'/tinh-phi-vat-chat-oto',dien:'/bao-hiem-oto-dien'}, tomTat='';
  var vnd=function(n){return Math.round(n).toLocaleString('vi-VN')+'đ'};
  var tl=function(r){return r.toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:3})+'%'};
  var so=function(x){return parseInt(String(x).replace(/\D/g,''),10)||0};
  /* năm đăng ký: xe xăng đến 15 năm, xe điện đến dưới 10 năm (PL02) */
  [['x',15],['d',9]].forEach(function(a){ var y=new Date().getFullYear(), sel=$('tp-'+a[0]+'-nam'); for(var n=y;n>=y-a[1];n--){ var o=new Option(n,n); if(n===y-2) o.selected=true; sel.add(o); } });
  function ra(phi,ghi){ $('tp-phi').textContent=phi; $('tp-ghi').textContent=ghi; }
  var RIENG=' Chuyên viên DBV247 báo giá trong giờ làm việc.';
  function tinh(){
    if($('tp-chi-tiet')) $('tp-chi-tiet').href=TRANG[dang];
    tinhLai(); window.DBV_TINH_PHI=tomTat;
  }
  function tinhLai(){
    tomTat='';
    $('tp-nhan').textContent=dang==='tnds'?'Phí/năm, đã gồm VAT':'Phí tham khảo/năm, đã gồm VAT';
    if(dang==='tnds'){ var o=$('tp-tnds'); ra(vnd(+o.value),'Theo Phụ lục I, Nghị định 67/2023/NĐ-CP. Phí cho hợp đồng 1 năm.');
      tomTat='TNDS ô tô '+o.selectedOptions[0].parentNode.label+' – '+o.selectedOptions[0].text+': '+vnd(+o.value); return; }
    var B=window.BieuPhiDBV; if(!B){ ra('—','Đang tải biểu phí…'); return; }
    var xd=dang==='dien', V=so($(xd?'tp-d-gt':'tp-x-gt').value), y=+$(xd?'tp-d-nam':'tp-x-nam').value, nhom=xd?'nkd':$('tp-x-nhom').value;
    var g=B.nhomTuoi(y,nhom,xd), rieng='';
    if(!(V>=50e6)) rieng='Giá trị xe cần từ 50 triệu đồng trở lên.';
    else if(V>10e9) rieng='Số tiền bảo hiểm trên 10 tỷ đồng cần DBV xem xét riêng.';
    else if(!xd&&g<0) rieng='Xe từ 15 năm sử dụng cần DBV xem xét riêng.';
    else if(!xd&&nhom==='kd'&&g===3) rieng='Xe kinh doanh từ 10 năm sử dụng cần DBV xem xét riêng.';
    var xe=['hang','dong','ban'].map(function(k){return $('tp-'+(xd?'d':'x')+'-'+k).value;}).join(' ').trim();
    var xeTom=(xd?'Vật chất ô tô điện, hybrid':'Vật chất xe xăng ('+$('tp-x-nhom').selectedOptions[0].text+')')+(xe?' '+xe:'')+', giá trị '+vnd(V)+', năm ĐK '+y;
    if(rieng) tomTat=xeTom+', cần báo giá riêng';
    if(rieng){ ra('Cần báo giá riêng',rieng+RIENG); return; }
    var k=B.tinhPhi(xd?{nhom_xe:'nkd',xe_dien:true,gia_tri_xe:V,nam_dang_ky:y,khu_vuc:'khac',bs01:true,bs02:true,bs06:true,ev21:true,ev24:true,giam_km:true}
                     :{nhom_xe:nhom,gia_tri_xe:V,nam_dang_ky:y,khu_vuc:'khac',bs01:$('tp-x-bs01').checked,bs02:$('tp-x-bs02').checked,bs06:$('tp-x-bs06').checked});
    if(!k.ok){ tomTat=xeTom+', cần báo giá riêng'; ra('Cần báo giá riêng',RIENG.trim()); return; }
    if(!xd){ var c=$('tp-x-bs02'); c.disabled=!k.bs02_duoc_phep; c.parentNode.classList.toggle('tat',c.disabled); }
    ra(vnd(k.phi),(k.ap_phi_toi_thieu?'Áp dụng mức phí tối thiểu.':'Tỷ lệ '+tl(k.ty_le_ap_dung)+' giá trị xe.')+(!xd&&!k.bs02_duoc_phep?' BS02 cần DBV duyệt riêng nên chưa tính.':'')+' Giả định tham gia lần đầu, số tiền bảo hiểm bằng giá trị xe, khấu trừ 500.000đ/vụ. Phí chính thức do chuyên viên DBV247 tính và gửi.');
    tomTat=xeTom+(!xd?', ĐKBS '+['bs01','bs02','bs06'].filter(function(b){var c=$('tp-x-'+b);return c.checked&&!c.disabled;}).join('/').toUpperCase():'')+': '+vnd(k.phi)+'/năm'+(xd&&V>=400e6&&V<800e6?' (chưa kiểm tra số km)':'');
  }
  /* Tra giá xe: tải assets/gia-xe-tham-khao.js (~300 KB) khi khách mở tab xe xăng hoặc xe điện.
     Cột 5 của mỗi dòng: 0 xăng/dầu, 1 điện, 2 hybrid → tab xe xăng chỉ hiện xe xăng/dầu, tab xe điện chỉ hiện xe điện và hybrid. */
  var DS={};
  function uniq(a){return a.filter(function(x,i){return a.indexOf(x)===i;});}
  function chonDs(sel,nhan,arr){sel.innerHTML='';sel.add(new Option(nhan,''));arr.forEach(function(x){sel.add(new Option(x,x));});sel.disabled=!arr.length;}
  /* Ô gõ để tìm đặt trước <select>; <select> ẩn vẫn giữ giá trị đã chọn nên phần còn lại không phải đổi */
  function goTim(sel,ten,goiY){
    var o=document.createElement('input'), ul=document.createElement('ul'), hop=document.createElement('span'), dau=-1;
    var gon=function(t){return t.toUpperCase().replace(/[^A-Z0-9]/g,'');};
    o.type='text'; o.autocomplete='off'; o.spellcheck=false; o.placeholder=goiY; ul.id=sel.id+'-ds'; ul.hidden=true; hop.className='hg-tp-tim';
    [['role','combobox'],['aria-label',ten],['aria-autocomplete','list'],['aria-expanded','false'],['aria-controls',ul.id]].forEach(function(a){o.setAttribute(a[0],a[1]);});
    ul.setAttribute('role','listbox'); ul.setAttribute('aria-label',ten);
    sel.hidden=true; hop.appendChild(o); hop.appendChild(ul); sel.parentNode.insertBefore(hop,sel);
    function dongBo(){ o.value=sel.value; o.disabled=sel.disabled; }
    function dongDs(){ ul.hidden=true; dau=-1; o.setAttribute('aria-expanded','false'); o.removeAttribute('aria-activedescendant'); }
    function dat(v){ dongDs(); if(v!==sel.value){ sel.value=v; sel.dispatchEvent(new Event('change')); } dongBo(); }
    function to(i){ var li=ul.querySelectorAll('[role=option]'); if(!li.length) return; dau=(i+li.length)%li.length;
      li.forEach(function(x,k){x.setAttribute('aria-selected',k===dau);}); o.setAttribute('aria-activedescendant',li[dau].id); li[dau].scrollIntoView({block:'nearest'}); }
    function mo(q){
      var k=gon(q), ds=[].slice.call(sel.options,1).map(function(x){return x.value;}).filter(function(v){return gon(v).indexOf(k)>=0;});
      if(k) ds.sort(function(a,b){return (gon(a).indexOf(k)>0)-(gon(b).indexOf(k)>0);});
      ul.innerHTML='';
      ds.forEach(function(v,i){ var li=document.createElement('li'); li.id=ul.id+i; li.setAttribute('role','option'); li.textContent=v; ul.appendChild(li); });
      if(!ds.length){ var li=document.createElement('li'); li.className='trong'; li.textContent='Không có trong danh sách. Anh/chị tự nhập giá trị xe ở ô bên dưới.'; ul.appendChild(li); }
      ul.hidden=false; dau=-1; o.setAttribute('aria-expanded','true'); if(k) to(0);
    }
    o.addEventListener('focus',function(){ o.select(); mo(''); });
    o.addEventListener('click',function(){ if(ul.hidden) mo(''); });
    o.addEventListener('input',function(){ mo(o.value); });
    o.addEventListener('blur',function(){ dongDs(); if(!o.value.trim()) dat(''); else dongBo(); });
    o.addEventListener('keydown',function(e){
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(ul.hidden) mo(''); to(e.key==='ArrowDown'?dau+1:dau<0?-1:dau-1); }
      else if(e.key==='Enter'&&!ul.hidden){ e.preventDefault(); if(dau>=0) dat(ul.children[dau].textContent); }
      else if(e.key==='Escape') dongDs();
    });
    ul.addEventListener('mousedown',function(e){ e.preventDefault(); });
    ul.addEventListener('click',function(e){ e.preventDefault(); if(e.target.getAttribute('role')==='option') dat(e.target.textContent); });
    sel.addEventListener('change',dongBo); dongBo();
  }
  function traXe(x){
    var D=DS[x], q=function(k){return $('tp-'+x+'-'+k);}, hang=q('hang'), dong=q('dong'), nsx=q('namsx'), ban=q('ban'), tt=q('tt');
    function rows(){return (D[hang.value]||{})[dong.value]||[];}
    chonDs(hang,'Chọn hãng xe',Object.keys(D).sort());
    goTim(hang,'Hãng xe','Chọn hãng xe'); goTim(dong,'Dòng xe','Chọn dòng xe');
    hang.addEventListener('change',function(){chonDs(dong,'Chọn dòng xe',Object.keys(D[hang.value]||{}).sort());dong.dispatchEvent(new Event('change'));});
    dong.addEventListener('change',function(){chonDs(nsx,'Chọn năm',uniq(rows().map(function(r){return r[0];})).sort().reverse());chonDs(ban,'Chọn phiên bản',[]);tt.textContent='';});
    nsx.addEventListener('change',function(){var v=uniq(rows().filter(function(r){return r[0]==nsx.value;}).map(function(r){return r[1];}));chonDs(ban,'Chọn phiên bản',v);if(v.length===1){ban.selectedIndex=1;ban.dispatchEvent(new Event('change'));}});
    ban.addEventListener('change',function(){
      var r=rows().filter(function(r){return r[0]==nsx.value&&r[1]===ban.value;})[0]; if(!r) return;
      q('gt').value=r[2].toLocaleString('vi-VN');
      var y=q('nam'), coNam=!!y.querySelector('option[value="'+r[0]+'"]'); if(coNam) y.value=r[0];
      tt.textContent='✓ Giá tham khảo tháng '+DBV_GIA_XE_KY+' ('+(r[3]===1?'xe mới, tổng hợp từ nguồn công khai':r[0]>=+DBV_GIA_XE_KY.slice(3)?'ước tính':'xe đã qua sử dụng, ước tính')+'): '+vnd(r[2])+'. '
        +(coNam?'Đã điền giá trị xe và năm đăng ký theo năm sản xuất':'Đã điền giá trị xe; xe từ '+(x==='d'?'10':'15')+' năm sử dụng cần DBV xem xét riêng')+', anh/chị sửa lại nếu khác. Giá trị bảo hiểm chính thức do DBV thẩm định.';
      tinh();
    });
  }
  function taiGiaXe(){
    if(taiGiaXe.dang) return; taiGiaXe.dang=1;
    var sc=document.createElement('script'); sc.src='/assets/gia-xe-tham-khao.js?v='+new Date().toISOString().slice(0,10); /* mỗi ngày tải lại một lần để có giá mới */ sc.async=true;
    sc.onload=function(){ var G=window.DBV_GIA_XE; if(!G) return;
      DS={x:{},d:{}};
      Object.keys(G).forEach(function(h){ Object.keys(G[h]).forEach(function(m){ G[h][m].forEach(function(r){
        var t=r[4]?'d':'x'; ((DS[t][h]=DS[t][h]||{})[m]=DS[t][h][m]||[]).push(r); }); }); });
      traXe('x'); traXe('d'); };
    sc.onerror=function(){ taiGiaXe.dang=0; ['x','d'].forEach(function(x){ $('tp-'+x+'-hang').options[0].text='Chưa tải được danh sách'; $('tp-'+x+'-tt').textContent='Chưa tải được danh sách xe. Anh/chị tự nhập giá trị xe ở ô bên dưới.'; }); };
    document.head.appendChild(sc);
  }
  ['tp-x-gt','tp-d-gt'].forEach(function(id){ $(id).addEventListener('input',function(){var v=so(this.value);this.value=v?v.toLocaleString('vi-VN'):'';}); });
  var the=[].slice.call(document.querySelectorAll('.hg-tp-chon [role=tab]'));
  function chon(t,focus){
    the.forEach(function(x){ var on=x===t; x.setAttribute('aria-selected',on); x.tabIndex=on?0:-1; $(x.getAttribute('aria-controls')).hidden=!on; });
    dang=t.getAttribute('aria-controls').replace('hg-tp-',''); if(dang!=='tnds') taiGiaXe(); if(focus) t.focus(); tinh();
  }
  the.forEach(function(t,i){
    t.addEventListener('click',function(){ chon(t); });
    t.addEventListener('keydown',function(e){ if(e.key==='ArrowRight'||e.key==='ArrowLeft'){ e.preventDefault(); chon(the[(i+(e.key==='ArrowRight'?1:the.length-1))%the.length],true); } });
  });
  [].forEach.call(document.querySelectorAll('#hg-cc-oto select,#hg-cc-oto input'),function(o){ o.addEventListener('input',tinh); o.addEventListener('change',tinh); });
  /* nút "Tra phí bảo hiểm ô tô" bên trái: cuộn tới khối tính phí */
  var nut=document.querySelector('[data-cc-tab=oto]');
  if(nut) nut.addEventListener('click',function(){ var k=$('hg-cc-phai'), r=k.getBoundingClientRect(); if(r.top<0||r.bottom>innerHeight) k.scrollIntoView({behavior:'smooth',block:'center'}); });
  /* Nhận báo giá: mở form để lại số, gửi kèm mức phí khách vừa tính trong trường "nguon" */
  $('tp-bao-gia').addEventListener('click',function(e){
    var f=$('tu-van'), n=$('hf-need'), ng=$('hf-nguon'); if(!f) return; e.preventDefault();
    if(n) n.value='xe-oto';
    if(ng&&tomTat) ng.value='Tính phí trang chủ – '+tomTat;
    f.scrollIntoView({behavior:'smooth',block:'center'});
    setTimeout(function(){ var ph=$('hf-phone'); if(ph) ph.focus({preventScroll:true}); },600);
  });
  dang=document.querySelector('.hg-tp-chon [aria-selected=true]').getAttribute('aria-controls').replace('hg-tp-','');
  tinh();
  if(dang!=='tnds'){ /* trang sản phẩm: khách cuộn gần tới công cụ mới tải danh sách xe */
    if(!('IntersectionObserver' in window)) taiGiaXe();
    else new IntersectionObserver(function(es,io){ if(es.some(function(e){return e.isIntersecting;})){ io.disconnect(); taiGiaXe(); } },{rootMargin:'600px'}).observe($('hg-cc-oto'));
  }
})();
