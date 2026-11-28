// Yoğunluklu Gantt. Herkese açık çizelge API'den gelir (referanssız, haftalık yoğunluk);
// site sahibi giriş yaptıysa referanslı tam çizelge gelir ve kaynaklar panelde açılır.
// Eksen haftalıktır; bu hafta en sağda, sola kaydırdıkça geçmiş.
"use strict";
const CAT={is:["--is","WeChip iş"],kisisel:["--kisisel","Kişisel proje"],okul:["--okul","Okul ve araştırma"]};
const paras=t=>String(t||"").split(/\n\s*\n/).map(p=>"<p>"+esc(p.trim())+"</p>").join("");
const dayLab=d=>{const [y,m,dd]=d.split("-");return dd?(+dd)+" "+AY[+m-1]+" "+y:AY[+m-1]+" "+y};
const DWMIN=8,DWMAX=160,DWDEF=30; // hafta başına piksel; Ctrl+tekerlek, +/− ile yakınlaştırılır
const st={dw:DWDEF,cats:new Set(Object.keys(CAT)),sel:null};
const col=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const NS="http://www.w3.org/2000/svg";
const el=(n,a,p)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e};
let data,months;
function monthsBetween(a,b){const r=[];let [y,m]=a.split("-").map(Number);const [y2,m2]=b.split("-").map(Number);while(y<y2||(y===y2&&m<=m2)){r.push(`${y}-${String(m).padStart(2,"0")}`);m++;if(m>12){m=1;y++}}return r}
const mi=m=>months.indexOf(m);
const lab=m=>{const [y,mo]=m.split("-");return AY[+mo-1]+" "+y};
// Referans: "<klasör>/<YYYY-MM-DD_HH-MM-SS>/m<n>" -> chat.html#<aynısı>
const refParts=r=>{const m=String(r).match(/^(.+)\/(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-\d{2}(?:_\d+)?\/m(\d+)$/);return m?{chat:r.slice(0,r.lastIndexOf("/")),y:m[2],mo:m[3],d:m[4],hh:m[5],mm:m[6],n:m[7]}:null};
const refLabel=r=>{const p=refParts(r);if(!p)return esc(r);const s=(data.refSources||{})[p.chat];return (s?(SRC[s]||s)+" · ":"")+(+p.d)+" "+AY[+p.mo-1]+" "+p.y+" · m"+p.n};
const refHref=r=>"/panel/sohbet.html#"+String(r).split("/").map(encodeURIComponent).join("/");

async function load(){
  if(session.get()){try{return {full:true,tl:await api("/api/timeline")}}catch(e){if(e.status!==401&&e.status!==404)throw e}}
  return {full:false,tl:await api("/api/public/timeline",{auth:false})};
}
async function init(){
  let full=false;
  try{const r=await load();data=r.tl;full=r.full}catch(e){document.getElementById("chart").innerHTML='<p class="empty">Çizelge şu an yüklenemedi. '+esc(e.message)+'</p>';return}
  document.body.classList.toggle("sahip",full);
  if(full)panelNav("/timeline/");
  months=monthsBetween(data.range.start,data.range.end);
  const now=new Date();today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());if(data.range.today)today=toD(data.range.today);first=toD(data.range.start.length===7?data.range.start+"-01":data.range.start);ndays=Math.round((today-first)/DAY)+1;
  try{const z=+localStorage.getItem("ww");if(z>=DWMIN&&z<=DWMAX)st.dw=z}catch(e){}
  const zc=document.getElementById("zoom");
  [["out","−","Uzaklaş"],["in","+","Yakınlaş"],["today","Bugün","Bugüne dön"]].forEach(([k,t,l])=>{const b=document.createElement("button");b.className="btn";b.type="button";b.textContent=t;b.title=l;b.setAttribute("aria-label",l);b.onclick=()=>{if(k==="today"){st.anchor=null;st.keepScroll=false;draw()}else zoomBy(k==="in"?1.4:1/1.4)};zc.appendChild(b)});
  const h=decodeURIComponent(location.hash.slice(1));if(data.rows.some(r=>r.id===h))st.sel=h;
  window.addEventListener("hashchange",()=>{const h=location.hash.slice(1);if(data.rows.some(r=>r.id===h)){st.sel=h;draw();dossier()}});
  draw();dossier();
}
// Günlük eksen: en solda bugün, sağa kaydırdıkça geçmiş. Segmentler "YYYY-MM" ya da "YYYY-MM-DD" olabilir.
const DAY=864e5;
const toD=s=>Date.parse(s+"T00:00:00Z");
const iso=t=>new Date(t).toISOString().slice(0,10);
const segStart=s=>s.length===7?s+"-01":s;
const segEnd=s=>{if(s.length>7)return s;const [y,m]=s.split("-").map(Number);return iso(Date.UTC(y,m,0))};
let today,first,ndays,T0,nw;
const WK=7*DAY;
const mon=t=>t-((new Date(t).getUTCDay()+6)%7)*DAY; // haftanın pazartesisi
const wi=d=>Math.round((T0-mon(toD(d)))/WK); // 0 = bu hafta
const di=d=>Math.round((today-toD(d))/DAY);
function weekVal(r,w){const m0=T0-w*WK;if(r.weekly)return r.weekly[iso(m0)]||0;if(r.daily){let v=0;for(let k=0;k<7;k++)v+=r.daily[iso(m0+k*DAY)]||0;return v}if(!r.activity)return null;const i=mi(iso(m0+3*DAY).slice(0,7));return i<0?0:r.activity[i]}
function msDay(m){if(m.at)return m.at;if(m.date.length>7)return m.date;for(const x of m.refs||[]){const p=refParts(x);if(p&&(p.y+"-"+p.mo)===m.date)return p.y+"-"+p.mo+"-"+p.d}return m.date+"-15"}
function draw(){
  const host=document.getElementById("chart");host.innerHTML="";
  T0=mon(today);nw=wi(iso(first))+1;
  const rows=data.rows.filter(r=>st.cats.has(r.cat)).slice().sort((a,b)=>a.segments[0].start.localeCompare(b.segments[0].start));
  if(!rows.length){host.innerHTML='<p class="empty">Bu filtrelerle iş yok. Bir kategoriyi yeniden aç.</p>';return}
  const LBLW=innerWidth<600?136:200,RH=28,top=118,H=top+RH*rows.length+30;
  const wrap=document.createElement("div");wrap.className="gwrap";host.appendChild(wrap);
  const lsvg=el("svg",{width:LBLW,height:H,class:"glabels"},wrap);
  const prev=host.dataset.fromRight;const sc=document.createElement("div");sc.className="scroll gscroll";wrap.appendChild(sc);
  const DW=st.dw,X0=6,W=X0+DW*nw+14;
  const px=w=>X0+(nw-1-w)*DW; // w hafta önce; bu hafta en sağda
  const dx=d=>px(wi(d))+DW*((new Date(toD(d)).getUTCDay()+6)%7+.5)/7; // haftanın içindeki günün yeri
  const svg=el("svg",{width:W,height:H,viewBox:`0 0 ${W} ${H}`,role:"img","aria-label":"Haftalık yoğunluklu Gantt, bu hafta en sağda"},sc);
  const ay=top+RH*rows.length+4;
  // iki başlık satırı: üstte yıllar, altında her yılı 12'ye bölen aylar (gerçek gün sınırlarıyla)
  const xd=t=>{const w=Math.round((T0-mon(t))/WK);return px(w)+DW*((new Date(t).getUTCDay()+6)%7)/7};
  const L=X0,Rr=X0+DW*nw,clip=v=>Math.max(L,Math.min(Rr,v));
  const yearTexts=[];
  const fy=new Date(first).getUTCFullYear(),ly=new Date(today).getUTCFullYear();
  for(let y=fy;y<=ly;y++){const a=clip(xd(Date.UTC(y,0,1))),b=clip(xd(Date.UTC(y+1,0,1)));if(b-a<1)continue;
    el("rect",{x:a+1,y:4,width:b-a-2,height:22,rx:3,fill:col("--chip")},svg);
    const t=el("text",{x:a+8,y:20,"text-anchor":"start",class:"yearlbl"},svg);t.textContent=y;yearTexts.push([t,a,b]);
    for(let m=0;m<12;m++){const ma=xd(Date.UTC(y,m,1)),mb=xd(Date.UTC(y,m+1,1));const ca=clip(ma),cb=clip(mb);if(cb-ca<1)continue;
      el("rect",{x:ca+1,y:29,width:cb-ca-2,height:20,rx:2,fill:col("--chip"),opacity:.55},svg);
      if(cb-ca>=22){const mt=el("text",{x:(ca+cb)/2,y:43,"text-anchor":"middle",class:"monlbl"},svg);mt.textContent=cb-ca>=60?AY[m]:AY[m].slice(0,1)}}}
  // her sütun bir hafta: başlıkta pazartesi tarihi, ay değişiminde belirgin çizgi
  for(let w=0;w<nw;w++){const t=T0-w*WK,dt=new Date(t),dd=dt.getUTCDate(),xx=px(w);
    const newMonth=dd<=7,newYear=newMonth&&dt.getUTCMonth()===0;
    // yıl şeridi: yıl başında kalın çizgi, her çeyrek başında yıl etiketi (kaydırırken hep bir yıl görünür)
    if(newYear){const yx=xd(Date.UTC(dt.getUTCFullYear(),0,1));el("line",{x1:yx,x2:yx,y1:4,y2:ay,stroke:col("--fg"),"stroke-width":2,opacity:.75},svg)}
    if(w%2===0)el("rect",{x:xx,y:top-4,width:DW,height:ay-top+4,fill:col("--fg"),opacity:.025},svg);
    el("line",{x1:xx,x2:xx,y1:newMonth?top-62:top-4,y2:ay,stroke:newMonth?col("--muted"):col("--line"),opacity:newMonth?.6:1},svg);
    if(DW>=12||newMonth){const lx=xx+DW/2+3.5,tx=el("text",{x:lx,y:top-8,transform:`rotate(-90 ${lx} ${top-8})`,class:"axis"},svg);tx.style.fontSize="10px";
      tx.textContent=dd+" "+AY[dt.getUTCMonth()];if(newMonth)tx.style.fill=col("--fg");if(w===0)tx.style.fill=col("--accent")}}
  el("line",{x1:X0,x2:X0+DW*nw,y1:ay,y2:ay,stroke:col("--muted")},svg);
  const tx0=dx(iso(today));el("line",{x1:tx0,x2:tx0,y1:top-58,y2:ay,stroke:col("--accent"),"stroke-width":2},svg);
  if(st.month&&mi(st.month)>=0){const e=segEnd(st.month)<iso(today)?segEnd(st.month):iso(today);const a=px(wi(st.month+"-01")),b=px(wi(e))+DW;el("rect",{x:a,y:top-6,width:b-a,height:ay-top+6,fill:col("--accent"),opacity:.08},svg)}
  rows.forEach((r,k)=>{const y=top+k*RH;const c=col(CAT[r.cat][0]);const inMonth=st.month?r.segments.some(s=>s.start.slice(0,7)<=st.month&&st.month<=s.end.slice(0,7)):true;const cls=(st.sel&&st.sel!==r.id)||!inMonth?"dim":"";
    const g=el("g",{class:cls},svg);
    const vals={};let mx=1;
    r.segments.forEach(s=>{const e=segEnd(s.end)<iso(today)?segEnd(s.end):iso(today);for(let w=wi(e);w<=wi(segStart(s.start));w++){const v=weekVal(r,w);vals[w]=v;if(v>mx)mx=v}});
    r.segments.forEach(s=>{const a=segStart(s.start),e=segEnd(s.end)<iso(today)?segEnd(s.end):iso(today);
      const w0=wi(e),w1=wi(a);
      const bg=el("rect",{x:px(w1),y:y+5,width:(w1-w0+1)*DW,height:RH-10,rx:2,fill:c,opacity:.16,class:"seg"},g);
      const tt=el("title",{},bg);tt.textContent=r.title+" · "+a+" – "+e;bg.addEventListener("click",()=>select(r.id));
      // aynı değerli ardışık haftalar tek dikdörtgen olur
      for(let i=w0;i<=w1;){const v=vals[i];let j=i;while(j+1<=w1&&vals[j+1]===v)j++;
        if(v!==0){const op=v===null?0.6:0.18+0.82*Math.sqrt(v/mx);
          const rc=el("rect",{x:px(j),y:y+5,width:(j-i+1)*DW,height:RH-10,fill:c,opacity:op,class:"seg"},g);
          const t2=el("title",{},rc);t2.textContent=r.title+" · "+iso(T0-j*WK)+" haftası"+(j>i?" – "+iso(T0-i*WK)+" haftası":"")+(v!==null?" · "+v:"");
          rc.addEventListener("click",()=>select(r.id))}
        i=j+1}});
    r.milestones.forEach(m=>{const d=msDay(m);if(d>iso(today))return;const cx=dx(d);const dm=el("path",{d:`M${cx} ${y+RH/2-5}l5 5l-5 5l-5 -5z`,fill:col("--surface"),stroke:col("--fg"),"stroke-width":1.2,class:"ms"},g);const tt=el("title",{},dm);tt.textContent=d+" · "+m.text;dm.addEventListener("click",()=>select(r.id))});
    const lt=el("text",{x:LBLW-10,y:y+RH/2+4,"text-anchor":"end",class:"rowlbl "+cls},lsvg);lt.style.fill=c;lt.textContent=r.title;{let s=r.title;while(lt.getComputedTextLength&&lt.getComputedTextLength()>LBLW-18&&s.length>6){s=s.slice(0,-1);lt.textContent=s.trimEnd()+"…"}const lt2=el("title",{},lt);lt2.textContent=r.title}lt.addEventListener("click",()=>select(r.id))});
  if(st.anchor){sc.scrollLeft=px(st.anchor.i)+DW*st.anchor.f-st.anchor.off;st.anchor=null}
  else{const fr=st.keepScroll&&prev?+prev:0;sc.scrollLeft=sc.scrollWidth-sc.clientWidth-fr}st.keepScroll=false;
  st.sc=sc;st.px=px;
  sc.addEventListener("wheel",e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();const r=sc.getBoundingClientRect();zoomBy(e.deltaY<0?1.15:1/1.15,e.clientX-r.left)},{passive:false});
  // yıl etiketi kaydırırken görünür alanın solunda kalır
  const stick=()=>{const vl=sc.scrollLeft,vr=vl+sc.clientWidth;yearTexts.forEach(([t,a,b])=>{const tw=t.getComputedTextLength?t.getComputedTextLength():34;t.setAttribute("x",Math.max(a+8,Math.min(b-tw-8,vl+8)))})};stick();
  sc.addEventListener("scroll",()=>{host.dataset.fromRight=sc.scrollWidth-sc.clientWidth-sc.scrollLeft;stick()});
}
// yakınlaştırma: imlecin (ya da görünür alanın ortasının) altındaki hafta yerinde kalır
function zoomBy(k,off){const sc=st.sc;if(!sc)return;if(off==null)off=sc.clientWidth/2;const DW=st.dw,X0=6;
  const pos=(sc.scrollLeft+off-X0)/DW;const col=Math.floor(pos);const i=nw-1-col;
  st.dw=Math.min(DWMAX,Math.max(DWMIN,DW*k));if(st.dw===DW)return;try{localStorage.setItem("ww",st.dw)}catch(e){}
  st.anchor={i,f:pos-col,off};draw()}
function select(id){st.keepScroll=true;st.sel=st.sel===id?null:id;history.replaceState(null,"",st.sel?"#"+st.sel:location.pathname);draw();dossier();if(st.sel)document.getElementById("dossier").scrollIntoView({behavior:"smooth"})}
function dossier(){
  const a=document.getElementById("dossier");const r=data.rows.find(x=>x.id===st.sel);
  const full=document.body.classList.contains("sahip");
  if(!r){a.innerHTML='<span class="eyebrow">İş dosyası</span><p class="empty">Bir çubuğa tıkla: o işin dönemleri, açıklaması ve kilometre taşları'+(full?' ile dayandığı sohbetler':'')+' burada açılır.</p><p class="empty">'+data.rows.length+' iş, '+data.rows.reduce((n,r)=>n+r.milestones.length,0)+' kilometre taşı.</p>';return}
  a.innerHTML=
   '<h2>'+esc(r.title)+'</h2><div class="periods">'+r.segments.map(s=>{const a=lab(s.start.slice(0,7)),b=lab(s.end.slice(0,7));return a===b?a:a+" – "+b}).join(" · ")+'</div>'+
   '<p>'+esc(r.summary)+'</p>'+
   '<div class="desc">'+(r.description?paras(r.description):'<p class="empty">Bu iş için henüz açıklama yok.</p>')+'</div>'+
   '<span class="eyebrow">Kilometre taşları'+(full?' ve kaynaklar':'')+'</span><ul class="mslist">'+r.milestones.map(m=>'<li><span class="d">'+dayLab(m.date)+'</span><span>'+esc(m.text)+'</span>'+(m.refs&&m.refs.length?'<span class="refs">'+m.refs.map(x=>'<a class="ref" href="'+refHref(x)+'">'+refLabel(x)+'</a>').join("")+'</span>':'')+'</li>').join("")+'</ul>';
}
addEventListener("resize",()=>{if(!data)return;st.keepScroll=true;draw()});
init();
