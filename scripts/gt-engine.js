(function(){
'use strict';

/* ───────────────────────── the data: a sample family, or a real archive's tree ───────────────────────── */
const NOW = 2026;
const TAU = Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return ((h>>>0)%100000)/100000;}

// big events the sky can tint for. They say nothing about any one person.
const ERAS = [
  {n:"Thirty Years' War",a:1618,b:1648,k:'war'},
  {n:'Italian plague',a:1629,b:1631,k:'plague'},
  {n:'War of the Spanish Succession',a:1701,b:1714,k:'war'},
  {n:'Napoleonic Wars',a:1803,b:1815,k:'war'},
  {n:'Cholera',a:1854,b:1855,k:'plague'},
  {n:'The Great War',a:1914,b:1918,k:'war'},
  {n:'Influenza pandemic',a:1918,b:1920,k:'plague'},
  {n:'Second World War',a:1939,b:1945,k:'war'},
];
const PLACE_RGB = {Senj:[94,200,216], Trieste:[240,168,96], Adelaide:[224,112,176], Sydney:[154,140,255]};

function sampleData(){
  // [id, name, sex, born, died, records, parents' marriage, flags]  e/E estimated, w war, p plague, L living
  const RAW_P = [
  ['marko','Marko Kovač','m',1748,1811,3,null,'e'],['ana','Ana Horvat','f',1751,1823,2,null,''],
  ['ivan','Ivan Kovač','m',1774,1840,5,'m1',''],['katarina','Katarina Kovač','f',1777,1779,2,'m1',''],
  ['petar','Petar Kovač','m',1780,1813,3,'m1','w'],['marija','Marija Kovač','f',1783,1859,4,'m1',''],
  ['jakov','Jakov Kovač','m',1787,1854,2,'m1','p'],['lucija','Lucija Bakar','f',1779,1850,3,null,''],
  ['giovanni','Giovanni Rossi','m',1780,1849,3,null,''],['eva','Eva Brkić','f',1790,1860,1,null,'e'],
  ['josip','Josip Kovač','m',1800,1871,6,'m2',''],['ana2','Ana Kovač','f',1803,1831,2,'m2',''],
  ['franjo','Franjo Kovač','m',1806,1882,4,'m2',''],['tereza','Tereza Kovač','f',1810,1845,1,'m2','eE'],
  ['antonio','Antonio Rossi','m',1807,1880,4,'m3',''],['maria2','Maria Rossi','f',1811,1860,3,'m3',''],
  ['luka','Luka Kovač','m',1817,1854,2,'m4','p'],['franciska','Franciska Ban','f',1805,1880,4,null,''],
  ['dora','Dora Lukić','f',1810,1890,2,null,''],['giulia','Giulia Marin','f',1810,1888,3,null,''],
  ['marko2','Marko Kovač','m',1826,1899,5,'m5',''],['ivana','Ivana Kovač','f',1829,1830,1,'m5',''],
  ['stjepan','Stjepan Kovač','m',1832,1914,5,'m5',''],['rosa','Rosa Kovač','f',1835,1918,3,'m5','p'],
  ['nikola','Nikola Kovač','m',1831,1870,2,'m6',''],['ivka','Ivka Kovač','f',1834,1905,3,'m6',''],
  ['carlo','Carlo Rossi','m',1834,1915,4,'m7',''],['elena','Elena Rossi','f',1838,1900,3,'m7',''],
  ['ana_v','Ana Vidić','f',1830,1895,3,null,''],['mara','Mara Kos','f',1836,1868,2,null,''],
  ['dragica','Dragica Šimić','f',1845,1925,3,null,''],['luisa','Luisa Verdi','f',1838,1910,3,null,''],
  ['josip2','Josip Kovač','m',1852,1916,5,'m8',''],['katica','Katica Kovač','f',1855,1930,4,'m8',''],
  ['ante','Ante Kovač','m',1858,1883,2,'m8','E'],['frane','Frane Kovač','m',1861,1918,4,'m8','p'],
  ['petar2','Petar Kovač','m',1858,1915,3,'m9',''],['luka2','Luka Kovač','m',1862,1950,5,'m9',''],
  ['ivan2','Ivan Kovač','m',1872,1943,4,'m10',''],['zora','Zora Kovač','f',1875,1960,2,'m10',''],
  ['giuseppe','Giuseppe Rossi','m',1862,1917,3,'m11','w'],['angela','Angela Rossi','f',1866,1944,3,'m11',''],
  ['klara','Klara Pavić','f',1856,1930,4,null,''],['nada','Nada Mikić','f',1868,1955,3,null,''],
  ['emma','Emma Bianchi','f',1865,1940,3,null,''],['marko3','Marko Kovač','m',1880,1916,5,'m12','w'],
  ['ana3','Ana Kovač','f',1883,1971,4,'m12',''],['josip3','Josip Kovač','m',1886,1966,6,'m12',''],
  ['vera','Vera Kovač','f',1890,1918,3,'m12','p'],['ivo','Ivo Kovač','m',1892,1917,3,'m13','w'],
  ['marta','Marta Kovač','f',1895,1980,4,'m13',''],['stipe','Stipe Kovač','m',1898,1991,5,'m13',''],
  ['mario','Mario Rossi','m',1890,1944,3,'m14','w'],['lina','Lina Rossi','f',1893,1975,3,'m14',''],
  ['ruza','Ruža Babić','f',1892,1975,4,null,''],['olga','Olga Perić','f',1903,1980,3,null,''],
  ['rita','Rita Conti','f',1895,1975,3,null,''],['ante2','Ante Kovač','m',1914,1943,4,'m15','w'],
  ['mira','Mira Kovač','f',1918,2005,5,'m15',''],['tomo','Tomo Kovač','m',1922,1999,6,'m15',''],
  ['jelena','Jelena Kovač','f',1927,2015,3,'m16',''],['davor','Davor Kovač','m',1931,2019,4,'m16',''],
  ['paolo','Paolo Rossi','m',1921,1990,3,'m17',''],['sofia','Sofia Rossi','f',1925,2010,2,'m17',''],
  ['helen','Helen Walsh','f',1928,2010,4,null,''],['ivana_n','Ivana Novak','f',1936,2021,3,null,''],
  ['zvonko','Zvonko Horvat','m',1915,1990,3,null,''],['peter','Peter Kovač','m',1953,null,5,'m18','L'],
  ['anne','Anne Kovač','f',1956,null,4,'m18','L'],['marko4','Marko Kovač','m',1960,null,3,'m19','L'],
  ['tanja','Tanja Kovač','f',1963,null,3,'m19','L'],['vesna','Vesna Horvat','f',1948,null,3,'m20','L'],
  ['luka3','Luka Horvat','m',1952,null,3,'m20','L'],['kate','Kate Brown','f',1955,null,3,null,'L'],
  ['jo','Jo Smith','f',1962,null,2,null,'L'],['damir','Damir Jurić','m',1946,null,2,null,'L'],
  ['sam','Sam Kovač','m',1983,null,2,'m21','L'],['lily','Lily Kovač','f',1986,null,2,'m21','L'],
  ['ben','Ben Kovač','m',1992,null,1,'m22','L'],['mia','Mia Kovač','f',1995,null,1,'m22','L'],
  ['ivan3','Ivan Jurić','m',1975,null,2,'m23','L'],
  ];
  const RAW_M = [
  ['m1','marko','ana',1772,'Senj'],['m2','ivan','lucija',1798,'Senj'],['m3','marija','giovanni',1806,'Trieste'],
  ['m4','jakov','eva',1815,'Senj'],['m5','josip','franciska',1825,'Senj'],['m6','franjo','dora',1830,'Senj'],
  ['m7','antonio','giulia',1832,'Trieste'],['m8','marko2','ana_v',1850,'Senj'],['m9','stjepan','mara',1856,'Senj'],
  ['m10','stjepan','dragica',1870,'Senj'],['m11','carlo','luisa',1860,'Trieste'],['m12','josip2','klara',1878,'Senj'],
  ['m13','luka2','nada',1890,'Senj'],['m14','giuseppe','emma',1888,'Trieste'],['m15','josip3','ruza',1912,'Senj'],
  ['m16','stipe','olga',1925,'Senj'],['m17','mario','rita',1919,'Trieste'],['m18','tomo','helen',1951,'Adelaide'],
  ['m19','davor','ivana_n',1958,'Sydney'],['m20','mira','zvonko',1946,'Senj'],['m21','peter','kate',1980,'Adelaide'],
  ['m22','marko4','jo',1990,'Sydney'],['m23','vesna','damir',1972,'Senj'],
  ];
  return {
    title:'Orbit', sub:'a sample family, invented · prototype', host:'', lines:null,
    persons:RAW_P.map(([id,name,sex,b,d,ev,pm,fl])=>({id,name,sex,b,d,ev,pm,eB:fl.includes('e'),eD:fl.includes('E'),
      cause:fl.includes('w')?'war':fl.includes('p')?'plague':'natural',living:fl.includes('L'),place:'',href:'',note:'',line:0})),
    marriages:RAW_M.map(([id,a,b,year,place])=>({id,a,b,year,yEst:false,place,hue:PLACE_RGB[place]})),
  };
}
const REAL = !!window.GT_DATA;
const DATA = window.GT_DATA || sampleData();

const FL=DATA.flags||{};
function flagEl(fid,w){
  const f=FL[fid]; if(!f) return null;
  if(!f.svg){ const i=document.createElement('img'); i.src='/fl/'+encodeURIComponent(fid)+'.svg'; i.width=w; i.height=Math.round(w*2/3); i.alt=f.pol||'flag'; i.loading='lazy'; i.style.objectFit='cover'; return i; }
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox',f.vb); s.setAttribute('width',w); s.setAttribute('height',Math.round(w*2/3)); s.setAttribute('role','img');
  s.setAttribute('aria-label',f.pol||'flag'); s.innerHTML=f.svg; return s;
}
const pageUrl=p=>(REAL&&DATA.host&&p.href)?DATA.host+p.href:null;
function extLink(p,text){ const u=pageUrl(p); if(!u||p.living) return null; const a=document.createElement('a'); a.className='ext'; a.href=u; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=text||'↗'; a.title='Open '+p.name+' in the archive'; a.setAttribute('aria-label','Open '+p.name+' in the archive'); return a; }

/* ───────────────────────── build the universe ───────────────────────── */
const people=new Map(), marrs=[], marrById=new Map();
DATA.persons.forEach(r=>people.set(r.id,{id:r.id,name:r.name,sex:r.sex,b:r.b,d:r.d,ev:r.ev,pmId:r.pm||null,
  estB:!!r.eB,estD:!!r.eD,cause:r.cause||'unknown',living:!!r.living,place:r.place||'',href:r.href||'',note:r.note||'',
  line:r.line||0,rec:r.rec||1,fb:r.fb||null,fd:r.fd||null,pb:r.pb||'',pd:r.pd||'',marriages:[],seed:hash(r.id)}));
DATA.marriages.forEach(r=>{
  const a=people.get(r.a), b=r.b?people.get(r.b):null;
  const m={id:r.id,a,b,year:r.year,yEst:!!r.yEst,place:r.place||'',hue:r.hue||[200,200,200],kids:[],nodes:[]};
  m.prim = a.pmId ? a : (b&&b.pmId ? b : a);
  m.other = m.prim===a ? b : a;
  marrs.push(m); marrById.set(r.id,m);
  a.marriages.push(m); if(b) b.marriages.push(m);
});
people.forEach(p=>{
  p.marriages.sort((x,y)=>x.year-y.year);
  if(p.pmId){ p.pm=marrById.get(p.pmId); p.pm.kids.push(p); }
});
marrs.forEach(m=>{
  m.kids.sort((x,y)=>x.b-y.b);
  const step=m.kids.length>8?12:16;
  m.kids.forEach((k,i)=>{ k.orbitR=58+step*i; });
  m.maxR=m.kids.length?58+step*(m.kids.length-1):34;
  m.parentM=m.prim.pmId?marrById.get(m.prim.pmId):null;
});
marrs.forEach(m=>{ if(m.parentM) m.parentM.nodes.push(m); });
marrs.forEach(m=>m.nodes.sort((x,y)=>x.year-y.year));

// galaxies: every family the records connect, found by union-find over couples and children
const uf=new Map(); const find=x=>{ while(uf.get(x)!==x){ uf.set(x,uf.get(uf.get(x))); x=uf.get(x); } return x; };
people.forEach(p=>uf.set(p.id,p.id));
const uni=(a,b)=>{ a=find(a); b=find(b); if(a!==b) uf.set(a,b); };
marrs.forEach(m=>{ if(m.b) uni(m.a.id,m.b.id); m.kids.forEach(k=>uni(m.a.id,k.id)); });
const comps=new Map();
people.forEach(p=>{ const r=find(p.id); if(!comps.has(r)) comps.set(r,[]); comps.get(r).push(p); });
const galaxies=[]; const dust={dust:true,people:[],n:0,name:'Lone stars'};
comps.forEach(list=>{
  if(list.length===1 && !list[0].marriages.length && !list[0].pmId){ list[0].gal=dust; dust.people.push(list[0]); return; }
  const g={id:'g'+galaxies.length,people:list,marrs:[],n:list.length,cnt:0};
  list.forEach(p=>{ p.gal=g; });
  galaxies.push(g);
});
marrs.forEach(m=>{ m.a.gal.marrs.push(m); });
dust.n=dust.people.length;

// radial layout inside each galaxy
const GAP=420, PAD=150;
function weight(m){ let w=0; m.nodes.forEach(c=>w+=weight(c)); return m._w=Math.max(1,w); }
function placeNode(m,a0,a1,R){
  m.angle=(a0+a1)/2; m.H={x:Math.cos(m.angle)*R,y:Math.sin(m.angle)*R};
  const kids=m.nodes; if(!kids.length) return;
  let total=0; kids.forEach(c=>total+=c._w);
  let need=0; kids.forEach(c=>{ const s=(a1-a0)*c._w/total; need=Math.max(need,(2*(c.maxR+70)+PAD)/Math.max(s,.02)); });
  const Rc=Math.max(R+GAP,Math.min(need,R+4*GAP));
  let a=a0; kids.forEach(c=>{ const s=(a1-a0)*c._w/total; placeNode(c,a,a+s,Rc); a+=s; });
}
galaxies.forEach(g=>{
  const ms=g.marrs, seen=new Set(); const roots=ms.filter(m=>!m.parentM);
  const visit=m=>{ if(seen.has(m)) return; seen.add(m); m.nodes.forEach(visit); };
  roots.forEach(visit);
  ms.slice().sort((x,y)=>x.year-y.year).forEach(m=>{ if(!seen.has(m)){
    if(m.parentM){ m.parentM.nodes=m.parentM.nodes.filter(x=>x!==m); m.parentM=null; } roots.push(m); visit(m); } });
  roots.sort((x,y)=>x.year-y.year);
  roots.forEach(weight);
  const a0=TAU*hash(g.id)-Math.PI;
  if(roots.length===1){ roots[0].isRoot=true; placeNode(roots[0],a0,a0+TAU,0); }
  else { const top={nodes:roots,maxR:-70,_w:1}; roots.forEach(r=>{r.isRoot=true;});
    let total=0; roots.forEach(c=>total+=c._w); let need=0;
    roots.forEach(c=>{ const s=TAU*c._w/total; need=Math.max(need,(2*(c.maxR+70)+PAD)/Math.max(s,.02)); });
    const Rc=Math.max(GAP,Math.min(need,5*GAP)); let a=a0; roots.forEach(c=>{ const s=TAU*c._w/total; placeNode(c,a,a+s,Rc); a+=s; }); }
  g.R=Math.max(160,...ms.map(m=>Math.hypot(m.H.x,m.H.y)+m.maxR+80));
  // name: where most of its people were born (or the place of its couples)
  const pc=new Map(); g.people.forEach(p=>{ const k=p.place||''; if(k) pc.set(k,(pc.get(k)||0)+1); });
  if(!pc.size) ms.forEach(m=>{ if(m.place) pc.set(m.place,(pc.get(m.place)||0)+1); });
  g.place=[...pc.entries()].sort((x,y)=>y[1]-x[1])[0]?.[0]||'Family';
  g.b0=Math.min(...g.people.map(p=>p.b)); g.b1=Math.max(...g.people.map(p=>p.d==null?NOW:p.d));
  g.name=g.place+' · '+g.b0+'–'+g.b1;
  const lc=new Map(); ms.forEach(m=>{ const k=m.hue.join(','); lc.set(k,(lc.get(k)||0)+1); });
  g.rgb=([...lc.entries()].sort((x,y)=>y[1]-x[1])[0]?.[0]||'200,200,200').split(',').map(Number);
});
// pack the galaxies into one sky, the biggest in the middle
galaxies.sort((a,b)=>b.R-a.R);
galaxies.forEach((g,i)=>{
  if(!i){ g.x=0; g.y=0; return; }
  for(let r=galaxies[0].R*.5;;r+=160){
    for(let k=0;k<48;k++){
      const ang=k/48*TAU+i*1.31, x=Math.cos(ang)*r, y=Math.sin(ang)*r;
      if(galaxies.slice(0,i).every(o=>Math.hypot(o.x-x,o.y-y)>=o.R+g.R+320)){ g.x=x; g.y=y; return; }
    }
  }
});
galaxies.forEach(g=>g.marrs.forEach(m=>{ m.H.x+=g.x; m.H.y+=g.y; }));
const rMax=galaxies.reduce((s,g)=>Math.max(s,Math.hypot(g.x,g.y)+g.R),0);
// lone stars drift in a ring beyond the galaxies, one wedge per research line
const nLines=Math.max(1,(DATA.lines||[1]).length);
dust.people.forEach(p=>{
  const ang=((p.line%nLines)/nLines+hash(p.id)/nLines*.9)*TAU, rr=rMax+700+hash(p.id+'r')*1300;
  p.dustPos={x:Math.cos(ang)*rr,y:Math.sin(ang)*rr};
});
dust.R=rMax+2000;

// a person's path through time: orbit the parents, then fly to the new pair at each marriage
function outsiderCenter(p,m){
  const side=(p===m.a)?1:-1;
  const ang=m.angle+(m.isRoot?side*.95:(hash(p.id)-.5)*1.1);
  const dist=330+90*hash(p.id+'d');
  return {x:m.H.x+Math.cos(ang)*dist, y:m.H.y+Math.sin(ang)*dist};
}
function buildPhases(p){
  const ph=[]; let c, r;
  if(p.pm){ c=p.pm.H; r=p.orbitR; }
  else if(p.marriages.length){ c=outsiderCenter(p,p.marriages[0]); r=9; }
  else { c=p.dustPos; r=6; }
  ph.push({kind:'orbit',cx:c.x,cy:c.y,r,w:.9*Math.pow(70/r,1.5),p0:TAU*p.seed});
  let prev=c;
  p.marriages.forEach(m=>{
    const other=m.a===p?m.b:m.a;
    const dist=Math.hypot(m.H.x-prev.x,m.H.y-prev.y);
    ph.push({kind:'bin',m,start:m.year,T:clamp(dist/70,4,10),dist,mine:1+p.ev,theirs:other?1+other.ev:0,
      flip:(m.prim===p?0:Math.PI),p0:TAU*hash(m.id)});
    prev=m.H;
  });
  p.ph=ph;
}
people.forEach(buildPhases);
function phasePos(ph,tau){
  if(ph.kind==='orbit'){ const t=ph.w*tau+ph.p0; return {x:ph.cx+ph.r*Math.cos(t),y:ph.cy+ph.r*Math.sin(t)}; }
  const t=1.25*tau+ph.flip+ph.p0, r=ph.theirs?38*ph.theirs/(ph.mine+ph.theirs):3;
  return {x:ph.m.H.x+r*Math.cos(t),y:ph.m.H.y+r*Math.sin(t)};
}
function posAt(p,Y,tau){
  const ph=p.ph; let q=phasePos(ph[0],tau);
  for(let i=1;i<ph.length;i++){
    const s=smooth((Y-(ph[i].start-ph[i].T))/ph[i].T); if(s<=0) break;
    const n=phasePos(ph[i],tau); q={x:lerp(q.x,n.x,s),y:lerp(q.y,n.y,s)};
  }
  return q;
}
function curMarriage(p,yy){ yy=yy==null?Y:yy; let c=null; for(const m of p.marriages){ if(m.year-.5<=yy) c=m; else break; } return c; }
function transitAt(p,Y){
  for(let i=1;i<p.ph.length;i++){ const s=(Y-(p.ph[i].start-p.ph[i].T))/p.ph[i].T; if(s>0&&s<1) return {i,s}; }
  return null;
}

/* time range */
let YMIN=Infinity, YMAXD=-Infinity;
people.forEach(p=>{ YMIN=Math.min(YMIN,p.b); YMAXD=Math.max(YMAXD,p.d==null?NOW:p.d); });
YMIN=Math.floor(YMIN)-3; const YMAX=REAL?Math.min(NOW,YMAXD+4):NOW;
const YPS=REAL?11:6;

/* ───────────────────────── events for the ticker ───────────────────────── */
const events=[];
const first=p=>p.name.split(' ')[0];
const eraAt=(y,k)=>ERAS.find(e=>e.k===k&&y>=e.a&&y<=e.b+1);
people.forEach(p=>{
  if(p.living) return;
  events.push({y:p.b,t:p.name+' is born'+(p.place?' in '+p.place:'')+(p.estB?' (about)':'')});
  if(p.d!=null){
    const age=p.d-p.b; let why='';
    if(p.cause==='war'){ const e=eraAt(p.d,'war'); why=' — lost in '+(e?e.n:'a war'); }
    if(p.cause==='plague'){ const e=eraAt(p.d,'plague'); why=' — taken by '+(e?e.n.toLowerCase():'plague'); }
    events.push({y:p.d,t:p.name+' dies'+((p.estB||p.estD)?' (about '+age+')':' aged '+age)+why});
  }
});
marrs.forEach(m=>{
  const A=m.prim, B=m.other; if(!B||A.living||B.living) return;
  if(REAL){ events.push({y:m.year,t:A.name+' and '+B.name+' are a household (by '+m.year+')'}); return; }
  const from=m.parentM?m.parentM.place:null; let t;
  if(!m.parentM) t=A.name+' and '+B.name+' marry in '+m.place+' — the first pair of stars';
  else if(from&&from!==m.place) t=first(A)+' leaves '+from+' for '+m.place+' and marries '+B.name;
  else t=A.name+' and '+B.name+' marry in '+m.place;
  events.push({y:m.year,t});
});
events.sort((a,b)=>a.y-b.y);

/* ───────────────────────── canvas, camera, state ───────────────────────── */
const cv=document.getElementById('c'), ctx=cv.getContext('2d');
let W=0,Hh=0,dpr=1;
const cam={x:0,y:0,z:.5}, vp={cx:0,cy:0,w:0,h:0};
let tourTok=0; let Y=YMIN, playing=false, speedIx=1, auto=true, sel=null, follow=false, intro=true, tw=null, mode='story', blast=null;
const YF=1e4; // 'all time': everyone in their last place
const isEx=()=>mode==='explore';
const SPEEDS=[.5,1,2,4];
const $=id=>document.getElementById(id);
const panel=$('panel'), cardEl=$('card');
function resize(){
  dpr=Math.min(window.devicePixelRatio||1,2);
  W=window.innerWidth; Hh=window.innerHeight;
  cv.width=Math.round(W*dpr); cv.height=Math.round(Hh*dpr);
  const topH=96, botH=panel.getBoundingClientRect().height+6;
  vp.w=W; vp.h=Math.max(120,Hh-topH-botH); vp.cx=W/2; vp.cy=topH+vp.h/2;
  layoutCard();
}
window.addEventListener('resize',resize);
const sx=x=>vp.cx+(x-cam.x)*cam.z, sy=y=>vp.cy+(y-cam.y)*cam.z;
const kScale=()=>clamp(Math.pow(cam.z,.55),.5,2.4);

const BG=[]; for(let i=0;i<240;i++) BG.push({x:Math.random(),y:Math.random(),r:Math.random()*1.1+.2,a:Math.random()*.5+.15,s:Math.random()*TAU,d:Math.random()*.9+.1});

/* ───────────────────────── drawing ───────────────────────── */
function ageColor(a){
  const S=[[0,[150,195,255]],[14,[200,225,255]],[25,[255,248,225]],[50,[255,224,150]],[68,[255,178,96]],[82,[255,116,72]]];
  if(a<=S[0][0]) return S[0][1]; if(a>=S[S.length-1][0]) return S[S.length-1][1];
  for(let i=1;i<S.length;i++) if(a<=S[i][0]){const t=(a-S[i-1][0])/(S[i][0]-S[i-1][0]);const u=S[i-1][1],v=S[i][1];return [lerp(u[0],v[0],t),lerp(u[1],v[1],t),lerp(u[2],v[2],t)];}
}
const rgba=(c,a)=>'rgba('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+','+a.toFixed(3)+')';
function glow(x,y,r,c,a){
  if(r<.5||a<=.002) return;
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,rgba(c,a)); g.addColorStop(.4,rgba(c,a*.35)); g.addColorStop(1,rgba(c,0));
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fill();
}
const CAUSE_RGB={war:[255,106,80],plague:[111,220,140],natural:[225,235,255],unknown:[225,235,255]};

function eraTint(){
  let best=null,al=0;
  ERAS.forEach(e=>{ const a=Math.min(clamp((Y-(e.a-1))/1.5,0,1),clamp(((e.b+1)-Y)/1.5,0,1)); if(a>al){al=a;best=e;} });
  return best?{e:best,a:al}:null;
}
function starRadius(o,k){
  const p=o.p, age=Math.max(0,o.age);
  if(o.dead) return 3*k;
  const base=2.2+1.25*Math.sqrt(p.ev), grow=.3+.7*smooth(age/20);
  const elder=age>70?1+(Math.min(age,92)-70)/22*.75:1;
  return base*grow*elder*k;
}
let frameHit=[];

function draw(t){
  const tau=t/1000, k=kScale(), z=cam.z;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.globalCompositeOperation='source-over';
  ctx.fillStyle='#04060d'; ctx.fillRect(0,0,W,Hh);
  for(const s of BG){
    const x=((s.x*W-cam.x*z*.04*s.d)%W+W)%W, y=((s.y*Hh-cam.y*z*.04*s.d)%Hh+Hh)%Hh;
    ctx.fillStyle='rgba(200,215,255,'+(s.a*(.7+.3*Math.sin(tau*(.4+s.d)+s.s))).toFixed(3)+')'; ctx.fillRect(x,y,s.r,s.r);
  }
  const et=eraTint();
  if(et){ const c=et.e.k==='war'?[255,60,40]:[60,200,110]; ctx.fillStyle=rgba(c,.09*et.a); ctx.fillRect(0,0,W,Hh); }
  ctx.globalCompositeOperation='lighter';

  // how many of each galaxy have been born by now
  galaxies.forEach(g=>g.cnt=0); let dustN=0;
  people.forEach(p=>{ if(Y>=p.b){ if(p.gal.dust) dustN++; else p.gal.cnt++; } });

  // galaxies seen from far away: a glow with a name
  galaxies.forEach(g=>{
    if(!g.cnt) return;
    const x=sx(g.x), y=sy(g.y), sr=g.R*z;
    if(x<-sr||x>W+sr||y<-sr||y>Hh+sr) return;
    const far=1-smooth((sr-260)/420); if(far<=.01) return;
    const f=Math.sqrt(g.cnt/g.n);
    glow(x,y,sr*1.05,g.rgb,.34*far*f);
    glow(x,y,sr*.42,g.rgb,.28*far*f);
  });

  // systems: haze in the colour of the place or line, faint orbit rings
  marrs.forEach(m=>{
    const u=smooth((Y-(m.year-4))/5); if(u<=0) return;
    const R=(m.maxR+70)*z, x=sx(m.H.x), y=sy(m.H.y);
    if(R<5||x<-R||x>W+R||y<-R||y>Hh+R) return;
    glow(x,y,R*1.15,m.hue,.2*u);
    if(R>14){ ctx.lineWidth=1; ctx.strokeStyle='rgba(180,200,255,'+(.06*u).toFixed(3)+')';
      m.kids.forEach(kid=>{ if(kid.b<=Y){ ctx.beginPath(); ctx.arc(x,y,kid.orbitR*z,0,TAU); ctx.stroke(); } }); }
  });

  // everyone who exists right now
  const P=[]; const selSpan=sel?[sel.b,sel.d==null?NOW:sel.d]:null;
  people.forEach(p=>{
    if(Y<p.b-1.6) return;
    const q=posAt(p,Y,tau), x=sx(q.x), y=sy(q.y);
    const vis=x>-90&&x<W+90&&y>-90&&y<Hh+90;
    const dEff=p.d==null?NOW+1:p.d;
    P.push({p,x,y,vis,age:Y-p.b,alive:Y>=p.b&&(p.d==null||Y<p.d),dead:p.d!=null&&Y>=p.d,
      dim:selSpan?!(p.b<=selSpan[1]&&dEff>=selSpan[0]):false});
  });
  const byId=new Map(P.map(o=>[o.p.id,o]));

  // pair bridges
  marrs.forEach(m=>{
    if(!m.b||Y<m.year-.5) return;
    const A=byId.get(m.a.id), B=byId.get(m.b.id); if(!A||!B||(!A.vis&&!B.vis)) return;
    if(curMarriage(m.a)!==m||curMarriage(m.b)!==m) return; // one of them has moved on to a later pair
    const al=((A.alive&&B.alive)?.34:(A.dead&&B.dead)?.07:.15)*(.8+.2*Math.sin(tau*2+m.year));
    ctx.strokeStyle=rgba([255,214,150],al); ctx.lineWidth=Math.max(1,1.3*k);
    ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); ctx.stroke();
  });

  // comet trails while someone flies between systems
  P.forEach(o=>{
    if(!o.vis) return;
    const tr=transitAt(o.p,Y); if(!tr||o.p.ph[tr.i].dist<220) return;
    const T=o.p.ph[tr.i].T, c=ageColor(o.age); ctx.lineCap='round'; let prev={x:o.x,y:o.y};
    for(let j=1;j<=12;j++){ const q=posAt(o.p,Y-j*T*.05,tau), nx=sx(q.x), ny=sy(q.y);
      ctx.strokeStyle=rgba(c,.55*(1-j/13)); ctx.lineWidth=Math.max(1,(3.2-j*.22)*k);
      ctx.beginPath(); ctx.moveTo(prev.x,prev.y); ctx.lineTo(nx,ny); ctx.stroke(); prev={x:nx,y:ny}; }
  });

  // the selected person's threads
  if(sel){
    const S=byId.get(sel.id);
    if(S){
      const link=(o,col,dash)=>{ if(!o) return; ctx.setLineDash(dash); ctx.strokeStyle=col; ctx.lineWidth=1.2;
        ctx.beginPath(); ctx.moveTo(S.x,S.y); ctx.lineTo(o.x,o.y); ctx.stroke(); ctx.setLineDash([]); };
      if(sel.pm){ link(byId.get(sel.pm.a.id),'rgba(140,190,255,.5)',[4,5]); if(sel.pm.b) link(byId.get(sel.pm.b.id),'rgba(140,190,255,.5)',[4,5]); }
      sel.marriages.forEach(m=>{ const sp=m.a===sel?m.b:m.a; if(sp) link(byId.get(sp.id),'rgba(255,214,150,.7)',[]); m.kids.forEach(kd=>link(byId.get(kd.id),'rgba(255,214,150,.35)',[2,5])); });
    }
  }

  P.sort((u,v)=>u.p.b-v.p.b);
  P.forEach(o=>{ if(o.vis) drawStar(o,tau,k); });

  // death echoes and birth flashes
  P.forEach(o=>{
    if(!o.vis) return;
    const p=o.p, dim=o.dim?.3:1;
    if(p.d!=null){
      const e=Y-p.d;
      if(e>=0&&e<18){
        const c=CAUSE_RGB[p.cause], f=1-e/18, nat=(p.cause==='natural'||p.cause==='unknown'), big=nat?1:1.6;
        const r=(8+e*(nat?9:13))*k*big;
        if(r*1>3){ ctx.lineWidth=(nat?1.5:2.6)*k*.8; ctx.strokeStyle=rgba(c,.75*f*f*dim);
          ctx.beginPath(); ctx.arc(o.x,o.y,r,0,TAU); ctx.stroke();
          if(!nat){ ctx.strokeStyle=rgba(c,.35*f*f*dim); ctx.beginPath(); ctx.arc(o.x,o.y,r*.62,0,TAU); ctx.stroke(); }
          if(e<1.4) glow(o.x,o.y,(26+e*10)*k*big,c,.9*(1-e/1.4)*dim); }
      }
    }
    const be=Y-p.b;
    if(be>=0&&be<2){ const f=1-be/2; glow(o.x,o.y,(10+be*16)*k,[190,220,255],.85*f*dim);
      ctx.strokeStyle=rgba([210,230,255],.6*f*dim); ctx.lineWidth=1; const L=(7+be*12)*k;
      ctx.beginPath(); ctx.moveTo(o.x-L,o.y); ctx.lineTo(o.x+L,o.y); ctx.moveTo(o.x,o.y-L); ctx.lineTo(o.x,o.y+L); ctx.stroke(); }
  });
  ctx.globalCompositeOperation='source-over';

  // labels
  ctx.textAlign='center'; ctx.textBaseline='top';
  galaxies.forEach(g=>{
    if(!g.cnt) return;
    const x=sx(g.x), y=sy(g.y), sr=g.R*z; const far=1-smooth((sr-260)/420);
    if(far<=.02||sr<40||x<-200||x>W+200||y<-100||y>Hh+100) return;
    const fs=clamp(11+sr*.03,11,17);
    ctx.font='650 '+fs.toFixed(1)+'px -apple-system,Segoe UI,Roboto,sans-serif';
    ctx.fillStyle=rgba([235,242,255],.92*far); ctx.fillText(g.place,x,y-fs*.6);
    ctx.font='400 '+(fs*.78).toFixed(1)+'px -apple-system,Segoe UI,Roboto,sans-serif';
    ctx.fillStyle=rgba([170,185,215],.8*far); ctx.fillText(g.cnt+' of '+g.n+' born',x,y+fs*.55);
  });
  if(REAL&&dustN&&z<.12){
    const x=sx(0), y=sy(-(rMax+1350)), fs=14;
    if(y>-40&&y<Hh+40){ ctx.font='650 '+fs+'px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle='rgba(200,210,235,.8)'; ctx.fillText('LONE STARS',x,y);
      ctx.font='400 11px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle='rgba(160,175,205,.75)'; ctx.fillText(dustN+' people no record connects to a relative yet',x,y+fs+3); }
  }
  if(z>.2){
    marrs.forEach(m=>{
      const u=smooth((Y-(m.year-4))/5); if(u<=0||!m.place) return;
      const x=sx(m.H.x), y=sy(m.H.y+m.maxR+46);
      if(x<-80||x>W+80||y<-20||y>Hh+20) return;
      ctx.font='600 '+clamp(11*Math.pow(z,.3),9,13).toFixed(1)+'px -apple-system,Segoe UI,Roboto,sans-serif';
      ctx.fillStyle=rgba(m.hue,.65*u); ctx.fillText(m.place.toUpperCase()+' · '+(m.yEst?'by ':'')+m.year,x,y);
    });
  }
  P.forEach(o=>{
    const p=o.p, isSel=sel&&sel.id===p.id;
    if(!o.vis||(!isSel&&z<.55)||Y<p.b) return;
    ctx.font=(isSel?'600 ':'400 ')+'11px -apple-system,Segoe UI,Roboto,sans-serif';
    const nm=p.living?'living':(z>1?p.name:first(p));
    ctx.fillStyle=isSel?'rgba(255,240,200,.98)':(o.dim?'rgba(190,205,235,.18)':(o.dead?'rgba(170,185,215,.4)':'rgba(215,226,250,.72)'));
    ctx.fillText(nm,o.x,o.y+starRadius(o,k)+5);
  });
  if(sel){ const S=byId.get(sel.id); if(S){ const R=starRadius(S,k)+10; ctx.strokeStyle='rgba(255,230,160,.9)'; ctx.lineWidth=1.4;
    ctx.setLineDash([3,4]); ctx.beginPath(); ctx.arc(S.x,S.y,R,0,TAU); ctx.stroke(); ctx.setLineDash([]); } }
  frameHit=P;
}

function drawStar(o,tau,k){
  const p=o.p, dim=o.dim?.28:1;
  if(Y<p.b){ const u=(Y-(p.b-1.6))/1.6; glow(o.x,o.y,(6+u*8)*k,[160,190,255],.28*u*dim); return; }
  const R=starRadius(o,k);
  if(o.dead){
    const fade=smooth((Y-p.d)/6), c=[150,170,205];
    if(R<2.4){ ctx.fillStyle=rgba(c,.42*dim); ctx.fillRect(o.x-.8,o.y-.8,1.6,1.6); return; }
    glow(o.x,o.y,R*5,c,.26*dim*fade+.05);
    ctx.fillStyle=rgba(c,(.32+.38*fade)*dim); ctx.beginPath(); ctx.arc(o.x,o.y,R*.8,0,TAU); ctx.fill();
    if(Y-p.d<2.2){ const f=1-(Y-p.d)/2.2; glow(o.x,o.y,18*k,ageColor(p.d-p.b),.6*f*dim); }
    return;
  }
  const age=o.age, col=ageColor(age);
  let a=dim;
  if(p.estB||p.estD) a*=.72+.28*Math.sin(tau*8+p.seed*40);
  if(R<2.6){ ctx.fillStyle=rgba(col,.85*a); ctx.beginPath(); ctx.arc(o.x,o.y,Math.max(.9,R*.7),0,TAU); ctx.fill(); return; }
  const dense=clamp(.18+p.ev*.16,.25,1), cloud=p.ev<=1;
  glow(o.x,o.y,R*(cloud?7:4.6),col,(cloud?.16:.3)*a);
  if(cloud) glow(o.x,o.y,R*2.8,col,.35*a);
  else{
    const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,R);
    g.addColorStop(0,'rgba(255,255,255,'+(.95*dense*a).toFixed(3)+')'); g.addColorStop(.55,rgba(col,.95*dense*a)); g.addColorStop(1,rgba(col,0));
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(o.x,o.y,R*1.25,0,TAU); ctx.fill();
  }
  if(p.estB||p.estD){ ctx.strokeStyle=rgba(col,.35*a); ctx.setLineDash([2,3]); ctx.lineWidth=1; ctx.beginPath(); ctx.arc(o.x,o.y,R*2+3,0,TAU); ctx.stroke(); ctx.setLineDash([]); }
  if(age>76) glow(o.x,o.y,R*3.2,[255,90,60],.12*a);
}

/* ───────────────────────── explore: everyone at once, no clock ───────────────────────── */
const lineRgb=p=>{ if(REAL&&DATA.lines&&DATA.lines[p.line]) return DATA.lines[p.line].rgb; const m=p.marriages[0]||p.pm; return m?m.hue:[255,224,150]; };
function drawExplore(t){
  const tau=t/1000, k=kScale(), z=cam.z;
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.globalCompositeOperation='source-over';
  ctx.fillStyle='#04060d'; ctx.fillRect(0,0,W,Hh);
  for(const s of BG){
    const x=((s.x*W-cam.x*z*.04*s.d)%W+W)%W, y=((s.y*Hh-cam.y*z*.04*s.d)%Hh+Hh)%Hh;
    ctx.fillStyle='rgba(200,215,255,'+(s.a*(.7+.3*Math.sin(tau*(.4+s.d)+s.s))).toFixed(3)+')'; ctx.fillRect(x,y,s.r,s.r);
  }
  ctx.globalCompositeOperation='lighter';
  galaxies.forEach(g=>{
    g.cnt=g.n; const x=sx(g.x), y=sy(g.y), sr=g.R*z;
    if(x<-sr||x>W+sr||y<-sr||y>Hh+sr) return;
    const far=1-smooth((sr-260)/420); if(far<=.01) return;
    glow(x,y,sr*1.05,g.rgb,.34*far); glow(x,y,sr*.42,g.rgb,.28*far);
  });
  // the tree: a thread from each pair to the pair its member came from
  ctx.lineWidth=1; ctx.strokeStyle='rgba(150,175,230,.17)'; ctx.beginPath();
  marrs.forEach(m=>{ if(!m.parentM) return;
    const x0=sx(m.parentM.H.x), y0=sy(m.parentM.H.y), x1=sx(m.H.x), y1=sy(m.H.y);
    if((x0<-50&&x1<-50)||(x0>W+50&&x1>W+50)||(y0<-50&&y1<-50)||(y0>Hh+50&&y1>Hh+50)) return;
    ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); });
  ctx.stroke();
  marrs.forEach(m=>{
    const R=(m.maxR+70)*z, x=sx(m.H.x), y=sy(m.H.y);
    if(R<5||x<-R||x>W+R||y<-R||y>Hh+R) return;
    glow(x,y,R*1.15,m.hue,.2);
    if(R>14){ ctx.lineWidth=1; ctx.strokeStyle='rgba(180,200,255,.06)';
      m.kids.forEach(kid=>{ if(!kid.marriages.length){ ctx.beginPath(); ctx.arc(x,y,kid.orbitR*z,0,TAU); ctx.stroke(); } }); }
  });
  const P=[];
  people.forEach(p=>{ const q=posAt(p,YF,tau), x=sx(q.x), y=sy(q.y);
    P.push({p,x,y,wx:q.x,wy:q.y,vis:x>-90&&x<W+90&&y>-90&&y<Hh+90,age:30,alive:true,dead:false,dim:blast?!blast.set.has(p.id):false}); });
  const byId=new Map(P.map(o=>[o.p.id,o]));
  marrs.forEach(m=>{
    if(!m.b) return; const A=byId.get(m.a.id), B=byId.get(m.b.id); if(!A.vis&&!B.vis) return;
    const cur=(curMarriage(m.a,YF)===m&&curMarriage(m.b,YF)===m);
    ctx.strokeStyle=rgba([255,214,150],(cur?.34:.1)*(blast&&!(blast.set.has(m.a.id)&&blast.set.has(m.b.id))?.4:1)); ctx.lineWidth=Math.max(1,1.3*k);
    ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); ctx.stroke();
  });
  if(sel){ const S=byId.get(sel.id); if(S){
    const link=(o,col,dash)=>{ if(!o) return; ctx.setLineDash(dash); ctx.strokeStyle=col; ctx.lineWidth=1.3; ctx.beginPath(); ctx.moveTo(S.x,S.y); ctx.lineTo(o.x,o.y); ctx.stroke(); ctx.setLineDash([]); };
    if(sel.pm){ link(byId.get(sel.pm.a.id),'rgba(140,190,255,.6)',[4,5]); if(sel.pm.b) link(byId.get(sel.pm.b.id),'rgba(140,190,255,.6)',[4,5]); }
    sel.marriages.forEach(m=>{ const sp=m.a===sel?m.b:m.a; if(sp) link(byId.get(sp.id),'rgba(255,214,150,.8)',[]); m.kids.forEach(kd=>link(byId.get(kd.id),'rgba(255,214,150,.45)',[2,5])); }); } }
  // the people
  P.forEach(o=>{
    if(!o.vis) return;
    const p=o.p, c=lineRgb(p), R=(2.2+1.15*Math.sqrt(p.ev))*k*(p.gal.dust?.8:1);
    let a=o.dim?.2:1; if(p.estB||p.estD) a*=.8+.2*Math.sin(tau*8+p.seed*40);
    if(R<2.6){ ctx.fillStyle=rgba(c,.9*a); ctx.beginPath(); ctx.arc(o.x,o.y,Math.max(.9,R*.7),0,TAU); ctx.fill(); return; }
    glow(o.x,o.y,R*4.2,c,.3*a);
    const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,R);
    g.addColorStop(0,'rgba(255,255,255,'+(.95*a).toFixed(3)+')'); g.addColorStop(.55,rgba(c,.95*a)); g.addColorStop(1,rgba(c,0));
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(o.x,o.y,R*1.25,0,TAU); ctx.fill();
  });
  // blast: a shock wave out of the chosen star, then each generation lights in turn
  if(blast){
    const el=(t-blast.t0)/1000, O=byId.get(blast.id), dirc=blast.dir==='down'?[255,225,150]:[150,200,255];
    if(O&&el<1.8){ ctx.strokeStyle=rgba(dirc,.75*(1-el/1.8)); ctx.lineWidth=3*k; ctx.beginPath(); ctx.arc(O.x,O.y,el*650*Math.max(.4,Math.min(1.5,z*8)),0,TAU); ctx.stroke(); glow(O.x,O.y,70*k,dirc,.9*Math.max(0,1-el/.8)); }
    blast.levels.forEach((lv,i)=>{ const e=el-i*.55; if(e<0) return;
      lv.forEach(({p,from})=>{ const o=byId.get(p.id), f=byId.get(from.id); if(!o) return;
        if(f&&(o.vis||f.vis)){ ctx.strokeStyle=rgba(dirc,.5); ctx.lineWidth=1.4; ctx.beginPath(); ctx.moveTo(f.x,f.y); ctx.lineTo(o.x,o.y); ctx.stroke(); }
        if(!o.vis) return; glow(o.x,o.y,(16+Math.max(0,1-e/1.2)*30)*k,dirc,.6);
        if(e<1.2){ ctx.strokeStyle=rgba(dirc,.8*(1-e/1.2)); ctx.lineWidth=1.6; ctx.beginPath(); ctx.arc(o.x,o.y,(6+e*42)*k,0,TAU); ctx.stroke(); } }); });
    const reveal=Math.min(blast.levels.length-1,Math.floor(el/.55));
    if(reveal>blast.shown&&reveal>=0){ blast.shown=reveal; const it=[];
      blast.levels.forEach((lv,i)=>{ if(i<=reveal) lv.forEach(({p})=>{ const q=posAt(p,YF,tau); it.push({x:q.x,y:q.y,r:110}); }); });
      const q0=posAt(sel,YF,tau); it.push({x:q0.x,y:q0.y,r:110});
      const f=fitTo(bounds(it)); flyTo(f.x,f.y,Math.min(f.z,1.1)); }
  }
  ctx.globalCompositeOperation='source-over';
  // names
  ctx.textAlign='center'; ctx.textBaseline='top';
  galaxies.forEach(g=>{
    const x=sx(g.x), y=sy(g.y), sr=g.R*z, far=1-smooth((sr-260)/420);
    if(far<=.02||sr<40||x<-200||x>W+200||y<-100||y>Hh+100) return;
    const fs=clamp(11+sr*.03,11,17);
    ctx.font='650 '+fs.toFixed(1)+'px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle=rgba([235,242,255],.92*far); ctx.fillText(g.place,x,y-fs*.6);
    ctx.font='400 '+(fs*.78).toFixed(1)+'px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle=rgba([170,185,215],.8*far); ctx.fillText(g.n+' people',x,y+fs*.55);
  });
  if(REAL&&dust.n&&z<.12){ const x=sx(0), y=sy(-(rMax+1350)); if(y>-40&&y<Hh+40){
    ctx.font='650 14px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle='rgba(200,210,235,.8)'; ctx.fillText('LONE STARS',x,y);
    ctx.font='400 11px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.fillStyle='rgba(160,175,205,.75)'; ctx.fillText(dust.n+' people no record connects to a relative yet',x,y+17); } }
  P.forEach(o=>{
    const p=o.p, isSel=sel&&sel.id===p.id, inBlast=blast&&blast.set.has(p.id);
    if(!o.vis||(!isSel&&!(z>.55)&&!(inBlast&&z>.2))) return;
    if(o.dim&&!isSel) return;
    ctx.font=(isSel?'600 ':'400 ')+'11px -apple-system,Segoe UI,Roboto,sans-serif';
    ctx.fillStyle=isSel?'rgba(255,240,200,.98)':'rgba(215,226,250,.78)';
    ctx.fillText(z>1?p.name:first(p),o.x,o.y+(2.2+1.15*Math.sqrt(p.ev))*k+5);
  });
  if(sel){ const S=byId.get(sel.id); if(S){ ctx.strokeStyle='rgba(255,230,160,.9)'; ctx.lineWidth=1.4; ctx.setLineDash([3,4]); ctx.beginPath(); ctx.arc(S.x,S.y,(2.2+1.15*Math.sqrt(sel.ev))*k+10,0,TAU); ctx.stroke(); ctx.setLineDash([]); } }
  frameHit=P;
}
function startBlast(dir){
  if(!sel) return;
  const seen=new Set([sel.id]), levels=[]; let front=[{p:sel}];
  while(front.length&&levels.length<16){
    const next=[];
    front.forEach(({p})=>{
      const rel = dir==='down' ? p.marriages.flatMap(m=>m.kids) : (p.pm?[p.pm.a,p.pm.b].filter(Boolean):[]);
      rel.forEach(q=>{ if(!seen.has(q.id)){ seen.add(q.id); next.push({p:q,from:p}); } });
    });
    if(dir==='down') next.slice().forEach(({p:q})=>{ q.marriages.forEach(m=>{ const sp=m.a===q?m.b:m.a; if(sp&&!seen.has(sp.id)){ seen.add(sp.id); next.push({p:sp,from:q}); } }); });
    if(next.length) levels.push(next); front=next.filter(x=>dir==='down'?true:true);
    if(dir==='down') front=next.filter(({p})=>p.marriages.some(m=>m.kids.length)||false);
  }
  const n=seen.size-1;
  blast={id:sel.id,dir,t0:performance.now(),levels,set:seen,shown:-1};
  const e=$('era'); e.textContent=(dir==='down'?'Blast ↓ descendants':'Blast ↑ ancestors')+' · '+n+' '+(n===1?'person':'people')+' in '+levels.length+' generation'+(levels.length===1?'':'s')+(dir==='down'?' (and their partners)':'');
  e.style.color=dir==='down'?'#ffe0a0':'#a6ccff'; e.classList.add('on');
  if(!levels.length){ e.textContent=(dir==='down'?'No descendants':'No parents')+' recorded for '+(sel.living?'this person':first(sel)); }
}
function clearBlast(){ blast=null; $('era').classList.remove('on'); }

/* ───────────────────────── camera ───────────────────────── */
function bounds(items,pad){ // items: [{x,y,r}]
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; items.forEach(i=>{ x0=Math.min(x0,i.x-i.r);x1=Math.max(x1,i.x+i.r);y0=Math.min(y0,i.y-i.r);y1=Math.max(y1,i.y+i.r); });
  return {x0,y0,x1,y1};
}
function fitTo(b){ const bw=Math.max(520,b.x1-b.x0), bh=Math.max(520,b.y1-b.y0);
  return {x:(b.x0+b.x1)/2,y:(b.y0+b.y1)/2,z:clamp(Math.min(vp.w/bw,vp.h/bh),.012,1.4)}; }
function autoFrame(dt){
  const it=[]; marrs.forEach(m=>{ if(m.year-5<=Y) it.push({x:m.H.x,y:m.H.y,r:m.maxR+110}); });
  const tg = it.length ? fitTo(bounds(it)) : {x:0,y:0,z:.6};
  const f=1-Math.exp(-dt*2.4);
  cam.x+=(tg.x-cam.x)*f; cam.y+=(tg.y-cam.y)*f; cam.z=Math.exp(lerp(Math.log(cam.z),Math.log(tg.z),f));
}
function fitAll(){ const it=galaxies.map(g=>({x:g.x,y:g.y,r:g.R})); if(dust.n) it.push({x:0,y:0,r:dust.R}); return fitTo(bounds(it)); }
function flyTo(x,y,z){ tw={x,y,z}; auto=false; follow=false; $('fit').classList.remove('on'); $('follow').classList.remove('on'); }
function followCam(dt,tau){
  if(!sel) return; const q=posAt(sel,isEx()?YF:Y,tau), f=1-Math.exp(-dt*5);
  cam.x+=(q.x-cam.x)*f; cam.y+=(q.y-cam.y)*f; cam.z=Math.exp(lerp(Math.log(cam.z),Math.log(Math.max(cam.z,.9)),f));
}

/* ───────────────────────── interface ───────────────────────── */
const slider=$('slider'), yearEl=$('year'), tickEl=$('ticker'), statsEl=$('stats'), eraEl=$('era');
slider.min=YMIN; slider.max=YMAX; slider.step=.1; slider.value=YMIN;
$('bands').innerHTML=ERAS.filter(e=>e.b>=YMIN&&e.a<=YMAX).map(e=>'<i class="'+e.k+'" title="'+e.n+'" style="left:'+((Math.max(e.a,YMIN)-YMIN)/(YMAX-YMIN)*100).toFixed(2)+'%;width:'+((Math.min(e.b+1,YMAX)-Math.max(e.a,YMIN))/(YMAX-YMIN)*100).toFixed(2)+'%"></i>').join('');
document.querySelector('.brand').firstChild.textContent=DATA.title||'Orbit';
$('sub').textContent=DATA.sub||'';
/* THE INVENTED FAMILY SAYS SO, AND OFFERS THE WAY OUT. Opened from the Atlas's Orbit button with no tree kept, the canvas shows its sample; on a tablet there is no tooltip to tell you. Inside the canvas the button asks it to go back to its opening screen (choose a file or an archive); on the standalone sample page it opens the canvas. */
if(DATA.example||!REAL){ for(const own of [$('own'),$('own2')]){ own.hidden=false; own.onclick=()=>{ if(parent!==window) parent.postMessage({orbitOwn:true},'*'); else location.href='/tree-canvas/'; }; } }   // two buttons: the intro covers the header, and a first visit sees the intro first
$('go').textContent='Begin in '+YMIN;
if(REAL){
  const n=people.size;
  $('blurb').textContent=n.toLocaleString()+' people from a one-name study, in the years their records give. Every family the records connect is its own galaxy; '+dust.n.toLocaleString()+' people no record ties to a relative yet drift as lone stars.';
  $('li-death').innerHTML='<b>Death</b> is a ring of light that spreads for years; the star stays on as a faint ember. The sky tints for wars and plagues in Europe\'s history. That says nothing about any one person.';
  $('li-colour').innerHTML='<b>Colour of the haze</b> is the research line (Carnia, S. Istria, Venice, Abroad, Trentino…). Dates are the archive\'s, and a household\'s year is the year before its first child was born.';
  $('li-gal').hidden=false;
  $('galbtn').hidden=false; $('whole').hidden=false;
} else {
  $('blurb').textContent='Every person is a star. Watch an invented family from '+YMIN+' to today.';
}

const PLAY='M7 4.5v15l13-7.5z', PAUSE='M6 4.5h4v15H6zM14 4.5h4v15h-4z';
function setPlaying(v){ playing=v; $('playPath').setAttribute('d',v?PAUSE:PLAY); $('play').setAttribute('aria-label',v?'Pause':'Play'); }
$('play').onclick=()=>{ if(!playing&&Y>=YMAX-.05) Y=YMIN; setPlaying(!playing); };
$('speed').onclick=()=>{ speedIx=(speedIx+1)%SPEEDS.length; $('speed').textContent=SPEEDS[speedIx]+'×'; };
$('fit').onclick=()=>{ auto=true; follow=false; tw=null; $('follow').classList.remove('on'); $('fit').classList.add('on'); };
$('follow').onclick=()=>{ if(!sel) return; follow=!follow; if(follow){ auto=false; tw=null; } $('follow').classList.toggle('on',follow); $('fit').classList.toggle('on',auto); };
slider.addEventListener('input',()=>{ Y=parseFloat(slider.value); });
window.addEventListener('keydown',e=>{
  if(e.target&&e.target.closest&&e.target.closest('input,textarea')) return;
  if(e.code==='Space'){ e.preventDefault(); $('play').click(); }
  if(e.code==='ArrowRight') Y=Math.min(YMAX,Y+(e.shiftKey?10:1));
  if(e.code==='ArrowLeft') Y=Math.max(YMIN,Y-(e.shiftKey?10:1));
});
$('help').onclick=()=>{ $('intro').hidden=false; setPlaying(false); $('go').textContent='Back to the sky'; };
$('go').onclick=()=>{ $('intro').hidden=true; if(intro){ intro=false; setPlaying(true); } };

// THE LIST OF GALAXIES: named by the family names in it and the place most of them were born, searchable, and sortable.
// A galaxy is a set of people the records connect to one another; two galaxies are families the records have not (yet) joined, so the same
// place or the same name can head several of them. The label says which: "Surname · Place", with the other names in it underneath.
const gl=$('glist'), grows=$('grows'), gq=$('gq'), gcount=$('gcount'), gsort=$('gsort');
let galSort='az', galRows=null;
function surnameOf(p){ const t=String(p.name||'').trim().split(/\s+/); return t.length>1?t[t.length-1]:''; }
function galInfo(g){
  if(g._info) return g._info;
  const c=new Map();   // folded surname -> {n, spell: spelling -> count}
  g.people.forEach(p=>{ if(p.living) return; const sn=surnameOf(p); if(!sn) return; const k=norm(sn); if(!k) return;
    let e=c.get(k); if(!e){ e={n:0,sp:new Map()}; c.set(k,e); } e.n++; e.sp.set(sn,(e.sp.get(sn)||0)+1); });
  const sur=[...c.entries()].map(([k,e])=>({k,n:e.n,show:[...e.sp.entries()].sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0]))[0][0]})).sort((x,y)=>y.n-x.n||x.show.localeCompare(y.show,'en'));
  const top=sur.length?[sur[0]]:[]; if(sur[1]&&sur[1].n>=Math.max(2,.2*g.n)) top.push(sur[1]);
  const title=(top.length?top.map(x=>x.show).join(' & ')+' \u00b7 ':'')+g.place;
  const others=sur.filter(x=>!top.includes(x)).slice(0,4).map(x=>x.show);
  const places=new Set(g.people.map(p=>p.place).filter(Boolean));
  const hay=norm([title,...sur.map(x=>x.show),...places].join(' | '));
  g._info={title,others,hay,hay2:hay.replace(/[\s|\-'\u2019.]/g,''),sur};
  return g._info;
}
function buildGalaxyRows(){
  galRows=galaxies.map(g=>{ const i=galInfo(g); return {g,title:i.title,place:g.place,others:i.others,hay:i.hay,hay2:i.hay2,b0:g.b0,b1:g.b1,n:g.n,
    meta:g.b0+'\u2013'+g.b1+' \u00b7 '+g.n+' people',
    go:()=>{ const z=clamp(Math.min(vp.w,vp.h)/(2.2*g.R),.03,1.2); flyTo(g.x,g.y,z); }}; });
}
function drawGalaxyList(){
  if(!galRows) buildGalaxyRows();
  const q=norm(gq.value.trim()), q2=q.replace(/[\s\-'\u2019.]/g,''), yr=/^\d{4}$/.test(q)?+q:null;   // spaces, hyphens and apostrophes never count: De Franceschi is Defranceschi
  let rows=galRows.filter(r=>!q||(yr!=null?(r.b0<=yr&&yr<=r.b1):r.hay.includes(q)||r.hay2.includes(q2)));
  const cmp={az:(a,b)=>a.title.localeCompare(b.title,'en')||a.b0-b.b0, place:(a,b)=>a.place.localeCompare(b.place,'en')||a.title.localeCompare(b.title,'en')||a.b0-b.b0,
    old:(a,b)=>a.b0-b.b0||a.title.localeCompare(b.title,'en'), big:(a,b)=>b.n-a.n||a.title.localeCompare(b.title,'en')}[galSort];
  rows=rows.slice().sort(cmp);
  if(dust.n&&(!q||'lone stars'.includes(q))) rows.push({title:'Lone stars',others:[],meta:dust.n+' people not yet tied to a relative',go:()=>{ const f=fitAll(); flyTo(f.x,f.y,f.z); }});
  gcount.textContent=q?(rows.length-(dust.n&&(!q||'lone stars'.includes(q))?1:0))+' of '+galaxies.length+' galaxies':galaxies.length+' galaxies';
  grows.textContent='';
  if(!rows.length){ const e=document.createElement('p'); e.className='gnone'; e.textContent='No galaxy matches \u201c'+gq.value.trim()+'\u201d. Try a family name, a place or a year.'; grows.appendChild(e); return; }
  rows.forEach(r=>{ const b=document.createElement('button'); b.className='grow';
    const s=document.createElement('span'); s.textContent=r.title; const m=document.createElement('small'); m.textContent=r.meta; b.appendChild(s); b.appendChild(m);
    if(r.others&&r.others.length){ const o=document.createElement('em'); o.textContent='with '+r.others.join(', '); b.appendChild(o); }
    b.onclick=()=>{ gl.hidden=true; r.go(); }; grows.appendChild(b); });
}
function buildGalaxyList(){ gq.value=''; drawGalaxyList(); }
gq.addEventListener('input',drawGalaxyList);
gsort.querySelectorAll('button').forEach(b=>{ b.onclick=()=>{ galSort=b.dataset.s; gsort.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); drawGalaxyList(); }; });
window.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!gl.hidden) gl.hidden=true; });
$('galbtn').onclick=()=>{ buildGalaxyList(); gl.hidden=false; };
$('gclose').onclick=()=>{ gl.hidden=true; };
$('whole').onclick=()=>{ const f=fitAll(); flyTo(f.x,f.y,f.z); };

function layoutCard(){ cardEl.style.bottom=(panel.getBoundingClientRect().height+8)+'px'; }
function lifeText(p){ return p.living?'born '+p.b+' · living':(p.estB?'about ':'')+p.b+' – '+(p.estD?'about ':'')+p.d; }
function showCard(p){
  cardEl.hidden=false; cardEl.textContent='';
  const x=document.createElement('button'); x.className='x'; x.textContent='×'; x.setAttribute('aria-label','Close'); x.onclick=()=>select(null); cardEl.appendChild(x);
  const h=document.createElement('h3'); h.textContent=p.living?'A living person':p.name; const hl=extLink(p); if(hl) h.appendChild(hl); cardEl.appendChild(h);
  const d=document.createElement('div'); d.className='dates'; d.textContent=lifeText(p)+(p.d!=null?' · aged '+(p.d-p.b):''); cardEl.appendChild(d);
  const add=(label,txt)=>{ const e=document.createElement('p'); const b=document.createElement('b'); b.textContent=label+' '; e.appendChild(b); e.appendChild(document.createTextNode(txt)); cardEl.appendChild(e); };
  const nm=q=>q.living?'a living person':q.name;
  const addP=(label,parts)=>{ const el=document.createElement('p'); const b=document.createElement('b'); b.textContent=label+' '; el.appendChild(b);
    parts.forEach(x=>{ if(typeof x==='string'){ el.appendChild(document.createTextNode(x)); return; }
      if(!x||x.living){ el.appendChild(document.createTextNode('a living person')); return; }
      const l=document.createElement('button'); l.className='lnk'; l.textContent=x.name; l.title='Focus on '+x.name; l.onclick=()=>goPerson(x); el.appendChild(l); });
    cardEl.appendChild(el); };
  const navSlot=document.createElement('div'); cardEl.appendChild(navSlot);
  if(p.living) add('Private.','Living people are shown in the sky but never named.');
  if(p.fb&&FL[p.fb]){
    const row=(fid,lead,yr,pol)=>{ const r=document.createElement('div'); r.className='flrow'; const f=flagEl(fid,36); if(f) r.appendChild(f);
      const tx=document.createElement('span'); const b=document.createElement('b'); b.textContent=lead+' '+yr; tx.appendChild(b); tx.appendChild(document.createTextNode(' · '+(pol||(FL[fid].pol+(FL[fid].dates?' ('+FL[fid].dates+')':''))))); r.appendChild(tx); cardEl.appendChild(r); };
    row(p.fb,'Born',p.b,p.pb);
    if(p.fd&&FL[p.fd]) row(p.fd,'Died',p.d,p.pd);
    const fn=document.createElement('p'); fn.style.fontSize='11px'; fn.style.color='var(--faint)'; fn.textContent='Flag and region: the Record Atlas, matched on the place and the year.'; cardEl.appendChild(fn);
  }
  if(p.note&&!p.living){ const e=document.createElement('p'); e.style.fontStyle='italic'; e.textContent=p.note; cardEl.appendChild(e); }
  if(p.place) add('Born in',p.place+(p.estB?' (date about)':''));
  if(p.rec>1) add('Seen '+p.rec+' times.','The archive holds '+p.rec+' records that look like this one person (same parents, name and birth year), shown here as one star.');
  const rec=REAL?p.ev-1:p.ev, word=p.ev<=1?'a faint cloud, one trace':p.ev<=3?'a few records':p.ev<=5?'well documented':'densely documented';
  const el=document.createElement('p'); el.appendChild(document.createTextNode((REAL?'Sources on file: ':'Records: ')+rec+' — '+word));
  const mt=document.createElement('span'); mt.className='meter'; const mi=document.createElement('i'); mi.style.width=clamp(p.ev/7,.08,1)*100+'%'; mt.appendChild(mi); el.appendChild(mt); cardEl.appendChild(el);
  if(p.pm) addP('Child of',p.pm.b?[p.pm.a,' & ',p.pm.b]:[p.pm.a]);
  p.marriages.forEach(m=>{ const sp=m.a===p?m.b:m.a; addP(REAL?'Household':'Married',[].concat(sp?[sp,', ']:[],[(REAL?'by ':'')+m.year+(m.place?', '+m.place:'')+(m.kids.length?' · '+m.kids.length+' child'+(m.kids.length>1?'ren':''):'')])); });
  const cs=p.cause==='war'?'Died in war':p.cause==='plague'?'Died in a plague year':null; if(p.d!=null&&cs) add(cs+'.','');
  if(REAL){
    if(p.gal.dust) add('Lone star.','No parent, child or spouse is recorded for this person yet, so no galaxy holds them. A new record could tie them in.');
    else add('Galaxy:',p.gal.place+' · '+p.gal.b0+'–'+p.gal.b1+' · '+p.gal.n+' people');
    if(p.href&&DATA.host){ const e=document.createElement('p'); const a=document.createElement('a'); a.href=DATA.host+p.href; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent='Open their page in the archive ↗'; a.style.color='var(--gold)'; e.appendChild(a); cardEl.appendChild(e); }
  }
  if(isEx()){
    const nav=document.createElement('div'); nav.className='nav';
    const chip=(lab,q)=>{ if(!q||q.living) return; const w=document.createElement('span'); w.className='rel'; const b=document.createElement('button'); const l=document.createElement('b'); l.textContent=lab; b.appendChild(l); b.appendChild(document.createTextNode(first(q)+' '+q.b)); b.title='Focus the sky on them and their family'; b.onclick=()=>goPerson(q); w.appendChild(b); const a=extLink(q,'page ↗'); if(a) w.appendChild(a); nav.appendChild(w); };
    if(p.pm){ chip('parent',p.pm.a); chip('parent',p.pm.b); p.pm.kids.filter(k=>k!==p).forEach(k=>chip('sibling',k)); }
    else if(!p.living){ const n=document.createElement('p'); n.style.cssText='font-size:12px;color:var(--faint);margin:0 0 6px;width:100%'; n.textContent='No parents are recorded for this person yet, so there is no household above them.'; nav.appendChild(n); }
    p.marriages.forEach(m=>{ const sp=m.a===p?m.b:m.a; chip('partner',sp); m.kids.forEach(kd=>chip('child',kd)); });
    if(nav.children.length) navSlot.appendChild(nav);
    const tl=document.createElement('div'); tl.className='nav'; const tb=document.createElement('button'); tb.className='tl'; tb.textContent='▶ Show on the timeline';
    tb.onclick=()=>showOnTimeline(p); tl.appendChild(tb);
    const pb=document.createElement('button'); pb.className='tl'; pb.textContent='◎ Follow their path'; pb.onclick=()=>tracePath(p,pb); tl.appendChild(pb); cardEl.appendChild(tl);
  }
  const hint=document.createElement('p'); hint.textContent=isEx()?'Blast ↓ lights every descendant, generation by generation. Blast ↑ lights the line of ancestors.':'Bright stars were alive in the years this person lived: the people who could have met them.'; hint.style.fontSize='11.5px'; hint.style.color='var(--faint)'; cardEl.appendChild(hint);
  layoutCard();
}
// jump to Story mode at this person's birth, follow them, and play their life
function showOnTimeline(p){
  const keep=p; setMode('story'); select(keep);
  Y=clamp(keep.b-2,YMIN,YMAX); lastYear=-1;
  auto=false; tw=null; follow=true; $('follow').classList.add('on'); $('fit').classList.remove('on');
  cam.z=Math.max(cam.z,.9); setPlaying(true);
}
function select(p){
  sel=p; $('follow').disabled=!p;
  if(blast&&(!p||p.id!==blast.id)) clearBlast();
  const ex=isEx(); $('bdown').hidden=!(ex&&p); $('bup').hidden=!(ex&&p);
  if(!p){ cardEl.hidden=true; follow=false; $('follow').classList.remove('on'); return; }
  showCard(p);
}
function closeFamily(p){ const s=new Set([p]); if(p.pm){ if(p.pm.a) s.add(p.pm.a); if(p.pm.b) s.add(p.pm.b); p.pm.kids.forEach(k=>s.add(k)); }
  p.marriages.forEach(m=>{ s.add(m.a===p?m.b:m.a); m.kids.forEach(k=>s.add(k)); }); s.delete(null); s.delete(undefined); return [...s]; }
function goPerson(p){ tourTok++; select(p);
  if(isEx()){
    /* SEARCH AND CHIPS IN THE WHOLE SKY (22 Dec 2026): the camera used to fit the person's close family at the stars' positions at time 0, and the stars have
       moved by now (they orbit), and a family that sits spread across a big galaxy fits only from a long way out. The result: the card opened, the camera
       zoomed OUT, and the person was a dot off to one side. Now the family is fitted only when that is still a close view (zoom .5 or more); otherwise the
       camera centres the person and follows them at a readable zoom (followCam raises it to .9), so a search always brings you to the star. */
    const tau=performance.now()/1000;
    const it=closeFamily(p).map(q=>{ const o=posAt(q,YF,tau); return {x:o.x,y:o.y,r:70}; });
    const f=fitTo(bounds(it)); $('fit').classList.remove('on');
    if(f.z>=.5){ tw=f; auto=false; follow=false; $('follow').classList.remove('on'); return; }
    auto=false; tw=null; follow=true; $('follow').classList.add('on'); return; }
  auto=false; tw=null; follow=true; $('follow').classList.add('on'); $('fit').classList.remove('on'); }
// travel along a person's trajectory: the household they were born into, their own star, each household they made, their children
function tracePath(p,btn){ const tok=++tourTok; const stops=[];
  if(p.pm&&p.pm.H) stops.push({t:'Born into: the household of their parents',x:p.pm.H.x,y:p.pm.H.y,z:1});
  const o=posAt(p,YF,0); stops.push({t:'Their own star',x:o.x,y:o.y,z:1.3});
  p.marriages.forEach(m=>{ if(m.H) stops.push({t:'Their household'+(m.year?', by '+m.year:'')+(m.place?' · '+m.place:''),x:m.H.x,y:m.H.y,z:1}); });
  const last=p.marriages.length&&p.marriages[p.marriages.length-1].kids.slice(-1)[0]; if(last){ const q=posAt(last,YF,0); stops.push({t:'Their youngest child: '+nm0(last),x:q.x,y:q.y,z:1.3}); }
  const lab=btn&&btn.textContent; let i=0;
  const step=()=>{ if(tok!==tourTok||sel!==p){ if(btn&&document.body.contains(btn)) btn.textContent=lab; return; }
    if(i>=stops.length){ if(btn&&document.body.contains(btn)) btn.textContent=lab; return; }
    const s=stops[i++]; auto=false; follow=false; $('follow').classList.remove('on'); $('fit').classList.remove('on'); tw={x:s.x,y:s.y,z:s.z};
    if(btn&&document.body.contains(btn)) btn.textContent='◎ '+s.t; setTimeout(step,2800); };
  step(); }
const nm0=q=>q.living?'a living person':q.name;

const ptrs=new Map(); let pinch=null, moved=false, tapStart=null;
cv.addEventListener('pointerdown',e=>{
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===1){ moved=false; tapStart={x:e.clientX,y:e.clientY}; }
  if(ptrs.size===2){ const [a,b]=[...ptrs.values()]; pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:cam.z}; moved=true; }
});
cv.addEventListener('pointermove',e=>{
  const o=ptrs.get(e.pointerId); if(!o) return;
  const dx=e.clientX-o.x, dy=e.clientY-o.y; o.x=e.clientX; o.y=e.clientY;
  if(ptrs.size===1){
    if(!moved&&Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y)>7) moved=true;
    if(moved){ auto=false; follow=false; tw=null; tourTok++; $('fit').classList.remove('on'); $('follow').classList.remove('on'); cam.x-=dx/cam.z; cam.y-=dy/cam.z; }
  } else if(ptrs.size===2&&pinch){
    const [a,b]=[...ptrs.values()], d=Math.hypot(a.x-b.x,a.y-b.y);
    auto=false; follow=false; tw=null; tourTok++; $('fit').classList.remove('on');
    zoomAt((a.x+b.x)/2,(a.y+b.y)/2,clamp(pinch.z*d/pinch.d,.012,6));
  }
});
function up(e){
  const had=ptrs.delete(e.pointerId);
  if(had&&ptrs.size===0){ if(!moved&&tapStart) pick(e.clientX,e.clientY); pinch=null; }
  if(ptrs.size<2) pinch=null;
}
cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
function zoomAt(px,py,z){ const wx=cam.x+(px-vp.cx)/cam.z, wy=cam.y+(py-vp.cy)/cam.z; cam.z=z; cam.x=wx-(px-vp.cx)/cam.z; cam.y=wy-(py-vp.cy)/cam.z; }
cv.addEventListener('wheel',e=>{ e.preventDefault(); auto=false; tw=null; tourTok++; $('fit').classList.remove('on'); zoomAt(e.clientX,e.clientY,clamp(cam.z*Math.exp(-e.deltaY*.0015),.012,6)); },{passive:false});

function pick(x,y){
  let best=null,bd=1e9;
  frameHit.forEach(o=>{ if(!o.vis||(!isEx()&&Y<o.p.b)) return; const d=Math.hypot(o.x-x,o.y-y); if(d<bd){bd=d;best=o;} });
  if(best&&bd<30){ select(best.p); if(isEx()&&cam.z<.35){ const q=posAt(best.p,YF,performance.now()/1000); flyTo(q.x,q.y,.6); } return; }
  // zoomed far out: a tap on a galaxy flies into it
  const g=galaxies.find(g=>g.cnt&&Math.hypot(sx(g.x)-x,sy(g.y)-y)<Math.max(26,g.R*cam.z*.7)&&g.R*cam.z<420);
  if(g){ flyTo(g.x,g.y,clamp(Math.min(vp.w,vp.h)/(2.2*g.R),.03,1.2)); return; }
  select(null);
}

function setMode(m){
  mode=m; clearBlast(); const ex=m==='explore';
  document.body.classList.toggle('ex',ex); setPlaying(false); tw=null;
  $('modebtn').textContent=ex?'Story':'Explore'; $('hint').textContent=ex?'tap a star or search':'tap a star';
  $('whole').hidden=!(ex||REAL); $('bdown').hidden=!(ex&&sel); $('bup').hidden=!(ex&&sel);
  if(ex){ auto=false; follow=false; $('follow').classList.remove('on'); $('fit').classList.remove('on');
    statsEl.innerHTML='<b>'+people.size.toLocaleString()+'</b> people'+(galaxies.length>1?' · <b>'+galaxies.length+'</b> galaxies':'')+(dust.n?' · <b>'+dust.n+'</b> lone stars':'');
    $('era').classList.remove('on'); resize(); const f=fitAll(); flyTo(f.x,f.y,f.z);
  } else { auto=true; $('fit').classList.add('on'); lastYear=-1; resize(); }
  if(sel) showCard(sel);
}
$('modebtn').onclick=()=>setMode(isEx()?'story':'explore');
$('goex').onclick=()=>{ $('intro').hidden=true; intro=false; setMode('explore'); };
$('bdown').onclick=()=>startBlast('down'); $('bup').onclick=()=>startBlast('up');
// search folds accents, case and the sch/ch ~ sk/k spellings (Defranceschi = Defranceski), and ignores spaces in a particle (De Franceschi)
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/sch/g,'sk').replace(/ch/g,'k').replace(/ck/g,'k');
people.forEach(p=>{ p._s=norm(p.name+' '+p.place); p._c=p._s.replace(/[^a-z0-9]/g,''); });
const qEl=$('q'), resEl=$('res');
function runSearch(){
  const raw=qEl.value.trim(); resEl.textContent='';
  // a four-digit number (or 1920-1935) is a year; the rest is the name or place
  let y0=null,y1=null;
  const rng=raw.match(/(\d{4})\s*[-–]\s*(\d{4})/);
  let rest=raw;
  if(rng){ y0=+rng[1]; y1=+rng[2]; if(y0>y1){ const t=y0; y0=y1; y1=t; } rest=rest.replace(rng[0],' '); }
  else { const ys=[...rest.matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/g)]; if(ys.length){ y0=y1=+ys[0][1]; rest=rest.replace(ys[0][0],' '); } }
  // a half-typed year while you are still typing: "19" is the 1900s, "192" is the 1920s, a lone digit is ignored
  if(y0==null){ const pm=rest.match(/(?:^|\s)(\d{2,3})(?=\s|$)/); if(pm){ const span=pm[1].length===2?100:10; y0=+pm[1]*span; y1=y0+span-1; rest=rest.replace(pm[0],' '); } }
  rest=rest.replace(/(?:^|\s)\d(?=\s|$)/g,' ');
  const lab=y0===y1?String(y0):y0+'–'+y1;
  const v=norm(rest.trim());
  if(v.length<2 && y0==null) return;
  const words=v.split(/\s+/).filter(Boolean), compact=v.replace(/[^a-z0-9]/g,'');
  const hits=[];
  people.forEach(p=>{
    if(p.living) return;
    if(words.length && !(words.every(w=>p._s.includes(w))||(compact.length>=4&&p._c.includes(compact)))) return;
    let rel=0, tag='';
    if(y0!=null){
      const d=p.d==null?NOW:p.d;
      if(y0===y1){ if(p.b===y0){ rel=0; tag='born '+lab; } else if(d===y0){ rel=1; tag='died '+lab; } else if(p.b<=y0&&y0<=d){ rel=2; tag='alive in '+lab; } else return; }
      else { if(p.b>=y0&&p.b<=y1){ rel=0; tag='born '+lab; } else if(d>=y0&&d<=y1){ rel=1; tag='died '+lab; } else if(p.b<=y1&&d>=y0){ rel=2; tag='alive in '+lab; } else return; }
    }
    hits.push({p,rel,tag});
  });
  hits.sort((a,b)=>a.rel-b.rel||a.p.name.localeCompare(b.p.name,'en')||a.p.b-b.p.b);
  hits.slice(0,6).forEach(({p,tag})=>{ const row=document.createElement('div'); row.className='r'; const b=document.createElement('button'); const s=document.createElement('span'); const fl=p.fb?flagEl(p.fb,24):null; if(fl) s.appendChild(fl); s.appendChild(document.createTextNode(p.name)); const m=document.createElement('small');
    m.textContent=p.b+'–'+p.d+(p.place?' · '+p.place:'')+(tag?' · '+tag:''); b.appendChild(s); b.appendChild(m); b.onclick=()=>{ goPerson(p); qEl.blur(); resEl.textContent=''; qEl.value=''; }; row.appendChild(b); const ex=extLink(p); if(ex) row.appendChild(ex); resEl.appendChild(row); });
  const d=document.createElement('div'); d.className='more';
  d.textContent=hits.length?(hits.length>6?(hits.length-6)+' more: add more of the name, or a year':''):(y0!=null?'No one matching that name in '+lab+' here':'No one by that name here');
  if(d.textContent) resEl.appendChild(d);
}
qEl.addEventListener('input',runSearch);
qEl.addEventListener('keydown',e=>{ if(e.key==='Enter'){ const b=resEl.querySelector('.r button'); if(b) b.click(); } });

/* keep the bars on the screen the person actually sees: browser pinch-zoom and the on-screen keyboard move the visual viewport */
(function(){
  const vv=window.visualViewport, root=document.documentElement;
  function pin(){
    if(!vv) return;
    const lh=root.clientHeight;
    root.style.setProperty('--vs',(1/Math.max(.2,vv.scale)).toFixed(4));
    root.style.setProperty('--vx',vv.offsetLeft+'px');
    root.style.setProperty('--vyt',vv.offsetTop+'px');
    root.style.setProperty('--vyb',(vv.offsetTop+vv.height-lh)+'px');
  }
  if(vv){ vv.addEventListener('resize',pin); vv.addEventListener('scroll',pin); pin(); }
  ['gesturestart','gesturechange'].forEach(n=>document.addEventListener(n,ev=>ev.preventDefault()));
})();

/* ───────────────────────── loop ───────────────────────── */
let last=performance.now(), lastYear=-1;
function loop(t){
  const dt=Math.min(.1,(t-last)/1000); last=t;
  if(playing&&!intro){ Y+=dt*YPS*SPEEDS[speedIx]; if(Y>=YMAX){ Y=YMAX; setPlaying(false); } }
  const tau=t/1000;
  if(tw){ const f=1-Math.exp(-dt*3.2); cam.x+=(tw.x-cam.x)*f; cam.y+=(tw.y-cam.y)*f; cam.z=Math.exp(lerp(Math.log(cam.z),Math.log(tw.z),f));
    if(Math.hypot(tw.x-cam.x,tw.y-cam.y)*cam.z<2&&Math.abs(Math.log(tw.z/cam.z))<.02) tw=null; }
  else if(follow&&sel) followCam(dt,tau); else if(auto) autoFrame(dt);
  if(isEx()){ drawExplore(t); requestAnimationFrame(loop); return; }
  draw(t);
  const yi=Math.floor(Y);
  if(yi!==lastYear){
    lastYear=yi; yearEl.textContent=yi;
    const recent=events.filter(e=>e.y<=Y&&e.y>Y-7).slice(-3).reverse();
    tickEl.textContent='';
    recent.forEach((e,i)=>{ const d=document.createElement('div'); d.style.opacity=1-i*.3; const y=document.createElement('span'); y.className='y'; y.textContent=Math.floor(e.y); d.appendChild(y); d.appendChild(document.createTextNode(e.t)); tickEl.appendChild(d); });
    let shining=0,gone=0; people.forEach(p=>{ if(Y>=p.b){ if(p.d!=null&&Y>=p.d) gone++; else shining++; } });
    let lit=0; galaxies.forEach(g=>{ if(g.cnt) lit++; });
    statsEl.innerHTML='<b>'+shining+'</b> shining · <b>'+gone+'</b> remembered'+(galaxies.length>1?' · <b>'+lit+'</b> of '+galaxies.length+' galaxies lit':'');
    const era=ERAS.find(e=>Y>=e.a&&Y<e.b+1);
    if(era){ eraEl.textContent=era.n+' · '+era.a+'–'+era.b; eraEl.style.color=era.k==='war'?'#ff9a85':'#8fe6a6'; eraEl.classList.add('on'); } else eraEl.classList.remove('on');
  }
  slider.value=Y;
  requestAnimationFrame(loop);
}
resize(); $('intro').hidden=false; select(null);
requestAnimationFrame(loop);
// a link such as ...#ivan-defranceschi-1862 opens the sky on that person (ids are the archive's person slugs)
function openFromHash(){ try{ const id=decodeURIComponent((location.hash||'').slice(1))||String(window.GT_FOCUS||''); if(!id) return; const p=people.get(id); if(!p||p.living) return;
  $('intro').hidden=true; intro=false; if(mode!=='explore') setMode('explore'); goPerson(p); }catch(_){} }
window.addEventListener('hashchange',openFromHash); setTimeout(openFromHash,60);
// when Orbit is shown inside the Tree Canvas, the canvas can ask it to focus someone (only its own parent window is believed)
window.addEventListener('message',ev=>{ if(ev.source!==window.parent||window.parent===window) return; const id=ev.data&&ev.data.orbitFocus; if(typeof id!=='string') return;
  const p=people.get(id); if(!p||p.living) return; $('intro').hidden=true; intro=false; if(mode!=='explore') setMode('explore'); goPerson(p); });
window.__gt={setMode,startBlast,goPerson,bench:n=>{const t=performance.now();for(let i=0;i<n;i++)draw(performance.now());return (performance.now()-t)/n;},set:y=>{Y=y;},play:v=>setPlaying(v),people,marrs,galaxies,dust,cam,fitAll,flyTo,get Y(){return Y;}};
})();
