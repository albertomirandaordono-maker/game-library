/* Mi Ludoteca — app personal de videojuegos (PWA sin dependencias). */
(() => {
'use strict';

/* ================= Constantes ================= */
const CDN = 'https://img-eshop.cdn.nintendo.net/i/';
const PLAT = {
  NES:['NES','#d62828'], GB:['Game Boy','#7f8f1f'], GBC:['Game Boy Color','#9b4dca'], DOS:['MS-DOS','#2f6690'],
  SNES:['Super Nintendo','#5b4fc4'], N64:['Nintendo 64','#12945a'], WIN:['PC Windows','#0a84c6'], PS2:['PlayStation 2','#1d3fbb'],
  PSP:['PSP','#4b5363'], DS:['Nintendo DS','#8d949c'], WII:['Wii','#5aaed0'], WIIU:['Wii U','#009ac7'], PS4:['PlayStation 4','#00439c'],
  NSW:['Switch','#e60012'], NS2:['Switch 2','#f07f13'], PS5:['PlayStation 5','#2a5bd7'], XBX:['Xbox','#107c10'], PC:['PC','#555b66']
};
const PORDER = Object.keys(PLAT);
const GEN = {P:'Plataformas',A:'Acción-aventura',R:'RPG',H:'Acción',S:'Shooter',C:'Carreras',D:'Deportes',L:'Lucha',
  E:'Estrategia',G:'Gestión y simulación',Z:'Puzles',F:'Party y familiar',M:'Metroidvania',Q:'Roguelike',N:'Aventura narrativa'};
const STATUS = {done:'Terminado',full:'Al 100 %',play:'Jugando',drop:'Abandonado',back:'Pendiente'};
const CATS = [['h','Historia'],['j','Jugabilidad'],['s','Sonido'],['g','Gráficos'],['v','Valor']];
const ERAS = [
  [0,1991,'Los 8 bits','Cartuchos grises, pantallas verdes y los primeros disquetes.','#d62828',['NES','Game Boy','MS-DOS']],
  [1992,1995,'16 bits y PC dorado','SNES, aventuras de LucasArts y los primeros RTS.','#5b4fc4',['Super Nintendo','MS-DOS']],
  [1996,2001,'La revolución 3D','Nintendo 64, Windows 95 y el salto al polígono.','#12945a',['Nintendo 64','PC Windows']],
  [2002,2011,'Online y portátiles','PS2, PSP, DS y Wii: jugar se vuelve de todos.','#1d3fbb',['PlayStation 2','PSP','Nintendo DS','Wii']],
  [2012,2016,'La era HD de Wii U','Alta definición, GamePad y la Consola Virtual.','#009ac7',['Wii U','PlayStation 4']],
  [2017,2024,'La era Switch','Una híbrida, el boom indie y tu etapa más prolífica.','#e60012',['Switch']],
  [2025,2100,'Switch 2','La nueva generación, entre secuelas y remakes.','#f07f13',['Switch 2']]
];
const DEF_CRIT = {wInt:30,wQual:30,wDeal:25,wLen:15,len:'any',maxPrice:0};
const DEF_FX = {base:'EUR',rates:{EUR:1,USD:1.16,HKD:9.05,CNY:8.3,GBP:0.87,JPY:178}};
const CUR_SYM = {EUR:'€',USD:'US$',HKD:'HK$',CNY:'¥',GBP:'£',JPY:'¥'};

/* ================= Utilidades ================= */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v,a=0,b=1) => Math.min(b, Math.max(a, v));
const norm = s => String(s||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const pc = p => (PLAT[p]||[p,'#666'])[1];
const pn = p => (PLAT[p]||[p])[0];
const mcCol = m => m>=90?'#6bd88a':m>=75?'#ffd23f':m>=60?'#ffb36b':'#ff8a7a';
const fmtDate = d => { if(!d) return ''; d=String(d); if(d.length<8) return d; const dt=new Date(+d.slice(0,4), +d.slice(4,6)-1, +d.slice(6,8));
  return dt.toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'}); };
const today = () => { const t=new Date(); return t.getFullYear()*10000+(t.getMonth()+1)*100+t.getDate(); };
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove('on'),2400); }
const lsGet = (k,d) => { try { const v=localStorage.getItem(k); return v?JSON.parse(v):d; } catch(e){ return d; } };
const lsSet = (k,v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const getJSON = (u) => fetch(u, {cache:'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null);

/* ================= Estado ================= */
let G = [];            // biblioteca base (data/games.json)
let MEDIA = {wk:{}, cons:{}};
let PRICES = {items:{}};
let FX = DEF_FX;
let MUSIC = {items:{}};  // bandas sonoras de Spotify (las busca la actualización diaria)
let DEKU = null;       // juegos importados de tu wishlist de DekuDeals
let CATALOG = null;    // buscador de la eShop (se carga al buscar)
let S = blank();

function blank(){ return {v:1, ts:0, sc:{}, blo:[], wish:[], lists:[], lib:[], crit:{...DEF_CRIT}, cfg:{dd:'', hide:[]}}; }
function load(){ const s=lsGet('gl-state',null); if(s && s.v===1){ S={...blank(),...s}; S.crit={...DEF_CRIT,...(s.crit||{})}; S.cfg={...blank().cfg,...(s.cfg||{})}; } }
let saveT;
function save(){ S.ts=Date.now(); lsSet('gl-state', S); clearTimeout(saveT); if(gh().token) saveT=setTimeout(()=>ghSave(true), 4000); }

/* ================= Juegos de la biblioteca ================= */
function libAll(){
  const base = G.map(g => ({...g, k:'L'+g.i}));
  const extra = S.lib.map(g => ({...g, k:'U'+g.id}));
  return base.concat(extra);
}
function findGame(k){ return libAll().find(g => g.k===k); }
function imgOf(g){
  const ar = (MEDIA.ar||{})[g.k];
  if(MEDIA.ov && MEDIA.ov[g.k]) return {src:MEDIA.ov[g.k], ar:ar||.72};   // portada elegida a mano (plataforma correcta)
  if(g.c) return {src:'covers/'+g.c, ar:g.a||.72};
  if(MEDIA.wk && MEDIA.wk[g.k]) return {src:MEDIA.wk[g.k], ar:ar||.72};
  if(g.img) return {src:g.img, ar:ar||.72};
  if(g.sw && g.sw.ic) return {src:CDN+g.sw.ic, ar:1};
  return null;
}
const NINP = new Set(['NES','GB','GBC','SNES','N64','DS','WII','WIIU','NSW','NS2']);
// Banda sonora: la que pongas tú (o «none») manda sobre la encontrada automáticamente
function spOf(g){
  const mine = (S.sc[g.k]||{}).sp;
  if(mine) return mine === 'none' ? null : mine;
  const m = MUSIC.items[g.k]; return m ? 'album/'+m.id : null;
}
function spParse(u){ const m = String(u).match(/(album|playlist|track)[\/:]([A-Za-z0-9]{22})/); return m ? m[1]+'/'+m[2] : null; }
const spEmbed = (sp, h=152) => `<iframe class="spf" src="https://open.spotify.com/embed/${sp}?utm_source=generator&theme=0" height="${h}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Banda sonora en Spotify"></iframe>`;
// Jugar en el iPhone (NES y SNES): la ROM se guarda solo en este dispositivo
let ROMSET = new Set();
const canPlay = g => !!(window.ROMS && ROMS.SYS[g.p]);
function playBox(g){
  if(!canPlay(g)) return '';
  const has = ROMSET.has(g.k);
  return `<div class="box play"><h4><span>🎮 Jugar en el iPhone</span>${has?'<span class="note" id="romInfo"></span>':''}</h4>
    ${has ? `<a class="btn playbtn" href="play.html?k=${encodeURIComponent(g.k)}">▶ Jugar</a>
      <div class="actions" style="margin-top:8px"><label class="btn sm ghost">Cambiar ROM<input type="file" id="romIn" accept="${ROMS.SYS[g.p].ext}" hidden></label><button class="btn sm ghost" id="romDel">Quitar ROM</button></div>`
    : `<p class="note" style="margin:0 0 8px">Elige tu archivo (${ROMS.SYS[g.p].ext.replace(/,/g,' ')}) desde la app Archivos. Se guarda solo en este iPhone, nunca se sube a internet.</p>
      <label class="btn">Añadir ROM<input type="file" id="romIn" accept="${ROMS.SYS[g.p].ext}" hidden></label>`}
  </div>`;
}
function bindPlay(g, reopen){
  const inp = $('#romIn');
  if(inp) inp.onchange = async () => { const f = inp.files[0]; if(!f) return;
    if(f.size > 16*1024*1024) return toast('Ese archivo es demasiado grande para una ROM de '+pn(g.p));
    try{ await ROMS.put(g.k, f); ROMSET.add(g.k); ROMS.persist(); toast('ROM guardada en este iPhone ✓'); reopen(); }
    catch(e){ toast('No se pudo guardar la ROM'); } };
  const d = $('#romDel');
  if(d) d.onclick = async () => { if(!confirm('¿Quitar la ROM de este iPhone? Las partidas guardadas no se borran.')) return; await ROMS.del(g.k); ROMSET.delete(g.k); reopen(); };
  const info = $('#romInfo');
  if(info) ROMS.get(g.k).then(r => { if(r) info.textContent = `${r.name} · ${Math.max(1, Math.round(r.size/1024))} KB`; });
}
function ostBox(g){
  const sp = spOf(g), auto = !(S.sc[g.k]||{}).sp && MUSIC.items[g.k];
  const q = encodeURIComponent(g.t+' soundtrack');
  return `<div class="box ost"><h4><span>Banda sonora</span>${auto?`<span class="note">${esc(auto.n)}</span>`:''}</h4>
    ${sp ? spEmbed(sp) : NINP.has(g.p)
      ? `<p class="note">Nintendo no suele publicar su música en Spotify: búscala en la app <b>Nintendo Music</b>.</p>`
      : `<p class="note">${(MUSIC.miss||{})[g.k] ? 'No la he encontrado en Spotify.' : 'Aún no la he buscado en Spotify: la búsqueda automática va por partes cada día.'}</p>`}
    <details><summary>${sp?'¿No es esta? Cámbiala':'Poner un enlace de Spotify'}</summary>
      <label class="field">Enlace de un álbum, playlist o canción de Spotify<input id="spIn" inputmode="url" placeholder="https://open.spotify.com/album/…" value="${(S.sc[g.k]||{}).sp && (S.sc[g.k]||{}).sp!=='none' ? 'https://open.spotify.com/'+esc(S.sc[g.k].sp) : ''}"></label>
      <div class="actions"><button class="btn sm" id="spSave">Guardar</button>${sp?`<button class="btn sm ghost" id="spNone">No tiene banda sonora</button>`:''}${(S.sc[g.k]||{}).sp?`<button class="btn sm ghost" id="spAuto">Volver a la automática</button>`:''}
      <a class="btn sm ghost" href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener">Buscar en Spotify</a></div>
    </details></div>`;
}
function bindOst(k){
  const set = v => { const c = S.sc[k] = S.sc[k] || {}; if(v) c.sp = v; else delete c.sp; save(); closeSheet(); openGame(k); };
  const sv = $('#spSave'); if(sv) sv.onclick = () => { const v = spParse($('#spIn').value); if(!v) return toast('Pega un enlace de Spotify de álbum, playlist o canción'); set(v); };
  const n = $('#spNone'); if(n) n.onclick = () => set('none');
  const a = $('#spAuto'); if(a) a.onclick = () => set(null);
}
function bannerOf(g){
  if(g.sw && g.sw.bn) return CDN+g.sw.bn;
  if(g.sw && g.sw.ss && g.sw.ss[0]) return CDN+g.sw.ss[0];
  if(g.bn) return g.bn;
  const i = imgOf(g); return i ? i.src : '';
}
const isBl = k => { const s = S.sc[k]; return !!(s && s.st==='back' && s.bl); };
function myScore(k){
  const s = S.sc[k]; if(!s || isBl(k)) return null;
  if(typeof s.q === 'number') return s.q;
  const vals = CATS.map(([c]) => s[c]).filter(v => typeof v === 'number');
  if(!vals.length) return null;
  return Math.round(vals.reduce((a,b)=>a+b,0) / vals.length * 5);
}
// Colores de tu nota: 95+ verde oscuro · 90-94 verde · 85-89 naranja · 80-84 amarillo · 70-79 gris · <70 rojo
function tier(v){
  if(v==null) return null;
  return v>=95?['Obra maestra','#1d6b3a','#fff']:v>=90?['Imprescindible','#3fb760','#0b2a14']:v>=85?['Muy bueno','#f08c2e','#2a1400']
    :v>=80?['Bueno','#f2c94c','#2a2100']:v>=70?['Correcto','#9aa0a6','#16181a']:['Flojo','#d93b30','#fff'];
}
const tierStyle = v => { const t = tier(v); return t ? `background:${t[1]};color:${t[2]}` : ''; };
function phHTML(g){ return `<div class="ph" style="--c:${pc(g.p)}"><em>${esc(pn(g.p))}</em><span>${esc(g.t)}</span></div>`; }

/* ================= Backlog ================= */
let BLP = '';   // plataforma elegida
function blList(){
  const ks = libAll().filter(g => isBl(g.k)).map(g => g.k);
  const order = S.blo.filter(k => ks.includes(k));
  ks.forEach(k => { if(!order.includes(k)) order.push(k); });
  if(order.join() !== S.blo.join()) S.blo = order;
  return order.map(findGame);
}
function renderBacklog(){
  const all = blList();
  const cp = {}; all.forEach(g => cp[g.p] = (cp[g.p]||0)+1);
  if(BLP && !cp[BLP]) BLP = '';
  $('#blplat').innerHTML = `<button class="chip" data-bp="" aria-pressed="${!BLP}">Todas <small>${all.length}</small></button>` +
    PORDER.filter(p => cp[p]).map(p => `<button class="chip" data-bp="${p}" aria-pressed="${BLP===p}"><i style="--c:${pc(p)}"></i>${esc(pn(p))} <small>${cp[p]}</small></button>`).join('');
  const list = all.filter(g => !BLP || g.p===BLP);
  const hrs = list.reduce((a,g) => a + (g.h||0), 0);
  $('#blcount').textContent = list.length ? `${list.length} juego${list.length===1?'':'s'}${hrs?` · unas ${hrs} h de juego`:''} · arrastra ⠿ para ordenar` : '';
  $('#blist').innerHTML = list.length ? list.map((g,i) => { const im = imgOf(g);
    return `<li data-k="${g.k}"><span class="pos">${i+1}</span><div class="im">${frameHTML(g, im)}</div>
      <div class="bt"><h3>${esc(g.t)}</h3><div class="meta"><span class="pl" style="--c:${pc(g.p)}">${esc(pn(g.p))}</span>${g.h?`<span>⏱ ${g.h} h</span>`:''}${g.m?`<span class="mc" style="background:${mcCol(g.m)}">${g.m}</span>`:''}</div></div>
      <span class="hdl" aria-label="Arrastrar para ordenar">⠿</span></li>`; }).join('')
    : `<p class="empty">Tu backlog está vacío.<br>Abre un juego en la Biblioteca, ponle el estado <b>Pendiente</b> y activa <b>En mi backlog</b>.</p>`;
}
$('#blplat').addEventListener('click', e => { const c = e.target.closest('[data-bp]'); if(c){ BLP = c.dataset.bp; renderBacklog(); } });
$('#blist').addEventListener('click', e => { if(e.target.closest('.hdl')) return; const li = e.target.closest('li[data-k]'); if(li) openGame(li.dataset.k); });
// Arrastrar y soltar (dedo o ratón) desde el asa ⠿
(() => {
  let li = null, startY = 0, raf = 0, lastY = 0;
  const gap = 10;
  const step = () => {
    if(!li) return;
    const edge = 90, vh = innerHeight; let d = 0;
    if(lastY < edge) d = -Math.ceil((edge-lastY)/6); else if(lastY > vh - edge - 80) d = Math.ceil((lastY-(vh-edge-80))/6);
    if(d){ const y0 = scrollY; scrollBy(0, d); startY -= (scrollY - y0); move(lastY); }
    raf = requestAnimationFrame(step);
  };
  function move(y){
    let dy = y - startY;
    const prev = li.previousElementSibling, next = li.nextElementSibling;
    if(prev && dy < -(prev.offsetHeight/2 + gap)){ li.parentNode.insertBefore(li, prev); startY -= prev.offsetHeight + gap; dy = y - startY; }
    else if(next && dy > next.offsetHeight/2 + gap){ li.parentNode.insertBefore(next, li); startY += next.offsetHeight + gap; dy = y - startY; }
    li.style.transform = `translateY(${dy}px)`;
  }
  $('#blist').addEventListener('pointerdown', e => {
    const h = e.target.closest('.hdl'); if(!h) return;
    e.preventDefault(); li = h.closest('li'); startY = lastY = e.clientY;
    li.classList.add('drag'); h.setPointerCapture(e.pointerId);
    if(navigator.vibrate) navigator.vibrate(10);
    raf = requestAnimationFrame(step);
  });
  $('#blist').addEventListener('pointermove', e => { if(!li) return; lastY = e.clientY; move(e.clientY); });
  const end = () => {
    if(!li) return; cancelAnimationFrame(raf);
    li.style.transform = ''; li.classList.remove('drag'); li = null;
    const vis = $$('#blist li[data-k]').map(x => x.dataset.k);
    const slots = S.blo.map((k,i) => vis.includes(k) ? i : -1).filter(i => i >= 0);
    slots.forEach((slot, j) => S.blo[slot] = vis[j]);
    save(); $$('#blist .pos').forEach((p,i) => p.textContent = i+1);
  };
  $('#blist').addEventListener('pointerup', end);
  $('#blist').addEventListener('pointercancel', end);
})();

/* ================= Navegación ================= */
let curTab = 'timeline';
function setTab(t){
  curTab = t;
  document.body.dataset.tab = t;
  $$('.view').forEach(v => v.hidden = v.id !== 'v-'+t);
  $$('#tabs button').forEach(b => { if(b.dataset.tab===t) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  if(t==='timeline'){ requestAnimationFrame(()=>{ layoutTL(); onScroll(); }); }
  if(t==='library') renderLib();
  if(t==='backlog') renderBacklog();
  if(t==='wish') renderWish();
  if(t==='settings') renderSettings();
  lsSet('gl-tab', t);
  window.scrollTo(0, t==='timeline' ? (lsGet('gl-tly',0)) : 0);
}
$('#tabs').addEventListener('click', e => { const b=e.target.closest('button'); if(b) setTab(b.dataset.tab); });

/* ================= 1 · Línea del tiempo ================= */
let scenes = [];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function buildTL(){
  const all = libAll();
  const years = {};
  all.forEach(g => (years[g.y] = years[g.y] || []).push(g));
  const ys = Object.keys(years).map(Number).sort((a,b)=>a-b);
  const withImg = all.filter(g => g.c);
  const mosaic = shuffle(withImg).slice(0, 48);
  const plats = new Set(all.map(g=>g.p)).size;
  let h = `<section class="scene hero" data-kind="hero" ><div class="stage">
    <div class="mosaic" aria-hidden="true">${mosaic.map(g=>`<img src="covers/${esc(g.c)}" alt="" loading="eager">`).join('')}</div>
    <h1>Mi vida<br>jugando</h1>
    <p>De ${ys[0]} a ${ys[ys.length-1]}. Desliza para viajar en el tiempo.</p>
    <div class="stats"><div><b>${all.length}</b><span>juegos</span></div><div><b>${plats}</b><span>sistemas</span></div><div><b>${ys[ys.length-1]-ys[0]+1}</b><span>años</span></div></div>
    <div class="hint">Desliza ↓</div></div></section>`;
  let era = -1;
  ys.forEach(y => {
    const ei = ERAS.findIndex(([a,b]) => y>=a && y<=b);
    if(ei !== era){
      era = ei; const E = ERAS[ei];
      const feat = years[y].concat(...ys.filter(yy => yy>=E[0] && yy<=E[1]).map(yy=>years[yy])).find(g => g.c);
      h += `<section class="scene era" data-kind="era" style="--c:${E[4]}"><div class="stage">
        ${feat?`<div class="bgimg" style="background-image:url('covers/${esc(feat.c)}')"></div>`:''}
        <small>Capítulo ${ei+1}</small><h2>${esc(E[2])}</h2><p>${esc(E[3])}</p>
        <div class="cons">${E[5].map(c=>`<span>${esc(c)}</span>`).join('')}</div></div></section>`;
    }
    const list = years[y].sort((a,b) => (rankVal(b) - rankVal(a)) || a.t.localeCompare(b.t));
    const star = list[0];
    const cnt = {}; list.forEach(g => cnt[g.p]=(cnt[g.p]||0)+1);
    const mainP = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];
    const cons = MEDIA.cons && MEDIA.cons[mainP];
    const og = list.find(g => spOf(g));
    h += `<section class="scene yr" id="y${y}" data-kind="yr" data-y="${y}"><div class="stage">
      <div class="bgimg" data-bg="${esc(bannerOf(star))}"></div>
      <div class="yhead"><h2 class="ynum">${y}</h2><div class="ymeta"><b>${list.length}</b><span>juego${list.length===1?'':'s'}</span>${og?`<button class="ostb" data-ost="${og.k}" aria-label="Escuchar la banda sonora de ${esc(og.t)}">♪ Escuchar</button>`:''}</div></div>
      <div class="console">${cons?`<img src="${esc(cons)}" alt="${esc(pn(mainP))}" loading="lazy">`:`<div class="cph" style="--c:${pc(mainP)}">${esc(pn(mainP))}</div>`}
        <div class="pls">${Object.keys(cnt).sort((a,b)=>PORDER.indexOf(a)-PORDER.indexOf(b)).map(p=>`<span class="pl" style="--c:${pc(p)}">${esc(pn(p))}${cnt[p]>1?' · '+cnt[p]:''}</span>`).join('')}</div></div>
      <div class="strip"><div class="track">${list.map((g,i)=>tileHTML(g, i===0 && rankVal(g)>0)).join('')}</div></div>
    </div></section>`;
  });
  h += `<section class="endc"><h2>Continuará…</h2><p>Lo próximo está en tu pestaña <b>Próximos</b>.</p><button class="btn" data-go="wish">Ver lo que viene</button></section>`;
  $('#tl').innerHTML = h;
  $('#rail').innerHTML = ys.map(y => `<button data-y="${y}">${y}</button>`).join('');
  scenes = $$('#tl .scene').map(el => ({el, kind:el.dataset.kind, y:el.dataset.y, loaded:false}));
  layoutTL();
}
function rankVal(g){ const m = myScore(g.k); return m!=null ? 1000+m : (g.m||0); }
function tileHTML(g, star){
  const im = imgOf(g); const ms = myScore(g.k);
  return `<button class="tile${star?' star':''}" data-k="${g.k}" style="--ar:${im?im.ar:.72}" aria-label="${esc(g.t)}">
    <div class="im">${im?`<img data-src="${esc(im.src)}" alt="">`:phHTML(g)}</div>
    ${ms!=null?`<span class="badge" style="${tierStyle(ms)}">${ms}</span>`:''}
    <div class="cap">${esc(g.t)}</div></button>`;
}
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=(Math.random()*(i+1))|0; [a[i],a[j]]=[a[j],a[i]]; } return a; }

let VH = innerHeight, VW = innerWidth;
function layoutTL(){
  if(curTab!=='timeline' || !scenes.length) return;
  VH = innerHeight; VW = innerWidth;
  scenes.forEach((s,i) => {
    $('.stage', s.el).style.zIndex = i+1;
    if(s.kind === 'hero'){ s.el.style.height = (VH*1.7)+'px'; return; }
    if(s.kind === 'era'){ s.el.style.height = (VH*1.35)+'px'; return; }
    const tr = $('.track', s.el);
    if(!s.tiles) s.tiles = $$('.tile', tr);
    const n = s.tiles.length, gap = 12, capH = 40;
    const headH = 250, footH = 150;
    const avail = Math.max(240, VH - headH - footH);
    const rows = n<=3 ? 1 : (avail > 620 ? 3 : 2);
    // Altura fija por fila; el ancho de cada carátula sale de su formato (vertical, cuadrada o apaisada)
    const th = Math.round(Math.max(104, Math.min(VW<500?200:250, (avail - (rows-1)*14)/rows - capH)));
    tr.style.setProperty('--th', th+'px');
    const widths = new Array(rows).fill(0), groups = Array.from({length:rows}, () => []);
    s.tiles.forEach(t => {
      const w = th * parseFloat(t.style.getPropertyValue('--ar') || .72);
      let r = 0; widths.forEach((x,i) => { if(x < widths[r]) r = i; });
      groups[r].push(t); widths[r] += w + gap;
    });
    tr.replaceChildren(...groups.filter(g => g.length).map(g => { const d = document.createElement('div'); d.className = 'trow'; d.append(...g); return d; }));
    const trackW = Math.max(...widths) - gap + 40;
    s.shiftMax = Math.max(0, trackW - VW);
    tr.parentElement.classList.toggle('fit', !s.shiftMax);
    s.el.style.height = (VH*1.15 + s.shiftMax*1.2) + 'px';
  });
  scenes.forEach(s => { s.top = s.el.offsetTop; s.h = s.el.offsetHeight; s.stage = $('.stage', s.el); });
  onScroll();
}
let ticking = false;
function onScroll(){
  if(ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if(curTab !== 'timeline') return;
    const y = scrollY; lsSet('gl-tly', y);
    const F = VH*.5;      // longitud del fundido entre escenas
    let cur = null;
    scenes.forEach((s, i) => {
      if(y + VH*2.5 > s.top && !s.loaded) loadScene(s);
      const inO = i===0 ? 1 : clamp((y - s.top + F/2)/F);
      const outO = clamp((s.top + s.h + F/2 - y)/F);
      const o = Math.min(inO, outO);
      const st = s.stage;
      if(o <= 0){ if(st.classList.contains('vis')) st.classList.remove('vis','act'); return; }
      st.classList.add('vis'); st.classList.toggle('act', o > .6);
      const p = clamp((y - s.top)/s.h);
      st.style.setProperty('--o', o.toFixed(3));
      st.style.setProperty('--sc', reduce ? 1 : (inO < 1 ? 1.07 - .07*inO : 1 - .05*(1-outO)).toFixed(4));
      st.style.setProperty('--p', reduce ? 1 : p.toFixed(4));
      if(s.kind === 'yr'){
        const ps = clamp((y - s.top - VH*.12)/Math.max(1, s.h - VH*.45));
        $('.track', st).style.setProperty('--shift', (ps*s.shiftMax).toFixed(1));
        if(o > .5) cur = s.y;
      }
    });
    const rail = $('#rail');
    rail.classList.toggle('on', !!cur);
    if(cur && rail.dataset.cur !== cur){
      rail.dataset.cur = cur;
      $$('button', rail).forEach(b => b.classList.toggle('cur', b.dataset.y===cur));
      const b = $(`button[data-y="${cur}"]`, rail);
      if(b) rail.scrollTo({left: b.offsetLeft - rail.clientWidth/2 + b.offsetWidth/2, behavior:'smooth'});
    }
  });
}
// Si la carátula real tiene otro formato del previsto, se ajusta la ventana y se recoloca el año
let relayT;
function fixRatio(img){
  const t = img.closest('.tile'); if(!t || !img.naturalWidth) return;
  const r = Math.min(1.9, Math.max(.5, img.naturalWidth / img.naturalHeight));
  if(Math.abs(r - parseFloat(t.style.getPropertyValue('--ar') || .72)) < .04) return;
  t.style.setProperty('--ar', r.toFixed(3));
  clearTimeout(relayT); relayT = setTimeout(layoutTL, 250);
}
function loadScene(s){
  s.loaded = true;
  $$('img[data-src]', s.el).forEach(img => { img.onload = () => { img.classList.add('ok'); fixRatio(img); }; img.onerror = () => { const g=findGame(img.closest('.tile').dataset.k); img.parentElement.innerHTML = phHTML(g); }; img.src = img.dataset.src; img.removeAttribute('data-src'); });
  const bg = $('.bgimg[data-bg]', s.el); if(bg && bg.dataset.bg){ bg.style.backgroundImage = `url('${bg.dataset.bg}')`; bg.removeAttribute('data-bg'); }
}
addEventListener('scroll', onScroll, {passive:true});
let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(layoutTL, 150); });
$('#rail').addEventListener('click', e => { const b=e.target.closest('button'); if(!b) return; const s=scenes.find(s=>s.y===b.dataset.y); if(s) scrollTo({top:s.top + VH*.3, behavior: reduce?'auto':'smooth'}); });
$('#tl').addEventListener('click', e => {
  const o = e.target.closest('[data-ost]'); if(o){ const g = findGame(o.dataset.ost);
    return openSheet(`<div class="db"><h2 id="sheetTitle">♪ ${esc(g.t)}</h2><p class="note">${g.y} · ${esc(pn(g.p))}</p>${spEmbed(spOf(g), 352)}<div class="actions"><button class="btn ghost" data-game="${g.k}">Ver el juego</button></div></div>`); }
  const t = e.target.closest('.tile'); if(t) return openGame(t.dataset.k);
  const go = e.target.closest('[data-go]'); if(go) setTab(go.dataset.go);
});

/* ================= 2 · Biblioteca ================= */
const LF = {plat:new Set(), gen:new Set(), st:new Set(), q:'', sort:'mine', view:'grid'};
function buildLibFilters(){
  const all = libAll(), cp={}, cg={};
  all.forEach(g => { cp[g.p]=(cp[g.p]||0)+1; if(g.g) cg[g.g]=(cg[g.g]||0)+1; });
  $('#lplat').innerHTML = PORDER.filter(p=>cp[p]).map(p => `<button class="chip" data-f="plat" data-v="${p}" aria-pressed="false"><i style="--c:${pc(p)}"></i>${esc(pn(p))} <small>${cp[p]}</small></button>`).join('');
  $('#lgen').innerHTML = Object.keys(GEN).filter(k=>cg[k]).sort((a,b)=>cg[b]-cg[a]).map(k => `<button class="chip" data-f="gen" data-v="${k}" aria-pressed="false">${esc(GEN[k])} <small>${cg[k]}</small></button>`).join('');
  $('#lst').innerHTML = `<button class="chip" data-f="st" data-v="rated" aria-pressed="false">★ Con mi nota</button><button class="chip" data-f="st" data-v="unrated" aria-pressed="false">Sin puntuar</button>` + Object.entries(STATUS).map(([k,v]) => `<button class="chip" data-f="st" data-v="${k}" aria-pressed="false">${esc(v)}</button>`).join('');
  syncChips();
}
function syncChips(){ $$('#v-library .chip').forEach(b => b.setAttribute('aria-pressed', LF[b.dataset.f].has(b.dataset.v))); syncFiltBtn(); }
$('#v-library').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if(c){ const set = LF[c.dataset.f]; set.has(c.dataset.v) ? set.delete(c.dataset.v) : set.add(c.dataset.v); syncChips(); return renderLib(); }
  const sg = e.target.closest('[data-lv]');
  if(sg){ LF.view = sg.dataset.lv; $$('[data-lv]').forEach(b=>b.setAttribute('aria-pressed', b===sg)); return renderLib(); }
  const g = e.target.closest('[data-k]'); if(g) openGame(g.dataset.k);
});
function syncFiltBtn(){
  const open = lsGet('gl-lfilt', false), n = LF.plat.size + LF.gen.size + LF.st.size;
  $('#lfilt').hidden = !open; $('#lfbtn').setAttribute('aria-expanded', open);
  $('#lfbtn').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filtros${n?` <b>${n}</b>`:''}`;
}
$('#lfbtn').addEventListener('click', () => { lsSet('gl-lfilt', !lsGet('gl-lfilt', false)); syncFiltBtn(); });
$('#lq').addEventListener('input', e => { LF.q = norm(e.target.value); renderLib(); });
$('#lsort').addEventListener('change', e => { LF.sort = e.target.value; renderLib(); });

function libFiltered(){
  return libAll().filter(g => {
    if(LF.plat.size && !LF.plat.has(g.p)) return false;
    if(LF.gen.size && !LF.gen.has(g.g)) return false;
    if(LF.st.size){
      const s = S.sc[g.k]||{}, ms = myScore(g.k);
      const ok = [...LF.st].some(v => v==='rated' ? ms!=null : v==='unrated' ? ms==null : s.st===v);
      if(!ok) return false;
    }
    if(LF.q && !norm(g.t).includes(LF.q)) return false;
    return true;
  });
}
function sortLib(list){
  const by = LF.sort;
  const key = g => by==='mine' ? (myScore(g.k) ?? -1) : by==='mc' ? (g.m||-1) : by==='h' ? (g.h||-1) : by==='y' ? -g.y : 0;
  return list.sort((a,b) => by==='t' ? a.t.localeCompare(b.t) : (key(b)-key(a)) || (b.m||0)-(a.m||0) || a.t.localeCompare(b.t));
}
function renderLib(){
  let list = sortLib(libFiltered());
  if(LF.view === 'rank'){
    const r = list.filter(g => myScore(g.k)!=null).sort((a,b)=>myScore(b.k)-myScore(a.k));
    $('#lcount').textContent = `${r.length} juegos puntuados`;
    $('#lgrid').className = '';
    $('#lgrid').innerHTML = r.length ? `<ol class="rank">${r.map((g,i)=>{ const im=imgOf(g), ms=myScore(g.k), t=tier(ms);
      return `<li data-k="${g.k}"><span class="pos">${i+1}</span><div class="im">${frameHTML(g, im)}</div>
        <div><h3>${esc(g.t)}</h3><div class="meta"><span class="pl" style="--c:${pc(g.p)}">${esc(pn(g.p))}</span>${g.g?`<span>${esc(GEN[g.g])}</span>`:''}${g.m?`<span>MC ${g.m}</span>`:''}</div>
        <div class="meta"><span class="tier" style="background:${t[1]};color:${t[2]}">${t[0]}</span></div></div><span class="big" style="${tierStyle(ms)}">${ms}</span></li>`; }).join('')}</ol>`
      : `<p class="empty">Aún no has puntuado ningún juego con estos filtros.<br>Abre cualquier juego y ponle tu nota estilo SwitchUp: Historia, Jugabilidad, Sonido, Gráficos y Valor, cada una sobre 20.</p>`;
    return;
  }
  $('#lcount').textContent = `${list.length} de ${libAll().length} juegos`;
  $('#lgrid').className = 'lgrid';
  $('#lgrid').innerHTML = list.length ? list.map(g => {
    const im = imgOf(g), ms = myScore(g.k), st = (S.sc[g.k]||{}).st;
    return `<button class="gc" data-k="${g.k}"><div class="im">${frameHTML(g, im, `${st?`<span class="st">${esc(STATUS[st])}</span>`:''}${ROMSET.has(g.k)?'<span class="pl-on" aria-label="Se puede jugar">▶</span>':''}${ms!=null?`<span class="score" style="${tierStyle(ms)}">${ms}</span>`:''}`)}</div>
      <h3>${esc(g.t)}</h3><div class="meta"><span class="pl" style="--c:${pc(g.p)}">${esc(pn(g.p))}</span><span>${g.y}</span>
      ${g.m?`<span class="mc" style="background:${mcCol(g.m)}">${g.m}</span>`:''}${g.h?`<span>⏱ ${g.h} h</span>`:''}</div></button>`;
  }).join('') : `<p class="empty">Ningún juego coincide con los filtros.</p>`;
}
window.__ph = k => phHTML(findGame(k));
// Marco con el formato real de la portada (vertical, cuadrada o apaisada), sin recortarla
function frameHTML(g, im, extra=''){
  const ar = im ? im.ar : .72;
  return `<div class="fr${ar>=1?' wide':''}" style="--ar:${ar}">${im?`<img src="${esc(im.src)}" alt="" loading="lazy" onload="__fr(this)" onerror="this.replaceWith(document.createRange().createContextualFragment(window.__ph('${g.k}')))">`:phHTML(g)}${extra}</div>`;
}
window.__fr = img => {
  const f = img.parentElement, r = img.naturalWidth / img.naturalHeight;
  if(!r || Math.abs(r - parseFloat(f.style.getPropertyValue('--ar'))) < .03) return;
  f.style.setProperty('--ar', r.toFixed(3)); f.classList.toggle('wide', r >= 1);
};

/* ================= Hoja de detalle ================= */
function openSheet(html, onClose){
  $('#sheetBody').innerHTML = html; $('#sheet').hidden = false; $('.panel').scrollTop = 0;
  document.documentElement.style.overflow = 'hidden'; openSheet.cb = onClose;
}
function closeSheet(){ $('#sheet').hidden = true; document.documentElement.style.overflow = ''; const cb=openSheet.cb; openSheet.cb=null; if(cb) cb(); }
$('#sheet').addEventListener('click', e => { if(e.target.closest('[data-close]')) closeSheet();
  const g = e.target.closest('[data-game]'); if(g){ closeSheet(); openGame(g.dataset.game); } });
addEventListener('keydown', e => { if(e.key==='Escape' && !$('#sheet').hidden) closeSheet(); });

function openGame(k){
  const g = findGame(k); if(!g) return;
  const sc = S.sc[k] || {};
  const im = imgOf(g), bn = g.sw && (g.sw.bn || (g.sw.ss||[])[0]);
  const ms = myScore(k), t = tier(ms);
  const shots = (g.sw && g.sw.ss || []).map(h => CDN+h);
  const head = bn ? `<div class="dh" style="background-image:url('${CDN+bn}')"></div>`
    : `<div class="dh blur">${im?`<div class="bgb" style="background-image:url('${esc(im.src)}')"></div><div class="cov${im.ar>=1?' wide':''}" style="--ar:${im.ar}"><img src="${esc(im.src)}" alt="" onload="__fr(this)"></div>`:''}</div>`;
  const q = encodeURIComponent(g.t);
  openSheet(`${head}<div class="db">
    <h2 id="sheetTitle">${esc(g.t)}</h2>
    <div class="facts"><span class="pl" style="--c:${pc(g.p)}">${esc(pn(g.p))}</span><span class="fact">${g.y}${g.o&&g.o!==g.y?` · original ${g.o}`:''}</span>
      ${g.g?`<span class="fact">${esc(GEN[g.g])}</span>`:''}${g.m?`<span class="fact"><span class="mc" style="background:${mcCol(g.m)}">${g.m}</span> Metacritic</span>`:''}
      ${g.h?`<span class="fact">⏱ ${g.h} h HLTB</span>`:''}</div>
    ${g.s?`<p class="s">${esc(g.s)}</p>`:''}
    ${shots.length?`<div class="shots">${shots.map(s=>`<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div>`:''}
    ${playBox(g)}
    ${ostBox(g)}
    ${isBl(k)?`<div class="box"><h4>Mi nota</h4><p class="note" style="margin:0">Está en tu <b>backlog</b>: lo puntuarás cuando lo juegues. Cambia su estado para poder ponerle nota.</p></div>`:`<div class="box" id="scorebox"><h4><span>Mi nota · sistema SwitchUp</span><span class="tot" id="tot">${ms??'—'}</span></h4>
      <div id="tierline" style="margin:-4px 0 8px">${t?`<span class="tier" style="background:${t[1]};color:${t[2]}">${t[0]}</span>`:'<span class="note">Mueve los deslizadores: cada categoría vale hasta 20 puntos.</span>'}</div>
      ${CATS.map(([c,l]) => `<label class="sl"><span>${l}</span><input type="range" min="0" max="20" step="1" data-c="${c}" value="${sc[c]??10}"><output>${sc[c]??'–'}</output></label>`).join('')}
      <div class="actions" style="margin:8px 0 0"><button class="btn sm ghost" id="clrScore">Borrar nota</button></div></div>`}
    <div class="box"><h4>Estado</h4><div class="pillset" id="stset">${Object.entries(STATUS).map(([s,l])=>`<button data-s="${s}" aria-pressed="${sc.st===s}">${esc(l)}</button>`).join('')}</div>
      ${sc.st==='back'?`<button class="bltog" id="blT" aria-pressed="${!!sc.bl}"><span class="sw"></span><span><b>En mi backlog</b><small>Aparece en la pestaña Backlog y no se puntúa</small></span></button>`:''}
      <label class="field">Mis notas<textarea id="gnote" placeholder="Qué te pareció, con quién lo jugaste, recuerdos…">${esc(sc.n||'')}</textarea></label></div>
    <div class="links"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent('SwitchUp review '+g.t)}" target="_blank" rel="noopener">▶ Review de SwitchUp</a>
      <a href="https://www.metacritic.com/search/${q}/" target="_blank" rel="noopener">Metacritic</a>
      <a href="https://howlongtobeat.com/?q=${q}" target="_blank" rel="noopener">HowLongToBeat</a></div>
    ${k[0]==='U'?`<div class="actions" style="margin-top:16px"><button class="btn ghost" id="delLib">Quitar de la biblioteca</button></div>`:''}
  </div>`, () => { if(curTab==='library') renderLib(); if(curTab==='backlog') renderBacklog(); });

  bindOst(k);
  const reopen = () => { const y = $('.panel').scrollTop; openSheet.cb = null; openGame(k); $('.panel').scrollTop = y; };
  bindPlay(g, reopen);
  $('#stset').onclick = e => { const b=e.target.closest('button'); if(!b) return; const cur=S.sc[k]=S.sc[k]||{};
    cur.st = cur.st===b.dataset.s ? undefined : b.dataset.s;
    if(cur.st!=='back' && cur.bl){ delete cur.bl; S.blo = S.blo.filter(x => x!==k); }
    save(); reopen(); };
  const bt = $('#blT'); if(bt) bt.onclick = () => { const cur=S.sc[k];
    if(cur.bl){ delete cur.bl; S.blo = S.blo.filter(x => x!==k); toast('Quitado del backlog'); }
    else { cur.bl = true; S.blo = S.blo.filter(x => x!==k).concat(k); toast('Añadido al final de tu backlog'); }
    save(); reopen(); };
  const box = $('#scorebox');
  if(box) box.addEventListener('input', e => {
    const r = e.target.closest('input[type=range]'); if(!r) return;
    const cur = S.sc[k] = S.sc[k] || {};
    CATS.forEach(([c]) => { if(typeof cur[c] !== 'number'){ cur[c] = +$(`input[data-c="${c}"]`, box).value; } });
    cur[r.dataset.c] = +r.value; delete cur.q;
    $$('input[type=range]', box).forEach(i => i.nextElementSibling.textContent = cur[i.dataset.c]);
    const v = myScore(k), tt = tier(v);
    $('#tot').textContent = v; $('#tierline').innerHTML = `<span class="tier" style="background:${tt[1]};color:${tt[2]}">${tt[0]}</span>`;
    save();
  });
  if(box) $('#clrScore').onclick = () => { const cur=S.sc[k]; if(cur){ CATS.forEach(([c])=>delete cur[c]); delete cur.q; } save(); closeSheet(); openGame(k); };
  $('#gnote').oninput = e => { (S.sc[k]=S.sc[k]||{}).n = e.target.value; save(); };
  const del = $('#delLib'); if(del) del.onclick = () => { if(!confirm('¿Quitar este juego de tu biblioteca?')) return; S.lib = S.lib.filter(x => 'U'+x.id !== k); delete S.sc[k]; save(); closeSheet(); rebuildAll(); };
}

/* ================= 3 · Próximos ================= */
const WF = {view:'list', sort:'score', plat:''};
function wishAll(){
  // Une tu lista con los juegos de tu wishlist de DekuDeals (si la conectaste)
  const list = S.wish.slice();
  if(DEKU && DEKU.items){
    DEKU.items.forEach(d => {
      if(S.cfg.hide.includes('dd:'+d.slug)) return;
      if(list.some(w => w.dd===d.slug || norm(w.t)===norm(d.t))) return;
      list.push({id:'dd:'+d.slug, t:d.t, p:d.p||'NSW', dd:d.slug, img:d.img, src:'deku', int:3, man:[]});
    });
  }
  return list;
}
function toEUR(v, cur){ if(v==null || isNaN(v)) return null; const r = (FX.rates||{})[cur||'EUR']; return r ? v / r : null; }
function money(v, cur){ if(v==null) return '—'; const s = CUR_SYM[cur]||cur||'€';
  const n = (+v).toLocaleString('es-ES',{minimumFractionDigits: v%1?2:0, maximumFractionDigits:2});
  return cur==='EUR' ? `${n} €` : `${s}${n}`; }
function priceRows(w){
  const P = PRICES.items[w.id] || (w.dd && PRICES.items['dd:'+w.dd]) || {};
  const rows = [];
  const es = P.eshop || {};
  [['ES','eShop España'],['HK','eShop Hong Kong'],['US','eShop EE. UU.']].forEach(([r,l]) => {
    const e = es[r]; if(e && e.now!=null) rows.push({l, v:e.now, reg:e.reg, cur:e.cur, end:e.end, src:'eshop'});
  });
  const dk = P.deku || {};
  ['es','hk','us'].forEach(r => {
    const d = dk[r]; if(!d) return;
    const PM = {NSW:/^switch$|switch 1/i, NS2:/switch 2/i, PS4:/ps4|playstation 4|ps5|playstation 5/i, PS5:/ps5|playstation 5/i};
    (d.stores||[]).forEach(([st, v, ty, pl]) => {
      if(pl && PM[w.p] && !PM[w.p].test(pl)) return;
      if(pl && w.p==='NSW' && /switch 2/i.test(pl)) return;
      if(/nintendo/i.test(st) && rows.some(x => x.src==='eshop' && x.l.includes(r==='es'?'España':r==='hk'?'Hong Kong':'EE. UU.'))) return;
      rows.push({l:`${st}${ty?' · '+ty:''}${pl && w.p==='PS4' ? ' · '+pl : ''} (${r.toUpperCase()})`, v, cur:d.cur, src:'deku'});
    });
    if(r==='hk' && !rows.some(x=>x.l==='eShop Hong Kong') && d.now!=null && !(d.stores||[]).length) rows.push({l:'eShop Hong Kong', v:d.now, cur:d.cur, src:'deku'});
  });
  (w.man||[]).forEach((m,i) => rows.push({l:`${m.st}${m.ty?' · '+m.ty:''}`, v:+m.pr, cur:m.cur||'EUR', src:'man', i}));
  rows.forEach(r => r.eur = toEUR(r.v, r.cur));
  const lows = ['es','hk','us'].map(r => dk[r] && dk[r].low!=null ? toEUR(dk[r].low, dk[r].cur) : null).filter(v=>v!=null);
  if(w.low!=null) lows.push(+w.low);
  if(P.seen_low!=null) lows.push(+P.seen_low);
  const low = lows.length ? Math.min(...lows) : null;
  const valid = rows.filter(r => r.eur!=null);
  const best = valid.length ? valid.reduce((a,b)=> a.eur<=b.eur?a:b) : null;
  return {rows, best, low, P};
}
function wishInfo(w){
  const P = PRICES.items[w.id] || (w.dd && PRICES.items['dd:'+w.dd]) || {};
  const dk = P.deku || {};
  const anyD = dk.es || dk.us || dk.hk || {};
  return {
    mc: w.mc ?? anyD.mc ?? null,
    h: w.h ?? anyD.hltb ?? null,
    img: w.bn || w.img || anyD.img || '',
    rel: w.rel || anyD.rel || ''
  };
}
function lenTag(h){ return h==null ? null : h<10 ? 'Corto' : h<30 ? 'Medio' : 'Largo'; }
function evalWish(w){
  const C = S.crit, info = wishInfo(w), pr = priceRows(w);
  const int = ((w.int||3)-1)/4;
  const SUG = {comprar:.88, 'quizá':.6, quiza:.6, no:.3};
  const sug = w.sug ? SUG[norm(w.sug).split(' ')[0]] ?? SUG[w.sug.toLowerCase().split(' ')[0]] : null;
  const qs = [info.mc!=null?info.mc/100:null, w.mcu!=null?w.mcu/10:null, w.su!=null&&w.su!==''?w.su/100:null, sug].filter(v=>v!=null);
  const qual = qs.length ? qs.reduce((a,b)=>a+b,0)/qs.length : .6;
  let deal = .5;
  if(pr.best && pr.low) deal = clamp(1 - (pr.best.eur - pr.low)/pr.low*2);
  else if(pr.best && pr.best.reg) deal = clamp(1 - pr.best.v/pr.best.reg + .4);
  if(C.maxPrice && pr.best && pr.best.eur > C.maxPrice) deal *= .5;
  const h = info.h; let len = .6;
  if(h!=null){
    if(C.len==='any') len = 1;
    else if(C.len==='short') len = h<=12?1:h<=25?.6:.2;
    else if(C.len==='medium') len = h>=10&&h<=30?1:.5;
    else if(C.len==='long') len = h>=30?1:h>=15?.6:.3;
  }
  const W = C.wInt + C.wQual + C.wDeal + C.wLen || 1;
  const score = Math.round((int*C.wInt + qual*C.wQual + deal*C.wDeal + len*C.wLen)/W*100);
  const rel = +String(info.rel||'').slice(0,8);
  let v;
  if(rel && rel > today()) v = ['Aún no ha salido','v-soon'];
  else if(pr.best && pr.low && pr.best.eur <= pr.low*1.05 && rel && today() - rel < 600) v = ['Recién salido · aún no ha bajado','v-wait'];
  else if(pr.best && pr.low && pr.best.eur <= pr.low*1.05) v = ['Mínimo histórico · cómpralo','v-buy'];
  else if(score>=70 && deal>=.6) v = ['Buen momento para comprar','v-buy'];
  else if((qual<.6 && (w.int||3)<=2) || /^no\b/i.test(w.sug||'')) v = ['Quizá no merece la pena','v-skip'];
  else if(pr.best) v = ['Espera a una rebaja','v-wait'];
  else v = ['Sin precio todavía','v-skip'];
  return {score, verdict:v, info, pr, deal, qual};
}
function renderWish(){
  const all = wishAll();
  const ps = [...new Set(all.map(w=>w.p))];
  $('#wplat').innerHTML = `<option value="">Todos los sistemas</option>` + ps.map(p=>`<option value="${p}"${WF.plat===p?' selected':''}>${esc(pn(p))}</option>`).join('');
  $('#pupd').textContent = PRICES.updated ? `Precios actualizados: ${new Date(PRICES.updated).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'})}` : 'Los precios automáticos aparecerán cuando se ejecute la actualización diaria en GitHub.';
  $('#wctl').hidden = WF.view !== 'list';
  if(WF.view === 'lists') return renderLists();
  let list = all.filter(w => !WF.plat || w.p===WF.plat).map(w => ({w, e:evalWish(w)}));
  const k = WF.sort;
  list.sort((a,b) => k==='score' ? b.e.score-a.e.score : k==='interest' ? (b.w.int||3)-(a.w.int||3) || b.e.score-a.e.score
    : k==='price' ? (a.e.pr.best?a.e.pr.best.eur:1e9)-(b.e.pr.best?b.e.pr.best.eur:1e9)
    : k==='mc' ? (b.e.info.mc||0)-(a.e.info.mc||0) : k==='h' ? (a.e.info.h??1e9)-(b.e.info.h??1e9)
    : String(a.e.info.rel||'9').localeCompare(String(b.e.info.rel||'9')));
  if(!list.length){ $('#wbody').innerHTML = `<p class="empty">Tu wishlist está vacía.<br>Pulsa <b>Pegar lista</b> para importar tu wishlist de la eShop de una vez, o <b>＋ Añadir juego</b> para buscar en la eShop.</p>`; return; }
  $('#wbody').innerHTML = `<div class="wl">${list.map(({w,e}) => {
    const lt = lenTag(e.info.h);
    const rows = e.pr.rows.slice().sort((a,b)=>(a.eur??1e9)-(b.eur??1e9)).slice(0,5);
    return `<article class="wc" data-w="${esc(w.id)}"><div class="ban" style="background-image:url('${esc(e.info.img)}')">
      <span class="verdict ${e.verdict[1]}">${esc(e.verdict[0])}</span><span class="bscore"><small>Compra</small>${e.score}</span></div>
      <div class="body"><h3>${esc(w.t)}</h3>
      <div class="facts"><span class="pl" style="--c:${pc(w.p)}">${esc(pn(w.p))}</span>
        ${e.info.rel?`<span class="fact">📅 ${esc(fmtDate(e.info.rel))}</span>`:''}
        ${e.info.mc!=null?`<span class="fact"><span class="mc" style="background:${mcCol(e.info.mc)}">${e.info.mc}</span> MC</span>`:''}
        ${w.mcu!=null?`<span class="fact">👥 ${w.mcu}/10</span>`:''}
        ${w.su!=null&&w.su!==''?`<span class="fact">SwitchUp ${w.su}%</span>`:''}
        ${e.info.h!=null?`<span class="fact">⏱ ${e.info.h} h · ${lt}</span>`:''}
        ${w.sug?`<span class="fact sug sug-${esc(norm(w.sug).split(' ')[0])}">💬 ${esc(w.sug)}</span>`:''}
        <span class="fact">${'★'.repeat(w.int||3)}${'☆'.repeat(5-(w.int||3))}</span></div>
      ${rows.length?`<div class="prices"><span class="h">Tienda</span><span class="h">Precio</span><span class="h">≈ €</span>
        ${rows.map(r=>`<span${r===e.pr.best?' class="best"':''}>${esc(r.l)}</span><span${r===e.pr.best?' class="best"':''}>${money(r.v,r.cur)}${r.reg&&r.reg>r.v?` <s>${money(r.reg,r.cur)}</s>`:''}</span><span${r===e.pr.best?' class="best"':''}>${r.eur!=null?Math.round(r.eur*100)/100+' €':'—'}</span>`).join('')}
        ${e.pr.low!=null?`<span>Mínimo histórico</span><span></span><span><b>${Math.round(e.pr.low*100)/100} €</b></span>`:''}</div>`
        :`<p class="note">Sin precios todavía. Ábrelo para añadir el precio de Taobao u otra tienda.</p>`}
      </div></article>`; }).join('')}</div>`;
}
$('#wsort').addEventListener('change', e => { WF.sort = e.target.value; renderWish(); });
$('#wplat').addEventListener('change', e => { WF.plat = e.target.value; renderWish(); });
$('#v-wish').addEventListener('click', e => {
  const sg = e.target.closest('[data-wv]');
  if(sg){ WF.view = sg.dataset.wv; $$('[data-wv]').forEach(b=>b.setAttribute('aria-pressed', b===sg)); return renderWish(); }
  const c = e.target.closest('.wc'); if(c) return openWish(c.dataset.w);
});
$('#addGame').onclick = () => openAdd();
$('#pasteList').onclick = () => openPaste();

function getWish(id){ return wishAll().find(w => w.id===id); }
function ensureOwned(w){ // un juego de DekuDeals se copia a tu lista al editarlo
  if(S.wish.includes(w)) return w;
  const x = S.wish.find(v => v.id===w.id); if(x) return x;
  const c = {...w, man:[...(w.man||[])]}; S.wish.push(c); return c;
}
function openWish(id){
  let w = getWish(id); if(!w) return;
  const e = evalWish(w), q = encodeURIComponent(w.t);
  const ddUrl = w.dd ? `https://www.dekudeals.com/items/${encodeURIComponent(w.dd)}` : `https://www.dekudeals.com/search?q=${q}`;
  openSheet(`<div class="dh" style="background-image:url('${esc(e.info.img)}')"></div><div class="db">
    <h2 id="sheetTitle">${esc(w.t)}</h2>
    <div class="facts"><span class="pl" style="--c:${pc(w.p)}">${esc(pn(w.p))}</span><span class="fact">Puntuación de compra: <b>&nbsp;${e.score}</b></span><span class="fact">${esc(e.verdict[0])}</span></div>
    ${w.like||w.focus?`<p class="s">${w.like?`<b>${esc(w.like)}</b><br>`:''}${esc(w.focus||'')}</p>`:''}
    ${w.q||w.a?`<div class="box"><h4>¿Me va a gustar?</h4>${w.q?`<p style="margin:0 0 8px;font-style:italic">«${esc(w.q)}»</p>`:''}${w.a?`<p style="margin:0;color:var(--mute)">${esc(w.a)}</p>`:''}</div>`:''}
    <div class="box"><h4>Mis ganas</h4><div class="stars" id="wint">${[1,2,3,4,5].map(n=>`<button data-n="${n}" class="${n<=(w.int||3)?'on':''}" aria-label="${n} de 5">★</button>`).join('')}</div></div>
    <div class="box"><h4>Opiniones y datos</h4>
      <div class="row2"><label class="field">Nota de SwitchUp (%)<input id="wsu" type="number" inputmode="numeric" min="0" max="100" value="${esc(w.su??'')}" placeholder="p. ej. 86"></label>
      <label class="field">Metacritic<input id="wmc" type="number" inputmode="numeric" min="0" max="100" value="${esc(w.mc??'')}" placeholder="${e.info.mc??'—'}"></label></div>
      <div class="row2"><label class="field">Duración HLTB (horas)<input id="wh" type="number" inputmode="decimal" min="0" value="${esc(w.h??'')}" placeholder="${e.info.h??'—'}"></label>
      <label class="field">Fecha de salida<input id="wrel" type="date" value="${e.info.rel?String(e.info.rel).replace(/^(\d{4})(\d{2})(\d{2}).*/,'$1-$2-$3'):''}"></label></div>
      <div class="links"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent('SwitchUp review '+w.t)}" target="_blank" rel="noopener">▶ Review de SwitchUp</a>
        <a href="https://www.metacritic.com/search/${q}/" target="_blank" rel="noopener">Metacritic</a><a href="https://howlongtobeat.com/?q=${q}" target="_blank" rel="noopener">HowLongToBeat</a>
        <a href="${ddUrl}" target="_blank" rel="noopener">DekuDeals</a></div></div>
    <div class="box"><h4>Precios</h4>
      ${e.pr.rows.length?`<div class="prices">${e.pr.rows.map(r=>`<span${r===e.pr.best?' class="best"':''}>${esc(r.l)}</span><span${r===e.pr.best?' class="best"':''}>${money(r.v,r.cur)}</span><span>${r.src==='man'?`<button class="btn sm ghost" data-delman="${r.i}">✕</button>`:r.eur!=null?Math.round(r.eur*100)/100+' €':''}</span>`).join('')}</div>`:'<p class="note">Aún no hay precios automáticos.</p>'}
      ${e.pr.low!=null?`<p class="note">Mínimo histórico (DekuDeals): <b>${Math.round(e.pr.low*100)/100} €</b></p>`:''}
      <p class="note" style="margin-top:12px">Añade un precio a mano (Taobao, tienda física…):</p>
      <div class="row3"><input id="mst" placeholder="Tienda" value="Taobao" aria-label="Tienda"><input id="mpr" type="number" inputmode="decimal" placeholder="Precio" aria-label="Precio">
        <select id="mcur" aria-label="Moneda">${Object.keys(CUR_SYM).map(c=>`<option${c===(S.cfg.lastCur||'CNY')?' selected':''}>${c}</option>`).join('')}</select></div>
      <div class="row2" style="margin-top:8px"><select id="mty" aria-label="Formato"><option>Físico</option><option>Digital</option></select><button class="btn" id="madd">Añadir precio</button></div>
      <label class="field">Mínimo histórico a mano (€), si lo sabes<input id="wlow" type="number" inputmode="decimal" value="${esc(w.low??'')}"></label>
      <label class="field">Enlace o código de DekuDeals<input id="wdd" value="${esc(w.dd||'')}" placeholder="p. ej. hades-ii"></label></div>
    <div class="box"><h4>Notas</h4><label class="field"><textarea id="wnote" placeholder="Edición física, coleccionista, a quién se lo pido…">${esc(w.notes||'')}</textarea></label></div>
    <div class="box"><h4>Añadir a una lista de compra</h4>
      ${S.lists.length?`<div class="row2"><select id="wlist">${S.lists.map(l=>`<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button class="btn" id="wtolist">Añadir</button></div>`:'<p class="note">Crea primero una lista en «Listas y presupuesto».</p>'}</div>
    <div class="actions" style="margin-top:12px"><button class="btn" id="wbought">✓ Lo compré: pasar a mi biblioteca</button><button class="btn ghost" id="wdel">Quitar de la wishlist</button></div>
  </div>`, () => renderWish());

  const upd = fn => { w = ensureOwned(w); fn(w); save(); };
  $('#wint').onclick = ev => { const b=ev.target.closest('button'); if(!b) return; upd(x => x.int = +b.dataset.n); $$('#wint button').forEach(x=>x.classList.toggle('on', +x.dataset.n <= +b.dataset.n)); };
  const num = (id, key) => { $(id).oninput = ev => upd(x => { const v = ev.target.value; if(v==='') delete x[key]; else x[key] = +v; }); };
  num('#wsu','su'); num('#wmc','mc'); num('#wh','h'); num('#wlow','low');
  $('#wrel').onchange = ev => upd(x => x.rel = ev.target.value.replace(/-/g,''));
  $('#wdd').onchange = ev => upd(x => { let v = ev.target.value.trim(); const m = v.match(/items\/([^/?#]+)/); if(m) v = m[1]; x.dd = v || undefined; });
  $('#wnote').oninput = ev => upd(x => x.notes = ev.target.value);
  $('#madd').onclick = () => {
    const pr = parseFloat($('#mpr').value.replace(',','.')); if(isNaN(pr)) return toast('Escribe un precio');
    S.cfg.lastCur = $('#mcur').value;
    upd(x => (x.man = x.man||[]).push({st:$('#mst').value.trim()||'Tienda', pr, cur:$('#mcur').value, ty:$('#mty').value}));
    toast('Precio añadido'); closeSheet(); openWish(w.id);
  };
  $$('[data-delman]').forEach(b => b.onclick = () => { upd(x => x.man.splice(+b.dataset.delman,1)); closeSheet(); openWish(w.id); });
  const tl = $('#wtolist'); if(tl) tl.onclick = () => { const l = S.lists.find(l=>l.id===$('#wlist').value); w = ensureOwned(w);
    if(!l.items.some(i=>i.wid===w.id)) l.items.push({wid:w.id}); save(); toast(`Añadido a «${l.name}»`); };
  $('#wbought').onclick = () => {
    const info = wishInfo(w), y = new Date().getFullYear();
    S.lib.push({id:uid(), t:w.t, p:w.p, y, m:info.mc??undefined, h:info.h??undefined, img:w.img||info.img||undefined, bn:w.bn,
      sw: w.nu ? {nu:w.nu} : undefined, g:w.g});
    removeWish(w); save(); closeSheet(); rebuildAll(); toast('¡A tu biblioteca! Aparecerá en el año '+y);
  };
  $('#wdel').onclick = () => { if(!confirm('¿Quitar de la wishlist?')) return; removeWish(w); save(); closeSheet(); };
}
function removeWish(w){
  S.wish = S.wish.filter(x => x.id !== w.id);
  if(w.dd) S.cfg.hide.push('dd:'+w.dd);
  S.lists.forEach(l => l.items = l.items.filter(i => i.wid !== w.id));
}

/* Buscador de la eShop */
async function loadCatalog(){
  if(CATALOG) return CATALOG;
  const d = await getJSON('data/catalog.json');
  CATALOG = (d||[]).map(r => ({t:r[0], rel:r[1], ic:r[2], bn:r[3], nu:r[4], ne:r[5], cats:r[6], pub:r[7], n:norm(r[0])}));
  return CATALOG;
}
function searchCat(q, n=30){
  q = norm(q); if(q.length<2) return [];
  const words = q.split(' ');
  const res = CATALOG.filter(c => words.every(w => c.n.includes(w)));
  res.sort((a,b) => (b.n===q)-(a.n===q) || (b.n.startsWith(q))-(a.n.startsWith(q)) || a.n.length-b.n.length);
  return res.slice(0,n);
}
function catToWish(c){
  const g = guessGenre(c.cats);
  return {id:uid(), t:c.t, p:'NSW', rel:c.rel, img:c.ic?CDN+c.ic:'', bn:c.bn?CDN+c.bn:'', nu:c.nu||undefined, ne:c.ne||undefined, pub:c.pub, g, int:3, man:[], added:Date.now(), src:'eshop'};
}
function guessGenre(cats){
  const c = (cats||'').toLowerCase();
  return /role/.test(c)?'R':/platform/.test(c)?'P':/racing/.test(c)?'C':/sports/.test(c)?'D':/fighting/.test(c)?'L':/strategy/.test(c)?'E':/simulation/.test(c)?'G':/puzzle/.test(c)?'Z':/party/.test(c)?'F':/shooter/.test(c)?'S':/adventure/.test(c)?'A':/action/.test(c)?'H':undefined;
}
async function openAdd(){
  openSheet(`<div class="db" style="padding-top:20px"><h2 id="sheetTitle">Añadir juego</h2>
    <label class="field">Buscar en la eShop de Switch<input id="aq" type="search" placeholder="Escribe el nombre…" autocomplete="off"></label>
    <div class="results" id="ares"><p class="note">Cargando catálogo…</p></div>
    <div class="box" style="margin-top:20px"><h4>¿No aparece? Añádelo a mano (PS5, Switch 2, físico…)</h4>
      <label class="field">Título<input id="mt"></label>
      <div class="row2"><label class="field">Sistema<select id="mp">${PORDER.map(p=>`<option value="${p}"${p==='NSW'?' selected':''}>${esc(pn(p))}</option>`).join('')}</select></label>
      <label class="field">Fecha de salida<input id="mrel" type="date"></label></div>
      <label class="field">Imagen (enlace, opcional)<input id="mimg" placeholder="https://…"></label>
      <button class="btn" id="madd2">Añadir a la wishlist</button></div></div>`, () => renderWish());
  await loadCatalog();
  const draw = () => {
    const r = searchCat($('#aq').value);
    $('#ares').innerHTML = r.length ? r.map((c,i)=>`<button class="res" data-i="${i}"><img src="${CDN+c.ic}" alt="" loading="lazy"><span><b>${esc(c.t)}</b><small>${esc(fmtDate(c.rel))}${c.pub?' · '+esc(c.pub):''}</small></span><span>＋</span></button>`).join('')
      : `<p class="note">${$('#aq').value.length<2?'Escribe al menos dos letras.':'Sin resultados en el catálogo de la eShop.'}</p>`;
    $$('#ares .res').forEach(b => b.onclick = () => { const c = r[+b.dataset.i]; if(S.wish.some(w=>norm(w.t)===c.n)) return toast('Ya está en tu wishlist');
      S.wish.push(catToWish(c)); save(); toast(`«${c.t}» añadido`); b.lastElementChild.textContent='✓'; });
  };
  $('#aq').oninput = draw; draw(); $('#aq').focus();
  $('#madd2').onclick = () => { const t=$('#mt').value.trim(); if(!t) return toast('Escribe un título');
    S.wish.push({id:uid(), t, p:$('#mp').value, rel:$('#mrel').value.replace(/-/g,''), img:$('#mimg').value.trim(), int:3, man:[], added:Date.now(), src:'manual'});
    save(); closeSheet(); toast(`«${t}» añadido`); };
}
async function openPaste(){
  openSheet(`<div class="db" style="padding-top:20px"><h2 id="sheetTitle">Pegar tu wishlist</h2>
    <p class="s">Copia los nombres de tu lista de deseos de la eShop (o de DekuDeals) y pégalos aquí, uno por línea. Los busco en el catálogo de la eShop para traer imagen, fecha y datos de precio.</p>
    <label class="field">Un juego por línea<textarea id="pt" style="min-height:220px" placeholder="Hades II&#10;Metroid Prime 4: Beyond&#10;Octopath Traveler 0"></textarea></label>
    <button class="btn" id="pgo">Importar</button><div id="pout" class="results"></div></div>`, () => renderWish());
  $('#pgo').onclick = async () => {
    const lines = $('#pt').value.split(/\n/).map(s=>s.replace(/^[\s\-•*\d.)]+/,'').replace(/\s+[\d.,]+\s*(€|eur|\$|hk\$).*$/i,'').trim()).filter(s=>s.length>1);
    if(!lines.length) return toast('Pega al menos un juego');
    $('#pgo').disabled = true; $('#pgo').textContent = 'Buscando…';
    await loadCatalog();
    let ok=0, man=0; const out=[];
    lines.forEach(line => {
      if(S.wish.some(w => norm(w.t)===norm(line))) return;
      const c = searchCat(line, 1)[0];
      if(c){ S.wish.push(catToWish(c)); ok++; out.push(`✓ ${esc(line)} → ${esc(c.t)}`); }
      else { S.wish.push({id:uid(), t:line, p:'NSW', int:3, man:[], added:Date.now(), src:'manual'}); man++; out.push(`• ${esc(line)} (sin coincidencia: añadido a mano)`); }
    });
    save();
    $('#pgo').textContent = 'Hecho';
    $('#pout').innerHTML = `<p class="note"><b>${ok}</b> encontrados en la eShop, <b>${man}</b> añadidos a mano. Revisa los que no casen bien y bórralos o corrígelos.</p>` + out.map(o=>`<p class="note" style="margin:2px 0">${o}</p>`).join('');
  };
}

/* Listas y presupuesto */
function renderLists(){
  const ws = wishAll();
  $('#wbody').innerHTML = `<div class="lists">
    <div class="lc"><h3>Nueva lista</h3><div class="row2" style="margin-top:10px"><input id="nln" class="fieldlike" placeholder="Nombre (p. ej. Navidad 2026)" style="min-height:44px;border:1px solid var(--line);border-radius:12px;padding:0 12px;background:var(--card)">
      <input id="nlb" type="number" inputmode="decimal" placeholder="Presupuesto €" style="min-height:44px;border:1px solid var(--line);border-radius:12px;padding:0 12px;background:var(--card)"></div>
      <button class="btn" id="nlgo" style="margin-top:8px;width:100%">Crear lista</button></div>
    ${S.lists.map(l => {
      let tot = 0;
      const rows = l.items.map((it, idx) => {
        const w = ws.find(x => x.id===it.wid); if(!w) return '';
        const pr = priceRows(w); const v = it.pr!=null ? +it.pr : pr.best ? pr.best.eur : null;
        if(v!=null) tot += v;
        const im = wishInfo(w).img;
        return `<div class="li">${im?`<img src="${esc(im)}" alt="">`:'<span class="ph"></span>'}<span><b>${esc(w.t)}</b><br><small class="note" style="margin:0">${pr.best && it.pr==null?esc(pr.best.l):it.pr!=null?'precio a mano':'sin precio'}</small></span>
          <input type="number" inputmode="decimal" data-l="${l.id}" data-idx="${idx}" value="${v!=null?Math.round(v*100)/100:''}" placeholder="€" style="width:76px;min-height:36px;border:1px solid var(--line);border-radius:8px;padding:0 8px;background:var(--card)" aria-label="Precio en euros">
          <button data-rm="${l.id}:${idx}" aria-label="Quitar">✕</button></div>`;
      }).join('');
      const pct = l.budget ? tot/l.budget*100 : 0;
      return `<div class="lc"><h3>${esc(l.name)}</h3>
        <div class="bar${l.budget && tot>l.budget?' over':''}"><i style="width:${Math.min(100,pct)}%"></i></div>
        <p class="note">${Math.round(tot*100)/100} € de ${l.budget?l.budget+' €':'sin presupuesto'}${l.budget?` · ${tot>l.budget?'te pasas '+Math.round((tot-l.budget)*100)/100+' €':'te quedan '+Math.round((l.budget-tot)*100)/100+' €'}`:''}</p>
        ${rows || '<p class="note">Añade juegos desde la ficha de cada juego de tu wishlist.</p>'}
        <div class="actions" style="margin-top:10px"><button class="btn sm ghost" data-ren="${l.id}">Cambiar presupuesto</button><button class="btn sm ghost" data-dell="${l.id}">Borrar lista</button></div></div>`;
    }).join('')}</div>`;
  $('#nlgo').onclick = () => { const n=$('#nln').value.trim(); if(!n) return toast('Pon un nombre'); S.lists.push({id:uid(), name:n, budget:+$('#nlb').value||0, items:[]}); save(); renderLists(); };
  $$('[data-rm]').forEach(b => b.onclick = () => { const [lid,i]=b.dataset.rm.split(':'); S.lists.find(l=>l.id===lid).items.splice(+i,1); save(); renderLists(); });
  $$('[data-dell]').forEach(b => b.onclick = () => { if(confirm('¿Borrar la lista?')){ S.lists = S.lists.filter(l=>l.id!==b.dataset.dell); save(); renderLists(); } });
  $$('[data-ren]').forEach(b => b.onclick = () => { const l=S.lists.find(l=>l.id===b.dataset.ren); const v=prompt('Presupuesto en €', l.budget||''); if(v!=null){ l.budget=+v||0; save(); renderLists(); } });
  $$('.li input').forEach(inp => inp.onchange = () => { const l=S.lists.find(l=>l.id===inp.dataset.l); const it=l.items[+inp.dataset.idx]; if(inp.value==='') delete it.pr; else it.pr=+inp.value; save(); renderLists(); });
}

/* ================= Ajustes y sincronización ================= */
function gh(){ return lsGet('gl-gh', {repo:'albertomirandaordono-maker/game-library', token:''}); }
async function ghReq(path, opts={}){
  const {repo, token} = gh();
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {...opts, headers:{'Authorization':'Bearer '+token, 'Accept':'application/vnd.github+json', ...(opts.headers||{})}});
  return r;
}
const b64 = s => btoa(unescape(encodeURIComponent(s)));
const unb64 = s => decodeURIComponent(escape(atob(s.replace(/\s/g,''))));
async function ghSave(quiet){
  if(!gh().token) return quiet || toast('Primero pega tu token de GitHub');
  try{
    const cur = await ghReq('data/user.json');
    const sha = cur.ok ? (await cur.json()).sha : undefined;
    const r = await ghReq('data/user.json', {method:'PUT', body:JSON.stringify({message:'Actualizar mis datos desde la app', content:b64(JSON.stringify(S,null,1)), sha})});
    if(!r.ok) throw new Error(r.status);
    lsSet('gl-synced', Date.now());
    if(!quiet) toast('Guardado en GitHub ✓');
  }catch(e){ if(!quiet) toast('No se pudo guardar en GitHub ('+e.message+')'); }
}
async function ghLoad(){
  try{
    const r = await ghReq('data/user.json'); if(!r.ok) throw new Error(r.status);
    const d = JSON.parse(unb64((await r.json()).content));
    if(d && d.v===1){ S = {...blank(), ...d}; lsSet('gl-state', S); rebuildAll(); toast('Datos cargados de GitHub ✓'); }
  }catch(e){ toast('No se pudo leer de GitHub ('+e.message+')'); }
}
function renderSettings(){
  const g = gh(), C = S.crit;
  const nScored = Object.keys(S.sc).filter(k=>myScore(k)!=null).length;
  $('#sbody').innerHTML = `
  <div class="box"><h4>Criterios de compra</h4><p>Cuánto pesa cada cosa en la «puntuación de compra» de tus próximos juegos.</p>
    ${[['wInt','Mis ganas'],['wQual','Calidad (Metacritic + SwitchUp)'],['wDeal','Precio frente al mínimo histórico'],['wLen','Duración que prefiero']].map(([k,l])=>`<label class="sl" style="grid-template-columns:1fr 1fr 36px"><span>${l}</span><input type="range" min="0" max="50" data-w="${k}" value="${C[k]}"><output>${C[k]}</output></label>`).join('')}
    <div class="row2"><label class="field">Duración preferida<select id="clen">${[['any','Me da igual'],['short','Cortos (≤12 h)'],['medium','Medios (10–30 h)'],['long','Largos (30 h+)']].map(([v,l])=>`<option value="${v}"${C.len===v?' selected':''}>${l}</option>`).join('')}</select></label>
    <label class="field">Precio máximo por juego (€)<input id="cmax" type="number" inputmode="decimal" value="${C.maxPrice||''}" placeholder="sin límite"></label></div></div>
  <div class="box"><h4>Wishlist de DekuDeals</h4><p>Pega el enlace público de tu wishlist de DekuDeals. Cada día la actualización automática traerá los juegos nuevos, los precios de la eShop y PS Store y el mínimo histórico.</p>
    <label class="field">Enlace<input id="cdd" value="${esc(S.cfg.dd||'')}" placeholder="https://www.dekudeals.com/wishlist/xxxxxxxx"></label>
    <p>Para que la actualización lo vea, guarda tus datos en GitHub (abajo).</p></div>
  <div class="box"><h4>Sincronizar con GitHub</h4>
    <p>Guarda tus notas, puntuaciones, wishlist y listas en tu repositorio para no perderlas y para que la actualización diaria de precios sepa qué juegos buscar.</p>
    <label class="field">Repositorio<input id="grepo" value="${esc(g.repo)}"></label>
    <label class="field">Token de GitHub (solo se guarda en este iPhone)<input id="gtok" type="password" value="${esc(g.token)}" placeholder="github_pat_…" autocomplete="off"></label>
    <div class="actions"><button class="btn" id="gsave">Guardar en GitHub</button><button class="btn ghost" id="gload">Cargar de GitHub</button></div>
    <p>${lsGet('gl-synced',0)?'Último guardado: '+new Date(lsGet('gl-synced',0)).toLocaleString('es-ES'):'Aún no se ha guardado.'}</p></div>
  <div class="box"><h4>Copia de seguridad</h4><div class="actions"><button class="btn ghost" id="bexp">Descargar copia</button><label class="btn ghost" style="display:flex;align-items:center">Restaurar copia<input type="file" id="bimp" accept="application/json" hidden></label></div></div>
  <div class="box"><h4>Tus datos</h4><p>${libAll().length} juegos en la biblioteca · ${nScored} puntuados · ${wishAll().length} en la wishlist · ${S.lists.length} listas.</p>
    <p>Precios: ${PRICES.updated?new Date(PRICES.updated).toLocaleString('es-ES'):'todavía no hay actualización automática'} · Cambio: 1 € = ${(FX.rates.USD||0).toFixed(2)} US$ = ${(FX.rates.HKD||0).toFixed(2)} HK$ = ${(FX.rates.CNY||0).toFixed(2)} ¥</p></div>`;
  $$('[data-w]').forEach(r => r.oninput = () => { C[r.dataset.w] = +r.value; r.nextElementSibling.textContent = r.value; save(); });
  $('#clen').onchange = e => { C.len = e.target.value; save(); };
  $('#cmax').oninput = e => { C.maxPrice = +e.target.value||0; save(); };
  $('#cdd').onchange = e => { S.cfg.dd = e.target.value.trim(); save(); toast('Enlace guardado'); };
  const sg = () => lsSet('gl-gh', {repo:$('#grepo').value.trim(), token:$('#gtok').value.trim()});
  $('#grepo').onchange = sg; $('#gtok').onchange = sg;
  $('#gsave').onclick = () => { sg(); ghSave(false); };
  $('#gload').onclick = () => { sg(); if(confirm('¿Reemplazar los datos de este iPhone por los guardados en GitHub?')) ghLoad(); };
  $('#bexp').onclick = () => { const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,1)],{type:'application/json'})); a.download='mi-ludoteca-'+new Date().toISOString().slice(0,10)+'.json'; a.click(); };
  $('#bimp').onchange = async e => { const f=e.target.files[0]; if(!f) return; try{ const d=JSON.parse(await f.text()); if(d.v!==1) throw 0; S={...blank(),...d}; save(); rebuildAll(); toast('Copia restaurada'); }catch(x){ toast('Ese archivo no es una copia válida'); } };
}

/* ================= Arranque ================= */
function rebuildAll(){ buildTL(); buildLibFilters(); if(curTab==='library') renderLib(); if(curTab==='wish') renderWish(); }
async function init(){
  load();
  const [games, media, prices, fx, deku, remote, music] = await Promise.all([
    getJSON('data/games.json'), getJSON('data/media.json'), getJSON('data/prices.json'), getJSON('data/fx.json'), getJSON('data/dekudeals.json'), getJSON('data/user.json'), getJSON('data/music.json')
  ]);
  if(music && music.items) MUSIC = music;
  G = games || [];
  if(media) MEDIA = {wk:{}, cons:{}, ...media};
  if(prices) PRICES = {items:{}, ...prices};
  if(fx && fx.rates) FX = {...fx, rates:{EUR:1, ...fx.rates}};
  if(deku) DEKU = deku;
  if(remote && remote.v===1 && (remote.ts||0) > (S.ts||0)){ S = {...blank(), ...remote}; S.cfg = {...blank().cfg, ...(remote.cfg||{})}; if(remote.seed) S.cfg.seed = remote.seed; lsSet('gl-state', S); }
  else if(remote && remote.seed && S.cfg.seed !== remote.seed){
    // lista inicial añadida en el repositorio: se suma a lo que ya tengas
    (remote.wish||[]).forEach(w => { if(!S.wish.some(x => x.id===w.id || norm(x.t)===norm(w.t))) S.wish.push(w); });
    S.cfg.seed = remote.seed; lsSet('gl-state', S);
  }
  try{ if(window.ROMS) ROMSET = new Set(await ROMS.keys()); }catch(e){}
  buildTL(); buildLibFilters();
  setTab(lsGet('gl-tab','timeline'));
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
init();
})();
