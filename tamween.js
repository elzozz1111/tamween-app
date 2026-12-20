/* tamween.js - صرف السلع التموينية - كامل */
(function(){
"use strict";
var KEY = "tamweenDisbursementV1";
var data = null;
var selected = null;
var cart = [];

function load(){
  try{ var s = localStorage.getItem(KEY); if(s) data = JSON.parse(s); }catch(e){ data = null; }
  if(!data || !Array.isArray(data.goods)) data = {goods:[], advances:[], disbursements:[]};
  data.goods = data.goods || []; data.advances = data.advances || []; data.disbursements = data.disbursements || [];
  return data;
}
function save(){ try{ localStorage.setItem(KEY, JSON.stringify(data)); }catch(e){} }
function id(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function monthKey(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"); }
function money(n){ return new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(n||0))+" ج.م"; }
function el(i){ return document.getElementById(i); }
function esc(t){ var d=document.createElement("div"); d.textContent=String(t==null?"":t); return d.innerHTML; }

function showScreen(screenId){
  ["screen-home","screen-names","screen-dash","screen-remain","screen-shop","screen-archive","screen-users","screen-log","screen-tamween","screen-mobile-punched","screen-mobile-remaining"].forEach(function(s){
    var sec=document.getElementById(s); if(sec) sec.classList.toggle("hidden", s!==screenId);
  });
}
function open(){
  load(); selected=null; cart=[];
  if(el("tamweenCardSearch")) el("tamweenCardSearch").value="";
  if(el("tamweenCardResults")) el("tamweenCardResults").innerHTML="";
  if(el("tamweenCardInfo")) el("tamweenCardInfo").classList.add("hidden");
  if(el("tamweenQuotaBox")) el("tamweenQuotaBox").innerHTML='<div class="empty-state">دور على البطاقة الأول بالاسم.</div>';
  renderGoods(); renderAdvances(); renderHistory(); renderCart(); switchTab("disburse");
}
window.tamweenOpen = open;

function switchTab(tab){
  ["disburse","goods","advances","history"].forEach(function(t){
    var p=el("tamweenTab-"+t); if(p) p.classList.toggle("hidden", t!==tab);
  });
  document.querySelectorAll("[data-tamween-tab]").forEach(function(b){ b.classList.toggle("active", b.dataset.tamweenTab===tab); });
  if(tab==="goods") renderGoods();
  if(tab==="advances") renderAdvances();
  if(tab==="history") renderHistory();
}

function searchCard(){
  var q = el("tamweenCardSearch").value.trim();
  var box = el("tamweenCardResults"); box.innerHTML="";
  if(q.length<1) return;
  var list = (typeof allNames!=="undefined" ? allNames : []).filter(function(n){ return n.name && n.name.indexOf(q)!==-1; }).slice(0,20);
  if(!list.length){ box.innerHTML='<div class="empty-state">مفيش اسم مطابق. اتأكد ان الاسم موجود في الأسماء.</div>'; return; }
  list.forEach(function(n){
    var b=document.createElement("button"); b.type="button"; b.className="panel-card";
    b.style.cssText="text-align:right;width:100%;margin-bottom:6px;cursor:pointer";
    b.textContent=n.name+" - شيت "+n.sheet+" - أفراد: "+(n.cardMembers||"؟");
    b.onclick=function(){ selectCard(n); };
    box.appendChild(b);
  });
}
function selectCard(n){
  var members=parseInt(n.cardMembers,10);
  if(!members||members<1){
    var v=prompt("عدد أفراد البطاقة مش متسجل، اكتبه:","2");
    members=parseInt(v,10); if(!members||members<1) return;
  }
  selected={name:n.name, sheet:n.sheet, row:n.row, members:members};
  el("tamweenCardResults").innerHTML="";
  el("tamweenCardInfo").classList.remove("hidden");
  el("tamweenCardName").textContent=n.name+" ("+n.sheet+")";
  el("tamweenCardMembers").textContent="عدد الأفراد: "+members;
  buildQuota();
}
function advancesForCard(){
  if(!selected) return [];
  var m=monthKey();
  return data.advances.filter(function(a){ return a.cardName===selected.name && a.month===m && !a.settled; });
}
function buildQuota(){
  cart=[];
  var box=el("tamweenQuotaBox");
  if(!selected){ box.innerHTML="دور على البطاقة الأول."; return; }
  if(!data.goods.length){ box.innerHTML='<div class="empty-state">لسه مضفتش سلع. روح تاب السلع والحصص وضيف سلع وحدد حصة الفرد.</div>'; renderCart(); return; }
  var adv=advancesForCard();
  var html='<div class="table-wrap"><table class="data"><thead><tr><th>السلعة</th><th>حصة الفرد</th><th>حصة البطاقة</th><th>سلف</th><th>الباقي</th><th>هتصرف</th></tr></thead><tbody>';
  data.goods.forEach(function(g){
    var total=Number(g.quotaPerPerson||0)*selected.members;
    var a=adv.filter(function(x){return x.goodId===g.id;}).reduce(function(s,x){return s+Number(x.qty);},0);
    var remain=Math.max(0, total-a);
    if(remain>0) cart.push({goodId:g.id, qty:remain, type:"quota"});
    html+="<tr><td>"+esc(g.name)+"</td><td>"+g.quotaPerPerson+"</td><td>"+total+"</td><td>"+a+"</td><td><b>"+remain+"</b></td><td><input class='field' type='number' min='0' max='"+remain+"' step='1' value='"+remain+"' data-q='"+g.id+"' style='width:80px'></td></tr>";
  });
  html+="</tbody></table></div><p style='margin-top:8px;font-size:14px'>السلف اتخصمت تلقائي. لو عايز تقلل، عدل رقم هتصرف.</p>";
  box.innerHTML=html;
  box.querySelectorAll("[data-q]").forEach(function(inp){
    inp.addEventListener("input", function(){
      var line=cart.find(function(l){return l.goodId===inp.dataset.q && l.type==="quota";});
      if(line) line.qty=Math.max(0, parseInt(inp.value||0,10));
      renderCart();
    });
  });
  renderCart();
}
function renderCart(){
  var box=el("tamweenCartBox"); if(!box) return;
  var total=0, html="<h4>الفاتورة</h4>";
  if(!cart.length) html+="<div class='empty-state'>مفيش أصناف.</div>";
  cart.forEach(function(l){
    var g=data.goods.find(function(x){return x.id===l.goodId;}); if(!g) return;
    var lt=g.price*l.qty; total+=lt;
    html+="<div style='display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee'><span>"+esc(g.name)+" × "+l.qty+" "+(l.type==="free"?"(حرة)":"")+"</span><b>"+money(lt)+"</b></div>";
  });
  html+="<div style='display:flex;justify-content:space-between;margin-top:10px'><span>الإجمالي</span><strong>"+money(total)+"</strong></div>";
  html+="<label>المدفوع</label><input id='tamweenPaid' class='field' type='number' min='0' step='0.01' value='"+total+"'>";
  html+="<div style='display:flex;gap:8px;margin-top:10px;flex-wrap:wrap'><button class='btn btn-outline' type='button' id='tamweenFreeBtn'>+ أضف سلعة حرة</button><button class='btn btn-primary' type='button' id='tamweenCompleteBtn'>✅ إتمام الصرف</button></div>";
  box.innerHTML=html;
  var fb=el("tamweenFreeBtn"); if(fb) fb.onclick=addFree;
  var cb=el("tamweenCompleteBtn"); if(cb) cb.onclick=complete;
}
function addFree(){
  if(!data.goods.length){ alert("ضيف سلع الأول من تاب السلع والحصص"); return; }
  var names=data.goods.map(function(x,i){return (i+1)+"- "+x.name+" ("+x.price+" ج - متاح "+x.stock+")";}).join("\n");
  var pick=prompt("اختار رقم السلعة الحرة:\n"+names); var idx=parseInt(pick,10)-1;
  if(isNaN(idx)||!data.goods[idx]) return;
  var q=parseInt(prompt("الكمية:","1"),10); if(!q||q<=0) return;
  if(q>data.goods[idx].stock){ alert("المخزون مش كافي، المتاح: "+data.goods[idx].stock); return; }
  cart.push({goodId:data.goods[idx].id, qty:q, type:"free"});
  renderCart();
}
function complete(){
  if(!selected){ alert("اختار البطاقة الأول"); return; }
  if(!cart.length){ alert("مفيش أصناف"); return; }
  for(var i=0;i<cart.length;i++){
    var g=data.goods.find(function(x){return x.id===cart[i].goodId;});
    if(!g||cart[i].qty>g.stock){ alert("مخزون "+(g?g.name:"")+" مش كافي"); return; }
  }
  cart.forEach(function(l){ var g=data.goods.find(function(x){return x.id===l.goodId;}); g.stock-=l.qty; });
  var m=monthKey();
  data.advances.forEach(function(a){ if(a.cardName===selected.name && a.month===m && !a.settled) a.settled=true; });
  var total=cart.reduce(function(s,l){ var g=data.goods.find(function(x){return x.id===l.goodId;}); return s+g.price*l.qty; },0);
  var paidEl=el("tamweenPaid");
  data.disbursements.push({id:id(), date:new Date().toISOString(), month:m, cardName:selected.name, sheet:selected.sheet, members:selected.members, items:cart.map(function(l){ var g=data.goods.find(function(x){return x.id===l.goodId;}); return {name:g.name, qty:l.qty, price:g.price, type:l.type}; }), total:total, paid:Number(paidEl?paidEl.value||0:0)});
  save();
  alert("تم الصرف بنجاح ✅");
  selected=null; cart=[];
  el("tamweenCardInfo").classList.add("hidden");
  el("tamweenQuotaBox").innerHTML='<div class="empty-state">اختار بطاقة تانية.</div>';
  renderGoods(); renderAdvances(); renderHistory(); renderCart();
}
function renderGoods(){
  var box=el("tamweenGoodsList"); if(!box) return;
  if(!data.goods.length){ box.innerHTML='<div class="empty-state">مفيش سلع. ضيف أول سلعة فوق.</div>'; return; }
  var html='<div class="table-wrap"><table class="data"><thead><tr><th>السلعة</th><th>السعر</th><th>المخزون</th><th>حصة الفرد</th><th></th></tr></thead><tbody>';
  data.goods.forEach(function(g){
    html+="<tr><td>"+esc(g.name)+"</td><td>"+g.price+"</td><td>"+g.stock+"</td><td><input class='field' style='width:70px' type='number' min='0' step='0.5' value='"+g.quotaPerPerson+"' data-quota='"+g.id+"'></td><td><button class='btn btn-outline' type='button' data-del='"+g.id+"'>حذف</button></td></tr>";
  });
  html+="</tbody></table></div>"; box.innerHTML=html;
  box.querySelectorAll("[data-quota]").forEach(function(inp){ inp.addEventListener("change", function(){ var g=data.goods.find(function(x){return x.id===inp.dataset.quota;}); if(g){ g.quotaPerPerson=Number(inp.value||0); save(); } }); });
  box.querySelectorAll("[data-del]").forEach(function(btn){ btn.addEventListener("click", function(){ if(!confirm("حذف السلعة؟")) return; data.goods=data.goods.filter(function(g){return g.id!==btn.dataset.del;}); save(); renderGoods(); }); });
}
function addGood(){
  var name=el("tamweenGoodName").value.trim();
  var price=Number(el("tamweenGoodPrice").value);
  var stock=parseInt(el("tamweenGoodStock").value,10);
  var quota=Number(el("tamweenGoodQuota").value);
  if(!name||!price||price<=0||isNaN(stock)||stock<0){ alert("اكتب اسم وسعر ومخزون صح"); return; }
  data.goods.push({id:id(), name:name, price:price, stock:stock, quotaPerPerson:isNaN(quota)?0:quota});
  save();
  el("tamweenGoodName").value=""; el("tamweenGoodPrice").value=""; el("tamweenGoodStock").value=""; el("tamweenGoodQuota").value="1";
  renderGoods();
  if(typeof showToast==="function") showToast("تمت إضافة السلعة");
}
function renderAdvances(){
  var box=el("tamweenAdvancesList"); if(!box) return;
  var list=data.advances.slice().reverse();
  if(!list.length) box.innerHTML='<div class="empty-state">مفيش سلف.</div>';
  else {
    var html='<div class="table-wrap"><table class="data"><thead><tr><th>البطاقة</th><th>السلعة</th><th>الكمية</th><th>الشهر</th><th>الحالة</th></tr></thead><tbody>';
    list.forEach(function(a){ html+="<tr><td>"+esc(a.cardName)+"</td><td>"+esc(a.goodName)+"</td><td>"+a.qty+"</td><td>"+a.month+"</td><td>"+(a.settled?"تمت التسوية ✅":"معلقة")+"</td></tr>"; });
    html+="</tbody></table></div>"; box.innerHTML=html;
  }
  var sel=el("tamweenAdvanceGood"); if(sel){ sel.innerHTML=""; data.goods.forEach(function(g){ var o=document.createElement("option"); o.value=g.id; o.textContent=g.name+" (متاح "+g.stock+")"; sel.appendChild(o); }); }
}
function addAdvance(){
  var card=el("tamweenAdvanceCard").value.trim();
  var goodId=el("tamweenAdvanceGood").value;
  var qty=parseInt(el("tamweenAdvanceQty").value,10);
  if(!card||!goodId||!qty||qty<=0){ alert("كمل بيانات السلفة"); return; }
  var g=data.goods.find(function(x){return x.id===goodId;});
  if(!g||qty>g.stock){ alert("المخزون مش كافي"); return; }
  g.stock-=qty;
  data.advances.push({id:id(), cardName:card, sheet:"", goodId:goodId, goodName:g.name, qty:qty, month:monthKey(), date:new Date().toISOString(), settled:false});
  save();
  el("tamweenAdvanceCard").value=""; el("tamweenAdvanceQty").value="1";
  renderGoods(); renderAdvances();
  if(typeof showToast==="function") showToast("تم تسجيل السلفة");
}
function renderHistory(){
  var box=el("tamweenHistoryList"); if(!box) return;
  var list=data.disbursements.slice().reverse();
  if(!list.length){ box.innerHTML='<div class="empty-state">مفيش صرف لسه.</div>'; return; }
  var html='<div class="table-wrap"><table class="data"><thead><tr><th>التاريخ</th><th>البطاقة</th><th>أفراد</th><th>الأصناف</th><th>الإجمالي</th></tr></thead><tbody>';
  list.forEach(function(d){ html+="<tr><td>"+new Date(d.date).toLocaleDateString("ar-EG")+"</td><td>"+esc(d.cardName)+"</td><td>"+d.members+"</td><td>"+d.items.map(function(it){return esc(it.name)+" × "+it.qty+(it.type==="free"?" (حرة)":"");}).join("، ")+"</td><td>"+money(d.total)+"</td></tr>"; });
  html+="</tbody></table></div>"; box.innerHTML=html;
}
document.addEventListener("DOMContentLoaded", function(){
  load();
  // زرار صرف التموين في إدارة المحل - يفتح القسم من غير ما نلمس sidebar.js
  document.addEventListener("click", function(e){
    var btn=e.target.closest && e.target.closest('[data-shop-title="التموين"]');
    if(btn){ e.preventDefault(); e.stopPropagation(); showScreen("screen-tamween"); open(); return; }
  }, true);
  var back=el("tamweenBack"); if(back) back.onclick=function(){ showScreen("screen-shop"); };
  var ch=el("tamweenChangeCard"); if(ch) ch.onclick=function(){ selected=null; cart=[]; el("tamweenCardInfo").classList.add("hidden"); el("tamweenQuotaBox").innerHTML='<div class="empty-state">دور على بطاقة تانية.</div>'; renderCart(); };
  var sb=el("tamweenCardSearchBtn"); if(sb) sb.onclick=searchCard;
  var cs=el("tamweenCardSearch"); if(cs) cs.addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); searchCard(); } });
  var ag=el("tamweenAddGoodBtn"); if(ag) ag.onclick=addGood;
  var aa=el("tamweenAddAdvanceBtn"); if(aa) aa.onclick=addAdvance;
  document.querySelectorAll("[data-tamween-tab]").forEach(function(b){ b.addEventListener("click", function(){ switchTab(b.dataset.tamweenTab); }); });
});
})();