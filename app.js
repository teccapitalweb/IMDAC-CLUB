/* ============================================================
   IMDAC · CLUB DE MIEMBROS — app.js
   Instituto Mexicano de Arquitectura y Construcción
   Stack: Firebase Auth + Firestore · GitHub Pages
   ============================================================ */
/* Si esta página se abrió como POPUP de pago y Stripe regresó aquí, mostrar confirmación y cerrarse */
(function(){
  try{
    if(window.opener && window.name==='imdac_pago'){
      const q=location.search;
      const ok=q.indexOf('pago=ok')!==-1, cancel=q.indexOf('pago=cancelado')!==-1;
      if(ok||cancel){
        document.documentElement.innerHTML='<body style="margin:0;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:96vh;background:#fafafa;color:#333"><div style="font-size:3rem">'+(ok?'✅':'↩️')+'</div><h2 style="font-family:inherit">'+(ok?'¡Pago exitoso!':'Pago cancelado')+'</h2><p style="color:#777">Esta ventana se cerrará sola…</p></body>';
        setTimeout(function(){window.close();},1800);
        throw new Error('__popup_pago__'); // detiene el resto del script en el popup
      }
    }
  }catch(e){if(e.message==='__popup_pago__')throw e;}
})();

/* ====== 1. CONFIG FIREBASE — REEMPLAZAR CON LA CUENTA DE IMDAC ====== */
const firebaseConfig = {
  apiKey: "AIzaSyCps1AMDXyh9iAPDLVdzk4gNRyHRwtUedw",
  authDomain: "imdac-club-prod.firebaseapp.com",
  projectId: "imdac-club-prod",
  storageBucket: "imdac-club-prod.firebasestorage.app",
  messagingSenderId: "302004970658",
  appId: "1:302004970658:web:d390d5199220f2cb86e3fb"
};
// Cupón y contacto IMDAC (placeholders — cambiar por los reales)
const IMDAC = {
  precio: 199,
  cupon: "CLUB20IMDAC",
  whatsapp: "522382196286",          // WhatsApp soporte/descuento (se sobreescribe desde config)
  canalWA: "https://whatsapp.com/channel/0029Vb8ABt0DOQIgG2gxJc0i",
  sitioOficial: "https://imdacmx.com",
  soporte: {
    l1:"522382196286", l1Label:"+52 1 238 219 6286",   // Línea 1
    l2:"522361112213", l2Label:"+52 1 236 111 2213"    // Línea 2
  }
};
const waDigits=s=>'52'+String(s||'').replace(/\D/g,'').slice(-10);

let db=null, auth=null, storage=null, FB_OK=false;
try{
  firebase.initializeApp(firebaseConfig);
  auth=firebase.auth(); db=firebase.firestore(); storage=firebase.storage();
  FB_OK = firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("REEMPLAZAR");
}catch(e){ console.warn("Firebase sin configurar — modo demo.",e); }

/* ====== 2. ESTADO ====== */
let CURRENT_USER=null;
let LOADING=true;
let BUNNY_READY=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let DATA={cursos:[],webinars:[],noticias:[],material:[],foro:[],progresos:{},clasesHechas:{},xp:0,monedas:0,cursoPrueba:'',avatar:''};
let _eligiendoCursoPrueba=false;
let activeFilter="Todos";
let courseQuery="";
let courseSort="recientes";
let courseView="todos";

/* ====== 3. NAV (sidebar) ====== */
const NAV=[
  {group:"Principal",items:[
    {id:"inicio",label:"Inicio",icon:'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'},
    {id:"biblioteca",label:"Cursos",icon:'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253'},
    {id:"webinar",label:"Clases en vivo",icon:'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z'},
    {id:"material",label:"Material PDF",icon:'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'},
  ]},
  {group:"Zona de Retos",collapsible:true,items:[
    {id:"juegos",label:"Zona de Retos",icon:'M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'},
    {id:"tienda",label:"Tienda de Recompensas",icon:'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4'},
  ]},
  {group:"Tu progreso",items:[
    {id:"logros",label:"Logros",icon:'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z'},
    {id:"certificados",label:"Certificados",icon:'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z'},
  ]},
  {group:"Herramientas",collapsible:true,items:[
    {id:"ficha-obra",label:"Ficha de Obra",icon:'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4'},
    {id:"checklist",label:"Checklist de Obra",icon:'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4'},
    {id:"calculadora",label:"Calc. Materiales",icon:'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z'},
    {id:"honorarios",label:"Calc. Honorarios",icon:'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z'},
    {id:"presupuesto",label:"Calc. Presupuesto",icon:'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2'},
    {id:"conversor",label:"Conversor de Unidades",icon:'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15'},
    {id:"normativas",label:"Guía Normativas",icon:'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z'},
  ]},
  {group:"Comunidad",collapsible:true,items:[
    {id:"foro",label:"Foro",icon:'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z'},
    {id:"directorio",label:"Directorio VIP",icon:'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'},
    {id:"canal",label:"Canal Privado",icon:'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z'},
  ]},
  {group:"Mi cuenta",items:[
    {id:"mi-perfil",label:"Mi Perfil",icon:'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'},
    {id:"suscripcion",label:"Suscripción",icon:'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z'},
    {id:"configuracion",label:"Configuración",icon:'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z'},
  ]},
];

function sbGroupKey(g){return 'imdac_sb_'+g.group.toLowerCase().replace(/[^a-z0-9]+/g,'-');}
function sbGroupOpen(g){
  if(!g.collapsible)return true;
  try{return localStorage.getItem(sbGroupKey(g))==='1';}catch(e){return false;}
}
function toggleSbGroup(groupName){
  const g=NAV.find(x=>x.group===groupName);
  if(!g||!g.collapsible)return;
  const el=document.querySelector(`.sb-group[data-group="${groupName}"]`);
  if(!el)return;
  const abierto=!el.classList.contains('collapsed');
  el.classList.toggle('collapsed',abierto);
  try{localStorage.setItem(sbGroupKey(g),abierto?'0':'1');}catch(e){}
}
function renderSidebar(){
  const nav=document.getElementById('sb-nav');
  nav.innerHTML=NAV.map(g=>{
    const abierto=sbGroupOpen(g);
    const titulo=g.collapsible
      ?`<div class="sb-group-t sb-group-t-toggle" onclick="toggleSbGroup('${g.group}')">${g.group}<svg class="sb-group-arrow" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg></div>`
      :`<div class="sb-group-t">${g.group}</div>`;
    return `<div class="sb-group${g.collapsible&&!abierto?' collapsed':''}" data-group="${g.group}">
      ${titulo}
      <div class="sb-group-items">
      ${g.items.map(it=>`
        <div class="sb-item" data-sec="${it.id}" onclick="go('${it.id}')">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${it.icon}"/></svg>
          ${it.label}
        </div>`).join('')}
      </div>
    </div>`;
  }).join('');
  renderMobNav();
}

/* Barra inferior (móvil). Cuatro destinos reales más "Más", que abre el drawer
   con las 17 secciones: cuatro huecos no dan para los cuatro grupos del menú.
   Los iconos salen de NAV para no tener dos copias que se desincronicen. */
const MOB_NAV=['inicio','biblioteca','webinar','material'];
const MOB_LABEL={inicio:'Inicio',biblioteca:'Cursos',webinar:'En vivo',material:'Material'};
function navItem(sec){for(const g of NAV)for(const it of g.items)if(it.id===sec)return it;return null;}
function renderMobNav(){
  const el=document.getElementById('mob-nav');
  if(!el)return;
  const item=it=>{
    const lb=MOB_LABEL[it.id]||it.label;
    return `<button class="mob-item" data-sec="${it.id}" onclick="go('${it.id}')" aria-label="${lb}">
      <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${it.icon}"/></svg>
      <span>${lb}</span></button>`;
  };
  el.innerHTML=MOB_NAV.map(id=>{const it=navItem(id);return it?item(it):'';}).join('')+
    `<button class="mob-item" id="mob-more" onclick="toggleSidebar(true)"
       aria-label="Ver todas las secciones" aria-controls="sidebar" aria-expanded="false">
      <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
      <span>Más</span></button>`;
}

/* ====== 4. ROUTER ====== */
let currentSection="inicio";
const MEMBER_ONLY_SECTIONS=new Set([]);
/* Sin historial, el boton atras de Android sale de la app desde cualquier
   seccion: con la barra inferior eso es un callejon sin salida. El hash tambien
   hace que los accesos directos del manifest lleguen a su seccion. */
function hashActual(){
  try{ return decodeURIComponent(String(location.hash||'').replace(/^#/,'')); }
  catch(e){ return ''; }
}
function seccionInicial(){
  const h=hashActual();
  const query=new URLSearchParams(location.search);
  if(location.origin===IMDAC.sitioOficial &&
     (/^\/suscripcion(?:\/index\.html|\/)?$/.test(location.pathname) || query.get('destino')==='suscripcion' ||
      (location.pathname.startsWith('/membresia') && query.has('pago')))) return 'suscripcion';
  return (h && (navItem(h)||h==='perfil')) ? h : 'inicio';
}

function actualizarRutaClub(sec, reemplazar=false){
  const url=new URL(location.href);
  if(url.origin===IMDAC.sitioOficial){
    url.pathname=sec==='suscripcion'?'/suscripcion':'/panelvip';
    url.hash=sec==='inicio'||sec==='suscripcion'?'':sec;
    ['destino','registro','acceso'].forEach(param=>url.searchParams.delete(param));
  }else{
    url.hash=sec;
  }
  if(url.href!==location.href) history[reemplazar?'replaceState':'pushState'](null,'',url);
}

function mostrarRutaAcceso(registro=false){
  if(location.origin!==IMDAC.sitioOficial) return;
  const url=new URL(location.href);
  if(seccionInicial()==='suscripcion') url.searchParams.set('destino','suscripcion');
  if(registro) url.searchParams.set('registro','1');
  url.pathname='/auth';
  if(url.href!==location.href) history.replaceState(null,'',url);
}

function restaurarSeccion(){
  if(!CURRENT_USER || LOADING || hashActual().startsWith('prueba/')) return;
  const sec=seccionInicial();
  if(sec!==currentSection || document.getElementById('perfil-drawer-bg')?.classList.contains('open')){
    go(sec,{actualizarUrl:false});
  }
}
window.addEventListener('popstate',restaurarSeccion);
window.addEventListener('hashchange',restaurarSeccion);

// Seleccionar un curso de prueba se resuelve con una ruta hash real en lugar
// de depender de un handler inline de la tarjeta. El enlace funciona como un
// enlace normal del navegador y después abre la confirmación correspondiente.
window.addEventListener('hashchange',()=>{
  const hash=hashActual();
  if(!hash.startsWith('prueba/'))return;
  const encodedId=hash.slice('prueba/'.length);
  if(!encodedId)return;
  try{
    const cursoId=decodeURIComponent(encodedId);
    actualizarRutaClub('biblioteca',true);
    confirmarCursoPrueba(cursoId);
  }catch(e){toast('No se pudo seleccionar este curso',{type:'err'});}
});

function go(sec,{actualizarUrl=true,reemplazar=false}={}){
  if(sec==='perfil'){
    // "Mi Perfil" ya no navega a una página completa: abre un panel sobre
    // la página actual (como el panel VIP de referencia). Si todavía no
    // hay nada pintado detrás (carga directa en #perfil), se pinta Inicio
    // primero para que el panel no flote sobre un fondo vacío.
    if(!currentSection || currentSection==='perfil' || !document.querySelector('#content .section')){
      currentSection='inicio';
      renderSection('inicio');
    }
    abrirPerfilDrawer('resumen');
    if(actualizarUrl) actualizarRutaClub('perfil',reemplazar);
    document.querySelectorAll('.sb-item').forEach(e=>e.classList.toggle('active',e.dataset.sec==='perfil'));
    document.querySelectorAll('.mob-item').forEach(e=>e.classList.toggle('active',e.dataset.sec==='perfil'));
    if(window.innerWidth<=1100) toggleSidebar(false);
    return;
  }
  if(!LOADING&&MEMBER_ONLY_SECTIONS.has(sec)&&!_tieneAcceso()){
    renderPaywall('Esta sección es exclusiva para miembros. Puedes seguir explorando cursos, temarios y materiales.');
    return;
  }
  document.getElementById('perfil-drawer-bg')?.classList.remove('open');
  currentSection=sec;
  if(actualizarUrl) actualizarRutaClub(sec,reemplazar);
  document.querySelectorAll('.sb-item').forEach(e=>e.classList.toggle('active',e.dataset.sec===sec));
  document.querySelectorAll('.mob-item').forEach(e=>e.classList.toggle('active',e.dataset.sec===sec));
  const grupoActivo=NAV.find(g=>g.collapsible&&g.items.some(it=>it.id===sec));
  if(grupoActivo){
    const el=document.querySelector(`.sb-group[data-group="${grupoActivo.group}"]`);
    if(el&&el.classList.contains('collapsed')){el.classList.remove('collapsed');try{localStorage.setItem(sbGroupKey(grupoActivo),'1');}catch(e){}}
  }
  if(window.innerWidth<=1100) toggleSidebar(false);
  renderSection(sec);
  document.getElementById('content').scrollTop=0;
  window.scrollTo(0,0);
  imdacTrack(navLabel(sec)||sec);
}

function renderSection(sec){
  const c=document.getElementById('content');
  const R={
    inicio:renderInicio, biblioteca:renderBiblioteca, webinar:renderWebinar,
    material:renderMaterial, noticias:renderNoticias, foro:renderForo, juegos:renderJuegos, tienda:renderTienda,
    'ficha-obra':renderFichaObra, checklist:renderChecklist, calculadora:renderCalculadora, honorarios:renderHonorarios, presupuesto:renderPresupuesto, conversor:renderConversor,
    normativas:renderNormativas, canal:renderCanal, directorio:renderDirectorio,
    suscripcion:renderSuscripcion,
    logros:renderLogros, certificados:renderCertificados, configuracion:renderConfig, terminos:renderTerminos, privacidad:renderPrivacidad,
    'mi-perfil':renderPerfilPagina
  };
  const cr = sec==='inicio'?'':crumbs(navLabel(sec));
  c.innerHTML = `<div class="section active">${cr}${(R[sec]||renderInicio)()}</div>`;
  if(sec==='inicio'){ startCountdown(); initNewsCarousel(); }
  if(sec==='juegos'){ cargarProgresoMisiones(); }
  if(sec==='tienda') cargarTienda();
  if(sec==='mi-perfil') cargarPerfilDatos();
}
let _newsRAF=null;
function initNewsCarousel(){
  if(_newsRAF){cancelAnimationFrame(_newsRAF);_newsRAF=null;}
  const el=document.querySelector('.news-carousel');
  if(!el)return;
  let pausa=false;
  el.addEventListener('mouseenter',()=>pausa=true);
  el.addEventListener('mouseleave',()=>pausa=false);
  el.addEventListener('touchstart',()=>pausa=true,{passive:true});
  el.addEventListener('touchend',()=>setTimeout(()=>pausa=false,2500),{passive:true});
  const VEL=0.35; // px por frame a 60fps — lento y fluido
  let last=performance.now();
  let pos=el.scrollLeft||0;
  function step(now){
    const c=document.querySelector('.news-carousel');
    if(!c){_newsRAF=null;return;}
    const dt=Math.min(now-last,50); last=now;
    const half=c.scrollWidth/2;
    if(!pausa&&half>1){
      pos+=VEL*(dt/16.67);
      if(pos>=half)pos-=half;   // reinicio invisible (la 2ª mitad es idéntica)
      c.scrollLeft=pos;
    }else{ pos=c.scrollLeft; }   // si pausado/arrastrando, continúa desde ahí
    _newsRAF=requestAnimationFrame(step);
  }
  _newsRAF=requestAnimationFrame(step);
}
function navLabel(sec){const it=navItem(sec);return it?it.label:'';}
function crumbs(cur){return `<div class="crumbs"><a onclick="go('inicio')">Inicio</a><span class="sep">›</span><span class="cur">${cur}</span></div>`;}

/* ====== 5. SECCIONES ====== */
function firstName(){const n=CURRENT_USER?.displayName||CURRENT_USER?.email||'Miembro';return n.split(' ')[0].split('@')[0];}
function saludo(){const h=new Date().getHours();return h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';}

/* Un solo orden, el del campo `order`, igual para todo el mundo.

   Antes habia dos, y el que veia un socio dependia de la edad de su cuenta: se
   ordenaba por dias que faltaban de goteo, asi que a los 118 dias nada quedaba
   bloqueado, el comparador devolvia 0 para todos y el catalogo se quedaba en el
   orden interno de Firestore, que es arbitrario. Tres socios distintos veian
   tres catalogos distintos y ninguno era el que nadie habia decidido.

   Se quita tambien el "mas avanzado primero": ordenaba por progreso, que es otra
   forma de que cada socio vea una cosa. Si algun dia se quiere una fila de
   "continuar donde lo dejaste", va como seccion propia, no reordenando el
   catalogo entero por debajo.

   El desempate alfabetico solo entra si dos cursos comparten `order`, que con la
   numeracion de 10 en 10 no deberia pasar. */
function ordenarCursos(arr){
  return arr.slice().sort((a,b)=>
    (Number(a.order||0)-Number(b.order||0))
    || String(a.titulo||'').localeCompare(String(b.titulo||''),'es'));
}
/* Para el curso que se está retomando: en qué clase va y cuál sigue.
   Mismo cálculo que ya usaba courseCard (prog/100*clases), para no inventar
   un segundo criterio de "en qué clase vas" que pueda desincronizarse. */
function proximaLeccion(c,prog){
  const total=c.clases||(c.listaClases||[]).length||0;
  if(!total)return{idx:0,total:0,actual:null,siguiente:null};
  const idx=Math.max(1,Math.min(total,Math.ceil(prog/100*total)));
  const lista=c.listaClases||[];
  const actual=lista[idx-1]?.titulo||`Clase ${idx}`;
  const siguiente=prog>=100?'Obtén tu certificado':(lista[idx]?.titulo||(idx<total?`Clase ${idx+1}`:'Obtén tu certificado'));
  return{idx,total,actual,siguiente};
}
function dsStat(label,val){return `<div class="ds-stat"><b>${val}</b><span>${label}</span></div>`;}
function quickItem(sec,label,icon){return `<div class="quick-item" onclick="go('${sec}')"><div class="qi"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${icon}"/></svg></div><span>${label}</span></div>`;}
function homeStat(icon,value,label,detail){return `<div class="home-stat"><span class="home-stat-icon">${icon}</span><b>${value}</b><strong>${label}</strong><small>${detail}</small></div>`;}
function homeQuickItem(sec,label,detail,icon){return `<button type="button" class="home-quick-item" onclick="go('${sec}')"><span class="home-quick-icon"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${icon}"/></svg></span><span class="home-quick-copy"><b>${label}</b><small>${detail}</small></span><span class="home-quick-arrow">→</span></button>`;}
const IMG_POR_TIPO={
  Materiales:'photo-1517581177682-a085bb7ffb15',
  Estructuras:'photo-1541976590-713941681591',
  Cimentación:'photo-1541888946425-d81bb19240f5',
  Obra:'photo-1621905251189-08b45d6a269e',
  Instalaciones:'photo-1581092921461-eab62e97a780',
  Seguridad:'photo-1504307651254-35680f356dfd',
  Diseño:'photo-1503387762-592deb58ef4e',
  Sustentabilidad:'photo-1486406146926-c627a92ad1ab',
  Costos:'photo-1504917595217-d4dc5ebe6122',
  Normativa:'photo-1486406146926-c627a92ad1ab',
  Topografía:'photo-1448630360428-65456885c650',
  Acabados:'photo-1562259949-e8e7689d7828',
  Maquinaria:'photo-1591955506264-3f5a6834570a',
  Planeación:'photo-1503387762-592deb58ef4e',
  Albañilería:'photo-1517581177682-a085bb7ffb15',
  Impermeabilización:'photo-1455165814004-1126a7199f9b',
  Calidad:'photo-1600585152220-90363fe7e115',
  Construcción:'photo-1455165814004-1126a7199f9b',
  _default:'photo-1621905251189-08b45d6a269e',
};
const DATOS_CURIOSOS=[
  ['Materiales','Dato IMDAC','El concreto no se seca: fragua.','Su resistencia aumenta por una reacción química entre el cemento y el agua.','Respeta los tiempos de curado antes de retirar la cimbra: desencofrar antes de tiempo compromete la resistencia final.'],
  ['Estructuras','Sabías que','Acero y concreto se complementan.','El concreto responde muy bien a compresión y el acero ayuda a resistir la tracción.','Verifica que el armado especificado en planos se instale tal cual: la posición del acero define dónde trabaja mejor cada material.'],
  ['Cimentación','Buena práctica','Una cimentación se define con el terreno, no con una suposición.','El estudio de mecánica de suelos permite elegir una solución más segura y eficiente.','Solicita siempre el estudio de mecánica de suelos antes de definir el tipo de cimentación, aunque el proyecto parezca sencillo.'],
  ['Obra','Tip IMDAC','La bitácora de obra protege las decisiones importantes.','Registrar acuerdos, avances y cambios da trazabilidad al proyecto.','Anota en bitácora cualquier cambio acordado de palabra el mismo día: lo que no se registra, después es difícil de comprobar.'],
  ['Instalaciones','Dato IMDAC','Coordinar instalaciones antes de colar evita retrabajos.','Una revisión previa evita perforaciones innecesarias en elementos ya terminados.','Cruza los planos de instalaciones con el de estructura antes de colar, no durante la obra.'],
  ['Seguridad','En obra','El orden también es seguridad.','Mantener circulaciones despejadas reduce riesgos y hace más eficiente el trabajo.','Dedica unos minutos al final del día a despejar pasillos y zonas de tránsito: cuesta poco y evita accidentes.'],
  ['Diseño','Tip IMDAC','La orientación también construye confort.','Estudiar sol, viento y sombra desde el diseño mejora el desempeño de un espacio.','Antes de fijar la orientación final, revisa la trayectoria solar del sitio en las distintas estaciones del año.'],
  ['Sustentabilidad','Para tu proyecto','Diseñar con el clima reduce la demanda energética.','La envolvente, la orientación y la ventilación natural importan desde el inicio.','Define la orientación y el tipo de envolvente desde el anteproyecto, no como un ajuste de último momento.'],
  ['Estructuras','Dato IMDAC','Una viga no trabaja sola.','Su comportamiento depende de cómo se conecta con columnas, losas y apoyos.','Verifica siempre cómo llega la carga de una viga a sus apoyos antes de modificar su sección.'],
  ['Materiales','En obra','Curar el concreto es tan importante como colocarlo.','Conservar la humedad adecuada durante los primeros días favorece su resistencia.','Mantén húmedo el concreto los primeros 7 días con riego o membranas de curado, según el clima de la zona.'],
  ['Costos','Buena práctica','Medir antes de comprar ayuda a cuidar el presupuesto.','Las cuantificaciones actualizadas permiten anticipar faltantes y desperdicios.','Actualiza tus cuantificaciones cada vez que cambie el proyecto, no solo al armar el presupuesto inicial.'],
  ['Normativa','Dato IMDAC','La normativa también es una herramienta de diseño.','Revisarla desde el anteproyecto ayuda a tomar decisiones con mayor certeza.','Consulta la normativa aplicable desde el anteproyecto, no hasta que llegue el momento del trámite.'],
  ['Topografía','Tip IMDAC','Una buena nivelación evita sorpresas en la obra.','Las cotas correctas ordenan excavaciones, pendientes y el desplante del proyecto.','Verifica niveles y bancos de referencia antes de trazar ejes: un error aquí se arrastra a toda la obra.'],
  ['Acabados','Detalle constructivo','Las muestras previas evitan diferencias al final.','Validar color, textura y colocación antes de ejecutar reduce correcciones.','Pide siempre una muestra física en obra antes de aprobar un acabado elegido solo por catálogo o imagen.'],
  ['Maquinaria','En obra','Planear el acceso de maquinaria también es construir.','Las rutas de entrada y maniobra deben definirse antes de que inicien los trabajos.','Define rutas de acceso y zonas de maniobra de maquinaria en el programa de obra, no el día que llega el equipo.'],
  ['Planeación','Dato IMDAC','Un programa de obra convierte tareas en decisiones.','Secuenciar actividades permite identificar dependencias y tiempos críticos.','Arma el programa de obra identificando primero qué actividades dependen de otras, no solo las fechas que te gustaría cumplir.'],
  ['Albañilería','Buena práctica','La modulación mejora el resultado y reduce cortes.','Planear medidas desde el diseño ayuda a aprovechar mejor los materiales.','Ajusta ejes y medidas del proyecto a módulos completos de block o tabique antes de iniciar el trazo.'],
  ['Impermeabilización','Tip IMDAC','El agua siempre encuentra el detalle débil.','Revisar pendientes, bajadas y encuentros es clave antes de impermeabilizar.','Revisa primero pretiles, bajadas pluviales y encuentros de muro: ahí empiezan la mayoría de las filtraciones.'],
  ['Diseño','Para tu proyecto','La luz natural requiere control, no solo apertura.','Aleros, orientación y protecciones ayudan a aprovecharla sin sobrecalentar el espacio.','Diseña las protecciones solares junto con las aberturas, no después de notar que un espacio se sobrecalienta.'],
  ['Estructuras','Sabías que','Las juntas permiten que los materiales se muevan.','Atender dilataciones y cambios de material previene fisuras no deseadas.','Ubica las juntas constructivas donde cambian materiales o geometría, y respeta el ancho que marca el proyecto.'],
  ['Instalaciones','En obra','Las pruebas de presión deben hacerse antes de cerrar muros.','Comprobar la red a tiempo evita abrir acabados para corregir fugas.','Haz la prueba de presión de la red hidráulica antes de cerrar muros o colar firmes, con el instalador presente.'],
  ['Costos','Dato IMDAC','El desperdicio tiene costo aunque no aparezca en el plano.','Almacenamiento, cortes y logística influyen directamente en el presupuesto real.','Incluye un porcentaje de desperdicio realista en tus cuantificaciones según el material y el método de corte.'],
  ['Seguridad','Buena práctica','El equipo de protección es parte del sistema de trabajo.','Casco, calzado y señalización reducen riesgos cuando se usan correctamente.','Verifica que el equipo de protección se use bien, no solo que esté disponible en obra.'],
  ['Materiales','Sabías que','El acero necesita recubrimiento para mantenerse protegido.','La separación adecuada frente al exterior ayuda a evitar problemas de corrosión.','Respeta los recubrimientos mínimos de proyecto, en especial en elementos expuestos a la intemperie.'],
  ['Sustentabilidad','Tip IMDAC','Reutilizar materiales empieza desde la planeación.','Separar residuos en obra permite recuperar recursos y disminuir desperdicio.','Separa escombro, metal y madera desde que se generan, no hasta que la obra esté por terminar.'],
  ['Cimentación','En obra','Excavar de más no siempre es una solución.','Los niveles y taludes deben respetar el proyecto y las condiciones del terreno.','Define a detalle niveles de desplante y taludes antes de excavar, y ajusta si el terreno cambia en obra.'],
  ['Calidad','Dato IMDAC','Revisar por etapas es más eficiente que corregir al final.','Los puntos de control ayudan a detectar errores cuando aún son sencillos de resolver.','Establece puntos de control por etapa —armado, cimbra, colado— antes de avanzar a la siguiente.'],
  ['Acabados','Detalle constructivo','La preparación de la superficie define el acabado.','Limpieza, nivelación y sellado tienen impacto directo en el resultado final.','No te saltes la preparación de superficie aunque el acabado parezca sencillo: ahí está la mitad del resultado.'],
  ['Planeación','Para tu proyecto','Comprar con anticipación protege el calendario.','Identificar materiales de entrega lenta evita retrasos cuando la obra ya los necesita.','Identifica en el programa qué materiales tienen tiempos de entrega largos y ponlos primero en tu lista de compras.'],
  ['Construcción','Hoy','Cada obra combina técnica, coordinación y oficio.','Las mejores decisiones nacen de revisar el proyecto completo antes de ejecutar.','Antes de ejecutar, dedica tiempo a revisar el proyecto completo: la mejor decisión en obra suele tomarse antes de empezar.']
/* Fotos fijas de Unsplash por categoría (en vez de loremflickr, que entrega
   una imagen distinta en cada carga y además ha mostrado caídas). Se repiten
   entre categorías afines a propósito: mejor una docena de fotos reales y
   consistentes que treinta huecos grises esperando un servicio externo. */
].map((dato,i)=>({idx:i,tipo:dato[0],tag:dato[1],titulo:dato[2],texto:dato[3],consejo:dato[4],img:`https://images.unsplash.com/${IMG_POR_TIPO[dato[0]]||IMG_POR_TIPO._default}?w=1200&q=75&auto=format&fit=crop&ixlib=rb-4.0.3`}));
function datosParaDescubrir(){
  const grupoDiario=Math.floor(Date.now()/86400000)%Math.ceil(DATOS_CURIOSOS.length/6);
  return Array.from({length:6},(_,i)=>DATOS_CURIOSOS[(grupoDiario*6+i)%DATOS_CURIOSOS.length]);
}
function discoverCard(d,featured=false){
  return `<article class="discover-card ${featured?'featured':''}">
    <img src="${escHtml(d.img)}" alt="" loading="lazy">
    <div class="discover-card-body"><div class="discover-chips"><span>${escHtml(d.tipo)}</span><span>${escHtml(d.tag)}</span></div><h4>${escHtml(d.titulo)}</h4><p>${escHtml(d.texto)}</p><button class="discover-more" onclick="abrirDato(${d.idx})">Descubrir más <b>→</b></button></div>
  </article>`;
}
/* "Descubrir más" abre el dato completo en el modal genérico de la app
   (el mismo de #modal / modal-content que usa, p. ej., la guía de instalación),
   en vez de un link muerto — estos datos son propios, no apuntan a nada externo. */
function abrirDato(idx){
  const d=DATOS_CURIOSOS[idx];
  if(!d)return;
  document.getElementById('modal-content').innerHTML=`<div class="modal-body dato-modal">
    <div class="dm-head">
      <div class="dm-icon"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg></div>
      <div class="dm-head-text"><h3>${escHtml(d.titulo)}</h3><div class="dm-meta">${escHtml(d.tipo)} · ${escHtml(d.tag)}</div></div>
      <button class="modal-x dm-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    </div>
    <p class="dm-body">${escHtml(d.texto)}</p>
    ${d.consejo?`<div class="dm-tip"><b>Consejo práctico:</b> ${escHtml(d.consejo)}</div>`:''}
    <div class="dm-foot"><button class="dm-close-btn" onclick="closeModal()">Cerrar</button></div>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function renderDescubre(){
  const items=datosParaDescubrir();
  return `<section class="discover-module"><div class="discover-head"><div><h3>Descubre algo nuevo hoy <span>HOY</span></h3><p>Datos, técnicas y curiosidades del mundo de la arquitectura y la construcción.</p></div></div>
    <div class="discover-layout">${items.map((d,i)=>discoverCard(d,i===0)).join('')}</div>
  </section>`;
}
function renderInicio(){
  if(LOADING)return skelInicio();
  const cursosOrd=ordenarCursos(DATA.cursos);
  const cursos=cursosOrd.slice(0,4);
  const enProgList=cursosOrd.filter(c=>{const p=DATA.progresos[c.id]||0;return p>0&&p<100;});
  const enProg=enProgList.length;
  const comp=cursosOrd.filter(c=>(DATA.progresos[c.id]||0)>=100).length;
  const member=_tieneAcceso();
  // La tarjeta de inicio debe abrir TU curso de prueba, no el primero del
  // catalogo por "order" (ese casi siempre es el curso de entrada legado,
  // que para un socio sin membresia esta bloqueado por completo). Si ya
  // tiene avance en algo se respeta eso; si no, se prioriza su propio
  // cursoPrueba antes de caer al primero del catalogo.
  const cursoDePrueba=!member&&DATA.cursoPrueba?cursosOrd.find(c=>c.id===DATA.cursoPrueba):null;
  const continuo=enProgList[0]||cursoDePrueba||cursosOrd[0]||null;
  const prog=continuo&&member?(DATA.progresos[continuo.id]||0):0;
  const lec=continuo?proximaLeccion(continuo,prog):null;
  const w=DATA.webinars[0];
  const totalClases=cursosOrd.reduce((sum,c)=>sum+Number(c.clases||(c.listaClases||[]).length||0),0);
  const clasesTerminadas=cursosOrd.reduce((sum,c)=>{
    const total=Number(c.clases||(c.listaClases||[]).length||0);
    return sum+Math.round(total*Math.min(100,Math.max(0,Number(DATA.progresos[c.id]||0)))/100);
  },0);
  const progresoGeneral=totalClases?Math.round(clasesTerminadas/totalClases*100):0;
  // El argumento queda serializado para que un identificador válido con
  // apóstrofe no rompa los botones inline de continuar o ver temario.
  const courseArg=continuo?escHtml(JSON.stringify(String(continuo.id||''))):'';
  const courseTitle=continuo?escHtml(continuo.titulo):'';
  const courseImage=continuo?driveImg(continuo.img,1400):'assets/cursos/curso-01.jpg';
  // JSON.stringify conserva la URL como una cadena CSS aunque incluya
  // paréntesis o caracteres especiales; escHtml protege el atributo HTML.
  const courseImageStyle=escHtml(`url(${JSON.stringify(courseImage)})`);
  const nextTitle=continuo&&lec&&lec.total
    ?(member?escHtml(lec.actual||`Clase ${lec.idx}`):'Elige tu curso de prueba')
    :(member?'Explora el catálogo IMDAC':'Activa tu primera experiencia');
  const nextCopy=continuo&&lec&&lec.total
    ?(member?`Siguiente: ${escHtml(lec.siguiente||'Continúa avanzando')}`:'Verás todas sus clases excepto la última.')
    :(member?'Encuentra una ruta que se adapte a tus objetivos.':'Conoce los cursos y elige una prueba gratuita.');
  const coins=Number(DATA.monedas)||0;
  const streak=rachaSemanas();
  const discovery=datosParaDescubrir().slice(0,3);
  const goalDone=[prog>0,comp>0].filter(Boolean).length;
  const objective=(done,text)=>`<li class="${done?'done':''}"><i>${done?'✓':'○'}</i><span>${text}</span></li>`;
  const eventDate=w&&w.fechaISO?new Date(w.fechaISO).toLocaleDateString('es-MX',{weekday:'short',day:'numeric',month:'short'}):'Por anunciar';
  return `<div class="command-dashboard">
    <main class="command-main">
      <section class="command-welcome" style="--command-welcome:url('assets/dashboard/welcome-building.png')"><div><span>BIENVENIDO AL CLUB</span><h1>Hola, <em>${escHtml(firstName())}</em>.</h1><p>${member?'Sigue aprendiendo, completa retos y avanza en tu ruta profesional.':'Explora cursos, retos y recursos para construir tu próxima meta profesional.'}</p></div><button type="button" onclick="go('suscripcion')">♛ Membresía VIP</button></section>
      ${continuo?`<section class="command-course" style="--command-course:url('assets/dashboard/course-architecture.png')"><div class="command-course-preview" style="--command-preview:${courseImageStyle}"><span>▶</span></div><div class="command-course-copy"><b>${member&&prog>0?'CURSO EN PROGRESO':(cursoDePrueba?'TU PRUEBA GRATUITA':'CURSO RECOMENDADO')}</b><h2>${courseTitle}</h2><p>${escHtml(continuo.desc||'Aprende con contenido práctico, claro y aplicable a proyectos reales.')}</p><div class="command-progress-label"><span>${lec&&lec.total?`Clase ${lec.idx} de ${lec.total}`:'Listo para empezar'}</span><strong>${prog}%</strong></div><div class="command-progress"><i style="width:${prog}%"></i></div><div class="command-next"><span>▣</span><div><small>PRÓXIMA CLASE</small><b>${nextTitle}</b></div></div><div class="command-actions"><button type="button" onclick="openCurso(${courseArg})">▶ ${member&&prog>0?'Continuar curso':'Ver curso'}</button>${continuo.hasSyllabus?`<button type="button" class="ghost" onclick="abrirTemario(${courseArg})">☷ Ver temario</button>`:''}</div></div></section>`:`<section class="command-course command-empty"><div><b>CATÁLOGO IMDAC</b><h2>Tu próxima ruta empieza aquí.</h2><p>Encuentra cursos y recursos creados para la arquitectura y construcción.</p><button type="button" onclick="go('biblioteca')">Explorar cursos →</button></div></section>`}
      <nav class="command-quick" aria-label="Accesos rápidos"><span>Accesos<br>rápidos</span><button onclick="go('biblioteca')">▰ Mis cursos</button><button onclick="go('webinar')">▣ Clases en vivo</button><button onclick="go('material')">▤ Material PDF</button><button onclick="go('foro')">▢ Foro</button><button onclick="go('directorio')">♧ Comunidad VIP</button></nav>
      <section class="command-ecosystem"><div class="command-eco-intro"><h2>Tu ecosistema<br>de retos y recompensas</h2><p>Aumenta tu nivel, gana monedas, desbloquea insignias y canjea beneficios exclusivos.</p></div><button onclick="go('juegos')"><img class="eco-icon" src="assets/dashboard/mini-trofeo.png" alt=""><b>Retos</b><small>Practica y avanza</small><span>Ver retos →</span></button><button onclick="go('tienda')"><img class="eco-icon" src="assets/dashboard/mini-monedas.png" alt=""><b>${coins.toLocaleString('es-MX')}</b><small>Monedas IMDAC</small><span>Canjear →</span></button><button onclick="go('tienda')"><img class="eco-icon" src="assets/dashboard/mini-bolsa.png" alt=""><b>Tienda</b><small>Recompensas</small><span>Explorar →</span></button><button onclick="go('logros')"><img class="eco-icon" src="assets/dashboard/mini-medalla.png" alt=""><b>${comp}</b><small>Insignias y logros</small><span>Ver todas →</span></button><div class="command-eco-crown"><img src="assets/dashboard/crown-flourish.png" alt=""></div></section>
      <section class="command-recommend"><div class="command-section-heading"><div><span>RECOMENDACIONES PARA TI</span><h2>Continúa construyendo tu camino.</h2></div><button onclick="go('biblioteca')">Ver más contenidos →</button></div><div class="command-discovery">${discovery.map(d=>`<button type="button" onclick="abrirDato(${Number(d.idx)})" style="--discover-img:url('${escHtml(d.img||'assets/cursos/curso-01.jpg')}')"><div></div><small>${escHtml(d.tag||'NUEVO HOY')}</small><b>${escHtml(d.titulo)}</b><span>${escHtml(d.texto||'Recurso para seguir aprendiendo.')}</span></button>`).join('')}</div></section>
    </main>
    <aside class="command-side">
      <section class="command-panel command-objectives"><div class="command-panel-head"><h2>◎ Tus objetivos de esta semana</h2><span>${goalDone} de 3 completados</span></div><ul>${objective(prog>0,'Continuar tu curso')}${objective(comp>0,'Completar un curso')}${objective(false,'Participar en un reto')}</ul><div class="command-objective-bar"><span><i style="width:${Math.max(10,goalDone/3*100)}%"></i></span><b>${Math.round(goalDone/3*100)}%</b></div></section>
      <section class="command-panel command-classes"><div class="command-panel-head"><h2>▣ Próximas clases</h2><button onclick="go('webinar')">Ver calendario →</button></div><div class="command-class-row"><time>${escHtml(eventDate)}</time><p><b>${escHtml(w?w.titulo:'Próxima sesión por anunciar')}</b><span>${w?'Consulta la información en clases en vivo.':'Muy pronto habrá nuevas fechas.'}</span></p></div><div class="command-class-row"><time>${lec&&lec.total?`CLASE ${lec.idx}`:'RUTA'}</time><p><b>${nextTitle}</b><span>Continúa desde donde te quedaste.</span></p></div></section>
      <section class="command-panel command-metrics"><div class="command-panel-head"><h2>▥ Tus métricas clave</h2><button onclick="go('logros')">Ver todo →</button></div><div><article><b>${DATA.cursos.length}</b><span>Cursos activos</span></article><article><b>${enProg}</b><span>En progreso</span></article><article><b>${comp}</b><span>Certificados</span></article><article><b>${coins.toLocaleString('es-MX')}</b><span>Monedas</span></article></div></section>
      <section class="command-community"><div><span>♧</span><h2>IMDAC Comunidad VIP</h2><p>Conecta, comparte avances y resuelve dudas con otros profesionales.</p><small>${streak?`${streak} semana${streak===1?'':'s'} de racha`:'Tu ruta comienza hoy'}</small></div><button onclick="go('foro')">Ir al foro →</button></section>
    </aside>
  </div>`;
}
function emptyMini(t){return `<div class="empty" style="grid-column:1/-1"><b>${t}</b></div>`;}

/* ¿Este curso regala alguna clase? Se pregunta al catalogo, que ya trae el
   isPreview calculado por el backend (access.js:lessonIsPreview). Antes la
   etiqueta "Primera clase gratis" estaba escrita a mano en las diez tarjetas:
   era cierta cuando se regalaba la primera clase de cada curso, y dejo de serlo
   en cuanto la clase gratis pasa a ser solo la del curso de entrada. */
function cursoRegalaClase(c){
  return (c.listaClases||[]).some(l=>l.isPreview===true);
}
function cursoEsPruebaGratuita(c){return c?.esPruebaGratuita===true||String(c?.esPruebaGratuita||'').toLowerCase()==='true';}
function hayClaseGratis(){
  return (DATA.cursos||[]).some(cursoRegalaClase);
}
function courseCard(c){
  const prog=DATA.progresos[c.id]||0;
  const member=_tieneAcceso();
  const schedule=dripStatus(c);
  // La prueba es un enlace real (no un clic inline) para que toda la tarjeta,
  // incluido el texto rojo, active la selección de forma fiable.
  const isTrialChoice=_eligiendoCursoPrueba;
  const tag=isTrialChoice?'a':'div';
  const trialAttr=isTrialChoice
    ?` href="${escHtml(location.pathname+location.search)}#prueba/${encodeURIComponent(String(c.id))}"`
    :` onclick='openCurso(${JSON.stringify(c.id)})'`;
  const esMiPrueba=!member&&String(DATA.cursoPrueba||'')===String(c.id||'');
  // puedeGuardarProgreso(c.id) sería lo ideal, pero courseCard se llama antes
  // de que exista DATA.clasesHechas[id]; el criterio es el mismo: miembro, o
  // tu propio curso de prueba.
  const puedeVerProgreso=member||esMiPrueba;
  const badge=schedule.locked
    ?`<span class="cc-badge cc-badge-lock">🔒 Se desbloquea en ${schedule.dias} día${schedule.dias===1?'':'s'}</span>`
    :(puedeVerProgreso&&prog>0?`<span class="cc-badge cc-badge-prog">${prog}%</span>`
    :(!member&&cursoRegalaClase(c)?`<span class="cc-badge cc-badge-free">${esMiPrueba?'Tu prueba gratuita':(cursoEsPruebaGratuita(c)?'Prueba gratuita':'Primera clase gratis')}</span>`:''));
  const showPlay=!schedule.locked&&prog>0&&puedeVerProgreso;
  const ctaTxt=isTrialChoice?'Elegir →':(schedule.locked?'Bloqueado':(prog>0?'Continuar':'Ver curso'));
  const instr=String(c.instructor||'').trim()||'Equipo IMDAC';
  const initials=instr.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'IM';
  return `<${tag} class="course course-v2${isTrialChoice?' trial-choice':''}"${trialAttr}>
    <div class="cc-cover" style="background-image:url('${driveImg(c.img)}')">
      ${badge}
      ${showPlay?`<span class="cc-play"><svg fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>`:''}
      <div class="cc-shade"></div>
      <div class="cc-info">
        <h4>${c.titulo}</h4>
        <div class="cc-meta">${c.clases||0} clases · ${c.nivel||'Intermedio'}</div>
        ${puedeVerProgreso&&prog>0?`<div class="cc-bar"><i style="width:${prog}%"></i></div>`:''}
        <div class="cc-foot">
          <span class="cc-instr"><span class="cc-avatar">${initials}</span>${instr}</span>
          <span class="cc-cta${schedule.locked?' cc-cta-lock':''}">${ctaTxt}</span>
        </div>
      </div>
    </div>
  </${tag}>`;
}

/* El servidor calcula la ruta real. Aquí solo la presentamos y simulamos el
   modo de vista previa del administrador (membresía iniciada hoy). */
/* Convierte un link de Google Drive a imagen directa visible.
   Acepta: .../file/d/ID/view , open?id=ID , uc?id=ID , o un ID suelto.
   Si no es de Drive, devuelve la URL tal cual. */
function driveImg(url,size){
  if(!url) return '';
  const sz=size||1000;
  url=String(url).trim();
  if(url.indexOf('drive.google.com')===-1 && url.indexOf('docs.google.com')===-1){
    // ¿es solo un ID de Drive? (33+ caracteres alfanuméricos sin / ni .)
    if(/^[A-Za-z0-9_-]{20,}$/.test(url)) return 'https://drive.google.com/thumbnail?id='+url+'&sz=w'+sz;
    return url;
  }
  let id='';
  let m=url.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || url.match(/[?&]id=([A-Za-z0-9_-]+)/) || url.match(/\/d\/([A-Za-z0-9_-]+)/);
  if(m) id=m[1];
  if(!id) return url;
  return 'https://drive.google.com/thumbnail?id='+id+'&sz=w'+sz;
}
function dripStatus(c){
  if(window._imdacAdmin) return {locked:false,dias:0};
  if(window._previewEnrollDate){
    const ordered=ordenarCursos(DATA.cursos||[]);
    const index=Math.max(0,ordered.findIndex(x=>x.id===c.id));
    const elapsed=Math.max(0,Math.floor((Date.now()-window._previewEnrollDate.getTime())/86400000));
    const restan=index*7-elapsed;
    return restan>0?{locked:true,dias:restan}:{locked:false,dias:0};
  }
  return c.membershipUnlocked===false?{locked:true,dias:Number(c.membershipWaitDays||7)}:{locked:false,dias:0};
}

let CATS=["Todos","Estructuras","Instalaciones","Costos y Presupuestos","Topografía","Diseño CAD","Normatividad","Sustentabilidad","Gestión de Obra"];
function renderBiblioteca(){
  if(LOADING)return `<div class="member-catalog-hero"><div class="skel" style="height:180px;border-radius:18px"></div></div>${skelGrid(8)}`;
  const total=DATA.cursos.length;
  const enCurso=DATA.cursos.filter(c=>{const p=DATA.progresos[c.id]||0;return p>0&&p<100;}).length;
  const completados=DATA.cursos.filter(c=>(DATA.progresos[c.id]||0)>=100).length;
  const totalClases=DATA.cursos.reduce((n,c)=>n+Number(c.clases||(c.listaClases||[]).length||0),0);
  const base=(activeFilter==="Todos"?DATA.cursos:DATA.cursos.filter(c=>c.categoria===activeFilter));
  const byView=courseView==='progreso'?base.filter(c=>{const p=DATA.progresos[c.id]||0;return p>0&&p<100})
    :courseView==='completados'?base.filter(c=>(DATA.progresos[c.id]||0)>=100):base;
  const list=ordenarCursos(byView);
  return `
  <section class="member-catalog-hero">
    <div class="member-catalog-copy">
      <div class="member-catalog-tag">Catálogo IMDAC</div>
      <h1>Cursos grabados,<em>a tu ritmo.</em></h1>
      <div class="member-catalog-stats"><div><b>${total}</b><span>cursos</span></div><div><b>${totalClases}</b><span>clases</span></div><div><b>${enCurso}</b><span>en progreso</span></div><div><b>${completados}</b><span>completados</span></div></div>
    </div>
    <div class="member-catalog-tabs" role="tablist" aria-label="Estado del curso">
      <button class="${courseView==='todos'?'active':''}" onclick="setCourseView('todos')">Todos</button>
      <button class="${courseView==='progreso'?'active':''}" onclick="setCourseView('progreso')">En progreso</button>
      <button class="${courseView==='completados'?'active':''}" onclick="setCourseView('completados')">Completados</button>
    </div>
  </section>
  ${_eligiendoCursoPrueba?`<div class="card" style="margin:20px 0 14px;padding:18px 20px;border-color:#9ab58f;background:#f4f8f1"><b style="font-size:1.02rem">▷ Selecciona el curso de tu preferencia para obtener tu prueba gratuita</b><span style="display:block;color:var(--muted);margin-top:5px;font-size:.86rem">Solo puedes elegir uno. Después confirmaremos tu elección.</span></div>`:''}
  <div class="catalog-area-label">Explora por área</div>
  <div class="filters member-catalog-filters">${CATS.map(c=>`<button class="filter ${c===activeFilter?'active':''}" onclick="setFilter('${c.replace(/'/g,"\\'")}')">${c}${c==='Todos'?` <span>${total}</span>`:''}</button>`).join('')}</div>
  <div class="catalog-result"><b>${list.length}</b> curso${list.length===1?'':'s'} ${courseView==='todos'?'disponible'+(list.length===1?'':'s'):courseView==='progreso'?'en progreso':'completado'+(list.length===1?'':'s')}</div>
  ${list.length?`<div class="course-grid member-catalog-grid">${list.map(courseCard).join('')}</div>`:emptyIllus(courseView==='progreso'?'Aún no tienes cursos en progreso':courseView==='completados'?'Aún no tienes cursos completados':'No hay cursos aquí',courseView==='progreso'?'Cuando comiences un curso aparecerá aquí.':'Prueba con otra categoría para ver más cursos.','Ver todos los cursos',"resetCourseFilters()")}`;
}
function escHtml(v){return String(v||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function setFilter(c){activeFilter=c;renderSection('biblioteca');}
function setCourseQuery(q){courseQuery=q;renderSection('biblioteca');}
function setCourseSort(sort){courseSort=sort;renderSection('biblioteca');}
function setCourseView(view){courseView=view;renderSection('biblioteca');}
function resetCourseFilters(){activeFilter='Todos';courseQuery='';courseSort='recientes';courseView='todos';renderSection('biblioteca');}

function webinarEstado(w){
  // devuelve {estado, etiqueta, claseEtiqueta}
  const ahora=Date.now();
  const ini=w.fechaISO?new Date(w.fechaISO).getTime():0;
  const finVivo=ini+2*60*60*1000; // ventana "en vivo": 2h desde el inicio
  if(!ini){ // sin fecha definida
    if(w.hasRecording)return {estado:'grabacion',etiqueta:'Grabación',cls:'wb-gray'};
    return {estado:'prox',etiqueta:'Próximamente',cls:'wb-amber'};
  }
  if(ahora<ini) return {estado:'prox',etiqueta:'Próximamente',cls:'wb-amber'};
  if(ahora>=ini && ahora<=finVivo) return {estado:'vivo',etiqueta:'EN VIVO',cls:'wb-live'};
  // ya pasó
  if(w.hasRecording) return {estado:'grabacion',etiqueta:'Grabación',cls:'wb-gray'};
  return {estado:'fin',etiqueta:'Finalizado',cls:'wb-gray'};
}
function calLink(w){
  // genera link de Google Calendar
  const ini=w.fechaISO?new Date(w.fechaISO):null;
  if(!ini)return '';
  const fin=new Date(ini.getTime()+60*60*1000);
  const fmt=d=>d.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const txt=encodeURIComponent('IMDAC · '+(w.titulo||'Webinar'));
  const det=encodeURIComponent('Webinar del Club IMDAC. El enlace de acceso está disponible para miembros dentro del Club.');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${txt}&dates=${fmt(ini)}/${fmt(fin)}&details=${det}`;
}
async function abrirWebinar(id){
  const w=DATA.webinars.find(x=>x.id===id); if(!w)return;
  const e=webinarEstado(w);
  if(!_tieneAcceso())return renderPaywall('Las clases en vivo y sus grabaciones son exclusivas para miembros.');
  if(e.estado==='prox'){ const l=calLink(w); if(l)window.open(l,'_blank'); else toast('Pronto se habilitará el recordatorio'); return; }
  if(e.estado==='vivo'||e.estado==='grabacion'){
    try{
      const data=await apiFetch('/webinar-acceso',{method:'POST',body:{webinarId:id,type:e.estado==='grabacion'?'recording':'live'}});
      if(data.url)window.open(data.url,'_blank','noopener');
    }catch(err){toast(err.message||'Enlace no disponible');}
  }
  else toast('Esta clase ya finalizó');
}
function renderWebinar(){
  if(LOADING)return `<section class="live-hero"><div class="skel" style="height:165px;border-radius:18px"></div></section>`+skelGrid(4);
  const liveHero=`<section class="live-hero"><div class="live-tag">Aprende en directo</div><h1>Clases en vivo</h1><p>Sesiones en directo con especialistas de arquitectura y construcción. Participa, pregunta y consulta las grabaciones disponibles.</p></section>`;
  // Las ya finalizadas sin grabación no aportan nada al socio (no se pueden
  // ver ni agendar) — se ocultan en vez de quedarse como tarjeta muerta con
  // opacidad reducida. Las grabaciones sí se conservan, porque esas sí sirven.
  const visibles=DATA.webinars.filter(w=>webinarEstado(w).estado!=='fin');
  if(!visibles.length) return `${liveHero}<section class="live-empty"><div class="live-empty-icon">◉</div><h2>Aún no hay clases programadas</h2><p>Estamos preparando las próximas transmisiones. Te avisaremos en cuanto haya nuevas clases en vivo.</p></section>`;
  // ordenar: en vivo primero, luego próximos por fecha, luego pasados/grabaciones
  const orden={vivo:0,prox:1,grabacion:2,fin:3};
  const list=visibles.slice().sort((a,b)=>{
    const ea=webinarEstado(a),eb=webinarEstado(b);
    if(orden[ea.estado]!==orden[eb.estado])return orden[ea.estado]-orden[eb.estado];
    const ta=a.fechaISO?new Date(a.fechaISO).getTime():0, tb=b.fechaISO?new Date(b.fechaISO).getTime():0;
    return (ea.estado==='prox')?(ta-tb):(tb-ta);
  });
  return `${liveHero}<div class="course-grid live-grid">${list.map(w=>{
    const e=webinarEstado(w);
    const grisOpacidad=(e.estado==='fin')?'opacity:.72;':'';
    let btn='';
    if(e.estado==='vivo')btn=`<span class="wb-btn wb-btn-live">Entrar a la sesión</span>`;
    else if(e.estado==='grabacion')btn=`<span class="wb-btn">Ver grabación</span>`;
    else if(e.estado==='prox')btn=`<span class="wb-btn">📅 Agregar a mi calendario</span>`;
    else btn=`<span class="wb-btn wb-btn-off">Finalizado</span>`;
    return `<div class="course" style="${grisOpacidad}" onclick="abrirWebinar('${w.id}')">
      <div class="course-img" style="background-image:url('${driveImg(w.img)}')"><span class="course-cat ${e.cls}">${e.etiqueta}</span></div>
      <div class="course-body"><h4>${w.titulo}</h4><div class="course-meta"><span>📅 ${w.fecha||'Por definir'}</span></div><div style="margin-top:12px">${btn}</div></div>
    </div>`;
  }).join('')}</div>`;
}

function ordenarMaterial(arr){
  const diasBloqueo=m=>{
    if(!m.cursoId)return -1; // disponible desde el inicio
    const c=DATA.cursos.find(x=>x.id===m.cursoId);
    if(!c)return -1;
    const ds=dripStatus(c);
    return ds.locked?(ds.dias||0):-1; // -1 = disponible
  };
  return arr.slice().sort((a,b)=>{
    const da=diasBloqueo(a), db=diasBloqueo(b);
    const la=da>=0, lb=db>=0;            // bloqueado?
    if(la!==lb)return la?1:-1;           // disponibles primero
    if(la)return da-db;                  // bloqueados: menos días primero
    return 0;
  });
}
/* Estado del material respecto a su curso: solo informativo. El propio panel
   admin lo deja explícito ("no restringe el acceso: el archivo se abre
   igual") — el curso asociado es para AGRUPAR y mostrar un aviso, nunca para
   bloquear la descarga. (Antes esta función sí bloqueaba abrirMaterial; se
   corrigió para que coincida con lo que dice el formulario del admin.) */
function materialEstado(m){
  if(!m.cursoId)return{locked:false,dias:0,curso:null};
  const c=DATA.cursos.find(x=>x.id===m.cursoId);
  if(!c)return{locked:false,dias:0,curso:null};
  const ds=dripStatus(c);
  return{locked:ds.locked,dias:ds.dias||0,curso:c};
}
function materialClase(m){
  if(!m.cursoId||!m.claseId)return null;
  const c=DATA.cursos.find(x=>x.id===m.cursoId); if(!c)return null;
  const lista=c.listaClases||[];
  const i=lista.findIndex(l=>l.lessonId===m.claseId);
  return i>=0?{idx:i,titulo:lista[i].titulo||`Clase ${i+1}`}:null;
}
const MAT_FAV_KEY='imdac_mat_fav';
function materialEsFavorito(id){return _statArr(MAT_FAV_KEY).includes(id);}
function toggleFavoritoMaterial(id){
  const arr=_statArr(MAT_FAV_KEY);
  const i=arr.indexOf(id);
  if(i>=0)arr.splice(i,1); else arr.push(id);
  try{localStorage.setItem(MAT_FAV_KEY,JSON.stringify(arr));}catch(e){}
  const btn=document.getElementById('mat-fav-btn');
  if(btn)btn.classList.toggle('on',i<0);
}
const docIcon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>';
const lockIcon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>';
/* Un ícono por tipo de archivo, para que la tarjeta se distinga aunque no
   tenga portada. "PDF"/"Word"/"Otro" comparten el ícono de documento porque
   visualmente son lo mismo (hoja con líneas); lo que cambia es el texto del
   badge, que sí sale del campo real. */
const FORMATO_ICONS={
  'Presentación':'<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.6"><rect x="3" y="4" width="18" height="13" rx="2"/><path stroke-linecap="round" d="M8 21h8M12 17v4"/></svg>',
  'Excel':'<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>',
  'Imagen':'<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path stroke-linecap="round" stroke-linejoin="round" d="M21 15l-5-5L5 21"/></svg>',
};
function materialIcon(formato){return FORMATO_ICONS[formato]||docIcon;}
/* La miniatura de Drive no suele fallar porque la imagen no exista, sino
   por una rafaga de peticiones simultaneas (la vista de Material pide
   decenas a la vez) -- Drive la rechaza un instante y luego la sirve bien.
   Reintentar un par de veces con espera aleatoria recupera la mayoria de
   esos casos; solo se cae al icono de respaldo si de verdad no carga. */
function matImgFail(img){
  const tries=Number(img.dataset.tries||0);
  if(tries<2){
    img.dataset.tries=tries+1;
    const base=img.dataset.src||img.src.replace(/&_r=\d+$/,'');
    img.dataset.src=base;
    setTimeout(()=>{img.src=base+'&_r='+Date.now();},600+Math.random()*900);
  }else{
    img.style.display='none';
    if(img.nextElementSibling)img.nextElementSibling.style.display='flex';
  }
}
function materialCard(m){
  const est=materialEstado(m);
  const clase=materialClase(m);
  const formato=m.formato||'PDF';
  const hasImg=!!(m.img&&String(m.img).trim());
  // El thumbnail de Drive (sz=w1000) a veces no carga -- Drive limita las
  // miniaturas colgadas fuera de sus propias paginas, y mas con decenas
  // cargando a la vez en esta vista. Se pide una mas chica (mas barata para
  // Drive, menos probable que falle) y, si aun asi falla, onerror la
  // esconde y deja ver el icono de respaldo que ya existia para cuando no
  // hay portada -- antes de esto una portada rota se quedaba en blanco.
  const cover=hasImg?driveImg(m.img,400):'';
  return `<div class="material-card" onclick="abrirMaterial('${m.id}')">
    <div class="mc-thumb ${est.locked?'locked':''}">
      ${hasImg?`<img class="mc-img" src="${escHtml(cover)}" alt="" loading="lazy" onerror="matImgFail(this)">`:''}
      <span class="mc-fallback-ic" style="display:${hasImg?'none':'flex'}">${materialIcon(formato)}</span>
      <span class="mc-badge">${escHtml(formato)}</span>
      ${est.curso?`<span class="mc-cat">${escHtml(est.curso.categoria||'Curso')}</span>`:''}
      ${est.locked?`<span class="mc-lock">${lockIcon}</span>`:''}
    </div>
    <div class="mc-body">
      <h4>${escHtml(m.titulo)}</h4>
      <p>${escHtml(m.desc||'Documento descargable del Club IMDAC.')}</p>
      <div class="mc-foot"><span>${clase?`Clase ${clase.idx+1}: ${escHtml(clase.titulo)}`:(est.curso?escHtml(est.curso.titulo):'Para todos los socios')}</span>${est.locked?`<b>${est.dias}d</b>`:''}</div>
    </div>
  </div>`;
}
/* Agrupado como pide el socio: primero por curso, y dentro de cada curso por
   clase (en el mismo orden que listaClases) — así ya no se ve "todo
   revuelto". Lo que no tiene curso queda en "Material general" al final. */
function renderMaterial(){
  if(LOADING)return `<h1 class="page-h">Material PDF</h1><p class="page-sub">Guías, planos tipo y documentos descargables.</p>`+skelGrid(4);
  if(!DATA.material.length)return `
  <div class="material-hero"><div class="material-pill">Biblioteca descargable</div><h1>Material PDF</h1><p>Guías, planos tipo y documentos descargables del Club IMDAC.</p></div>
  ${emptyState('material','Próximamente','Estamos preparando material descargable para ti. Pronto encontrarás guías, normas y plantillas aquí.')}`;

  const sinCurso=DATA.material.filter(m=>!m.cursoId);
  const porCurso={};
  DATA.material.filter(m=>m.cursoId).forEach(m=>{(porCurso[m.cursoId]=porCurso[m.cursoId]||[]).push(m);});
  // El orden de los grupos de curso es el del catálogo (ordenarCursos), pero
  // aquí además se antepone el material de los cursos que el socio ya está
  // tomando (progreso) o su curso de prueba -- si no, su material queda
  // enterrado hasta abajo cuando su curso tiene un `order` alto. El sort es
  // estable, así que dentro de cada grupo (el suyo / el resto) se conserva
  // el orden del catálogo.
  const misCursosIds=new Set(Object.keys(DATA.progresos||{}));
  if(DATA.cursoPrueba)misCursosIds.add(DATA.cursoPrueba);
  const cursosConMaterial=ordenarCursos(DATA.cursos.filter(c=>porCurso[c.id]&&porCurso[c.id].length))
    .sort((a,b)=>(misCursosIds.has(a.id)?0:1)-(misCursosIds.has(b.id)?0:1));

  let secciones='';
  cursosConMaterial.forEach(c=>{
    const mats=porCurso[c.id];
    const lista=c.listaClases||[];
    // Un solo grid por curso, ordenado por clase (y lo sin-clase al final) --
    // cada tarjeta ya muestra "Clase N: ..." en su pie, así que separar en
    // una sección aparte por cada clase solo lograba que, con un material
    // por clase, se viera apilado en una sola columna en vez de fluir en
    // filas como el resto de las cuadrículas del sitio.
    const items=mats.slice().sort((a,b)=>{
      const ia=a.claseId?lista.findIndex(l=>l.lessonId===a.claseId):-1;
      const ib=b.claseId?lista.findIndex(l=>l.lessonId===b.claseId):-1;
      return (ia<0?Infinity:ia)-(ib<0?Infinity:ib);
    });
    secciones+=`<div class="sec-head" style="margin-top:30px"><h3>📁 ${escHtml(c.titulo)}</h3></div><div class="course-grid">${items.map(materialCard).join('')}</div>`;
  });
  if(sinCurso.length)secciones+=`<div class="sec-head" style="margin-top:30px"><h3>📄 Material general</h3></div><div class="course-grid">${ordenarMaterial(sinCurso).map(materialCard).join('')}</div>`;

  return `
  <div class="material-hero">
    <div class="material-pill">Biblioteca descargable</div>
    <h1>Material PDF</h1>
    <p>Guías, planos tipo y documentos descargables del Club IMDAC, agrupados por curso y por clase.</p>
  </div>
  ${secciones}`;
}
/* Ficha de un material — mismo patrón que la vista de detalle de curso
   (openCurso/renderCursoDetalle): se inyecta directo en #content, fuera del
   router de go(), y marca "material" como activa en el menú. */
function abrirMaterial(id){
  const m=DATA.material.find(x=>x.id===id); if(!m)return;
  document.querySelectorAll('.sb-item').forEach(e=>e.classList.toggle('active',e.dataset.sec==='material'));
  document.getElementById('content').innerHTML=`<div class="section active">${renderMaterialDetalle(id)}</div>`;
  window.scrollTo(0,0);
}
function renderMaterialDetalle(id){
  const m=DATA.material.find(x=>x.id===id); if(!m)return renderMaterial();
  const est=materialEstado(m);
  const clase=materialClase(m);
  const formato=m.formato||'PDF';
  const hermanos=m.cursoId?DATA.material.filter(x=>x.cursoId===m.cursoId&&x.id!==m.id):[];
  const fav=materialEsFavorito(id);
  const hasImg=!!(m.img&&String(m.img).trim());
  const cover=hasImg?driveImg(m.img,800):'';
  return `<a class="cd-back" onclick="go('material')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24" style="width:18px;height:18px;stroke-width:2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"/></svg>Volver a Material PDF</a>
  <div class="cd-hero">
    <div class="cd-hero-img" style="position:relative;overflow:hidden;background:linear-gradient(135deg,var(--negro),var(--gris-900));display:flex;align-items:center;justify-content:center">
      ${hasImg?`<img class="mc-img" src="${escHtml(cover)}" alt="" loading="lazy" onerror="matImgFail(this)">`:''}
      <div style="width:84px;height:84px;color:#fff;opacity:.9;display:${hasImg?'none':'flex'};align-items:center;justify-content:center;position:relative;z-index:1">${materialIcon(formato)}</div>
    </div>
    <div class="cd-hero-body">
      <div class="cat">${est.curso?escHtml(est.curso.categoria||'Curso'):'Material'}</div>
      <h2>${escHtml(m.titulo)}</h2>
      <p class="desc">${escHtml(m.desc||'Documento descargable del Club IMDAC.')}</p>
      <div class="material-info-grid">
        <div class="mi"><b>Formato</b><span>${escHtml(formato)}</span></div>
        <div class="mi"><b>${est.curso?'Del curso':'Disponibilidad'}</b><span>${est.curso?escHtml(est.curso.titulo):'Para todos los socios'}</span></div>
        ${clase?`<div class="mi"><b>Clase</b><span>Clase ${clase.idx+1}: ${escHtml(clase.titulo)}</span></div>`:''}
      </div>
      <div class="mat-cta-row">
        <button class="btn-block" style="width:auto;padding:14px 28px" onclick="abrirMaterialDescarga('${m.id}')">⬇ Abrir material</button>
        <button class="mat-bookmark ${fav?'on':''}" id="mat-fav-btn" onclick="toggleFavoritoMaterial('${m.id}')" title="Guardar"><svg fill="${fav?'currentColor':'none'}" stroke="currentColor" viewBox="0 0 24 24" style="width:19px;height:19px;stroke-width:1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-5-7 5V5z"/></svg></button>
      </div>
    </div>
  </div>
  ${hermanos.length?`<div class="sec-head" style="margin-top:30px"><h3>Más materiales de este curso</h3></div>
  <div class="course-grid">${hermanos.map(materialCard).join('')}</div>`:''}`;
}
async function abrirMaterialDescarga(id){
  if(!_tieneAcceso())return renderPaywall('Puedes consultar la ficha del material gratis; abrirlo o descargarlo requiere membresía.');
  const material=DATA.material.find(m=>m.id===id);
  const course=material&&DATA.cursos.find(c=>c.id===material.cursoId);
  if(course&&dripStatus(course).locked)return mostrarCursoProgramado(course);
  try{
    const data=await apiFetch('/material-acceso',{method:'POST',body:{materialId:id}});
    if(data.url)window.open(data.url,'_blank','noopener');
  }catch(err){toast(err.message||'Material no disponible');}
}

function renderNoticias(){
  if(LOADING)return `<h1 class="page-h">Descubre algo nuevo hoy</h1><p class="page-sub">Ideas, técnicas y curiosidades del sector.</p>`+skelNews(5);
  return `<h1 class="page-h">Descubre algo nuevo hoy</h1><p class="page-sub">Ideas, técnicas y curiosidades del mundo de la arquitectura y la construcción.</p>
  ${DATA.noticias.length?DATA.noticias.map(n=>`
    <div class="news-item" onclick="window.open('${n.url||'#'}','_blank')">
      <img class="news-thumb" src="${driveImg(n.img)}" alt="" loading="lazy" onerror="var p=this.closest('.news-item');if(p)p.remove();">
      <div><div class="news-src">${n.fuente||'IMDAC'}</div><h4>${n.titulo}</h4><p>${n.resumen||''}</p><div class="news-date">${n.fecha||''}</div></div>
    </div>`).join(''):emptyState('noticias','Aún no hay contenido por mostrar','Pronto encontrarás nuevas ideas y recursos del sector.')}`;
}

let _foroTab='recientes';
function renderForo(){
  if(LOADING)return `<h1 class="page-h">Foro</h1><p class="page-sub">Pregunta, comparte y aprende con la comunidad IMDAC.</p>`+skelNews(4);
  const puedePublicar=FB_OK&&CURRENT_USER&&CURRENT_USER.uid!=='demo';
  return `
  <div class="foro-hero">
    <div class="foro-pill">Comunidad activa</div>
    <h1>Foro IMDAC</h1>
    <p>Comparte dudas, casos de obra y experiencia con la comunidad de arquitectos e ingenieros del Club. Publica, comenta y reacciona.</p>
  </div>
  ${_tieneAcceso()?'':`<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span>Puedes leer las publicaciones del foro. <b>Publicar, comentar y reaccionar</b> se activa con tu membresía.</span>
    <button onclick="renderPaywall('Publicar, comentar y reaccionar en el foro requiere una membresía vigente.')">Activar membresía</button>
  </div>`}
  <div class="foro-composer">
    <div class="fc-row">
      <div class="fc-av">${puedePublicar?avHTML(40):'?'}</div>
      <div class="fc-body"><textarea id="nt-texto" rows="2" maxlength="1500" placeholder="¿Qué caso traes hoy? Comparte una pregunta o experiencia..." onfocus="requiereMembresiaAccion('Publicar en el foro requiere una membresía vigente.')" oninput="actualizarContadorForo()"></textarea></div>
    </div>
    <div class="fc-foot">
      <button class="fc-img-btn" onclick="toast('Las imágenes en el foro estarán disponibles pronto')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M14 8h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>Imagen</button>
      <span class="fc-count" id="fc-count">0 / 1500</span>
      <button class="fc-submit" onclick="publicarTema()">Publicar <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg></button>
    </div>
  </div>
  <div class="search-bar"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg><input placeholder="Buscar temas..." oninput="filterForo(this.value)"></div>
  <div class="foro-tabs">
    <div class="foro-tab ${_foroTab==='recientes'?'active':''}" onclick="setForoTab('recientes')">Recientes</div>
    <div class="foro-tab ${_foroTab==='top'?'active':''}" onclick="setForoTab('top')">Más reacciones</div>
    <div class="foro-tab ${_foroTab==='mios'?'active':''}" onclick="setForoTab('mios')">Mis publicaciones</div>
  </div>
  <div id="foro-list">${renderForoList(DATA.foro)}</div>`;
}
function actualizarContadorForo(){
  const t=document.getElementById('nt-texto'),c=document.getElementById('fc-count');
  if(t&&c)c.textContent=`${t.value.length} / 1500`;
}
function setForoTab(tab){_foroTab=tab;renderSection('foro');}
function publicarTema(){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo'){toast('Inicia sesión para publicar');return;}
  if(!requiereMembresiaAccion('Publicar en el foro requiere una membresía vigente.'))return;
  const texto=(document.getElementById('nt-texto').value||'').trim();
  if(!texto){toast('Escribe algo para publicar');return;}
  const titulo=texto.length>70?texto.slice(0,70).trim()+'…':texto;
  const tema={titulo,texto,tag:'General',autor:CURRENT_USER.displayName||'Miembro',autorUid:CURRENT_USER.uid,fecha:new Date().toLocaleDateString('es-MX'),vistas:0,likes:0,creado:firebase.firestore.FieldValue.serverTimestamp()};
  db.collection('foro_temas').add(tema).then(ref=>{
    DATA.foro.unshift({id:ref.id,...tema});
    renderSection('foro');
    toast('¡Publicado!');
  }).catch(()=>toast('No se pudo publicar'));
}
function renderForoList(list){
  let arr=list.slice();
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  if(_foroTab==='top')arr.sort((a,b)=>(b.likes||0)-(a.likes||0));
  else if(_foroTab==='mios')arr=arr.filter(t=>t.autorUid===uid);
  if(!arr.length) return `<div class="foro-empty"><div class="fe-icon"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M8 10h8M8 14h5m-9 7V7a2 2 0 012-2h12a2 2 0 012 2v9a2 2 0 01-2 2H9l-5 4z"/></svg></div><b>La conversación empieza aquí</b><span>${_foroTab==='mios'?'Aún no has publicado nada en el foro.':'Todavía no hay publicaciones. Sé el primero en compartir una duda, caso o consejo.'}</span></div>`;
  return arr.map(t=>{
    const liked=(t.likedBy||[]).includes(uid);
    const autor=(t.autor||'Miembro').replace(/</g,'&lt;');
    const av=(t.autor||'M').trim().split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
    return `<div class="topic" onclick="toggleTema('${t.id}')">
      <div class="topic-head"><div class="topic-av">${av}</div><div class="topic-who"><span class="au">${autor}</span><span class="topic-date">${t.fecha||''}</span></div></div>
      <p>${(t.texto||'').replace(/</g,'&lt;')}</p>
      <div class="topic-meta"><span class="pill" style="background:var(--rojo-50);color:var(--rojo)">${t.tag||'General'}</span><span id="cardlk-${t.id}">${liked?'❤️':'🤍'} ${t.likes||0}</span></div>
    </div><div class="tema-panel" id="tp-${t.id}" style="display:none"></div>`;
  }).join('');
}
let _temaAbierto=null;
let _comentarios={};
function toggleTema(id){
  const panel=document.getElementById('tp-'+id); if(!panel)return;
  if(_temaAbierto&&_temaAbierto!==id){const prev=document.getElementById('tp-'+_temaAbierto);if(prev){prev.style.display='none';prev.innerHTML='';}}
  if(_temaAbierto===id){panel.style.display='none';panel.innerHTML='';_temaAbierto=null;return;}
  _temaAbierto=id;
  panel.style.display='block';
  panel.innerHTML=renderTemaPanel(id);
  cargarComentarios(id);
}
function renderTemaPanel(id){
  const t=DATA.foro.find(x=>x.id===id); if(!t)return '';
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const liked=(t.likedBy||[]).includes(uid);
  const esMio=uid&&(t.autorUid===uid||window._imdacAdmin);
  return `<div class="ft-full">${(t.texto||'').replace(/</g,'&lt;')||'<i style="color:var(--muted)">Sin contenido</i>'}</div>
    <div class="fa-row">
      <button class="fa-btn ${liked?'liked':''}" id="lkbtn-${id}" onclick="toggleLike('${id}')">${liked?'❤️':'🤍'} <span id="lk-${id}">${t.likes||0}</span></button>
      ${esMio?`<button class="fa-btn" onclick="editarTema('${id}')">✏️ Editar</button><button class="fa-btn" onclick="borrarTema('${id}')">🗑️ Borrar</button>`:''}
    </div>
    <div id="cm-${id}"><div style="color:var(--muted);font-size:.85rem;padding:6px 0">Cargando comentarios…</div></div>
    <div class="coment-input"><input id="ci-${id}" placeholder="Escribe un comentario..." onfocus="requiereMembresiaAccion('Comentar en el foro requiere una membresía vigente.')" onkeydown="if(event.key==='Enter')comentar('${id}')"><button class="fa-btn" style="background:var(--rojo);color:#fff;border-color:var(--rojo)" onclick="comentar('${id}')">Comentar</button></div>`;
}
function toggleLike(id){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return toast('Inicia sesión para reaccionar');
  if(!requiereMembresiaAccion('Reaccionar a publicaciones del foro requiere una membresía vigente.'))return;
  const t=DATA.foro.find(x=>x.id===id); if(!t)return;
  const uid=CURRENT_USER.uid; t.likedBy=t.likedBy||[];
  const i=t.likedBy.indexOf(uid);
  if(i>=0){t.likedBy.splice(i,1);t.likes=Math.max(0,(t.likes||0)-1);}
  else{t.likedBy.push(uid);t.likes=(t.likes||0)+1;}
  const liked=t.likedBy.includes(uid);
  const btn=document.getElementById('lkbtn-'+id); if(btn){btn.classList.toggle('liked',liked);btn.innerHTML=`${liked?'❤️':'🤍'} <span id="lk-${id}">${t.likes}</span>`;}
  const card=document.getElementById('cardlk-'+id); if(card)card.textContent=(liked?'❤️':'🤍')+' '+t.likes;
  db.collection('foro_temas').doc(id).update({likes:t.likes,likedBy:t.likedBy}).catch(()=>toast('No se pudo guardar tu reacción'));
}
function cargarComentarios(id){
  const cont=document.getElementById('cm-'+id); if(!cont)return;
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo'){cont.innerHTML='<div style="color:var(--muted);font-size:.85rem;padding:6px 0">Los comentarios se activan al iniciar sesión.</div>';return;}
  db.collection('foro_temas').doc(id).collection('comentarios').orderBy('creado','asc').get().then(snap=>{
    const arr=snap.docs.map(d=>({id:d.id,...d.data()}));
    _comentarios[id]=arr;
    cont.innerHTML=arr.length?arr.map(c=>renderComent(id,c)).join(''):'<div style="color:var(--muted);font-size:.85rem;padding:6px 0">Sé el primero en comentar.</div>';
  }).catch(()=>{cont.innerHTML='<div style="color:var(--muted);font-size:.85rem;padding:6px 0">No se pudieron cargar los comentarios.</div>';});
}
function renderComent(temaId,c){
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const mio=uid&&(c.autorUid===uid||window._imdacAdmin);
  const liked=(c.likedBy||[]).includes(uid);
  return `<div class="coment" id="cmt-${c.id}"><div class="ch"><div><span class="ca">${(c.autor||'Miembro').replace(/</g,'&lt;')}</span><span class="cd">${c.fecha||''}</span></div>${mio?`<div class="coment-acts"><button onclick="editarComentario('${temaId}','${c.id}')">Editar</button><button onclick="borrarComentario('${temaId}','${c.id}')">Borrar</button></div>`:''}</div><p id="cmt-txt-${c.id}">${(c.texto||'').replace(/</g,'&lt;')}</p><button class="clike ${liked?'on':''}" id="clk-${c.id}" onclick="toggleLikeComent('${temaId}','${c.id}')">${liked?'❤️':'🤍'} <span>${c.likes||0}</span></button></div>`;
}
function toggleLikeComent(temaId,cId){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return toast('Inicia sesión para reaccionar');
  if(!requiereMembresiaAccion('Reaccionar a comentarios del foro requiere una membresía vigente.'))return;
  const arr=_comentarios[temaId]||[]; const c=arr.find(x=>x.id===cId); if(!c)return;
  const uid=CURRENT_USER.uid; c.likedBy=c.likedBy||[];
  const i=c.likedBy.indexOf(uid);
  if(i>=0){c.likedBy.splice(i,1);c.likes=Math.max(0,(c.likes||0)-1);}
  else{c.likedBy.push(uid);c.likes=(c.likes||0)+1;}
  const liked=c.likedBy.includes(uid);
  const btn=document.getElementById('clk-'+cId); if(btn){btn.classList.toggle('on',liked);btn.innerHTML=`${liked?'❤️':'🤍'} <span>${c.likes}</span>`;}
  db.collection('foro_temas').doc(temaId).collection('comentarios').doc(cId).update({likes:c.likes,likedBy:c.likedBy}).catch(()=>toast('No se pudo guardar tu reacción'));
}
function comentar(id){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return toast('Inicia sesión para comentar');
  if(!requiereMembresiaAccion('Comentar en el foro requiere una membresía vigente.'))return;
  const inp=document.getElementById('ci-'+id); const texto=(inp.value||'').trim(); if(!texto)return;
  const c={texto,autor:CURRENT_USER.displayName||'Miembro',autorUid:CURRENT_USER.uid,fecha:new Date().toLocaleDateString('es-MX'),creado:firebase.firestore.FieldValue.serverTimestamp()};
  db.collection('foro_temas').doc(id).collection('comentarios').add(c).then(()=>{inp.value='';cargarComentarios(id);}).catch(()=>toast('No se pudo comentar'));
}
function editarComentario(temaId,cId){
  const p=document.getElementById('cmt-txt-'+cId); if(!p)return;
  const actual=p.textContent;
  p.innerHTML=`<input id="ce-${cId}" value="${actual.replace(/"/g,'&quot;')}" style="width:100%;padding:8px 10px;border:1.5px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)"><div style="margin-top:6px;display:flex;gap:6px"><button class="fa-btn" style="background:var(--rojo);color:#fff;border-color:var(--rojo);padding:6px 12px" onclick="guardarComentario('${temaId}','${cId}')">Guardar</button><button class="fa-btn" style="padding:6px 12px" onclick="cargarComentarios('${temaId}')">Cancelar</button></div>`;
}
function guardarComentario(temaId,cId){
  const inp=document.getElementById('ce-'+cId); const texto=(inp.value||'').trim(); if(!texto)return;
  db.collection('foro_temas').doc(temaId).collection('comentarios').doc(cId).update({texto}).then(()=>cargarComentarios(temaId)).catch(()=>toast('No se pudo editar'));
}
function borrarComentario(temaId,cId){
  if(!confirm('¿Borrar este comentario?'))return;
  db.collection('foro_temas').doc(temaId).collection('comentarios').doc(cId).delete().then(()=>cargarComentarios(temaId)).catch(()=>toast('No se pudo borrar'));
}
function editarTema(id){
  const t=DATA.foro.find(x=>x.id===id); if(!t)return;
  const panel=document.getElementById('tp-'+id); if(!panel)return;
  const inp='width:100%;padding:10px 12px;border:1.5px solid var(--line);border-radius:10px;background:var(--surface);color:var(--text);margin-bottom:8px';
  panel.innerHTML=`<input id="et-tit-${id}" value="${(t.titulo||'').replace(/"/g,'&quot;')}" style="${inp}"><textarea id="et-txt-${id}" rows="3" style="${inp};font-family:inherit;resize:none">${(t.texto||'').replace(/</g,'&lt;')}</textarea><div style="display:flex;gap:8px"><button class="fa-btn" style="background:var(--rojo);color:#fff;border-color:var(--rojo)" onclick="guardarTema('${id}')">Guardar</button><button class="fa-btn" onclick="document.getElementById('tp-${id}').innerHTML=renderTemaPanel('${id}');cargarComentarios('${id}')">Cancelar</button></div>`;
}
function guardarTema(id){
  const t=DATA.foro.find(x=>x.id===id); if(!t)return;
  const titulo=(document.getElementById('et-tit-'+id).value||'').trim();
  const texto=(document.getElementById('et-txt-'+id).value||'').trim();
  if(!titulo)return toast('El título no puede ir vacío');
  db.collection('foro_temas').doc(id).update({titulo,texto}).then(()=>{
    t.titulo=titulo;t.texto=texto;
    document.getElementById('foro-list').innerHTML=renderForoList(DATA.foro);
    _temaAbierto=null; toggleTema(id);
    toast('Tema actualizado');
  }).catch(()=>toast('No se pudo editar'));
}
function borrarTema(id){
  if(!confirm('¿Borrar este tema?'))return;
  db.collection('foro_temas').doc(id).delete().then(()=>{
    DATA.foro=DATA.foro.filter(x=>x.id!==id); _temaAbierto=null;
    const list=document.getElementById('foro-list'); if(list)list.innerHTML=renderForoList(DATA.foro);
    toast('Tema borrado');
  }).catch(()=>toast('No se pudo borrar'));
}
function filterForo(q){q=q.toLowerCase();document.getElementById('foro-list').innerHTML=renderForoList(DATA.foro.filter(t=>(t.titulo+t.texto).toLowerCase().includes(q)));}


function renderCanal(){
  const waIcon='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.138.563 4.14 1.535 5.874L0 24l6.29-1.508A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.814 9.814 0 01-5.058-1.4l-.361-.214-3.735.896.944-3.653-.235-.374A9.817 9.817 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z"/></svg>';
  const arrow='<svg class="cl-arrow" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>';
  return `
  <div class="canal-hero">
    <div class="canal-pill">Comunidad WhatsApp</div>
    <h1>Canal IMDAC</h1>
    <p>Únete a la comunidad y recibe novedades, webinars, avisos importantes y contenido para seguir creciendo como profesional de la construcción.</p>
  </div>
  <div class="canal-cta">
    <div class="cc-icon">${waIcon.replace('<svg ','<svg width="30" height="30" style="color:#25D366" ')}</div>
    <h2>Únete al canal oficial</h2>
    <p>Una comunidad para arquitectos, ingenieros y constructores. Información útil, sin ruido.</p>
    <div class="canal-stats">
      <div class="cs-item"><b>24/7</b><span>Activo</span></div>
      <div class="cs-item"><b>100%</b><span>Profesional</span></div>
      <div class="cs-item"><b>0</b><span>Spam</span></div>
    </div>
    <div class="canal-btns">
      <a class="btn-wa" href="${IMDAC.canalWA}" target="_blank" rel="noopener">${waIcon}Abrir canal</a>
      <button class="btn-wa-outline" onclick="compartirCanal()"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342a3 3 0 100 4.316m0-4.316a3 3 0 110-4.684m0 4.684l6.632 4.316m0 0a3 3 0 105.368-1.658 3 3 0 00-5.368 1.658zm0-10.658a3 3 0 105.368 1.658 3 3 0 00-5.368-1.658z"/></svg>Compartir invitación</button>
    </div>
  </div>
  <div class="canal-link" onclick="window.open('https://wa.me/${IMDAC.soporte.l1}','_blank')">
    <div class="cl-icon" style="background:#25D366">${waIcon}</div>
    <div class="cl-body"><b>Soporte por WhatsApp</b><span>Ayuda con tu acceso, membresía o el contenido de la plataforma.</span></div>
    ${arrow}
  </div>
  <div class="canal-link" onclick="window.open('https://instagram.com/imd_ac','_blank')">
    <div class="cl-icon" style="background:linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)"><svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></div>
    <div class="cl-body"><b>Síguenos en Instagram</b><span>Proyectos, avances de cursos y contenido visual.</span></div>
    ${arrow}
  </div>
  <div class="canal-link" onclick="window.open('https://www.facebook.com/IMDAC11','_blank')">
    <div class="cl-icon" style="background:#1877F2"><svg fill="currentColor" viewBox="0 0 24 24"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/></svg></div>
    <div class="cl-body"><b>Síguenos en Facebook</b><span>Novedades, cursos y contenido del Instituto.</span></div>
    ${arrow}
  </div>
  <div class="canal-rules">
    <h3>Reglas de la comunidad</h3>
    ${rule('Respeto siempre.','Tratamos a todos los miembros con profesionalismo.')}
    ${rule('Comparte experiencia real.','Dudas, casos de obra y consejos que ayuden a otros profesionales.')}
    ${rule('Nada de spam ni venta directa.','El canal es para aprender y resolver dudas, no para ofrecer servicios externos.')}
  </div>`;
}
function rule(t,d){return `<div class="rule-item"><div class="ri-check"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg></div><div><b>${t}</b><span>${d}</span></div></div>`;}
function compartirCanal(){
  if(navigator.share){navigator.share({title:'Canal IMDAC',text:'Únete al canal de WhatsApp del Club IMDAC',url:IMDAC.canalWA}).catch(()=>{});return;}
  navigator.clipboard?.writeText(IMDAC.canalWA);
  toast('Enlace del canal copiado');
}

/* ====== DIRECTORIO VIP ======
   Tarjeta profesional opcional por socio, en su propia colección
   `directorio` (nunca en `miembros`, que trae datos de facturación).
   Visible por default — cada quien puede ocultarse con el checkbox
   "Mostrar mi tarjeta en el directorio" dentro de su propia tarjeta. */
/* En false hasta que el proyecto pase al plan Blaze: Storage no funciona en
   Spark. Mientras tanto la tarjeta usa iniciales en vez de foto — nada roto,
   nada que prometa un botón que hoy fallaría. Un solo cambio aquí lo reactiva. */
const DIRECTORIO_FOTOS_ACTIVAS=false;
const SECTORES_DIRECTORIO=['Arquitectura','Ingeniería Civil','Construcción y Obra','Diseño de Interiores','Instalaciones','Topografía','Costos y Presupuestos','Normatividad','Gestión de Obra','Consultoría','Docencia','Otro'];
const COVER_COLORS=[
  'linear-gradient(135deg,#a78bfa,#818cf8)',
  'linear-gradient(135deg,#ff2c2c,#ff6a6a)',
  'linear-gradient(135deg,#f6c453,#e8a33d)',
  'linear-gradient(135deg,#60a5fa,#3b82f6)',
  'linear-gradient(135deg,#34d399,#10b981)',
  'linear-gradient(135deg,#fb923c,#f97316)',
  'linear-gradient(135deg,#be6a7a,#9d4a5c)',
  'linear-gradient(135deg,#94a3b8,#64748b)'
];
const ICONS_CONTACTO={
  whatsapp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.138.563 4.14 1.535 5.874L0 24l6.29-1.508A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.814 9.814 0 01-5.058-1.4l-.361-.214-3.735.896.944-3.653-.235-.374A9.817 9.817 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z"/></svg>',
  email:'<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>',
  linkedin:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 11.001-4.124 2.062 2.062 0 01-.001 4.124zM7.114 20.452H3.558V9h3.556v11.452z"/></svg>',
  instagram:'<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  web:'<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke-width="2"/><path stroke-linecap="round" stroke-width="2" d="M3 12h18M12 3a15 15 0 010 18 15 15 0 010-18z"/></svg>'
};
let _dirQuery='',_dirSector='Todos';
function miTarjeta(){return (DATA.directorio||[]).find(x=>x.uid===(CURRENT_USER&&CURRENT_USER.uid));}
function normalizarUrlContacto(v,prefix){
  v=(v||'').trim(); if(!v)return '';
  if(/^https?:\/\//i.test(v))return v;
  if(prefix)return 'https://'+prefix+v.replace(/^@/,'').replace(new RegExp('^'+prefix),'');
  return 'https://'+v;
}
function cardContactIcons(c){
  const t=c.contacto||{}, out=[];
  if(t.whatsapp)out.push(['https://wa.me/'+waDigits(t.whatsapp),ICONS_CONTACTO.whatsapp,'WhatsApp']);
  if(t.email)out.push(['mailto:'+t.email,ICONS_CONTACTO.email,'Correo']);
  if(t.linkedin)out.push([normalizarUrlContacto(t.linkedin,'linkedin.com/'),ICONS_CONTACTO.linkedin,'LinkedIn']);
  if(t.instagram)out.push([normalizarUrlContacto(t.instagram,'instagram.com/'),ICONS_CONTACTO.instagram,'Instagram']);
  if(t.web)out.push([normalizarUrlContacto(t.web),ICONS_CONTACTO.web,'Sitio web']);
  return out;
}
function directorioFiltrado(){
  const q=_dirQuery.toLowerCase().trim();
  return (DATA.directorio||[]).filter(c=>{
    if(_dirSector!=='Todos'&&c.sector!==_dirSector)return false;
    if(!q)return true;
    return [c.nombre,c.puesto,c.empresa].filter(Boolean).join(' ').toLowerCase().includes(q);
  });
}
function dirCard(c){
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const esMio=c.uid===uid;
  const member=_tieneAcceso();
  const av=(c.nombre||'Miembro').trim().split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const cover=COVER_COLORS[Number(c.colorPortada)||0];
  const links=cardContactIcons(c);
  // Ver el directorio es libre; contactar (y los datos de contacto en sí)
  // es exclusivo de membresía, igual que en DulceLab.
  const contactBlock=esMio||member
    ?(links.length?`<div class="dcard-contact">${links.map(([href,svg,label])=>`<a href="${href}" target="_blank" rel="noopener" title="${label}" onclick="event.stopPropagation()">${svg}</a>`).join('')}</div>`:'<div class="dcard-empty">Sin datos de contacto</div>')
    :`<button class="dcard-contact-locked" onclick="event.stopPropagation();renderPaywall('Contactar a los miembros del directorio requiere una membresía vigente.')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg> Contactar</button>`;
  return `<div class="dir-card" ${esMio?'onclick="abrirMiTarjeta()" style="cursor:pointer"':''}>
    ${esMio?'<span class="dcard-me">● TÚ</span>':''}
    <div class="dcard-cover" style="background:${cover}"></div>
    <div class="dcard-av">${c.foto?`<img src="${escHtml(c.foto)}" alt="">`:`<b>${escHtml(av)}</b>`}</div>
    <div class="dcard-body">
      <h4>${escHtml(c.nombre||'Miembro IMDAC')}</h4>
      <div class="dcard-role">${escHtml(c.puesto||'Miembro IMDAC')}${c.empresa?' · '+escHtml(c.empresa):''}</div>
      ${c.sector?`<span class="dcard-sector">${escHtml(c.sector)}</span>`:''}
      ${c.bio?`<p class="dcard-bio">${escHtml(c.bio)}</p>`:''}
      ${contactBlock}
    </div>
  </div>`;
}
function renderDirectorio(){
  if(LOADING)return `<h1 class="page-h">Directorio VIP</h1><p class="page-sub">Conecta con la comunidad del Club.</p>`+skelGrid(4);
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const mia=miTarjeta();
  const otros=directorioFiltrado().filter(c=>c.uid!==uid);
  const sectorChips=['Todos',...SECTORES_DIRECTORIO].map(s=>`<button class="filter ${_dirSector===s?'active':''}" onclick="setDirSector('${s.replace(/'/g,"\\'")}')">${s}</button>`).join('');
  const member=_tieneAcceso();
  return `
  <div class="dir-hero">
    <div class="dir-pill">Networking profesional</div>
    <h1>Directorio IMDAC</h1>
    <p>Conecta con la comunidad del Club. Crea tu tarjeta profesional y descubre a otros arquitectos, ingenieros y constructores.</p>
  </div>
  ${member?'':`<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span>Estás viendo el directorio como visitante. <b>Contactar a los miembros</b> se activa con tu membresía.</span>
    <button onclick="renderPaywall('Contactar a los miembros del directorio requiere una membresía vigente.')">Activar membresía</button>
  </div>`}
  <div class="dir-cta">
    <div class="dc-icon"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg></div>
    <div class="dc-body"><b>Destaca con tu tarjeta profesional</b><span>Comparte tu experiencia y permite que otros socios conozcan tu trabajo.</span></div>
    <button onclick="abrirMiTarjeta()">${mia?'✏️ Editar mi tarjeta':'+ Crear mi tarjeta'}</button>
  </div>
  <div class="search-bar"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg><input placeholder="Buscar por nombre, empresa o puesto..." value="${escHtml(_dirQuery)}" oninput="setDirQuery(this.value)"></div>
  <div class="filters">${sectorChips}</div>
  <div class="dir-section-label">Tu tarjeta profesional</div>
  <div class="dir-grid">${mia?dirCard(mia):`<div class="dir-card dcard-invite" onclick="abrirMiTarjeta()"><div class="dcard-invite-in"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg><b>Crea tu tarjeta</b><span>Aún no tienes una tarjeta en el directorio.</span></div></div>`}</div>
  <div class="dir-section-label">Miembros de la comunidad</div>
  <div class="dir-grid" id="dir-grid">${otros.length?otros.map(dirCard).join(''):`<div class="card" style="grid-column:1/-1"><div class="empty"><b>Aún no hay tarjetas aquí</b><span>Sé de los primeros en aparecer en el directorio.</span></div></div>`}</div>`;
}
function setDirQuery(v){
  _dirQuery=v;
  const g=document.getElementById('dir-grid'); if(!g)return;
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const otros=directorioFiltrado().filter(c=>c.uid!==uid);
  g.innerHTML=otros.length?otros.map(dirCard).join(''):`<div class="card" style="grid-column:1/-1"><div class="empty"><b>Sin resultados</b><span>Prueba con otra búsqueda o filtro.</span></div></div>`;
}
function setDirSector(s){_dirSector=s;renderSection('directorio');}
let _tarjetaFotoURL='';
function abrirMiTarjeta(onboarding=false){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo'){toast('Inicia sesión para crear tu tarjeta');return;}
  const c=miTarjeta()||{};
  const t=c.contacto||{};
  const colorActual=Number(c.colorPortada)||0;
  _tarjetaFotoURL=c.foto||'';
  document.getElementById('modal-content').innerHTML=`<div class="modal-body dcard-modal">
    <div class="dm-banner">
      <div class="dm-icon"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg></div>
      <div style="flex:1"><h3>${onboarding?'Tu perfil profesional':'Mi tarjeta profesional'}</h3><div class="dm-sub">${onboarding?'Guardaremos estos datos para preparar tu tarjeta del Directorio VIP. Permanecerá privada hasta activar tu membresía.':'Aparecerá en el Directorio VIP'}</div></div>
      <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    </div>
    <div class="dm-body">
      ${!onboarding&&DIRECTORIO_FOTOS_ACTIVAS?`
      <div class="dcard-photo-row">
        <div class="dcard-photo" id="dc-foto-preview">${_tarjetaFotoURL?`<img src="${escHtml(_tarjetaFotoURL)}" alt="">`:`<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>`}</div>
        <input type="file" id="dc-foto-input" accept="image/*" style="display:none" onchange="subirFotoTarjeta(event)">
        <button type="button" class="dcard-photo-btn" id="dc-foto-btn" onclick="document.getElementById('dc-foto-input').click()"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M14 8h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>Subir foto</button>
      </div>`:''}
      ${!onboarding?`<label style="display:block;font-size:.78rem;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin-bottom:9px">Portada de tu tarjeta</label>
      <div class="dcard-preview-cover" id="dc-preview" style="background:${COVER_COLORS[colorActual]}"></div>
      <div class="color-pick">${COVER_COLORS.map((g,i)=>`<button type="button" style="background:${g}" class="${colorActual===i?'active':''}" data-color-i="${i}" onclick="elegirColorTarjeta(${i})" title="Color ${i+1}"></button>`).join('')}</div>`:''}
      ${onboarding?`<input type="hidden" id="dc-nombre" value="${escHtml(c.nombre||CURRENT_USER.displayName||'')}">`:`<div class="field"><label>Nombre completo</label><input id="dc-nombre" value="${escHtml(c.nombre||CURRENT_USER.displayName||'')}" placeholder="Tu nombre completo"></div>`}
      <div class="field"><label>Puesto o profesión${onboarding?' *':''}</label><input id="dc-puesto" value="${escHtml(c.puesto)}" placeholder="Ej. Arquitecto, ingeniero, residente de obra"></div>
      <div class="field"><label>Empresa o negocio (opcional)</label><input id="dc-empresa" value="${escHtml(c.empresa)}" placeholder="Ej. Despacho Arquitectura MX"></div>
      <div class="field"><label>Área principal${onboarding?' *':''}</label><select id="dc-sector"><option value="">Selecciona un área</option>${SECTORES_DIRECTORIO.map(s=>`<option ${c.sector===s?'selected':''}>${s}</option>`).join('')}</select></div>
      <div class="field"><label>Cuéntanos brevemente sobre tu experiencia (opcional)</label><textarea id="dc-bio" rows="3" placeholder="Ej. Especialista en supervisión y ejecución de obra.">${escHtml(c.bio)}</textarea></div>
      <div class="dcard-contact-head">Contacto (todos opcionales)</div>
      <div class="field"><label>WhatsApp</label><input id="dc-whatsapp" value="${escHtml(t.whatsapp)}" placeholder="Ej. 52 55 1234 5678"></div>
      <div class="field"><label>Correo</label><input id="dc-email" value="${escHtml(t.email)}" placeholder="correo@ejemplo.com"></div>
      <div class="field"><label>Instagram</label><input id="dc-instagram" value="${escHtml(t.instagram)}" placeholder="instagram.com/tu-perfil o @tu-perfil"></div>
      ${!onboarding?`<div class="field"><label>LinkedIn</label><input id="dc-linkedin" value="${escHtml(t.linkedin)}" placeholder="linkedin.com/in/tu-perfil"></div>
      <div class="field"><label>Sitio web</label><input id="dc-web" value="${escHtml(t.web)}" placeholder="tusitio.com"></div>
      <div class="dcard-visible-row"><label><input type="checkbox" id="dc-visible" ${c.visible===false?'':'checked'}> Mostrar mi tarjeta en el directorio</label></div>`:''}
    </div>
    <div class="modal-foot" style="padding:0 22px 22px">
      <button class="btn-ghost" onclick="${onboarding?'closeModal();siguientePasoOnboarding()':'closeModal()'}">${onboarding?'Completar después':'Cancelar'}</button>
      <button class="btn-save" id="modal-save" onclick="guardarTarjeta(${onboarding})">${onboarding?'Guardar mi perfil profesional':'Guardar tarjeta'}</button>
    </div>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function elegirColorTarjeta(i){
  document.querySelectorAll('.color-pick button').forEach((b,bi)=>b.classList.toggle('active',bi===i));
  const prev=document.getElementById('dc-preview'); if(prev)prev.style.background=COVER_COLORS[i];
}
/* Redimensiona en el navegador antes de subir: un avatar no necesita la foto
   de 8MB que entrega un celular moderno, y así el límite de 3MB de Storage
   casi nunca se topa por culpa del tamaño del archivo original. */
function redimensionarImagen(file,max=480){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      URL.revokeObjectURL(url);
      const esc_=Math.min(1,max/Math.max(img.width,img.height));
      const w=Math.round(img.width*esc_), h=Math.round(img.height*esc_);
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      cv.getContext('2d').drawImage(img,0,0,w,h);
      cv.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo procesar la imagen')),'image/jpeg',.86);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Archivo de imagen inválido'));};
    img.src=url;
  });
}
function subirFotoTarjeta(ev){
  const file=ev.target.files&&ev.target.files[0]; if(!file)return;
  if(!/^image\//.test(file.type)){toast('Solo se aceptan imágenes');ev.target.value='';return;}
  if(file.size>8*1024*1024){toast('La imagen pesa demasiado (máx. 8MB)');ev.target.value='';return;}
  const btn=document.getElementById('dc-foto-btn'); const prev=document.getElementById('dc-foto-preview');
  if(btn){btn.classList.add('loading');btn.lastChild.textContent='Subiendo…';}
  redimensionarImagen(file).then(blob=>{
    const ref=storage.ref().child('directorio/'+CURRENT_USER.uid+'/foto.jpg');
    return ref.put(blob,{contentType:'image/jpeg'}).then(()=>ref.getDownloadURL());
  }).then(url=>{
    _tarjetaFotoURL=url;
    if(prev)prev.innerHTML=`<img src="${escHtml(url)}" alt="">`;
    toast('Foto lista — recuerda guardar la tarjeta');
  }).catch(()=>toast('No se pudo subir la foto')).finally(()=>{
    if(btn){btn.classList.remove('loading');btn.lastChild.textContent='Subir foto';}
    ev.target.value='';
  });
}
function guardarTarjeta(onboarding=false){
  if(!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  const nombre=(document.getElementById('dc-nombre').value||'').trim();
  if(!nombre){toast('Ponle tu nombre a la tarjeta');return;}
  if(onboarding&&!(document.getElementById('dc-puesto').value||'').trim())return toast('Indica tu puesto o profesión');
  if(onboarding&&!document.getElementById('dc-sector').value)return toast('Selecciona tu área principal');
  const activeBtn=document.querySelector('.color-pick button.active');
  const colorPortada=activeBtn?Number(activeBtn.dataset.colorI):0;
  const data={
    nombre,
    foto:_tarjetaFotoURL||'',
    puesto:(document.getElementById('dc-puesto').value||'').trim(),
    empresa:(document.getElementById('dc-empresa').value||'').trim(),
    sector:document.getElementById('dc-sector').value||'',
    bio:(document.getElementById('dc-bio').value||'').trim(),
    colorPortada,
    contacto:{
      whatsapp:(document.getElementById('dc-whatsapp')?.value||'').trim(),
      email:(document.getElementById('dc-email')?.value||'').trim(),
      linkedin:(document.getElementById('dc-linkedin')?.value||'').trim(),
      instagram:(document.getElementById('dc-instagram')?.value||'').trim(),
      web:(document.getElementById('dc-web')?.value||'').trim()
    },
    visible:onboarding?false:!!document.getElementById('dc-visible')?.checked,
    actualizado:firebase.firestore.FieldValue.serverTimestamp()
  };
  const btn=document.getElementById('modal-save'); if(btn){btn.disabled=true;btn.textContent='Guardando…';}
  db.collection('directorio').doc(CURRENT_USER.uid).set(data,{merge:true}).then(()=>{
    const idx=(DATA.directorio||[]).findIndex(x=>x.uid===CURRENT_USER.uid);
    const withUid={uid:CURRENT_USER.uid,...data};
    if(idx>=0)DATA.directorio[idx]=withUid; else (DATA.directorio=DATA.directorio||[]).push(withUid);
    closeModal();
    if(onboarding)siguientePasoOnboarding();
    if(currentSection==='directorio')renderSection('directorio');
    toast('Tarjeta guardada');
  }).catch(()=>{if(btn){btn.disabled=false;btn.textContent='Guardar tarjeta';}toast('No se pudo guardar tu tarjeta');});
}

/* ===== Notificaciones (broadcast desde Admin vía Firestore, estado por usuario en localStorage) ===== */
const NOTIS_READ_KEY='imdac_notis_read';
const NOTIS_DEL_KEY='imdac_notis_del';
function _notisArr(k){try{return JSON.parse(localStorage.getItem(k)||'[]');}catch(e){return [];}}
function _notisSet(k,a){try{localStorage.setItem(k,JSON.stringify(a));}catch(e){}}
function notisDismissed(){return _notisArr(NOTIS_DEL_KEY);}
function notiVigente(n){
  const t=(n.creado&&n.creado.toMillis)?n.creado.toMillis():null;
  if(t===null)return true; // recién creada (timestamp aún resolviéndose) → mostrar
  return (Date.now()-t) < 24*60*60*1000; // 24 horas
}
function notisVisibles(){const del=notisDismissed();return (DATA.notificaciones||[]).filter(n=>!del.includes(n.id)&&notiVigente(n)&&notiPermitida(n));}
const NOTIS_PREF_KEY='imdac_notis_prefs';
const NOTI_EMOJI_CAT={'📚':'curso','🎥':'webinar','📄':'material','🏷️':'promo','📢':'anuncio'};
function notisPrefs(){const def={curso:true,webinar:true,material:true,promo:true,anuncio:true};try{return Object.assign(def,JSON.parse(localStorage.getItem(NOTIS_PREF_KEY)||'{}'));}catch(e){return def;}}
function setNotiPref(cat,on){const p=notisPrefs();p[cat]=on;try{localStorage.setItem(NOTIS_PREF_KEY,JSON.stringify(p));}catch(e){}updateNotisBadge();refreshNotisPanel();toast(on?'Recibirás estos avisos':'No recibirás estos avisos');}
function notiCategoria(n){return NOTI_EMOJI_CAT[n.emoji]||'anuncio';}
function notiPermitida(n){if(n.paraUid)return true;return notisPrefs()[notiCategoria(n)]!==false;}
function notisNoLeidas(){const rd=_notisArr(NOTIS_READ_KEY);return notisVisibles().filter(n=>!rd.includes(n.id)).length;}
function updateNotisBadge(){
  const n=notisNoLeidas();
  const bd=document.getElementById('bell-dot');
  if(bd){if(n>0){bd.style.display='flex';bd.textContent=n>9?'9+':n;}else{bd.style.display='none';}}
}
function escucharNotis(){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  db.collection('notificaciones').onSnapshot(snap=>{
    const uid=CURRENT_USER&&CURRENT_USER.uid;
    DATA.notificaciones=snap.docs.map(d=>({id:d.id,...d.data()}))
      .filter(n=>!n.paraUid||n.paraUid===uid)
      .sort((a,b)=>((b.creado&&b.creado.toMillis?b.creado.toMillis():0)-(a.creado&&a.creado.toMillis?a.creado.toMillis():0)));
    updateNotisBadge();
    refreshNotisPanel();
  },()=>{});
}
function eliminarNoti(id){
  const del=notisDismissed(); if(!del.includes(id)){del.push(id);_notisSet(NOTIS_DEL_KEY,del);}
  refreshNotisPanel(); updateNotisBadge();
}
function eliminarTodasNotis(){
  const del=notisDismissed(); notisVisibles().forEach(n=>{if(!del.includes(n.id))del.push(n.id);});
  _notisSet(NOTIS_DEL_KEY,del); refreshNotisPanel(); updateNotisBadge();
}
function marcarNotisLeidas(){
  const rd=_notisArr(NOTIS_READ_KEY); let ch=false;
  notisVisibles().forEach(n=>{if(!rd.includes(n.id)){rd.push(n.id);ch=true;}});
  if(ch)_notisSet(NOTIS_READ_KEY,rd);
  updateNotisBadge();
}
/* Campanita del topbar: dropdown en vez de página aparte, igual que el patrón
   de DulceLab. El panel vive siempre en el DOM (#notis-pop) y solo se llena
   y se marca como leído cuando realmente se abre. */
function notisPanelHTML(){
  const vis=notisVisibles();
  const lista=vis.length
    ?vis.map(n=>`<div class="noti-item"><div class="noti-ic">${n.emoji||'📢'}</div><div class="noti-body"><h4>${(n.titulo||'').replace(/</g,'&lt;')}</h4><p>${(n.mensaje||'').replace(/</g,'&lt;')}</p><span class="noti-date">${n.fecha||''}</span></div><button class="noti-del" onclick="event.stopPropagation();eliminarNoti('${n.id}')" title="Eliminar">🗑️</button></div>`).join('')
    :'<div class="notis-pop-empty">Todo al día. Te avisaremos cuando haya novedades.</div>';
  return `<div class="notis-pop-head"><h4>Notificaciones</h4>${vis.length?`<button onclick="event.stopPropagation();eliminarTodasNotis()">Eliminar todas</button>`:''}</div>
  <div class="notis-pop-body">${lista}</div>`;
}
function refreshNotisPanel(){
  const pop=document.getElementById('notis-pop');
  if(pop&&pop.classList.contains('open'))pop.innerHTML=notisPanelHTML();
}
function toggleNotisPanel(ev){
  if(ev)ev.stopPropagation();
  const pop=document.getElementById('notis-pop'); if(!pop)return;
  const willOpen=!pop.classList.contains('open');
  pop.classList.toggle('open',willOpen);
  if(willOpen){pop.innerHTML=notisPanelHTML();marcarNotisLeidas();}
}

/* Panel de "Mi Perfil": se abre SOBRE la página actual (como un cajón
   lateral), no navega a una página completa -- ver abrirPerfilDrawer() y
   la intercepción de sec==='perfil' dentro de go(). Tiene dos vistas
   internas que solo reemplazan #perfil-drawer-body, nunca #content:
   'resumen' (estado real de membresía, monedas/XP/cursos, accesos
   directos) y 'datos' (el formulario de edición que ya existía). */
function abrirPerfilDrawer(vista){
  const bg=document.getElementById('perfil-drawer-bg');if(!bg)return;
  bg.classList.add('open');
  renderPerfilDrawer(vista||'resumen');
}
function cerrarPerfilDrawer(){
  const bg=document.getElementById('perfil-drawer-bg');if(!bg)return;
  bg.classList.remove('open');
  document.querySelectorAll('.sb-item,.mob-item').forEach(e=>e.classList.toggle('active',e.dataset.sec===currentSection));
  if(hashActual()==='perfil'){
    const vuelta=(currentSection&&currentSection!=='perfil')?currentSection:'inicio';
    actualizarRutaClub(vuelta,true);
  }
}
function renderPerfilDrawer(vista){
  const body=document.getElementById('perfil-drawer-body');if(!body)return;
  body.innerHTML = vista==='datos'?perfilDrawerDatosHTML():perfilDrawerResumenHTML();
  if(vista==='datos') cargarPerfilDatos();
}
function perfilDrawerResumenHTML(){
  const n=CURRENT_USER?.displayName||'Miembro';
  const member=_tieneAcceso();
  const cursosOrd=ordenarCursos(DATA.cursos);
  const enProg=cursosOrd.filter(c=>{const p=DATA.progresos[c.id]||0;return p>0&&p<100;}).length;
  const coins=Number(DATA.monedas)||0;
  const xp=Number(DATA.xp)||0;
  const siguiente=enProg>0
    ?`Tienes ${enProg} curso${enProg===1?'':'s'} en progreso para continuar.`
    :(member?'Explora el catálogo y empieza tu próximo curso.':'Activa tu membresía para desbloquear todos los cursos y recompensas.');
  return `<div class="profile-hero" style="margin-bottom:18px">
    <div class="av">${avHTML(72,'18px')}</div>
    <div><h3>${escHtml(n)}</h3><div style="color:var(--muted);font-size:.9rem">${escHtml(CURRENT_USER?.email||'')}</div><span class="badge">${member?'✦ Miembro Premium':'Sin membresía activa'}</span></div>
  </div>
  <div class="perfil-stats">
    <article><b>${coins.toLocaleString('es-MX')}</b><span>Monedas</span></article>
    <article><b>${xp.toLocaleString('es-MX')}</b><span>XP</span></article>
    <article><b>${DATA.cursos.length}</b><span>Cursos</span></article>
  </div>
  <button type="button" class="perfil-beneficios" onclick="cerrarPerfilDrawer();go('suscripcion')">
    <div><b>✦ Explora tus beneficios</b><span>Consulta tu membresía y tu progreso.</span></div>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
  </button>
  <div class="perfil-grid">
    <button type="button" onclick="renderPerfilDrawer('datos')"><span class="ico">◉</span><div><b>Mi perfil</b><span>Datos profesionales</span></div></button>
    <button type="button" onclick="cerrarPerfilDrawer();go('logros')"><span class="ico">★</span><div><b>Mis logros</b><span>Avances y medallas</span></div></button>
    <button type="button" onclick="cerrarPerfilDrawer();go('suscripcion')"><span class="ico">♛</span><div><b>Membresía</b><span>Plan y beneficios</span></div></button>
    <button type="button" onclick="cerrarPerfilDrawer();go('configuracion')"><span class="ico">⚙</span><div><b>Configuración</b><span>Datos y seguridad</span></div></button>
  </div>
  <div class="perfil-avance">✦ <span><b>Tu siguiente avance empieza aquí.</b> ${siguiente}</span></div>
  <button type="button" class="perfil-logout" onclick="doLogout()">⎋ Cerrar sesión</button>`;
}
function perfilDrawerDatosHTML(){
  const n=CURRENT_USER?.displayName||'Miembro';
  return `<div class="sec-head" style="margin-bottom:6px;align-items:center"><h3 style="margin:0;font-family:var(--font-display);font-size:1.25rem">Mi Perfil</h3><button class="btn-ghost" style="width:auto;padding:7px 14px" onclick="renderPerfilDrawer('resumen')">← Volver</button></div>
  <p style="color:var(--muted);font-size:.86rem;margin-bottom:20px">Los cambios se guardan al presionar "Guardar cambios".</p>
  <div class="field"><label>Nombre</label><input id="pf-name" value="${n}"></div>
  <div class="field" style="margin-top:14px"><label>Apellido</label><input id="pf-last" placeholder="Tu apellido"></div>
  <div class="field" style="margin-top:14px"><label>Correo electrónico</label><input value="${CURRENT_USER?.email||''}" disabled></div>
  <div class="field" style="margin-top:14px"><label>Teléfono</label><input id="pf-phone" placeholder="+52 ..."></div>
  <div class="field" style="margin-top:14px"><label>Ciudad</label><input id="pf-city" placeholder="Tu ciudad, MX"></div>
  <div class="field" style="margin-top:14px"><label>Profesión / Cédula</label><input id="pf-prof" placeholder="Arquitecto / Ing. Civil — Cédula..."></div>
  <div class="field" style="margin-top:14px"><label>Biografía</label><textarea id="pf-bio" rows="3" placeholder="Cuéntanos un poco sobre ti..." style="width:100%;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);font-family:inherit;resize:none"></textarea></div>
  <button class="btn-primary" style="width:100%;padding:13px 30px;margin-top:18px" onclick="saveProfile()">Guardar cambios</button>`;
}
/* Página completa de "Mi Perfil": a diferencia del cajón de arriba (que
   abre el avatar superior y es solo un resumen rápido), este es el destino
   real del ítem "Mi Perfil" del menú lateral — una sección más, con sidebar
   y topbar visibles, no un panel flotante. Reutiliza los mismos campos e
   IDs (pf-name, pf-phone, etc.) y las mismas funciones cargarPerfilDatos()/
   saveProfile() que ya existían para el cajón. */
function renderPerfilPagina(){
  const n=CURRENT_USER?.displayName||'Miembro';
  const member=_tieneAcceso();
  const cursosOrd=ordenarCursos(DATA.cursos);
  const enProg=cursosOrd.filter(c=>{const p=DATA.progresos[c.id]||0;return p>0&&p<100;}).length;
  const comp=cursosOrd.filter(c=>(DATA.progresos[c.id]||0)>=100).length;
  const coins=Number(DATA.monedas)||0;
  const xp=Number(DATA.xp)||0;
  const avActual=avatarUrl();
  return `<div class="profile-hero" style="margin-bottom:22px">
    <div class="av">${avHTML(72,'18px')}</div>
    <div><h3>${escHtml(n)}</h3><div style="color:var(--muted);font-size:.9rem">${escHtml(CURRENT_USER?.email||'')}</div><span class="badge">${member?'✦ Miembro Premium':'Sin membresía activa'}</span></div>
  </div>
  <div class="perfil-page-grid">
    <div class="perfil-page-side">
      <section class="command-panel">
        <div class="command-panel-head"><h2>Elige tu avatar</h2></div>
        <p style="color:var(--muted);font-size:.84rem;margin:10px 0 0">Elige la imagen con la que te verán en el Club.</p>
        <div class="avatar-pick">${AVATARES.map(a=>`<button type="button" class="${a===avActual?'active':''}" onclick="elegirAvatar('${a}')" title="Elegir este avatar"><img src="${a}" alt=""></button>`).join('')}</div>
      </section>
      <section class="command-panel">
        <div class="command-panel-head"><h2>Datos personales</h2></div>
        <p style="color:var(--muted);font-size:.84rem;margin:10px 0 16px">Los cambios se guardan al presionar "Guardar cambios".</p>
        <div class="field"><label>Nombre</label><input id="pf-name" value="${escHtml(n)}"></div>
        <div class="field" style="margin-top:14px"><label>Apellido</label><input id="pf-last" placeholder="Tu apellido"></div>
        <div class="field" style="margin-top:14px"><label>Correo electrónico</label><input value="${escHtml(CURRENT_USER?.email||'')}" disabled></div>
        <div class="field" style="margin-top:14px"><label>Teléfono</label><input id="pf-phone" placeholder="+52 ..."></div>
        <div class="field" style="margin-top:14px"><label>Ciudad</label><input id="pf-city" placeholder="Tu ciudad, MX"></div>
        <div class="field" style="margin-top:14px"><label>Profesión / Cédula</label><input id="pf-prof" placeholder="Arquitecto / Ing. Civil — Cédula..."></div>
        <div class="field" style="margin-top:14px"><label>Biografía</label><textarea id="pf-bio" rows="3" placeholder="Cuéntanos un poco sobre ti..." style="width:100%;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);font-family:inherit;resize:none"></textarea></div>
        <button class="btn-primary" style="width:100%;padding:13px 30px;margin-top:18px" onclick="saveProfile()">Guardar cambios</button>
      </section>
    </div>
    <div class="perfil-page-side">
      <section class="command-panel">
        <div class="command-panel-head"><h2>Tu actividad</h2></div>
        <div class="perfil-stats" style="grid-template-columns:repeat(2,1fr);margin-top:14px">
          <article><b>${coins.toLocaleString('es-MX')}</b><span>Monedas</span></article>
          <article><b>${xp.toLocaleString('es-MX')}</b><span>XP</span></article>
          <article><b>${enProg}</b><span>En progreso</span></article>
          <article><b>${comp}</b><span>Completados</span></article>
        </div>
      </section>
      <section class="command-panel">
        <div class="command-panel-head"><h2>Accesos rápidos</h2></div>
        <div class="perfil-grid" style="margin-top:14px">
          <button type="button" onclick="go('logros')"><span class="ico">★</span><div><b>Mis logros</b><span>Avances y medallas</span></div></button>
          <button type="button" onclick="go('suscripcion')"><span class="ico">♛</span><div><b>Membresía</b><span>Plan y beneficios</span></div></button>
          <button type="button" onclick="go('configuracion')"><span class="ico">⚙</span><div><b>Configuración</b><span>Datos y seguridad</span></div></button>
          <button type="button" onclick="go('tienda')"><span class="ico">⛁</span><div><b>Tienda</b><span>Canjea tus monedas</span></div></button>
        </div>
      </section>
      <section class="command-panel">
        <div class="command-panel-head"><h2>Seguridad</h2></div>
        <button type="button" class="perfil-logout" style="margin-top:10px" onclick="doLogout()">⎋ Cerrar sesión</button>
      </section>
    </div>
  </div>`;
}
function cargarPerfilDatos(){
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  db.collection('miembros').doc(CURRENT_USER.uid).get().then(s=>{
    if(!s.exists)return; const m=s.data();
    const set=(id,v)=>{const e=document.getElementById(id);if(e&&v!=null&&v!=='')e.value=v;};
    set('pf-name',m.nombre); set('pf-last',m.apellido); set('pf-phone',m.telefono);
    set('pf-city',m.ciudad); set('pf-prof',m.profesion); set('pf-bio',m.bio);
  }).catch(()=>{});
}
function saveProfile(){
  const nombre=val('pf-name').trim(), apellido=val('pf-last').trim();
  const display=(nombre+' '+apellido).trim();
  if(FB_OK&&CURRENT_USER){
    CURRENT_USER.updateProfile({displayName:display||nombre}).then(()=>{
      db.collection('miembros').doc(CURRENT_USER.uid).set({nombre,apellido,telefono:val('pf-phone'),ciudad:val('pf-city'),profesion:val('pf-prof'),bio:val('pf-bio')},{merge:true});
      toast('Perfil actualizado');refreshUserUI();
    }).catch(()=>toast('Error al guardar'));
  } else toast('Perfil actualizado (demo)');
}
const val=id=>document.getElementById(id)?.value||'';

function renderSuscripcion(){
  const incluye=[
    ['Acceso ilimitado','A todos los cursos grabados, 24/7','M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253'],
    ['Clases en vivo','Sesiones mensuales con expertos','M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z'],
    ['Material PDF','Planos tipo y guías descargables','M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'],
    ['20% de descuento','En cursos y certificaciones','M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z'],
    ['Canal exclusivo','Comunidad de miembros','M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z'],
  ];
  let alta='—', renueva='—';
  if(CURRENT_USER?.metadata?.creationTime){
    const d=new Date(CURRENT_USER.metadata.creationTime);alta=d.toLocaleDateString('es-MX');
    const r=new Date(d);r.setMonth(r.getMonth()+1);renueva=r.toLocaleDateString('es-MX');
  }
  const m=window._miMiembro||{};
  const estado=m.estado||'';
  const esRegalo=!m.stripeSubscriptionId&&m.vigenciaHasta;
  const sinMembresia=!esRegalo&&estado!=='Activo';
  const porCancelar=!!m.cancelaAlFinal&&estado==='Activo';
  // Sin estado==='Activo' ni regalo, no hay plan/precio/renovación real que
  // mostrar -- antes esto se rellenaba con valores por default ("IMDAC
  // Mensual", fecha de alta+1 mes) que aparentaban una suscripción pagada
  // que nunca existió.
  const plan=esRegalo?'Acceso de cortesía':(sinMembresia?'Sin membresía activa':(m.plan?('IMDAC '+m.plan):'IMDAC Mensual'));
  const renuevaReal=esRegalo?(m.vigenciaHasta||'—'):(sinMembresia?'—':(m.renovacion||renueva));
  const precioTxt=sinMembresia?'':(m.plan==='Anual'?'':(`$${IMDAC.precio||499} <span>MXN / mes</span>`));
  const badge=porCancelar
    ?`<span class="sub-status" style="background:#fff3e0;color:#b86b00">Finaliza el ${renuevaReal}</span>`
    :sinMembresia?`<span class="sub-status" style="background:#fde8e8;color:#c0392b">Sin membresía</span>`
    :`<span class="sub-status">${estado==='Activo'?'Activa':estado}</span>`;
  return `<h1 class="page-h">Mi Suscripción</h1><p class="page-sub">Detalles de tu plan y beneficios activos.</p>
  <div class="sub-card">
    <div class="sub-top"><span class="sub-badge">✦ Premium</span>${badge}</div>
    <div class="sub-plan">${plan}</div>
    ${precioTxt?`<div class="sub-price">${precioTxt}</div>`:''}
    <div class="sub-divider"></div>
    <div class="sub-meta2">
      <div><div class="ml">Miembro desde</div><div class="mv">${alta}</div></div>
      <div><div class="ml">${esRegalo?'Acceso hasta':(porCancelar?'Acceso hasta':'Próxima renovación')}</div><div class="mv">${renuevaReal}</div></div>
      <div><div class="ml">Método de pago</div><div class="mv">${esRegalo?'Cortesía IMDAC':(sinMembresia?'—':'Stripe')}</div></div>
    </div>
    ${porCancelar?`<p style="color:#b86b00;font-size:.88rem;margin-top:12px">Tu suscripción está cancelada: no se te cobrará de nuevo y conservas el acceso hasta el ${renuevaReal}.</p>`:''}
    <div class="sub-actions">
      ${esRegalo?'' : sinMembresia
        ?`<button class="btn-primary" style="width:auto" onclick="renderPaywall('')">Suscribirme ahora →</button>`
        : porCancelar
        ?`<button class="btn-manage" onclick="reactivarSub()">Reactivar suscripción</button>`
        :`<button class="btn-cancel" onclick="cancelarSub()">Cancelar suscripción</button>`}
    </div>
  </div>
  <h3 class="plan-section-title">Lo que incluye tu plan</h3>
  <p class="plan-section-sub">${sinMembresia?'Esto se activa en cuanto tengas tu membresía.':'Todo esto viene con tu membresía activa.'}</p>
  <div class="plan-grid">
    ${incluye.map(i=>`<div class="plan-item"><div class="pic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${i[2]}"/></svg></div><b>${i[0]}</b><span>${i[1]}</span></div>`).join('')}
  </div>
  <div class="legal-links">
    <button onclick="go('terminos')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>Términos y Condiciones</button>
    <button onclick="go('privacidad')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>Política de Privacidad</button>
  </div>`;
}

/* tracking ligero para logros (por dispositivo) */
function _statArr(k){try{return JSON.parse(localStorage.getItem(k)||'[]');}catch(e){return [];}}
function registrarVisita(){
  const hoy=new Date().toISOString().slice(0,10);
  const dias=_statArr('imdac_dias');
  if(!dias.includes(hoy)){dias.push(hoy);try{localStorage.setItem('imdac_dias',JSON.stringify(dias.slice(-400)));}catch(e){}}
}
function registrarCertDescargado(cursoId){
  const arr=_statArr('imdac_certs');
  if(!arr.includes(cursoId)){arr.push(cursoId);try{localStorage.setItem('imdac_certs',JSON.stringify(arr));}catch(e){}}
}
/* Lunes 00:00 de la semana de una fecha, para agrupar días visitados por semana. */
function _inicioSemana(d){const x=new Date(d);const dia=(x.getDay()+6)%7;x.setDate(x.getDate()-dia);x.setHours(0,0,0,0);return x;}
function diasVisitaSemanaActual(){
  const inicio=_inicioSemana(new Date());
  const set=new Set();
  _statArr('imdac_dias').forEach(f=>{const d=new Date(f+'T00:00:00');if(d>=inicio)set.add((d.getDay()+6)%7);});
  return set; // índices 0=lunes … 6=domingo
}
function rachaSemanas(){
  const dias=_statArr('imdac_dias'); if(!dias.length)return 0;
  const semanas=new Set(dias.map(f=>_inicioSemana(new Date(f+'T00:00:00')).toISOString().slice(0,10)));
  let racha=0,cur=_inicioSemana(new Date());
  while(semanas.has(cur.toISOString().slice(0,10))){racha++;cur=new Date(cur);cur.setDate(cur.getDate()-7);}
  return racha;
}
/* Nivel por puntos: 10 por clase vista, 50 por curso completado — mismas
   cifras que ya mostraba calcLogros() en sus metas, solo que ahora también
   se traducen en una progresión visual. Nombres reutilizan el vocabulario
   de obra que ya usan los logros (Constructor, Residente, Maestro de obra),
   para no inventar un segundo vocabulario de niveles sin relación. */
const NIVELES_LOGROS=[{n:'Aprendiz',min:0},{n:'Oficial',min:100},{n:'Residente',min:300},{n:'Maestro de obra',min:600}];
function nivelPorPuntos(pts){
  let actual=NIVELES_LOGROS[0],siguiente=NIVELES_LOGROS[1]||null;
  for(let i=0;i<NIVELES_LOGROS.length;i++){if(pts>=NIVELES_LOGROS[i].min){actual=NIVELES_LOGROS[i];siguiente=NIVELES_LOGROS[i+1]||null;}}
  return{actual,siguiente};
}
function calcLogros(){
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const progs=Object.values(DATA.progresos||{});
  const iniciados=progs.filter(p=>p>0).length;
  const completos=progs.filter(p=>p>=100).length;
  const clasesTot=Object.values(DATA.clasesHechas||{}).reduce((a,arr)=>a+(arr?arr.length:0),0);
  const misTemas=(DATA.foro||[]).filter(t=>t.autorUid===uid);
  const likesRecibidos=misTemas.reduce((a,t)=>a+(t.likes||0),0);
  const likesDados=(DATA.foro||[]).filter(t=>(t.likedBy||[]).includes(uid)).length;
  const diLike=likesDados>0;
  const catsCompletas=new Set(DATA.cursos.filter(c=>(DATA.progresos[c.id]||0)>=100).map(c=>c.categoria||'General')).size;
  const certsDesc=_statArr('imdac_certs').length;
  const diasVisita=_statArr('imdac_dias').length;
  /* Metas relativas al catálogo que este socio ve.
     Estaban fijas en 3/5/7/10 de cuando el catálogo tenía 10 cursos siempre. Al
     ocultar cursos (estado "Borrador"), /catalogo devuelve menos y esas metas se
     volvían inalcanzables: la insignia quedaba en pantalla como una promesa que
     el club ya no puede cumplir. Ahora salen del catálogo recibido.
     Las fracciones reproducen las metas originales sobre 10 cursos —
     3/10, 5/10 (la "mitad"), 7/10 y el catálogo entero— así que con el catálogo
     completo nada cambia respecto a antes.
     Si el catálogo aún no ha llegado (recarga, modo demo), se usan las de
     siempre en vez de mostrar metas de 1. */
  const totalCursos=(DATA.cursos||[]).length;
  const metaCursos=(fraccion,porDefecto)=>totalCursos?Math.max(1,Math.ceil(totalCursos*fraccion)):porDefecto;
  const mConstructor=metaCursos(0.3,3);
  const mSupervisor=metaCursos(0.5,5);
  const mResidente=metaCursos(0.7,7);
  const mMaestro=metaCursos(1,10);
  const cursosTxt=(n)=>`${n} curso${n===1?'':'s'}`;
  // Las categorías del catálogo visible, por el mismo motivo: si sólo quedaran
  // dos a la vista, "3 categorías distintas" sería inalcanzable.
  const totalCats=new Set((DATA.cursos||[]).map(c=>c.categoria||'General')).size;
  const mCategorias=totalCats?Math.min(3,totalCats):3;
  const lista=[
    {n:'Primer paso',d:'Inicia tu primer curso',ic:'🎯',v:iniciados,m:1,g:'aprendizaje'},
    {n:'Manos a la obra',d:'Completa tu primera clase',ic:'🧱',v:clasesTot,m:1,g:'aprendizaje'},
    {n:'Pico y pala',d:'Completa 10 clases',ic:'🔨',v:clasesTot,m:10,g:'aprendizaje'},
    {n:'Media jornada',d:'Completa 25 clases',ic:'⏱️',v:clasesTot,m:25,g:'aprendizaje'},
    {n:'Jornada completa',d:'Completa 50 clases',ic:'🚧',v:clasesTot,m:50,g:'aprendizaje'},
    {n:'Cimientos firmes',d:'Completa tu primer curso',ic:'🏠',v:completos,m:1,g:'aprendizaje'},
    {n:'Constructor',d:`Completa ${cursosTxt(mConstructor)}`,ic:'🏗️',v:completos,m:mConstructor,g:'aprendizaje'},
    {n:'Supervisor',d:`Completa ${cursosTxt(mSupervisor)} · mitad del catálogo`,ic:'📐',v:completos,m:mSupervisor,g:'aprendizaje'},
    {n:'Residente de obra',d:`Completa ${cursosTxt(mResidente)}`,ic:'🦺',v:completos,m:mResidente,g:'aprendizaje'},
    {n:'Maestro de obra',d:`Completa los ${cursosTxt(mMaestro)} del catálogo`,ic:'👷',v:completos,m:mMaestro,g:'aprendizaje'},
    {n:'Multidisciplinario',d:`Completa cursos de ${mCategorias} categorías distintas`,ic:'🗂️',v:catsCompletas,m:mCategorias,g:'aprendizaje'},
    {n:'Coleccionista',d:'Descarga tu primer certificado',ic:'📜',v:certsDesc,m:1,g:'certificacion'},
    {n:'Galería de títulos',d:'Descarga 5 certificados',ic:'🖼️',v:certsDesc,m:5,g:'certificacion'},
    {n:'Voz del gremio',d:'Publica tu primer tema en el foro',ic:'💬',v:misTemas.length,m:1,g:'comunidad'},
    {n:'Cronista',d:'Publica 3 temas en el foro',ic:'✍️',v:misTemas.length,m:3,g:'comunidad'},
    {n:'Líder de opinión',d:'Publica 5 temas en el foro',ic:'📣',v:misTemas.length,m:5,g:'comunidad'},
    {n:'Buen colega',d:'Reacciona a un tema del foro',ic:'❤️',v:diLike?1:0,m:1,g:'comunidad'},
    {n:'Mano amiga',d:'Reacciona a 5 temas del foro',ic:'🤝',v:likesDados,m:5,g:'comunidad'},
    {n:'Corazón de oro',d:'Reacciona a 15 temas del foro',ic:'💞',v:likesDados,m:15,g:'comunidad'},
    {n:'Influencer',d:'Recibe 10 reacciones en tus temas',ic:'⭐',v:likesRecibidos,m:10,g:'comunidad'},
    {n:'Voz respetada',d:'Recibe 25 reacciones en tus temas',ic:'🌟',v:likesRecibidos,m:25,g:'comunidad'},
    {n:'Constante',d:'Visita el club 7 días distintos',ic:'📅',v:diasVisita,m:7,g:'constancia'},
    {n:'Racha de fuego',d:'Visita el club 30 días distintos',ic:'🔥',v:diasVisita,m:30,g:'constancia'},
    {n:'Leyenda IMDAC',d:'Catálogo completo + 25 reacciones recibidas',ic:'🏆',v:(completos>=mMaestro&&likesRecibidos>=25)?1:0,m:1,g:'especial'},
  ].map(l=>({...l,ok:l.v>=l.m}));
  const puntos=(Number(DATA.xp)||0)+clasesTot*10+completos*50;
  return{lista,clasesTot,completos,totalCursos,puntos};
}
const LOGROS_GRUPOS=[
  {g:'aprendizaje',t:'Aprendizaje'},
  {g:'certificacion',t:'Certificación'},
  {g:'comunidad',t:'Comunidad'},
  {g:'constancia',t:'Constancia'},
  {g:'especial',t:'Especial'},
];
function logroCard(l){
  const pct=Math.min(100,Math.round((l.v/l.m)*100));
  return `<div class="card logro-card ${l.ok?'ok':''}" style="padding:22px">
    <div class="logro-ic-wrap"><span class="logro-ic">${l.ic}</span></div>
    <h4 style="font-family:var(--font-display);margin:0 0 4px;text-align:center">${l.n}</h4>
    <p style="color:var(--muted);font-size:.86rem;text-align:center">${l.d}</p>
    ${l.ok?'<span class="pill" style="background:var(--rojo-50);color:var(--rojo);margin-top:10px">✓ Desbloqueado</span>'
      :`<div class="logro-bar"><i style="width:${pct}%"></i></div><span class="logro-cnt">${Math.min(l.v,l.m)}/${l.m}</span>`}
  </div>`;
}
function renderLogros(){
  const{lista,clasesTot,completos,totalCursos,puntos}=calcLogros();
  const des=lista.filter(l=>l.ok).length;
  const completados=DATA.cursos.filter(c=>(DATA.progresos[c.id]||0)>=100);
  const{actual,siguiente}=nivelPorPuntos(puntos);
  const rangoIni=actual.min, rangoFin=siguiente?siguiente.min:actual.min;
  const pctNivel=siguiente?Math.max(0,Math.min(1,(puntos-rangoIni)/(rangoFin-rangoIni))):1;
  const r=34,circ=2*Math.PI*r;
  const dias=diasVisitaSemanaActual();
  const DIAS=['L','M','M','J','V','S','D'];
  return `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px"><div><h1 class="page-h">Logros</h1><p class="page-sub">Tu progreso y reconocimientos en el club.</p></div><span class="pill" style="background:var(--rojo-50);color:var(--rojo);font-weight:700">${des}/${lista.length} desbloqueados</span></div>
  <div class="logros-hero">
    <div class="lh-main">
      <div class="lh-pill">🎓 Nivel ${escHtml(actual.n)}</div>
      <div class="lh-pts">${puntos} puntos</div>
      <div class="lh-sub">${siguiente?`${rangoFin-puntos} puntos para ${escHtml(siguiente.n)} · 10 por clase, 50 por curso`:'Nivel máximo alcanzado · 10 por clase, 50 por curso'}</div>
      <div class="lh-track"><i style="width:${Math.round(pctNivel*100)}%"></i></div>
      <div class="lh-stats">
        <div><b>${rachaSemanas()}</b><span>Semanas de racha</span></div>
        <div><b>${clasesTot}</b><span>Clases vistas</span></div>
        <div><b>${completos}/${totalCursos||0}</b><span>Cursos completados</span></div>
      </div>
    </div>
    <div class="lh-ring-wrap">
      <div class="lh-ring"><svg width="96" height="96"><circle cx="48" cy="48" r="${r}" stroke="rgba(255,255,255,.15)" stroke-width="8" fill="none"/><circle cx="48" cy="48" r="${r}" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ*(1-pctNivel)}"/></svg><b>${siguiente?`${puntos}/${rangoFin}`:'MAX'}</b></div>
      <div class="lh-week">${DIAS.map((d,i)=>`<span class="${dias.has(i)?'on':''}">${d}</span>`).join('')}</div>
    </div>
  </div>
  ${LOGROS_GRUPOS.map(({g,t})=>{
    const items=lista.filter(l=>l.g===g); if(!items.length)return '';
    return `<div class="logros-grupo"><h3>${t}</h3><div class="course-grid">${items.map(logroCard).join('')}</div></div>`;
  }).join('')}`;
}
function renderCertificados(){
  const completados=DATA.cursos.filter(c=>(DATA.progresos[c.id]||0)>=100);
  const descargados=new Set(_statArr('imdac_certs'));
  const certIcon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
  const dlIcon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" style="width:15px;height:15px"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>';
  return `<div class="cert-hero">
    <div class="cert-pill">Tu progreso</div>
    <h1>Certificados</h1>
    <p>Descarga la constancia oficial de cada curso que completes en el Club IMDAC, con folio y código QR de verificación.</p>
  </div>
  ${_tieneAcceso()?'':`<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span>Puedes ver tu avance aquí. <b>Descargar tu certificado</b> requiere una membresía vigente (la última clase de cada curso se desbloquea con la membresía).</span>
    <button onclick="renderPaywall('Los certificados son exclusivos para miembros.')">Activar membresía</button>
  </div>`}
  ${completados.length?completados.map(c=>{
    const ya=descargados.has(c.id);
    return `<div class="cert-row">
      <div class="cr-ic">${certIcon}</div>
      <div class="cr-body"><b>${escHtml(c.titulo)}</b><span>${escHtml(c.categoria||'General')}</span></div>
      ${ya?'<span class="cr-badge">✓ Descargado</span>':''}
      <button class="cr-btn" onclick="generarCertificado('${c.id}')">${dlIcon}Descargar PDF</button>
    </div>`;
  }).join(''):`<div class="card"><div class="cert-empty">
    <div class="ce-ic">${certIcon}</div>
    <b>Aún no tienes certificados</b>
    <span>Completa un curso del catálogo para generar tu primera constancia.</span><br>
    <button class="cr-btn" onclick="go('biblioteca')">Ver catálogo de cursos</button>
  </div></div>`}`;
}

function renderConfig(){
  const dark=document.documentElement.dataset.theme==='dark';
  const installed=pwaIsInstalled();
  const ios=pwaIsIOS();
  const prefs=notisPrefs();
  const notifs=[
    ['Nuevos cursos','Recibe aviso cuando se suba un nuevo curso','curso'],
    ['Clases en vivo','Recordatorio antes de cada sesión','webinar'],
    ['Nuevos PDFs','Aviso cuando se publique nuevo material','material'],
    ['Promociones','Ofertas especiales y descuentos del Club','promo'],
    ['Anuncios generales','Avisos importantes del Club','anuncio'],
  ];
  const motivos=['Problema con un curso','Problema de pago o suscripción','Problema técnico','Sugerencia o comentario','Otro'];
  return `<h1 class="page-h">Configuración</h1><p class="page-sub">Preferencias de la aplicación y la cuenta.</p>

  <div class="card cfg-card">
    <h3>Apariencia</h3>
    <div class="cfg-item"><div class="ci-t"><b>Modo oscuro</b><span>Cambia entre tema claro y oscuro</span></div>
      <label class="toggle"><input type="checkbox" ${dark?'checked':''} onchange="toggleTheme()"><span class="tk"></span></label></div>
  </div>

  <div class="card cfg-card">
    <h3>¿Tienes un cupón?</h3>
    <p class="cfg-note" style="margin:-8px 0 16px">Canjea la clave que te compartieron en el canal de WhatsApp o redes de IMDAC. Puede darte monedas o acceso temporal a Herramientas Pro.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <input id="cfg-cupon" placeholder="Ej. CANAL100" style="flex:1;min-width:200px;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);text-transform:uppercase">
      <button class="btn-primary" style="width:auto;padding:13px 24px" onclick="canjearCuponUI()">Canjear</button>
    </div>
  </div>

  <div class="card cfg-card">
    <h3>Notificaciones</h3>
    ${notifs.map(n=>`<div class="cfg-item"><div class="ci-t"><b>${n[0]}</b><span>${n[1]}</span></div>
      <label class="toggle"><input type="checkbox" ${prefs[n[2]]!==false?'checked':''} onchange="setNotiPref('${n[2]}',this.checked)"><span class="tk"></span></label></div>`).join('')}
  </div>

  <div class="card cfg-card">
    <h3>Aplicación IMDAC</h3>
    <p class="cfg-note" style="margin:-8px 0 16px">Instalación opcional y ligera: abre el Club desde tu pantalla de inicio, sin buscar el enlace cada vez.</p>
    <div class="install-banner">
      <img class="ib-ic" src="assets/pwa-192.png" alt="Logo de la aplicación IMDAC">
      <div style="flex:1"><b>${installed?'Club IMDAC instalado':'Instala Club IMDAC'}</b><span data-pwa-status>${installed?'Ya puedes abrirlo como aplicación desde tu dispositivo.':(ios?'En iPhone o iPad te mostraremos los pasos para agregarlo a inicio.':'Se instala como aplicación web y conserva el acceso al sitio.')}</span></div>
      <button class="btn-outline" data-pwa-install onclick="installPWA()" ${installed?'disabled':''}>${installed?'Ya instalada':'Instalar ahora'}</button>
    </div>
  </div>

  <div class="card cfg-card">
    <h3>Idioma y Región</h3>
    <div class="field"><label>Idioma de la plataforma</label><input class="cfg-select cfg-fixed" value="Español (México)" readonly tabindex="-1"><p class="cfg-note">Próximamente más idiomas.</p></div>
    <div class="field" style="margin-top:16px"><label>Zona horaria</label><input class="cfg-select cfg-fixed" value="América/Ciudad de México (GMT-6)" readonly tabindex="-1">
      <p class="cfg-note">Si te encuentras en otra zona horaria, los horarios de clases en vivo se muestran en hora centro de México.</p></div>
  </div>

  <div class="card cfg-card">
    <h3>Seguridad</h3>
    <div class="cfg-item"><div class="ci-t"><b>Cambiar contraseña</b><span>Te enviaremos un correo para restablecer tu contraseña</span></div>
      <button class="btn-outline" onclick="changePass()">Cambiar</button></div>
  </div>

  <div class="card cfg-card">
    <h3>Soporte</h3>
    <p class="cfg-note" style="margin:-8px 0 16px">¿Tienes algún problema o sugerencia? Completa el formulario y te atenderemos por WhatsApp.</p>
    <div class="field"><label>¿Cuál es el motivo de tu contacto?</label>
      <select class="cfg-select" id="sp-motivo"><option value="">— Selecciona una opción —</option>${motivos.map(m=>`<option>${m}</option>`).join('')}</select></div>
    <div class="field" style="margin-top:16px"><label>Descríbenos brevemente tu situación</label>
      <textarea id="sp-desc" rows="3" placeholder="Cuéntanos qué pasó o qué necesitas para ayudarte mejor..." style="width:100%;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);font-family:inherit;resize:none"></textarea></div>
    <div class="field" style="margin-top:16px"><label>¿Qué tan urgente es?</label>
      <div class="urg-pills" id="sp-urg">
        <button class="filter" data-urg="Baja" onclick="setUrg('Baja')">Baja</button>
        <button class="filter active" data-urg="Media" onclick="setUrg('Media')">Media</button>
        <button class="filter" data-urg="Urgente" onclick="setUrg('Urgente')">Urgente</button>
      </div></div>
    <div class="field" style="margin-top:16px"><label>Elige a qué línea deseas contactar:</label>
      <div class="wa-lines">
        <a class="btn-wa" onclick="sendSoporte('${IMDAC.soporte.l1}')"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.138.563 4.14 1.535 5.874L0 24l6.29-1.508A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.814 9.814 0 01-5.058-1.4l-.361-.214-3.735.896.944-3.653-.235-.374A9.817 9.817 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z"/></svg>Línea 1 — ${IMDAC.soporte.l1Label}</a>
        <a class="btn-wa" onclick="sendSoporte('${IMDAC.soporte.l2}')"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.138.563 4.14 1.535 5.874L0 24l6.29-1.508A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.814 9.814 0 01-5.058-1.4l-.361-.214-3.735.896.944-3.653-.235-.374A9.817 9.817 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z"/></svg>Línea 2 — ${IMDAC.soporte.l2Label}</a>
      </div></div>
  </div>`;
}
let _spUrg='Media';
function setUrg(u){_spUrg=u;document.querySelectorAll('#sp-urg .filter').forEach(b=>b.classList.toggle('active',b.dataset.urg===u));}
function sendSoporte(num){
  const motivo=val('sp-motivo')||'Consulta general';
  const desc=val('sp-desc')||'(sin descripción)';
  const txt=`Hola IMDAC, necesito soporte.%0A%0A*Motivo:* ${encodeURIComponent(motivo)}%0A*Urgencia:* ${_spUrg}%0A*Situación:* ${encodeURIComponent(desc)}`;
  window.open(`https://wa.me/${num}?text=${txt}`,'_blank');
}
function changePass(){
  const email=CURRENT_USER?.email;
  if(FB_OK&&email){auth.sendPasswordResetEmail(email).then(()=>toast('Correo de recuperación enviado a '+email)).catch(()=>toast('No se pudo enviar el correo'));}
  else toast('(Demo) Te enviaríamos un correo de recuperación');
}
let _deferredPrompt=null;
function pwaIsInstalled(){
  return window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
}
function pwaIsIOS(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}
function updatePwaInstallUI(){
  const installed=pwaIsInstalled();
  document.querySelectorAll('[data-pwa-entry]').forEach(el=>{el.hidden=installed;});
  document.querySelectorAll('[data-pwa-install]').forEach(btn=>{
    btn.disabled=installed;
    btn.textContent=installed?'Ya instalada':'Instalar ahora';
  });
  document.querySelectorAll('[data-pwa-status]').forEach(el=>{
    if(installed)el.textContent='Ya puedes abrirlo como aplicación desde tu dispositivo.';
  });
}
function showPWAInstructions(){
  const ios=pwaIsIOS();
  const modal=document.getElementById('modal');
  document.getElementById('modal-content').innerHTML=`<div class="modal-body install-guide">
    <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    <img class="install-guide-logo" src="assets/pwa-192.png" alt="Club IMDAC">
    <h3>Instala Club IMDAC</h3>
    <p style="color:var(--muted)">${ios?'En iPhone o iPad se agrega desde el menú Compartir.':'Tu navegador permite agregar el Club como aplicación desde su menú.'}</p>
    <ol class="install-steps">${ios
      ?'<li><span>Toca el botón <b>Compartir</b> del navegador.</span></li><li><span>Elige <b>Agregar a pantalla de inicio</b>.</span></li><li><span>Confirma tocando <b>Agregar</b>.</span></li>'
      :'<li><span>Abre el menú de tu navegador.</span></li><li><span>Elige <b>Instalar aplicación</b> o <b>Agregar a pantalla de inicio</b>.</span></li><li><span>Confirma la instalación.</span></li>'}</ol>
  </div>`;
  modal.classList.add('open');
}
async function installPWA(){
  if(pwaIsInstalled())return toast('Club IMDAC ya está instalado en este dispositivo.');
  if(!_deferredPrompt)return showPWAInstructions();
  const prompt=_deferredPrompt;
  _deferredPrompt=null;
  try{
    await prompt.prompt();
    const choice=await prompt.userChoice;
    if(choice?.outcome==='accepted')toast('Instalando Club IMDAC…');
  }catch(e){showPWAInstructions();}
  updatePwaInstallUI();
}

const LEGAL={
  terminos:{t:'Términos y Condiciones',b:`
    <h4>1. Aceptación</h4><p>Al registrarte y usar el Club de Miembros IMDAC (Instituto Mexicano de Arquitectura y Construcción) aceptas estos Términos y Condiciones en su totalidad. Si no estás de acuerdo, no utilices la plataforma.</p>
    <h4>2. Objeto del servicio</h4><p>El Club ofrece contenido educativo y profesional en arquitectura y construcción: cursos grabados, webinars, material descargable, herramientas de obra, foro de comunidad y certificados de finalización. El contenido tiene fines formativos y de actualización profesional; no sustituye la responsiva de un perito o profesional certificado.</p>
    <h4>3. Membresía y pagos</h4><p>La membresía es personal e intransferible. El acceso se mantiene mientras la suscripción esté activa y al corriente de pago. Los precios pueden actualizarse; cualquier cambio se notificará dentro de la plataforma antes de aplicarse a tu siguiente periodo.</p>
    <h4>4. Liberación de contenido</h4><p>Algunos cursos se liberan de forma programada conforme a tu antigüedad como miembro. IMDAC puede agregar, actualizar o retirar cursos, webinars y materiales para mantener el catálogo vigente.</p>
    <h4>5. Propiedad intelectual</h4><p>Todo el contenido (videos, documentos, plantillas, marca y diseño) es propiedad de IMDAC o de sus licenciantes. Queda prohibida su reproducción, descarga no autorizada, redistribución o reventa. El uso indebido puede resultar en la cancelación de la cuenta sin reembolso, además de las acciones legales que correspondan.</p>
    <h4>6. Conducta en la comunidad</h4><p>En el foro y espacios de comunidad debes mantener un trato respetuoso y profesional. No se permite spam, contenido ofensivo, publicidad no autorizada ni suplantación de identidad. IMDAC puede moderar, editar o eliminar contenido y suspender cuentas que incumplan estas normas.</p>
    <h4>7. Certificados</h4><p>Los certificados emitidos acreditan la finalización del curso correspondiente dentro del Club. No constituyen título profesional, cédula ni certificación oficial ante autoridades, salvo que se indique expresamente lo contrario.</p>
    <h4>8. Disponibilidad</h4><p>IMDAC procura mantener la plataforma disponible de forma continua, pero no garantiza la ausencia de interrupciones por mantenimiento, fallas técnicas o causas de fuerza mayor.</p>
    <h4>9. Modificaciones</h4><p>IMDAC puede actualizar estos términos en cualquier momento. La versión vigente estará siempre disponible en la plataforma; el uso continuado implica su aceptación.</p>
    <h4>10. Contacto</h4><p>Para dudas sobre estos términos, contáctanos por los canales de soporte disponibles dentro de la plataforma.</p>`},
  privacidad:{t:'Política de Privacidad',b:`
    <h4>1. Responsable</h4><p>IMDAC (Instituto Mexicano de Arquitectura y Construcción) es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.</p>
    <h4>2. Datos que recopilamos</h4><p>Únicamente la información necesaria para operar tu membresía: nombre, correo electrónico, datos de contacto y, en su caso, información profesional que decidas proporcionar. Los pagos se procesan a través de proveedores especializados; IMDAC no almacena los datos completos de tu tarjeta.</p>
    <h4>3. Finalidades</h4><p>Usamos tus datos para: crear y administrar tu cuenta, darte acceso al contenido, emitir certificados a tu nombre, enviarte avisos del Club, brindarte soporte y mejorar la plataforma.</p>
    <h4>4. Servicios de terceros</h4><p>La plataforma utiliza servicios tecnológicos de terceros para autenticación, base de datos y procesamiento de pagos (como Google Firebase y Stripe), que tratan datos conforme a sus propias políticas y estándares de seguridad. No vendemos ni compartimos tus datos con terceros para fines distintos a la operación del Club sin tu consentimiento.</p>
    <h4>5. Almacenamiento local</h4><p>La aplicación guarda en tu dispositivo preferencias y estados de uso (por ejemplo, tema oscuro, notificaciones leídas y avance local) para mejorar tu experiencia. Puedes borrarlos limpiando los datos del navegador.</p>
    <h4>6. Derechos ARCO</h4><p>Puedes solicitar el acceso, rectificación, cancelación u oposición del tratamiento de tus datos en cualquier momento, contactando a soporte desde la plataforma. Atenderemos tu solicitud en los plazos que marca la ley.</p>
    <h4>7. Conservación</h4><p>Conservamos tus datos mientras tu cuenta esté activa y por el tiempo necesario para cumplir obligaciones legales. Al eliminarse tu cuenta, los datos se suprimen o anonimizan conforme a la normativa aplicable.</p>
    <h4>8. Cambios a esta política</h4><p>Cualquier actualización se publicará en la plataforma. El uso continuado del Club implica la aceptación de la versión vigente.</p>
    <h4>9. Cookies</h4><p>Usamos cookies y almacenamiento local necesarios para mantener tu sesión iniciada y recordar preferencias (como el tema oscuro). Si activas las cookies de personalización, también nos ayudan a entender cómo usas la plataforma para mejorarla. Puedes aceptarlas o borrarlas desde la configuración de tu navegador en cualquier momento; bloquear las necesarias puede impedir que la sesión se mantenga iniciada.</p>`}
};
function mostrarLegal(tipo){
  const L=LEGAL[tipo]; if(!L)return;
  let ovl=document.getElementById('legal-ovl');
  if(!ovl){ovl=document.createElement('div');ovl.id='legal-ovl';ovl.className='legal-ovl';document.body.appendChild(ovl);}
  ovl.innerHTML=`<div class="legal-wrap">
    <button class="legal-back" onclick="cerrarLegal()">← Volver al registro</button>
    <h1 class="page-h">${L.t}</h1>
    <div class="card legal-body">${L.b}<p style="margin-top:20px;font-size:.84rem;color:var(--muted)">Última actualización: mayo 2026 · Instituto Mexicano de Arquitectura y Construcción.</p></div>
    <button class="btn-primary legal-ok" onclick="cerrarLegal()">Entendido, volver</button>
  </div>`;
  ovl.style.display='block'; ovl.scrollTop=0;
}
function cerrarLegal(){const o=document.getElementById('legal-ovl');if(o)o.style.display='none';}
function renderTerminos(){return `<h1 class="page-h">${LEGAL.terminos.t}</h1><div class="card legal-body" style="max-width:760px">${LEGAL.terminos.b}<p style="margin-top:20px;font-size:.84rem;color:var(--muted)">Última actualización: mayo 2026 · Instituto Mexicano de Arquitectura y Construcción.</p></div>`;}
function renderPrivacidad(){return `<h1 class="page-h">${LEGAL.privacidad.t}</h1><div class="card legal-body" style="max-width:760px">${LEGAL.privacidad.b}<p style="margin-top:20px;font-size:.84rem;color:var(--muted)">Última actualización: mayo 2026 · Instituto Mexicano de Arquitectura y Construcción.</p></div>`;}

function emptyState(sec,title,desc){
  return `<div class="card"><div class="empty"><div class="ic"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg></div><b>${title}</b><span>${desc}</span></div></div>`;
}

/* ====== 6. HERRAMIENTAS DE OBRA ====== */
function renderFichaObra(){
  // Capturar datos es la parte de pago, no solo generar el PDF -- antes estos
  // campos no llamaban a requiereMembresiaAccion y un visitante podia escribir
  // libremente toda la ficha, solo se topaba con el muro hasta darle a
  // "Generar PDF". El aviso debe salir desde que intenta escribir.
  const fg=`onfocus="requiereMembresiaAccion('Generar y descargar fichas de obra requiere membresía.')"`;
  return `<h1 class="page-h">Ficha de Obra</h1><p class="page-sub">Genera una ficha técnica de obra en PDF lista para imprimir.</p>
  ${bannerHerramientaPro()}
  <div class="card" style="padding:30px;max-width:760px"><div class="form-grid">
    <div class="field form-full"><label>Nombre de la obra</label><input id="fo-obra" ${fg} placeholder="Ej. Casa habitación dos niveles"></div>
    <div class="field"><label>Cliente / Propietario</label><input id="fo-cliente" ${fg} placeholder="Nombre"></div>
    <div class="field"><label>Ubicación</label><input id="fo-ubic" ${fg} placeholder="Calle, colonia, ciudad"></div>
    <div class="field"><label>Superficie (m²)</label><input id="fo-sup" ${fg} type="number" placeholder="0"></div>
    <div class="field"><label>Tipo de obra</label><input id="fo-tipo" ${fg} placeholder="Residencial / Comercial / Industrial"></div>
    <div class="field"><label>Responsable (DRO)</label><input id="fo-dro" ${fg} placeholder="Director Responsable de Obra"></div>
    <div class="field"><label>Fecha de inicio</label><input id="fo-inicio" ${fg} type="date"></div>
    <div class="field form-full"><label>Descripción / Alcances</label><textarea id="fo-desc" ${fg} rows="3" placeholder="Detalle de la obra..." style="width:100%;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);font-family:inherit;resize:none"></textarea></div>
  </div><button class="btn-primary" style="width:auto;padding:13px 30px;margin-top:8px" onclick="genFichaPDF()">📄 Generar PDF</button></div>`;
}
function genFichaPDF(){
  if(!requiereMembresiaAccion('Generar y descargar fichas de obra requiere membresía.'))return;
  loadJsPDF(()=>{
    const {jsPDF}=window.jspdf; const doc=new jsPDF();
    doc.setFillColor(13,13,13);doc.rect(0,0,210,32,'F');doc.setFillColor(255,44,44);doc.rect(0,32,210,2.5,'F');
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(20);doc.text('IMDAC',16,16);
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.text('Instituto Mexicano de Arquitectura y Construcción',16,23);
    doc.setTextColor(255,44,44);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('FICHA TÉCNICA DE OBRA',150,18,{align:'center'});
    let y=48; const row=(l,v)=>{doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(120,120,120);doc.text(l.toUpperCase(),16,y);doc.setFont('helvetica','normal');doc.setFontSize(11);doc.setTextColor(20,20,20);doc.text(v||'—',16,y+6);y+=16;};
    row('Nombre de la obra',val('fo-obra'));row('Cliente / Propietario',val('fo-cliente'));row('Ubicación',val('fo-ubic'));row('Superficie',val('fo-sup')?val('fo-sup')+' m²':'');row('Tipo de obra',val('fo-tipo'));row('Responsable (DRO)',val('fo-dro'));row('Fecha de inicio',val('fo-inicio'));
    doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(120,120,120);doc.text('DESCRIPCIÓN / ALCANCES',16,y);y+=6;doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(20,20,20);doc.text(doc.splitTextToSize(val('fo-desc')||'—',178),16,y);
    doc.setFontSize(8);doc.setTextColor(150,150,150);doc.text('Generado por IMDAC · Club de Miembros · '+new Date().toLocaleDateString('es-MX'),16,285);doc.save('ficha-obra-imdac.pdf');toast('Ficha de obra generada');
  });
}

/* Checklist de Supervisión de Obra. Complementa la Ficha de Obra con una
   revisión práctica por etapas. Esto es
   accionable: se marca en vivo y se exporta con lo marcado. No se guarda
   entre sesiones (es una herramienta de repaso puntual, no un registro). */
const CHECKLIST_OBRA=[
  {etapa:'Preliminares',items:[
    'Trazo y nivel verificados contra proyecto',
    'Banco de nivel (BM) protegido y accesible',
    'Licencias y permisos vigentes en obra',
    'Bodega y área de resguardo de materiales delimitada',
    'Señalización y protecciones de seguridad instaladas'
  ]},
  {etapa:'Cimentación',items:[
    'Estudio de mecánica de suelos revisado contra lo encontrado en excavación',
    'Niveles de desplante verificados',
    'Acero de refuerzo colocado según proyecto (diámetro, separación, recubrimiento)',
    'Plantilla de concreto colada antes del armado',
    'Ademe o talud seguro en excavaciones mayores a 1.2 m'
  ]},
  {etapa:'Estructura',items:[
    'Verticalidad de castillos y columnas verificada',
    'Recubrimientos mínimos de acero respetados',
    'Cimbra limpia y bien apuntalada antes de colar',
    'Muestras de concreto tomadas para prueba de resistencia (cilindros)',
    'Juntas constructivas según proyecto'
  ]},
  {etapa:'Instalaciones',items:[
    'Pendientes de drenaje verificadas antes de cubrir tuberías',
    'Pruebas de hermeticidad en instalación hidráulica realizadas',
    'Instalación eléctrica revisada contra NOM-001-SEDE',
    'Registros y pozos de visita accesibles y bien ubicados'
  ]},
  {etapa:'Acabados',items:[
    'Aplanados a plomo y nivel',
    'Juntas de dilatación respetadas en pisos',
    'Pendientes correctas en áreas húmedas (baños, azoteas)',
    'Limpieza final de obra realizada'
  ]}
];
let _chkState={}, _chkObraNombre='';
function renderChecklist(){
  const total=CHECKLIST_OBRA.reduce((s,e)=>s+e.items.length,0);
  const hechos=Object.values(_chkState).filter(Boolean).length;
  return `<h1 class="page-h">Checklist de Supervisión de Obra</h1><p class="page-sub">Marca lo que ya revisaste en cada etapa. No se guarda entre sesiones — expórtalo a PDF si necesitas conservarlo.</p>
  ${bannerHerramientaPro()}
  <div class="card" style="padding:22px 26px;max-width:760px;margin-bottom:18px">
    <div class="field form-full" style="margin:0"><label>Nombre de la obra (para el PDF)</label><input id="chk-obra" onfocus="requiereMembresiaAccion('El checklist está disponible para miembros.')" placeholder="Ej. Casa habitación dos niveles" value="${escHtml(_chkObraNombre)}" oninput="_chkObraNombre=this.value"></div>
  </div>
  <div class="calc-result" style="max-width:760px;margin-bottom:20px"><b id="chk-progreso">${hechos}/${total}</b><span>puntos revisados</span></div>
  ${CHECKLIST_OBRA.map((e,ei)=>`
  <div class="tool-intro" style="max-width:760px">
    <h3 style="font-family:var(--font-display);margin-bottom:14px">${e.etapa}</h3>
    ${e.items.map((it,ii)=>`<label class="chk-item"><input type="checkbox" ${_chkState[ei+'-'+ii]?'checked':''} onchange="toggleChk(this,${ei},${ii})"><span>${it}</span></label>`).join('')}
  </div>`).join('')}
  <button class="btn-primary" style="width:auto;padding:13px 30px" onclick="exportChecklistPDF()">📄 Exportar checklist a PDF</button>`;
}
function toggleChk(box,ei,ii){
  if(!requiereMembresiaAccion('El checklist está disponible para miembros.')){
    box.checked=!box.checked; // revertir el clic visual ya que no se le permite marcar
    return;
  }
  const k=ei+'-'+ii; _chkState[k]=!_chkState[k];
  const total=CHECKLIST_OBRA.reduce((s,e)=>s+e.items.length,0);
  const hechos=Object.values(_chkState).filter(Boolean).length;
  const el=document.getElementById('chk-progreso'); if(el)el.textContent=hechos+'/'+total;
}
function exportChecklistPDF(){
  if(!requiereMembresiaAccion('Exportar el checklist a PDF requiere membresía.'))return;
  loadJsPDF(()=>{
    const {jsPDF}=window.jspdf; const doc=new jsPDF();
    doc.setFillColor(13,13,13);doc.rect(0,0,210,32,'F');
    doc.setFillColor(255,44,44);doc.rect(0,32,210,2.5,'F');
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(20);doc.text('IMDAC',16,16);
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.text('Instituto Mexicano de Arquitectura y Construcción',16,23);
    doc.setTextColor(255,44,44);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('CHECKLIST DE SUPERVISIÓN DE OBRA',150,18,{align:'center'});
    let y=44;doc.setTextColor(20,20,20);
    doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('OBRA: '+(_chkObraNombre||'—'),16,y);y+=6;
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(120,120,120);doc.text('Fecha: '+new Date().toLocaleDateString('es-MX'),16,y);y+=10;
    CHECKLIST_OBRA.forEach((e,ei)=>{
      if(y>265){doc.addPage();y=20;}
      doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(255,44,44);doc.text(e.etapa,16,y);y+=7;
      e.items.forEach((it,ii)=>{
        if(y>275){doc.addPage();y=20;}
        const ok=!!_chkState[ei+'-'+ii];
        doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(20,20,20);
        doc.text(doc.splitTextToSize((ok?'[x] ':'[ ] ')+it,178),18,y);y+=6;
      });
      y+=4;
    });
    doc.setFontSize(8);doc.setTextColor(150,150,150);
    doc.text('Generado por IMDAC · Club de Miembros · '+new Date().toLocaleDateString('es-MX'),16,290);
    doc.save('checklist-obra-imdac.pdf'); toast('Checklist exportado');
  });
}

function renderCalculadora(){
  return `<h1 class="page-h">Calculadora de Materiales</h1><p class="page-sub">Estima volúmenes y cantidades base para tu obra.</p>
  ${bannerHerramientaPro()}
  <div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:4px">Concreto (losa / firme)</h3>
    <p style="color:var(--muted);font-size:.88rem;margin-bottom:18px">Calcula el volumen y materiales para una losa de concreto.</p>
    <div class="tool-row">
      <div class="field"><label>Largo (m)</label><input id="cc-largo" type="number" value="0" oninput="calcConcreto()"></div>
      <div class="field"><label>Ancho (m)</label><input id="cc-ancho" type="number" value="0" oninput="calcConcreto()"></div>
      <div class="field"><label>Espesor (cm)</label><input id="cc-esp" type="number" value="10" oninput="calcConcreto()"></div>
      <div class="field"><label>Resistencia f'c</label><select id="cc-fc" class="cfg-select" onchange="calcConcreto()"><option value="150">150 kg/cm²</option><option value="200" selected>200 kg/cm²</option><option value="250">250 kg/cm²</option><option value="300">300 kg/cm²</option></select></div>
    </div>
    <div class="calc-result"><b id="cc-vol">0.00 m³</b><span>Volumen de concreto · ≈ <span id="cc-sacos">0</span> sacos de cemento · <span id="cc-arena">0</span> m³ arena · <span id="cc-grava">0</span> m³ grava</span></div>
  </div>
  <div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:4px">Muro de block / tabique</h3>
    <p style="color:var(--muted);font-size:.88rem;margin-bottom:18px">Estima piezas para un muro.</p>
    <div class="tool-row">
      <div class="field"><label>Largo del muro (m)</label><input id="bk-largo" type="number" value="0" oninput="calcBlock()"></div>
      <div class="field"><label>Alto del muro (m)</label><input id="bk-alto" type="number" value="0" oninput="calcBlock()"></div>
    </div>
    <div class="calc-result"><b id="bk-piezas">0 piezas</b><span>Block 15×20×40 cm · 12.5 pzas/m² (incluye 5% desperdicio)</span></div>
  </div>
  <div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:4px">Acero de refuerzo</h3>
    <p style="color:var(--muted);font-size:.88rem;margin-bottom:18px">Calcula el peso de varilla que necesitas, por diámetro.</p>
    <div class="tool-row">
      <div class="field"><label>Varilla</label><select id="ac-var" class="cfg-select" onchange="calcAcero()">
        <option value="3">#3 (3/8") · 0.559 kg/m</option>
        <option value="4" selected>#4 (1/2") · 0.993 kg/m</option>
        <option value="5">#5 (5/8") · 1.552 kg/m</option>
        <option value="6">#6 (3/4") · 2.235 kg/m</option>
        <option value="8">#8 (1") · 3.973 kg/m</option>
      </select></div>
      <div class="field"><label>Número de varillas</label><input id="ac-num" type="number" value="0" oninput="calcAcero()"></div>
      <div class="field form-full"><label>Longitud de cada varilla (m)</label><input id="ac-long" type="number" value="0" oninput="calcAcero()"></div>
    </div>
    <div class="calc-result"><b id="ac-peso">0.00 kg</b><span>Peso total de acero estimado</span></div>
  </div>
  <button class="btn-primary" style="width:auto;padding:13px 30px" onclick="exportCalcPDF()">📄 Exportar cálculo a PDF</button>`;
}
const PESO_VARILLA={3:0.559,4:0.993,5:1.552,6:2.235,8:3.973};
function calcAcero(){
  if(!requiereMembresiaAccion('La calculadora está disponible para miembros.'))return;
  const peso=PESO_VARILLA[val('ac-var')||'4']||0.993;
  const num=+val('ac-num'),largo=+val('ac-long');
  document.getElementById('ac-peso').textContent=(peso*num*largo).toFixed(2)+' kg';
}
function exportCalcPDF(){
  if(!requiereMembresiaAccion('Exportar cálculos a PDF requiere membresía.'))return;
  loadJsPDF(()=>{
    const {jsPDF}=window.jspdf;const doc=new jsPDF();
    doc.setFillColor(13,13,13);doc.rect(0,0,210,32,'F');doc.setFillColor(255,44,44);doc.rect(0,32,210,2.5,'F');
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(20);doc.text('IMDAC',16,16);
    doc.setFontSize(8);doc.setFont('helvetica','normal');doc.text('Instituto Mexicano de Arquitectura y Construcción',16,23);
    doc.setTextColor(255,44,44);doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('CÁLCULO DE MATERIALES',150,18,{align:'center'});
    let y=50;doc.setTextColor(20,20,20);
    const sec=(t)=>{doc.setFont('helvetica','bold');doc.setFontSize(13);doc.setTextColor(255,44,44);doc.text(t,16,y);y+=8;doc.setTextColor(20,20,20);};
    const row=(l,v)=>{doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(110,110,110);doc.text(l,18,y);doc.setFont('helvetica','bold');doc.setTextColor(20,20,20);doc.text(String(v),120,y);y+=7;};
    sec('Concreto (losa / firme)');
    row('Dimensiones',`${val('cc-largo')||0} x ${val('cc-ancho')||0} m, esp. ${val('cc-esp')||0} cm, f'c=${val('cc-fc')||200}`);
    row('Volumen de concreto',document.getElementById('cc-vol')?.textContent||'0 m³');
    row('Sacos de cemento (aprox.)',document.getElementById('cc-sacos')?.textContent||'0');
    row('Arena',`${document.getElementById('cc-arena')?.textContent||'0'} m³`);
    row('Grava',`${document.getElementById('cc-grava')?.textContent||'0'} m³`);
    y+=6;sec('Muro de block');
    row('Dimensiones del muro',`${val('bk-largo')||0} x ${val('bk-alto')||0} m`);
    row('Piezas de block (con 5% desperdicio)',document.getElementById('bk-piezas')?.textContent||'0');
    y+=6;sec('Acero de refuerzo');
    row('Varilla',`#${val('ac-var')||4}`);
    row('Número de varillas',val('ac-num')||0);
    row('Longitud por varilla',`${val('ac-long')||0} m`);
    row('Peso total',document.getElementById('ac-peso')?.textContent||'0.00 kg');
    doc.setFontSize(8);doc.setTextColor(150,150,150);
    doc.text('Cálculo de referencia generado por IMDAC · Club de Miembros · '+new Date().toLocaleDateString('es-MX'),16,285);
    doc.text('Los valores son estimados. Ajusta según proyecto, proveedor y normativa vigente.',16,290);
    doc.save('calculo-materiales-imdac.pdf');toast('PDF generado');
  });
}
function calcConcreto(){
  if(!requiereMembresiaAccion('La calculadora está disponible para miembros.'))return;
  const l=+val('cc-largo'),a=+val('cc-ancho'),e=+val('cc-esp')/100;
  const vol=l*a*e;
  const sacosM3={150:6,200:7,250:8,300:9}[val('cc-fc')||'200']||7;
  document.getElementById('cc-vol').textContent=vol.toFixed(2)+' m³';
  document.getElementById('cc-sacos').textContent=Math.ceil(vol*sacosM3);
  document.getElementById('cc-arena').textContent=(vol*0.51).toFixed(2);
  document.getElementById('cc-grava').textContent=(vol*0.68).toFixed(2);
}
function calcBlock(){
  if(!requiereMembresiaAccion('La calculadora está disponible para miembros.'))return;
  const l=+val('bk-largo'),h=+val('bk-alto');
  const piezas=Math.ceil(l*h*12.5*1.05);
  document.getElementById('bk-piezas').textContent=piezas+' piezas';
}

/* Calculadora de Honorarios — % de referencia según práctica común en
   México por tipo de servicio. Editable: el % es solo un punto de partida,
   nunca una tarifa fija (varía por negociación, región y complejidad). */
const HONORARIOS_DEFAULT={anteproyecto:1.5,ejecutivo:5,supervision:4,dro:3,integral:10};
function renderHonorarios(){
  return `<h1 class="page-h">Calculadora de Honorarios</h1><p class="page-sub">Estima tus honorarios profesionales como % del costo de la obra.</p>
  ${bannerHerramientaPro()}
  <div class="tool-intro">
    <div class="tool-row">
      <div class="field"><label>Costo estimado de la obra (MXN)</label><input id="ho-costo" type="number" value="0" oninput="calcHonorarios()"></div>
      <div class="field"><label>Tipo de servicio</label><select id="ho-tipo" class="cfg-select" onchange="calcHonorarios()">
        <option value="anteproyecto">Anteproyecto (diseño conceptual)</option>
        <option value="ejecutivo" selected>Proyecto ejecutivo completo</option>
        <option value="supervision">Supervisión de obra</option>
        <option value="dro">Dirección Responsable de Obra (DRO)</option>
        <option value="integral">Diseño integral (todo incluido)</option>
      </select></div>
    </div>
    <div class="tool-row">
      <div class="field form-full"><label>% de honorario (ajustable)</label><input id="ho-pct" type="number" step="0.1" value="5" oninput="calcHonorarios(true)"></div>
    </div>
    <div class="calc-result"><b id="ho-total">$0.00</b><span>Honorario estimado</span></div>
    <p style="color:var(--muted);font-size:.78rem;margin-top:10px">* Porcentajes de referencia según práctica común en México — ajusta según tu experiencia, complejidad del proyecto y acuerdo con el cliente.</p>
  </div>`;
}
function calcHonorarios(manual){
  if(!requiereMembresiaAccion('La calculadora está disponible para miembros.'))return;
  if(!manual){
    const pct=HONORARIOS_DEFAULT[val('ho-tipo')||'ejecutivo']||5;
    document.getElementById('ho-pct').value=pct;
  }
  const costo=+val('ho-costo'), pct=+val('ho-pct');
  document.getElementById('ho-total').textContent='$'+(costo*pct/100).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
}

/* Calculadora de Presupuesto Rápido — modelo simplificado costo directo +
   % indirectos + % utilidad (cada uno sobre el costo directo), para pasar
   de "cuánto me cuesta" a "cuánto cobro" sin trabajar a pérdida. */
function renderPresupuesto(){
  return `<h1 class="page-h">Calculadora de Presupuesto Rápido</h1><p class="page-sub">Pasa de costo directo a precio de venta, con indirectos y utilidad.</p>
  ${bannerHerramientaPro()}
  <div class="tool-intro">
    <div class="tool-row">
      <div class="field"><label>Costo directo (materiales + mano de obra)</label><input id="pr-directo" type="number" value="0" oninput="calcPresupuesto()"></div>
      <div class="field"><label>% Indirectos (administración, imprevistos)</label><input id="pr-indirectos" type="number" step="0.1" value="12" oninput="calcPresupuesto()"></div>
      <div class="field form-full"><label>% Utilidad</label><input id="pr-utilidad" type="number" step="0.1" value="15" oninput="calcPresupuesto()"></div>
    </div>
    <div class="calc-result"><b id="pr-total">$0.00</b><span>Precio de venta sugerido</span></div>
    <div style="margin-top:16px;font-size:.86rem;color:var(--muted)">
      <div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)"><span>Costo directo</span><b id="pr-d" style="color:var(--text)">$0.00</b></div>
      <div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)"><span>+ Indirectos</span><b id="pr-i" style="color:var(--text)">$0.00</b></div>
      <div style="display:flex;justify-content:space-between;padding:5px 0"><span>+ Utilidad</span><b id="pr-u" style="color:var(--text)">$0.00</b></div>
    </div>
    <p style="color:var(--muted);font-size:.78rem;margin-top:14px">* Modelo simplificado de referencia. Ajusta los porcentajes a tu operación real.</p>
  </div>`;
}
function calcPresupuesto(){
  if(!requiereMembresiaAccion('La calculadora está disponible para miembros.'))return;
  const d=+val('pr-directo'), pi=+val('pr-indirectos'), pu=+val('pr-utilidad');
  const i=d*pi/100, u=d*pu/100;
  const money=n=>'$'+n.toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
  document.getElementById('pr-total').textContent=money(d+i+u);
  document.getElementById('pr-d').textContent=money(d);
  document.getElementById('pr-i').textContent=money(i);
  document.getElementById('pr-u').textContent=money(u);
}

/* Conversor de Unidades — pares fijos de uso diario en obra, bidireccional. */
const CONV_PARES=[
  {id:'area',label:'Área',u1:'m²',u2:'ft²',factor:10.7639},
  {id:'vol',label:'Volumen',u1:'m³',u2:'ft³',factor:35.3147},
  {id:'long',label:'Longitud',u1:'m',u2:'ft',factor:3.28084},
  {id:'peso',label:'Peso',u1:'kg',u2:'lb',factor:2.20462},
  {id:'presion',label:'Presión',u1:'kg/cm²',u2:'psi',factor:14.2233},
];
function renderConversor(){
  return `<h1 class="page-h">Conversor de Unidades</h1><p class="page-sub">Conversiones rápidas de uso común en obra — escribe en cualquiera de los dos campos.</p>
  ${bannerHerramientaPro()}
  ${CONV_PARES.map(c=>`
  <div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:14px">${c.label}</h3>
    <div class="tool-row">
      <div class="field"><label>${c.u1}</label><input id="cv-${c.id}-1" type="number" value="0" oninput="calcConv('${c.id}',1,${c.factor})"></div>
      <div class="field"><label>${c.u2}</label><input id="cv-${c.id}-2" type="number" value="0" oninput="calcConv('${c.id}',2,${c.factor})"></div>
    </div>
  </div>`).join('')}
  <div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:14px">Temperatura</h3>
    <div class="tool-row">
      <div class="field"><label>°C</label><input id="cv-temp-1" type="number" value="0" oninput="calcTemp(1)"></div>
      <div class="field"><label>°F</label><input id="cv-temp-2" type="number" value="32" oninput="calcTemp(2)"></div>
    </div>
  </div>`;
}
function calcConv(id,from,factor){
  if(!requiereMembresiaAccion('El conversor está disponible para miembros.'))return;
  const i1=document.getElementById('cv-'+id+'-1'), i2=document.getElementById('cv-'+id+'-2');
  if(from===1) i2.value=+((+i1.value*factor).toFixed(4));
  else i1.value=+((+i2.value/factor).toFixed(4));
}
function calcTemp(from){
  if(!requiereMembresiaAccion('El conversor está disponible para miembros.'))return;
  const c=document.getElementById('cv-temp-1'), f=document.getElementById('cv-temp-2');
  if(from===1) f.value=+((+c.value*9/5+32).toFixed(2));
  else c.value=+(((+f.value-32)*5/9).toFixed(2));
}

/* ====== Zona de Retos — Quiz del Arquitecto (Fase 1) ======
   Jugar y ver la explicación es libre para cualquiera (mismo patrón que
   Herramientas/Foro/Directorio); solo ganar monedas pide membresía. El
   servidor es quien califica y decide la recompensa -- aquí solo se pinta
   lo que regresa /quiz-responder, nunca se calcula el puntaje en el
   cliente. */
const QUIZ_CATEGORIAS=['Arquitectura','Materiales','Estructuras','Procesos constructivos','Instalaciones','Seguridad','Interpretación de planos','Ingeniería civil'];
const QUIZ_TIEMPO={facil:20,intermedio:15,dificil:10};
let _quiz=null; // {preguntas,i,aciertos,monedas,xp,respondida,tiempoRestante,timerId}
let _retosVisuales=[];
let _retoVisual=null;
let _simulador=null;
let _plano=null;
/* Arma el plano usa un modelo espacial propio: no hay una celda ni una
   coordenada secreta que sea la única respuesta correcta. Las reglas se
   evalúan con cantidades, superficies y separaciones mínimas del ejercicio. */
const PLANO_NIVELES=[
  {id:'departamento-compacto',titulo:'Departamento compacto',dificultad:'Nivel 1 · Básico',descripcion:'Diseña una vivienda compacta con áreas social, privada y de servicio.',ancho:12,fondo:9,objetivo:'Incluye al menos dos espacios habitables, un acceso y ventilación.',minRooms:2,minWalls:5,minDoors:1,minWindows:1,minFurniture:2,reglas:['Delimita por lo menos 2 espacios con muros.','Coloca una puerta en un muro y una ventana para ventilación.','Agrega 2 muebles sin superponerlos.']},
  {id:'vivienda-familiar',titulo:'Vivienda familiar',dificultad:'Nivel 2 · Intermedio',descripcion:'Organiza áreas para convivencia, descanso y servicio en una vivienda de un nivel.',ancho:16,fondo:12,objetivo:'Crea una propuesta con tres habitaciones funcionales y circulación clara.',minRooms:3,minWalls:7,minDoors:2,minWindows:2,minFurniture:4,reglas:['Crea 3 habitaciones de al menos 6 m² cada una.','Incluye 2 puertas y 2 ventanas sobre muros.','Integra 4 piezas de mobiliario sin invadir una puerta.']},
  {id:'terreno-angosto',titulo:'Terreno angosto',dificultad:'Nivel 3 · Intermedio',descripcion:'Resuelve una casa lineal cuidando iluminación y la conexión entre recintos.',ancho:8,fondo:18,objetivo:'Aprovecha un predio profundo con iluminación y accesos distribuidos.',minRooms:3,minWalls:7,minDoors:2,minWindows:3,minFurniture:3,reglas:['Genera 3 espacios en el terreno angosto.','Coloca 3 ventanas sobre muros para favorecer iluminación.','Conecta la propuesta con 2 puertas.']},
  {id:'vivienda-patio',titulo:'Vivienda con patio',dificultad:'Nivel 4 · Avanzado',descripcion:'Construye alrededor de un vacío abierto que ayude a iluminar y organizar la vivienda.',ancho:16,fondo:14,objetivo:'Combina cuatro espacios interiores y una zona exterior libre.',minRooms:4,minWalls:9,minDoors:2,minWindows:3,minFurniture:5,reglas:['Delimita 4 habitaciones y deja una zona libre como patio.','Integra 3 ventanas y 2 puertas en el sistema de muros.','Amuebla al menos 5 elementos, evitando superposiciones.']},
  {id:'proyecto-restricciones',titulo:'Proyecto con restricciones',dificultad:'Nivel 5 · Avanzado',descripcion:'Diseña una propuesta completa con restricciones espaciales y de circulación.',ancho:18,fondo:14,objetivo:'Resuelve cinco recintos con accesos, luz y mobiliario suficientes.',minRooms:5,minWalls:11,minDoors:3,minWindows:4,minFurniture:6,reglas:['Crea 5 habitaciones de superficie útil.','Coloca 3 puertas y 4 ventanas correctamente ancladas.','Integra 6 muebles sin superposición.']}
];
const SIM_ETAPAS=[
  {nombre:'Preparación del terreno',objetivo:'Dejar el terreno listo y seguro para iniciar.',opciones:[
    {titulo:'Estudio y nivelación planificada',texto:'Levanta niveles, delimita el área y programa la limpieza.',costo:28000,calidad:8,dias:5,seguridad:9,buena:true},
    {titulo:'Limpieza rápida sin revisión',texto:'Reduce costo inicial, pero deja riesgos y posibles retrabajos.',costo:13000,calidad:-6,dias:3,seguridad:-12}
  ]},
  {nombre:'Cimentación',objetivo:'Definir una base compatible con el proyecto y el suelo.',opciones:[
    {titulo:'Diseño con estudio de suelo',texto:'Considera datos del terreno y supervisión técnica.',costo:85000,calidad:12,dias:12,seguridad:7,buena:true},
    {titulo:'Repetir una cimentación “típica”',texto:'Ahorra al inicio, aunque no valida las condiciones del predio.',costo:48000,calidad:-14,dias:8,seguridad:-5}
  ]},
  {nombre:'Estructura',objetivo:'Ejecutar la estructura con materiales y control adecuados.',opciones:[
    {titulo:'Material certificado y control de obra',texto:'Compra conforme a especificación y revisa cada colado.',costo:112000,calidad:13,dias:15,seguridad:7,buena:true},
    {titulo:'Material más barato sin trazabilidad',texto:'Reduce desembolso, pero aumenta incertidumbre y retrabajo.',costo:70000,calidad:-15,dias:13,seguridad:-6}
  ]},
  {nombre:'Muros',objetivo:'Cerrar la vivienda respetando alineación y vanos.',opciones:[
    {titulo:'Cuadrilla calificada y trazos verificados',texto:'Se revisan plomos, niveles y encuentros.',costo:64000,calidad:9,dias:11,seguridad:5,buena:true},
    {titulo:'Avanzar sin trazos de control',texto:'Puede aparentar velocidad, con riesgo de correcciones posteriores.',costo:40000,calidad:-10,dias:8,seguridad:-3}
  ]},
  {nombre:'Instalaciones',objetivo:'Coordinar redes antes de cerrar muros y plafones.',opciones:[
    {titulo:'Proyecto coordinado e instalación probada',texto:'Compatibiliza especialidades y realiza pruebas.',costo:57000,calidad:11,dias:10,seguridad:8,buena:true},
    {titulo:'Instalar sobre la marcha',texto:'Evita planeación, pero incrementa interferencias y aperturas.',costo:35000,calidad:-12,dias:12,seguridad:-4}
  ]},
  {nombre:'Acabados',objetivo:'Resolver los acabados sin ocultar problemas previos.',opciones:[
    {titulo:'Muestras, control de calidad y protección',texto:'Aprueba muestras y protege elementos terminados.',costo:69000,calidad:10,dias:12,seguridad:4,buena:true},
    {titulo:'Terminar al menor costo posible',texto:'Recorta controles y puede comprometer la durabilidad.',costo:42000,calidad:-9,dias:9,seguridad:-2}
  ]},
  {nombre:'Entrega del proyecto',objetivo:'Verificar la vivienda y entregar información útil.',opciones:[
    {titulo:'Checklist, pruebas y expediente de entrega',texto:'Documenta pendientes, garantías y operación del proyecto.',costo:15000,calidad:7,dias:5,seguridad:4,buena:true},
    {titulo:'Entregar sin revisión final',texto:'Acelera el cierre, pero puede trasladar problemas al usuario.',costo:5000,calidad:-8,dias:2,seguridad:-2}
  ]}
];

function renderJuegos(){
  if(LOADING)return `<h1 class="page-h">Zona de Retos</h1><p class="page-sub">Aprende jugando.</p>`+skelGrid(2);
  const member=_tieneAcceso();
  return `<h1 class="page-h">Zona de Retos</h1>
  <p class="page-sub">Pon a prueba lo que sabes de arquitectura y construcción. Responder es gratis; ganar monedas requiere membresía.</p>
  ${member?'':`<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span>Puedes jugar y ver las explicaciones libremente. <b>Ganar monedas</b> se activa con tu membresía.</span>
    <button onclick="renderPaywall('Ganar monedas en el Quiz del Arquitecto requiere una membresía vigente.')">Activar membresía</button>
  </div>`}
  <div class="juegos-saldo">
    <div class="js-item"><b>${DATA.monedas||0}</b><span>Monedas</span></div>
    <div class="js-item"><b>${DATA.xp||0}</b><span>XP</span></div>
  </div>
  <div id="juegos-area">${renderSelectorJuegos()}</div>`;
}
/* ====== Tarjetas de misión (portada de Zona de Retos) ======
   Los dos prototipos anteriores (Construye tu proyecto y Arma el plano) se
   conservan únicamente como datos históricos del usuario, pero ya no se
   muestran ni se pueden iniciar desde la Zona de Retos. */
const MISIONES_JUEGOS=[
  {id:'quiz',n:1,icono:'🏛️',titulo:'Quiz del Arquitecto',desc:'Preguntas rápidas de opción múltiple para repasar conceptos clave de tus cursos.',portada:'assets/retos/mision-01.png',onclick:'abrirCaminoQuiz()'},
  {id:'retos',n:2,icono:'🔎',titulo:'Detecta el error',desc:'Observa una fotografía real de obra e identifica los riesgos antes de que sea tarde.',portada:'assets/retos/mision-02.png',onclick:'abrirCaminoRetos()'},
  {id:'cambios',n:3,icono:'◉',titulo:'¿Qué cambió en el proyecto?',desc:'Compara dos propuestas arquitectónicas y encuentra los cambios visuales.',portada:'assets/retos/mision-03.png',onclick:'iniciarCambiosProyecto()'},
  {id:'puzzle',n:4,icono:'▦',titulo:'Rompecabezas arquitectónico',desc:'Reconstruye una composición arquitectónica y descubre sus decisiones de diseño.',portada:'assets/retos/mision-04.png',onclick:'iniciarRompecabezas()'},
  {id:'orden',n:5,icono:'↕',titulo:'Ordena la obra',desc:'10 escenarios constructivos: organiza cada secuencia de actividades respetando sus dependencias reales.',portada:'assets/retos/mision-05.png',onclick:'iniciarOrdenObra()'},
  {id:'laberinto',n:6,icono:'⌘',titulo:'Laberinto de planos',desc:'Encuentra una ruta funcional dentro de una planta arquitectónica.',portada:'assets/retos/mision-06.png',onclick:'iniciarLaberintoPlanos()'}
];
function renderSelectorJuegos(){
  return `<div class="mision-grid">${MISIONES_JUEGOS.map(m=>`
    <button type="button" class="mision-card" data-mision="${m.id}" onclick="${m.onclick}">
      <div class="mision-top">
        ${m.portada?`<img class="mision-cover" src="${m.portada}" alt="Portada de ${m.titulo}">`:`<div class="mision-cover mision-art ${m.coverClass}" aria-label="Portada de ${m.titulo}"><span>MISIÓN ${String(m.n).padStart(2,'0')}</span></div>`}
        <span class="mision-open">↗</span>
      </div>
      <div class="mision-body">
        <h3>${m.titulo}</h3>
        <p>${m.desc}</p>
        <span class="mision-meta" data-mision-meta>Cargando…</span>
      </div>
      <div class="progress" style="margin:0"><i data-mision-prog style="width:0%"></i></div>
    </button>`).join('')}
  </div>`;
}
/* Progreso real de cada tarjeta -- se calcula aparte y se pinta encima una
   vez que llega, mismo patrón de mejora progresiva que el resto del sitio.
   Nunca bloquea el primer pintado de la página. */
async function cargarProgresoMisiones(){
  const uid=CURRENT_USER&&CURRENT_USER.uid;
  const pintar=(id,metaTxt,pct)=>{
    const card=document.querySelector(`.mision-card[data-mision="${id}"]`);if(!card)return;
    const meta=card.querySelector('[data-mision-meta]'),prog=card.querySelector('[data-mision-prog]');
    if(meta)meta.textContent=metaTxt;
    if(prog&&pct!=null)prog.style.width=Math.max(0,Math.min(100,pct))+'%';
  };
  if(!uid||uid==='demo'){
    pintar('quiz','Inicia sesión para ver tu avance',0);
    pintar('retos','Inicia sesión para ver tu avance',0);
    pintar('cambios',`0/${CAMBIOS_NIVELES.length} cambios encontrados`,0);
    pintar('puzzle','Nivel inicial disponible',0);
    pintar('orden','10 escenarios constructivos',0);
    pintar('laberinto','Misión de circulación disponible',0);
    return;
  }
  try{
    const [preguntasData,resueltasSnap]=await Promise.all([
      apiFetch('/preguntas-quiz?cantidad=40'),
      db.collection('progreso').doc(uid).collection('quizRecompensas').get()
    ]);
    const total=(preguntasData.preguntas||[]).length;
    pintar('quiz',`${resueltasSnap.size}/${total} preguntas resueltas`,total?resueltasSnap.size/total*100:0);
  }catch(e){ pintar('quiz','Preguntas de opción múltiple',0); }
  try{
    const [retosData,recompensasSnap]=await Promise.all([
      apiFetch('/retos-visuales'),
      db.collection('progreso').doc(uid).collection('retosRecompensas').get()
    ]);
    const totalZonas=(retosData.retos||[]).reduce((n,r)=>n+(Array.isArray(r.zonas)?r.zonas.length:0),0);
    pintar('retos',`${recompensasSnap.size}/${totalZonas} casos identificados`,totalZonas?recompensasSnap.size/totalZonas*100:0);
  }catch(e){ pintar('retos','Fotografías reales de obra',0); }
  try{
    const recompensasSnap=await db.collection('progreso').doc(uid).collection('rompecabezasRecompensas').get();
    const totalRondas=ROMPECABEZAS_NIVELES.reduce((n,nv)=>n+nv.rondas,0);
    const resueltos=recompensasSnap.size;
    pintar('puzzle',`${resueltos}/${totalRondas} rondas resueltas`,totalRondas?resueltos/totalRondas*100:0);
  }catch(e){ pintar('puzzle','3 niveles de dificultad',0); }
  try{
    const recompensasSnap=await db.collection('progreso').doc(uid).collection('cambiosProyectoRecompensas').get();
    const resueltos=recompensasSnap.size;
    pintar('cambios',`${resueltos}/${CAMBIOS_NIVELES.length} cambios encontrados`,resueltos/CAMBIOS_NIVELES.length*100);
  }catch(e){ pintar('cambios',`${CAMBIOS_NIVELES.length} propuestas por comparar`,0); }
  try{
    const recompensasSnap=await db.collection('progreso').doc(uid).collection('laberintoRecompensas').get();
    const totalRondas=LABERINTO_NIVELES.reduce((n,nv)=>n+nv.rondas,0);
    const resueltos=recompensasSnap.size;
    pintar('laberinto',`${resueltos}/${totalRondas} rondas resueltas`,totalRondas?resueltos/totalRondas*100:0);
  }catch(e){ pintar('laberinto','3 niveles de dificultad',0); }
  try{
    const recompensasSnap=await db.collection('progreso').doc(uid).collection('ordenObraRecompensas').get();
    const resueltos=recompensasSnap.size;
    pintar('orden',`${resueltos}/${ORDEN_OBRA_NIVELES.length} escenarios resueltos`,resueltos/ORDEN_OBRA_NIVELES.length*100);
  }catch(e){ pintar('orden','10 escenarios constructivos',0); }
}
/* ====== "Tu camino": timeline de ítems individuales (Quiz y Detecta el error) ======
   Mismo concepto en los dos: se listan TODOS los ítems disponibles en orden,
   cada uno con su estado (Resuelto / Recomendado / Por resolver) según lo que
   ya está en Firestore (quizRecompensas / retosRecompensas), y se puede abrir
   cualquiera en el orden que el socio prefiera -- no es obligatorio ir en
   secuencia, solo se sugiere el siguiente pendiente. */
let _caminoQuiz=null, _caminoRetos=null;
function caminoBannerHTML(titulo,resueltos,total){
  const pct=total?Math.round(resueltos/total*100):0;
  return `<div class="camino-banner">
    <span class="camino-eyebrow">⚡ TU CAMINO</span>
    <h2>${escHtml(titulo)}</h2>
    <p>Elige el reto que quieras, en el orden que prefieras. Cada uno da XP la primera vez que lo resuelves y puedes repasar los que ya hiciste.</p>
    <div class="progress" style="background:rgba(255,255,255,.18);margin-top:14px"><i style="width:${pct}%;background:#fff"></i></div>
    <small>${resueltos} de ${total} completados</small>
  </div>`;
}
function caminoTimelineHTML(items){
  let primerPendiente=true;
  return `<div class="camino-timeline">${items.map((it,i)=>{
    let estado='pendiente',etiqueta='Por resolver';
    if(it.resuelto){estado='resuelto';etiqueta='Resuelto';}
    else if(primerPendiente){estado='recomendado';etiqueta='Recomendado';primerPendiente=false;}
    return `<div class="camino-item camino-${estado}" onclick="${it.onclick}">
      <div class="camino-dot">${it.resuelto?'✓':i+1}</div>
      <div class="camino-info"><b>${escHtml(it.titulo)}</b><span>${escHtml(it.subtitulo)}</span></div>
      <span class="camino-tag camino-tag-${estado}">${etiqueta}</span>
    </div>`;
  }).join('')}</div>`;
}
async function abrirCaminoQuiz(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`<div class="card"><div class="empty"><b>Cargando tu camino…</b></div></div>`;
  try{
    const uid=CURRENT_USER&&CURRENT_USER.uid;
    const [data,resueltasSnap]=await Promise.all([
      apiFetch('/preguntas-quiz?cantidad=40'),
      (uid&&uid!=='demo')?db.collection('progreso').doc(uid).collection('quizRecompensas').get():Promise.resolve({docs:[]})
    ]);
    const resueltas=new Set(resueltasSnap.docs.map(d=>d.id));
    _caminoQuiz={preguntas:data.preguntas||[],resueltas};
    renderCaminoQuiz();
  }catch(e){ a.innerHTML=`<div class="card"><div class="empty"><b>No se pudo cargar el quiz</b></div></div><div style="margin-top:14px"><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div>`; }
}
function renderCaminoQuiz(){
  const a=document.getElementById('juegos-area'),c=_caminoQuiz;if(!a||!c)return;
  const items=c.preguntas.map((p,i)=>({titulo:p.pregunta,subtitulo:'Quiz del Arquitecto',resuelto:c.resueltas.has(p.id),onclick:`abrirPreguntaCamino(${i})`}));
  const resueltos=items.filter(x=>x.resuelto).length;
  a.innerHTML=`<div class="sec-head"><h3>🏛️ Quiz del Arquitecto</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div>
    ${caminoBannerHTML('Quiz del Arquitecto',resueltos,items.length)}
    ${items.length?caminoTimelineHTML(items):`<div class="card"><div class="empty"><b>No hay preguntas todavía</b></div></div>`}
    <p style="text-align:center;margin-top:16px"><a style="color:var(--muted);font-size:.82rem;cursor:pointer" onclick="mostrarQuizSelector()">¿Prefieres practicar por categoría o dificultad? →</a></p>`;
}
function abrirPreguntaCamino(idx){
  const c=_caminoQuiz;if(!c)return;
  const p=c.preguntas[idx];if(!p)return;
  _quiz={preguntas:[p],i:0,aciertos:0,monedas:0,xp:0,respondida:false,modoCamino:true};
  renderPreguntaQuiz();
}
async function volverACaminoQuiz(){
  _quiz=null;
  if(_caminoQuiz){
    try{
      const uid=CURRENT_USER&&CURRENT_USER.uid;
      if(uid&&uid!=='demo'){
        const snap=await db.collection('progreso').doc(uid).collection('quizRecompensas').get();
        _caminoQuiz.resueltas=new Set(snap.docs.map(d=>d.id));
      }
    }catch(e){}
    renderCaminoQuiz();
  }else{ renderSection('juegos'); }
}
async function abrirCaminoRetos(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`<div class="card"><div class="empty"><b>Cargando tu camino…</b></div></div>`;
  try{
    const uid=CURRENT_USER&&CURRENT_USER.uid;
    const [data,recompensasSnap]=await Promise.all([
      apiFetch('/retos-visuales'),
      (uid&&uid!=='demo')?db.collection('progreso').doc(uid).collection('retosRecompensas').get():Promise.resolve({docs:[]})
    ]);
    _retosVisuales=Array.isArray(data.retos)?data.retos:[];
    const resueltas=new Set(recompensasSnap.docs.map(d=>d.id));
    _caminoRetos={resueltas};
    renderCaminoRetos();
  }catch(e){ a.innerHTML=`<div class="card"><div class="empty"><b>No se pudieron cargar los retos</b></div></div><div style="margin-top:14px"><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div>`; }
}
function renderCaminoRetos(){
  const a=document.getElementById('juegos-area'),c=_caminoRetos;if(!a||!c)return;
  if(!_retosVisuales.length){
    a.innerHTML=`<div class="sec-head"><h3>🔎 Detecta el error</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div><div class="card"><div class="empty"><b>Próximamente</b><span>El equipo IMDAC está preparando fotografías técnicas verificadas para este juego.</span></div></div>`;
    return;
  }
  const items=[];
  _retosVisuales.forEach(r=>(r.zonas||[]).forEach(z=>items.push({
    titulo:z.titulo||r.titulo,subtitulo:'Detecta el error',
    resuelto:c.resueltas.has(`${r.id}_${z.id}`),onclick:`abrirRetoVisual('${escHtml(r.id)}')`
  })));
  const resueltos=items.filter(x=>x.resuelto).length;
  a.innerHTML=`<div class="sec-head"><h3>🔎 Detecta el error</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div>
    ${caminoBannerHTML('Detecta el error',resueltos,items.length)}
    ${caminoTimelineHTML(items)}`;
}
function mostrarQuizSelector(){const a=document.getElementById('juegos-area');if(a)a.innerHTML=renderQuizSelector();}
async function cargarRetosVisuales(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`<div class="card"><div class="empty"><b>Cargando retos…</b></div></div>`;
  try{
    const uid=CURRENT_USER&&CURRENT_USER.uid;
    const [d,recompensasSnap]=await Promise.all([
      apiFetch('/retos-visuales'),
      (uid&&uid!=='demo')?db.collection('progreso').doc(uid).collection('retosRecompensas').get():Promise.resolve({docs:[]})
    ]);
    _retosVisuales=Array.isArray(d.retos)?d.retos:[];
    if(!_retosVisuales.length){a.innerHTML=`<div class="card"><div class="empty"><b>Próximamente</b><span>El equipo IMDAC está preparando fotografías técnicas verificadas para este juego.</span></div></div><div style="margin-top:14px"><button class="btn-ghost" onclick="mostrarQuizSelector()">← Volver</button></div>`;return;}
    const resueltas=new Set(recompensasSnap.docs.map(x=>x.id));
    a.innerHTML=`<div class="sec-head"><h3>Detecta el error</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Juegos</button></div><div class="course-grid">${_retosVisuales.map(r=>{
      const completo=r.zonas.length>0&&r.zonas.every(z=>resueltas.has(`${r.id}_${z.id}`));
      return `<button class="course" style="text-align:left" onclick="abrirRetoVisual('${escHtml(r.id)}')"><div class="course-img" style="background-image:url('${driveImg(r.imagen)}')">${completo?'<span class="cc-badge cc-badge-free" style="left:auto;right:12px">✓ Resuelto</span>':''}</div><div class="course-body"><span class="pill">${escHtml(r.categoria)} · ${escHtml(r.dificultad)}</span><h4>${escHtml(r.titulo)}</h4><p style="color:var(--muted);font-size:.86rem">${escHtml(r.descripcion)}</p><span class="course-open">${completo?'Repasar escenario':'Abrir escenario'} <b>→</b></span></div></button>`;
    }).join('')}</div>`;
  }catch(e){a.innerHTML=`<div class="card"><div class="empty"><b>No se pudieron cargar los retos</b><span>Inténtalo de nuevo.</span></div></div>`;}
}
function abrirRetoVisual(id){const r=_retosVisuales.find(x=>x.id===id);if(!r)return;_retoVisual={...r,encontradas:[],inicio:Date.now(),pista:false};renderRetoVisual();}
/* Formato "caso de investigación" (inspirado en una referencia que mostró el
   usuario): encabezado con el número de reto, contador X/N, insignia sobre
   la foto, marcador fijo verde al acertar / rojo temporal al fallar, caja de
   retroalimentación con el último resultado, y una tarjeta por cada hallazgo
   esperado. El servidor sigue siendo la única fuente de verdad: el título y
   el feedback de cada zona NUNCA llegan al cliente hasta que acierta esa
   zona -- por eso las tarjetas "pendientes" usan un texto genérico, nunca el
   título real (eso filtraría la respuesta antes de tiempo). */
function retoNumero(r){const i=_retosVisuales.findIndex(x=>x.id===r.id);return i>=0?i+1:1;}
function retoMarkersHTML(r){
  let html=r.encontradas.map(z=>`<span class="reto-marker reto-marker-ok" style="left:${z.x+z.w/2}%;top:${z.y+z.h/2}%">✓</span>`).join('');
  if(r._errorMarcador)html+=`<span class="reto-marker reto-marker-err" style="left:${r._errorMarcador.x}%;top:${r._errorMarcador.y}%">✕</span>`;
  return html;
}
function retoHallazgoCardHTML(r,idx){
  const zonaId=r.zonas[idx].id,encontrada=r.encontradas.find(e=>e.id===zonaId);
  if(encontrada)return `<div class="reto-hallazgo found"><b>✓ ${escHtml(encontrada.titulo||('Hallazgo '+(idx+1)))}</b><span>${escHtml(encontrada.feedback||'')}</span></div>`;
  return `<div class="reto-hallazgo"><b>${idx+1}. Hallazgo pendiente</b><span>Busca una condición insegura en la escena.</span></div>`;
}
function retoFeedbackHTML(r){
  const f=r._feedback;
  if(!f)return `<div class="reto-feedback">Los hallazgos aparecerán aquí después de identificarlos.</div>`;
  return `<div class="reto-feedback ${f.ok?'ok':'err'}">${f.ok?'Hallazgo correcto.':'Selección incorrecta.'} ${escHtml(f.texto||'')}</div>`;
}
function renderRetoVisual(){
  const a=document.getElementById('juegos-area'),r=_retoVisual;if(!a||!r)return;
  const total=r.zonas.length;
  a.innerHTML=`<div class="sec-head"><h3>🔎 Detecta el error</h3><button class="btn-ghost" onclick="cargarRetosVisuales()">← Escenarios</button></div>
  <div class="card" style="padding:22px">
    <div class="reto-eyebrow">Detecta el error · Reto ${retoNumero(r)} · ${escHtml(r.titulo)}</div>
    <div class="reto-headrow"><h2 class="reto-title">Encuentra ${total} riesgo${total===1?'':'s'} en la imagen</h2><span class="reto-contador">${r.encontradas.length}/${total}</span></div>
    <p class="reto-instruccion">Analiza la escena y toca directamente el objeto o la condición que representa un peligro.</p>
    <div class="reto-stage">
      <span class="reto-inspect-badge">🔍 Haz clic para inspeccionar</span>
      <img src="${driveImg(r.imagen)}" alt="${escHtml(r.titulo)}" onclick="responderRetoVisual(event)" onerror="retoImgFail(this)">
      <div class="reto-img-error" style="display:none">⚠️ No se pudo cargar la imagen.<br><a onclick="renderRetoVisual()">Reintentar</a></div>
      ${retoMarkersHTML(r)}
    </div>
    ${retoFeedbackHTML(r)}
    <div class="reto-hallazgos">${r.zonas.map((z,i)=>retoHallazgoCardHTML(r,i)).join('')}</div>
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn-ghost" onclick="mostrarPistaReto()">💡 Mostrar pista</button><span id="reto-pista" style="color:var(--muted);align-self:center"></span></div>
    <p style="font-size:.78rem;color:var(--muted);margin-top:14px">Fuente de la imagen: <a href="${escHtml(r.fuente)}" target="_blank" rel="noopener">${escHtml(r.credito||r.fuente||'ver fuente')}</a></p>
  </div>`;
}
function retoImgFail(img){
  img.style.display='none';
  const err=img.nextElementSibling;
  if(err&&err.classList.contains('reto-img-error'))err.style.display='flex';
}
function mostrarPistaReto(){if(!_retoVisual)return;const e=document.getElementById('reto-pista');if(e)e.textContent=_retoVisual.pista||'Revisa bordes, accesos, protecciones colectivas y el orden de la zona de trabajo.';}
async function responderRetoVisual(ev){
  const r=_retoVisual,img=ev.currentTarget;if(!r||!img)return;
  const b=img.getBoundingClientRect(),x=(ev.clientX-b.left)/b.width*100,y=(ev.clientY-b.top)/b.height*100;
  try{
    const out=await apiFetch(`/retos-visuales/${encodeURIComponent(r.id)}/responder`,{method:'POST',body:{x,y}});
    if(!out.correcta){
      r._feedback={ok:false,texto:out.feedback};
      r._errorMarcador={x,y};
      renderRetoVisual();
      setTimeout(()=>{ if(_retoVisual===r){ r._errorMarcador=null; renderRetoVisual(); } },1600);
      return;
    }
    if(r.encontradas.some(z=>z.id===out.zonaId)){
      r._feedback={ok:true,texto:'Ese punto ya fue identificado.'};
      renderRetoVisual();
      return;
    }
    const z=r.zonas.find(q=>q.id===out.zonaId);
    if(z)r.encontradas.push({...z,titulo:out.titulo,feedback:out.feedback});
    r._feedback={ok:true,texto:out.feedback};
    if(out.monedasGanadas){
      toast(`+${out.monedasGanadas} monedas · +${out.xpGanada} XP`);
      actualizarSaldoJuegos(out.monedasGanadas,out.xpGanada);
    }else if(out.motivo==='membresia_requerida'){
      toast('🔒 Esto habría ganado monedas con una membresía activa.');
    }
    renderRetoVisual();
    if(r.encontradas.length===r.zonas.length){
      toast('¡Escenario completado!');
      if(typeof confetti==='function')confetti();
      // Se queda el tiempo justo para que se vea el último hallazgo marcado y
      // el toast, luego regresa solo a la lista -- ya no hay nada más que
      // hacer aquí, y reabrir este mismo reto ya no vuelve a dar monedas.
      setTimeout(()=>{ if(_retoVisual===r)cargarRetosVisuales(); },1800);
    }
  }catch(e){ toast(e.message||'No se pudo revisar el punto'); }
}
function actualizarSaldoJuegos(monedas,xp){
  if(monedas)DATA.monedas=(Number(DATA.monedas)||0)+monedas;
  if(xp)DATA.xp=(Number(DATA.xp)||0)+xp;
  const saldos=document.querySelectorAll('.juegos-saldo .js-item b');
  if(saldos[0])saldos[0].textContent=DATA.monedas;
  if(saldos[1])saldos[1].textContent=DATA.xp;
}
/* ====== Nuevos retos visuales ======
   Estos retos no escriben monedas en el navegador. Su progreso se conserva
   por usuario en este dispositivo; el canje de recompensas sigue siendo una
   acción validada por el servidor en los juegos que ya la tienen. */
let _cambios=null,_puzzle=null,_ordenObra=null,_laberinto=null;
function retoKey(id){return `imdac-reto-${id}-${(CURRENT_USER&&CURRENT_USER.uid)||'local'}`;}
function completarRetoLocal(id,mensaje){
  try{localStorage.setItem(retoKey(id),'done');}catch(e){}
  toast(mensaje||'¡Reto completado!');
  cargarProgresoMisiones();
}
function retoHead(titulo,subtitulo){return `<div class="sec-head"><div><h3>${titulo}</h3><span style="color:var(--muted);font-size:.84rem">${subtitulo}</span></div><button class="btn-ghost" onclick="renderSection('juegos')">← Zona de Retos</button></div>`;}

/* 1. ¿Qué cambió en el proyecto? 6 niveles con fotografías reales
   (antes/después). El cliente solo conoce las imágenes y un texto público
   de pista -- la zona exacta del cambio y la explicación viven únicamente
   en el webhook (/cambios-proyecto/:nivel/responder) y nunca llegan al
   cliente hasta acertar, igual que Detecta el error. La recompensa se paga
   una sola vez por nivel para siempre (progreso/{uid}/cambiosProyectoRecompensas);
   un nivel ya resuelto queda en modo solo-lectura, sin más monedas. */
const CAMBIOS_NIVELES=[
  {id:'fachada',label:'Fachada principal',categoria:'Arquitectura',total:2,pista:'Fíjate en la puerta principal y en la ventana de la planta alta.',original:'assets/retos/cambios/nivel-01-fachada-original.jpg',modificada:'assets/retos/cambios/nivel-01-fachada-modificada.jpg'},
  {id:'sala',label:'Sala de estar',categoria:'Interiorismo',total:2,pista:'Observa el lado donde estaba la lámpara y el cuadro sobre el sofá.',original:'assets/retos/cambios/nivel-02-sala-original.jpg',modificada:'assets/retos/cambios/nivel-02-sala-modificada.jpg'},
  {id:'plano',label:'Planta arquitectónica',categoria:'Distribución',total:3,pista:'Revisa la recámara, la puerta del baño y el área junto a la cocina.',original:'assets/retos/cambios/nivel-03-plano-original.jpg',modificada:'assets/retos/cambios/nivel-03-plano-modificada.jpg'},
  {id:'obra',label:'Avance de obra',categoria:'Construcción',total:3,pista:'Mira el costado derecho del edificio, los cascos y la parte inferior derecha.',original:'assets/retos/cambios/nivel-04-obra-original.jpg',modificada:'assets/retos/cambios/nivel-04-obra-modificada.jpg'},
  {id:'cimentacion',label:'Cimentación',categoria:'Estructura',total:4,pista:'Compara las columnas, los materiales acopiados, la barrera y la zanja lateral.',original:'assets/retos/cambios/nivel-05-cimentacion-original.jpg',modificada:'assets/retos/cambios/nivel-05-cimentacion-modificada.jpg'},
  {id:'cubierta',label:'Cubierta / terraza',categoria:'Acabados',total:4,pista:'Observa el techo completo, los paneles solares y la chimenea.',original:'assets/retos/cambios/nivel-06-cubierta-original.jpg',modificada:'assets/retos/cambios/nivel-06-cubierta-modificada.jpg'}
];
const CAMBIOS_PREMIO=20;
let _cambiosResueltos=new Set(),_cambiosAvance={};
async function iniciarCambiosProyecto(){
  await cargarNivelesCambios();
  renderNivelesCambios();
}
async function cargarNivelesCambios(){
  _cambiosResueltos=new Set();_cambiosAvance={};
  if(!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  try{
    const uid=CURRENT_USER.uid;
    const [resueltasSnap,avanceSnap]=await Promise.all([
      db.collection('progreso').doc(uid).collection('cambiosProyectoRecompensas').get(),
      db.collection('progreso').doc(uid).collection('cambiosProyectoProgreso').get()
    ]);
    resueltasSnap.forEach(d=>_cambiosResueltos.add(d.id));
    avanceSnap.forEach(d=>{ _cambiosAvance[d.id]=(d.data().encontrados||[]).length; });
  }catch(e){}
}
function renderNivelesCambios(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`${retoHead('¿Qué cambió en el proyecto?','Misión 03 · compara dos propuestas y encuentra todos los cambios reales')}
  <div class="rompe-niveles">${CAMBIOS_NIVELES.map(nv=>{
    const resuelto=_cambiosResueltos.has(nv.id);
    const avance=_cambiosAvance[nv.id]||0;
    return `<button type="button" class="rompe-nivel${resuelto?' is-done':''}" onclick="iniciarNivelCambios('${nv.id}')">
      <span class="rompe-nivel-ico">${resuelto?'✓':'◉'}</span>
      <b>${escHtml(nv.label)}</b>
      <span>${resuelto?escHtml(nv.categoria):(avance>0?`${avance}/${nv.total} encontrados`:`${nv.total} cambios`)}</span>
      <span class="rompe-nivel-premio">${resuelto?'Completado':`+${CAMBIOS_PREMIO} monedas`}</span>
    </button>`;
  }).join('')}</div>
  ${!_tieneAcceso()?'<div class="game-tip">Puedes comparar las propuestas libremente. Las monedas de recompensa requieren membresía activa.</div>':''}`;
}
function cambioExplKey(nivelId,zonaId){return `imdac-cambio-expl-${nivelId}-${zonaId}-${(CURRENT_USER&&CURRENT_USER.uid)||'local'}`;}
function cambioExplGuardar(nivelId,zonaId,texto){try{localStorage.setItem(cambioExplKey(nivelId,zonaId),texto||'');}catch(e){}}
function cambioExplLeer(nivelId,zonaId){try{return localStorage.getItem(cambioExplKey(nivelId,zonaId))||'Cambio identificado.';}catch(e){return 'Cambio identificado.';}}
async function iniciarNivelCambios(nivelId){
  const nivel=CAMBIOS_NIVELES.find(x=>x.id===nivelId);if(!nivel)return;
  let encontrados=[];
  if(CURRENT_USER&&CURRENT_USER.uid!=='demo'){
    try{
      const snap=await db.collection('progreso').doc(CURRENT_USER.uid).collection('cambiosProyectoProgreso').doc(nivelId).get();
      const ids=snap.exists?(snap.data().encontrados||[]):[];
      encontrados=ids.map(id=>({id,explicacion:cambioExplLeer(nivelId,id)}));
    }catch(e){}
  }
  _cambios={nivel:nivelId,total:nivel.total,encontrados,marcadoresOk:[],ganado:_cambiosResueltos.has(nivelId)||encontrados.length>=nivel.total,enviando:false,pista:false,marcadorErr:null,motivo:null};
  renderCambiosProyecto();
}
function renderCambiosProyecto(){
  const a=document.getElementById('juegos-area'),s=_cambios;if(!a||!s)return;
  const nivel=CAMBIOS_NIVELES.find(x=>x.id===s.nivel)||CAMBIOS_NIVELES[0];
  const faltan=s.total-s.encontrados.length;
  a.innerHTML=`${retoHead('¿Qué cambió en el proyecto?',`Nivel ${escHtml(nivel.label)} · encuentra los ${s.total} cambios reales`)}
  <div class="visual-game"><div class="game-status"><b>${s.ganado?'¡Resuelto!':`${s.encontrados.length}/${s.total} encontrados`}</b><span>${s.ganado?'Compara el antes y el después cuando quieras: este nivel ya no otorga más monedas.':`Toca en la propuesta B los puntos donde cambió el proyecto. Faltan ${faltan}.`}</span><button class="btn-ghost" onclick="renderNivelesCambios()">← Niveles</button></div>
  <div class="comparador-proyecto">
    <div class="comparador-foto"><img src="${nivel.original}" alt="Propuesta original de ${escHtml(nivel.label)}"></div>
    <div class="comparador-foto" style="cursor:${s.ganado?'default':'crosshair'}">
      <img src="${nivel.modificada}" alt="Propuesta modificada de ${escHtml(nivel.label)}" ${s.ganado?'':'onclick="responderCambioProyecto(event)"'}>
      ${s.marcadorErr?`<span class="reto-marker reto-marker-err" style="left:${s.marcadorErr.x}%;top:${s.marcadorErr.y}%">✕</span>`:''}
      ${s.marcadoresOk.map(p=>`<span class="reto-marker reto-marker-ok" style="left:${p.x}%;top:${p.y}%">✓</span>`).join('')}
    </div>
  </div>
  ${s.encontrados.length?`<div class="reto-hallazgos">${s.encontrados.map((e,i)=>`<div class="reto-hallazgo found"><b>✓ Cambio ${i+1}</b><span>${escHtml(e.explicacion)}</span></div>`).join('')}</div>`:''}
  ${s.ganado?`<div class="game-success"><b>¡Encontraste los ${s.total} cambios!</b><span>${s.motivo==='membresia_requerida'?'Activa tu membresía para ganar las monedas de recompensa la próxima vez.':'Regresando a la lista de niveles…'}</span></div>`:`<div class="game-tip">${s.pista?escHtml(nivel.pista):`Compara estructura, acabados y mobiliario con calma: hay ${s.total} diferencias reales en esta pareja de fotos.`}</div>`}
  ${!s.ganado?`<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="btn-ghost" onclick="_cambios.pista=true;renderCambiosProyecto()">💡 Mostrar pista</button></div>`:''}
  </div>`;
}
async function responderCambioProyecto(ev){
  const s=_cambios;if(!s||s.ganado||s.enviando)return;
  const img=ev.currentTarget,b=img.getBoundingClientRect();
  const x=(ev.clientX-b.left)/b.width*100,y=(ev.clientY-b.top)/b.height*100;
  s.enviando=true;
  try{
    const out=await apiFetch(`/cambios-proyecto/${encodeURIComponent(s.nivel)}/responder`,{method:'POST',body:{x,y}});
    s.enviando=false;
    if(!out.correcta){
      s.marcadorErr={x,y};
      renderCambiosProyecto();
      setTimeout(()=>{ if(_cambios===s){ s.marcadorErr=null; renderCambiosProyecto(); } },1600);
      return;
    }
    if(out.yaCompletado){
      s.ganado=true;
      _cambiosResueltos.add(s.nivel);
      renderCambiosProyecto();
      return;
    }
    if(!out.yaEncontrada){
      s.encontrados.push({id:out.zonaId,explicacion:out.explicacion});
      s.marcadoresOk.push({x,y});
      cambioExplGuardar(s.nivel,out.zonaId,out.explicacion);
      if(!out.completo)toast(`¡Cambio ${s.encontrados.length}/${out.total} encontrado!`);
    }
    if(out.completo){
      s.ganado=true;
      s.motivo=out.motivo;
      _cambiosResueltos.add(s.nivel);
      delete _cambiosAvance[s.nivel];
      confetti();
      if(out.monedasGanadas>0){
        actualizarSaldoJuegos(out.monedasGanadas,out.xpGanada);
        toast(`¡Nivel completado! +${out.monedasGanadas} monedas 🎉`);
      }else if(out.motivo==='membresia_requerida'){
        toast('¡Nivel completado! Activa tu membresía para ganar las monedas de recompensa.');
      }else{
        toast('¡Nivel completado!');
      }
      cargarProgresoMisiones();
      renderCambiosProyecto();
      setTimeout(()=>{ if(_cambios===s)renderNivelesCambios(); },1800);
      return;
    }
    renderCambiosProyecto();
  }catch(e){
    s.enviando=false;
    toast(e.message||'No se pudo revisar tu selección',{type:'err'});
  }
}

/* 2. Rompecabezas: intercambio táctil/clic de piezas sobre una foto real,
   con estado siempre resoluble porque la mezcla parte de movimientos
   legales desde la solución. Cada nivel de dificultad pide resolver varias
   RONDAS (imágenes distintas) -- fácil y medio 2, difícil 1 -- y cada ronda
   paga su propia recompensa al resolverse (no solo la última). El nivel
   siguiente se desbloquea cuando todas las rondas del anterior quedaron
   pagadas. "Mezclar de nuevo" solo revuelve las piezas de la imagen de la
   ronda actual; para pasar a otra imagen hay que resolver esta primero. */
const ROMPECABEZAS_IMAGENES=[
  'assets/retos/rompecabezas/interior-contemporaneo.jpg',
  'assets/retos/rompecabezas/mesa-proyecto.jpg',
  'assets/retos/rompecabezas/obra-ejecucion.jpg',
  'assets/retos/rompecabezas/planta-residencial.jpg',
];
const ROMPECABEZAS_NIVELES=[
  {id:'facil',n:3,label:'Fácil',monedas:15,rondas:2},
  {id:'medio',n:4,label:'Medio',monedas:25,rondas:2},
  {id:'dificil',n:6,label:'Difícil',monedas:45,rondas:1},
];
let _puzzleRondasHechas={};
function puzzleNivelResuelto(nivelId){
  const nv=ROMPECABEZAS_NIVELES.find(x=>x.id===nivelId);
  return !!nv&&(_puzzleRondasHechas[nivelId]||0)>=nv.rondas;
}
async function iniciarRompecabezas(){
  await cargarNivelesRompecabezas();
  renderNivelesRompecabezas();
}
async function cargarNivelesRompecabezas(){
  _puzzleRondasHechas={};
  if(!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  try{
    const snap=await db.collection('progreso').doc(CURRENT_USER.uid).collection('rompecabezasRecompensas').get();
    snap.forEach(d=>{
      const nivelId=d.id.split('_')[0];
      _puzzleRondasHechas[nivelId]=(_puzzleRondasHechas[nivelId]||0)+1;
    });
  }catch(e){}
}
function renderNivelesRompecabezas(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`${retoHead('Rompecabezas arquitectónico','Misión 04 · elige tu nivel de dificultad')}
  <div class="rompe-niveles">${ROMPECABEZAS_NIVELES.map((nv,i)=>{
    const rondasHechas=Math.min(_puzzleRondasHechas[nv.id]||0,nv.rondas);
    const resuelto=rondasHechas>=nv.rondas;
    const bloqueado=i>0&&!puzzleNivelResuelto(ROMPECABEZAS_NIVELES[i-1].id);
    return `<button type="button" class="rompe-nivel${bloqueado?' is-locked':''}${resuelto?' is-done':''}" ${bloqueado?'disabled':`onclick="iniciarNivelRompecabezas('${nv.id}')"`}>
      <span class="rompe-nivel-ico">${bloqueado?'🔒':(resuelto?'✓':'▦')}</span>
      <b>${nv.label}</b>
      <span>${nv.n}×${nv.n} piezas · ${rondasHechas}/${nv.rondas} rondas</span>
      <span class="rompe-nivel-premio">${resuelto?'Completado':`+${nv.monedas} monedas por ronda`}</span>
    </button>`;
  }).join('')}</div>
  ${!_tieneAcceso()?'<div class="game-tip">Puedes armar los rompecabezas libremente. Las monedas de recompensa requieren membresía activa.</div>':''}`;
}
function puzzleBarajar(n){
  const tiles=Array.from({length:n*n},(_,i)=>i);let empty=tiles.length-1;
  const vueltas=Math.max(40,n*n*8);
  for(let k=0;k<vueltas;k++){const moves=puzzleVecinos(empty,n);const next=moves[Math.floor(Math.random()*moves.length)];[tiles[empty],tiles[next]]=[tiles[next],tiles[empty]];empty=next;}
  return tiles;
}
function iniciarNivelRompecabezas(nivelId){
  const nivel=ROMPECABEZAS_NIVELES.find(x=>x.id===nivelId);if(!nivel)return;
  const ronda=Math.min((_puzzleRondasHechas[nivelId]||0)+1,nivel.rondas);
  const imagen=ROMPECABEZAS_IMAGENES[Math.floor(Math.random()*ROMPECABEZAS_IMAGENES.length)];
  _puzzle={nivel:nivelId,ronda,n:nivel.n,tiles:puzzleBarajar(nivel.n),selected:null,movimientos:0,ganado:false,imagen,enviando:false};
  renderRompecabezas();
}
function siguienteRondaRompecabezas(){
  const s=_puzzle;if(!s)return;
  const nivel=ROMPECABEZAS_NIVELES.find(x=>x.id===s.nivel);if(!nivel)return;
  const imagen=ROMPECABEZAS_IMAGENES[Math.floor(Math.random()*ROMPECABEZAS_IMAGENES.length)];
  _puzzle={nivel:s.nivel,ronda:s.ronda+1,n:nivel.n,tiles:puzzleBarajar(nivel.n),selected:null,movimientos:0,ganado:false,imagen,enviando:false};
  renderRompecabezas();
}
function remezclarRompecabezas(){
  const s=_puzzle;if(!s||s.enviando)return;
  s.tiles=puzzleBarajar(s.n);s.selected=null;s.movimientos=0;s.ganado=false;
  renderRompecabezas();
}
function puzzleVecinos(i,n){const r=Math.floor(i/n),c=i%n,out=[];if(r)out.push(i-n);if(r<n-1)out.push(i+n);if(c)out.push(i-1);if(c<n-1)out.push(i+1);return out;}
function renderRompecabezas(){
  const a=document.getElementById('juegos-area'),s=_puzzle;if(!a||!s)return;
  const nivel=ROMPECABEZAS_NIVELES.find(x=>x.id===s.nivel)||ROMPECABEZAS_NIVELES[0];
  const esUltimaRonda=s.ronda>=nivel.rondas;
  const final=s.tiles.every((v,i)=>v===i);
  if(final&&!s.ganado){s.ganado=true;confirmarRompecabezas();}
  a.innerHTML=`${retoHead('Rompecabezas arquitectónico',`Nivel ${nivel.label} · ronda ${s.ronda}/${nivel.rondas} · reconstruye la imagen en ${s.n*s.n-1} piezas`)}
 <div class="visual-game puzzle-game"><div class="game-status"><b>${s.movimientos} movimientos</b><span>${s.ganado?(s.enviando?'Registrando tu recompensa…':'¡Imagen reconstruida!'):'Toca una pieza junto al espacio vacío para moverla.'}</span><button class="btn-ghost" onclick="remezclarRompecabezas()">Mezclar de nuevo</button></div>
 <div class="puzzle-layout"><div class="puzzle-board" style="--puzzle-n:${s.n}">${s.tiles.map((tile,i)=>{
   if(tile===s.n*s.n-1)return '<button class="puzzle-tile puzzle-empty" aria-label="Espacio vacío"></button>';
   const bx=tile%s.n,by=Math.floor(tile/s.n);
   const posX=s.n>1?(bx/(s.n-1)*100):0,posY=s.n>1?(by/(s.n-1)*100):0;
   return `<button class="puzzle-tile ${s.selected===i?'is-selected':''}" style="background-image:url('${s.imagen}');background-size:${s.n*100}% ${s.n*100}%;background-position:${posX}% ${posY}%" aria-label="Pieza ${tile+1}" onclick="moverPiezaPuzzle(${i})"></button>`;
 }).join('')}</div><aside class="puzzle-info"><span class="pill">NIVEL ${nivel.label.toUpperCase()} · RONDA ${s.ronda}/${nivel.rondas}</span><h3>Reconstruye la imagen completa.</h3><p>Al completarla, identifica qué decisiones de diseño reconoces en la composición.</p>${s.ganado&&!s.enviando?`<div class="game-success"><b>¡Resuelto!</b><span>${esUltimaRonda?'Vuelve a Zona de Retos para seguir al siguiente nivel.':'Buen trabajo. Sigue con la siguiente imagen de este nivel.'}</span>${!esUltimaRonda?'<button class="btn-primary" style="width:auto;margin-top:10px;padding:10px 20px" onclick="siguienteRondaRompecabezas()">Siguiente imagen →</button>':''}</div>`:''}</aside></div></div>`;
}
function moverPiezaPuzzle(i){
  const s=_puzzle;if(!s||s.ganado)return;
  const empty=s.tiles.indexOf(s.n*s.n-1);
  if(!puzzleVecinos(empty,s.n).includes(i)){toast('Solo puedes mover una pieza junto al espacio vacío.',{type:'err'});return;}
  [s.tiles[i],s.tiles[empty]]=[s.tiles[empty],s.tiles[i]];
  s.movimientos++;
  renderRompecabezas();
}
async function confirmarRompecabezas(){
  const s=_puzzle;if(!s||s.enviando)return;
  s.enviando=true;
  try{
    const r=await apiFetch('/rompecabezas-completar',{method:'POST',body:{nivel:s.nivel,ronda:s.ronda}});
    _puzzleRondasHechas[s.nivel]=Math.max(_puzzleRondasHechas[s.nivel]||0,s.ronda);
    const totalRondas=ROMPECABEZAS_NIVELES.find(x=>x.id===s.nivel).rondas;
    confetti();
    if(r.monedasGanadas>0){
      actualizarSaldoJuegos(r.monedasGanadas,0);
      toast(`¡Ronda ${s.ronda}/${totalRondas} completada! +${r.monedasGanadas} monedas 🎉`);
    }else if(r.motivo==='membresia_requerida'){
      toast('¡Ronda completada! Activa tu membresía para ganar las monedas de recompensa.');
    }else if(r.motivo==='ya_recompensada'){
      toast('Ya habías ganado la recompensa de esta ronda antes.');
    }else{
      toast('¡Ronda completada!');
    }
  }catch(e){
    toast('Resuelto, pero no se pudo registrar tu recompensa. Intenta de nuevo más tarde.',{type:'err'});
  }
  s.enviando=false;
  cargarProgresoMisiones();
  renderRompecabezas();
}

/* 3. Ordena la obra: 10 escenarios constructivos reales (vivienda completa,
   terreno, cimentación, muros, eléctrica, hidrosanitaria, pisos,
   impermeabilización, losa, entrega), cada uno con su propia secuencia
   técnica (sujeta a revisión del equipo IMDAC) y sus propias actividades --
   no son 10 copias del mismo ejercicio. Mecánica de línea de tiempo: las
   tarjetas se mezclan al iniciar y se colocan arrastrándolas o,
   alternativa accesible, tocando primero la tarjeta y luego el espacio de
   la línea de tiempo (funciona igual con teclado vía tabindex/Enter). Cada
   actividad mal colocada se marca y explica técnicamente por qué depende
   de la anterior. Un nivel se paga una sola vez para siempre
   (progreso/{uid}/ordenObraRecompensas/{nivel}) y desbloquea progresivamente
   el siguiente, igual que el resto de Zona de Retos. Las imágenes viven en
   assets/retos/orden/{nivel}/{actividad}.jpg -- mientras no existan, la
   tarjeta muestra un marcador "Imagen pendiente" en vez de una foto
   genérica o rota (ver ordenImgFail).
*/
const ORDEN_OBRA_NIVELES=[
  {id:'vivienda',n:1,titulo:'Construye una vivienda desde cero',dificultad:'Básico',monedas:20,actividades:[
    {id:'terreno',titulo:'Preparación del terreno'},
    {id:'cimentacion',titulo:'Cimentación',razon:"La cimentación necesita un terreno ya nivelado y trazado: colar sobre tierra sin preparar compromete el desplante de la estructura."},
    {id:'estructura',titulo:'Estructura',razon:'Columnas y trabes requieren una cimentación ya curada que soporte su peso antes de cargarla.'},
    {id:'muros',titulo:'Muros',razon:'Los muros se apoyan en la estructura; levantarlos antes arriesga que no coincidan con columnas y trabes.'},
    {id:'instalaciones',titulo:'Instalaciones',razon:'Tuberías y canalizaciones se ahogan dentro de los muros ya construidos: no se pueden instalar sin ellos.'},
    {id:'acabados',titulo:'Acabados y entrega',razon:'Pintar o colocar acabados antes de cerrar instalaciones obliga a romper y repetir el trabajo.'}
  ]},
  {id:'terreno',n:2,titulo:'Preparación del terreno',dificultad:'Básico',monedas:20,actividades:[
    {id:'estudios',titulo:'Revisión de estudios y condiciones'},
    {id:'delimitacion',titulo:'Delimitación',razon:'Sin conocer las condiciones del terreno (estudios, colindancias) no se puede delimitar con certeza dónde construir.'},
    {id:'limpieza',titulo:'Limpieza',razon:'Limpiar antes de delimitar arriesga invadir terreno vecino o fuera del polígono autorizado.'},
    {id:'trazo',titulo:'Trazo y nivelación',razon:'El trazo necesita un terreno limpio y libre de obstáculos para marcar ejes y niveles con precisión.'},
    {id:'excavacion',titulo:'Excavación conforme al proyecto',razon:'Excavar sin trazo y nivelación previos no garantiza que los cortes coincidan con el proyecto.'}
  ]},
  {id:'cimentacion',n:3,titulo:'Cimentación',dificultad:'Básico',monedas:20,actividades:[
    {id:'replanteo',titulo:'Replanteo'},
    {id:'excavacion',titulo:'Excavación',razon:'La excavación sigue las referencias que dejó el replanteo; sin él no hay dónde excavar con precisión.'},
    {id:'base',titulo:'Preparación de base',razon:'La base (plantilla, compactado) se prepara dentro de la excavación ya abierta.'},
    {id:'acero_cimbra',titulo:'Colocación de acero y cimbra',razon:'El acero y la cimbra se arman sobre una base ya preparada, no sobre tierra suelta.'},
    {id:'revision_tecnica',titulo:'Revisión técnica',razon:'Se revisa el armado y la cimbra antes de colar, cuando ya están colocados pero aún visibles.'},
    {id:'colado',titulo:'Colado y curado',razon:'El colado solo procede después de que la revisión técnica aprueba el armado y la cimbra.'}
  ]},
  {id:'muros',n:4,titulo:'Levantamiento de muros',dificultad:'Intermedio',monedas:30,actividades:[
    {id:'revision_planos',titulo:'Revisión de planos'},
    {id:'trazo',titulo:'Trazo',razon:'El trazo de los muros depende de las medidas y ejes que marcan los planos ya revisados.'},
    {id:'mezcla',titulo:'Preparación de mezcla',razon:'La mezcla se prepara cuando ya hay trazo, para no perder tiempo de fraguado antes de usarla.'},
    {id:'primeras_hiladas',titulo:'Colocación de primeras hiladas',razon:'Las primeras hiladas se asientan sobre el trazo ya marcado y con mezcla ya lista.'},
    {id:'levantamiento',titulo:'Levantamiento y verificación',razon:'El resto del muro se levanta a partir de las primeras hiladas ya niveladas y a plomo.'},
    {id:'revision_final',titulo:'Revisión final',razon:'La revisión final evalúa el muro ya levantado completo, no uno a medias.'}
  ]},
  {id:'electrica',n:5,titulo:'Instalación eléctrica',dificultad:'Intermedio',monedas:30,actividades:[
    {id:'revision_proyecto',titulo:'Revisión del proyecto'},
    {id:'marcado_rutas',titulo:'Marcado de rutas',razon:'Las rutas de tubería se marcan siguiendo el proyecto eléctrico ya revisado.'},
    {id:'canalizaciones',titulo:'Instalación de canalizaciones y cajas',razon:'Canalizaciones y cajas se colocan sobre las rutas ya marcadas en muro o losa.'},
    {id:'conductores',titulo:'Tendido de conductores',razon:'Los cables se tienden dentro de canalizaciones y cajas ya instaladas.'},
    {id:'conexiones',titulo:'Conexiones por personal competente',razon:'Las conexiones requieren que los conductores ya estén tendidos entre los puntos a unir.'},
    {id:'pruebas',titulo:'Pruebas y verificación',razon:'Las pruebas evalúan conexiones ya realizadas; antes de eso no hay circuito que probar.'}
  ]},
  {id:'hidrosanitaria',n:6,titulo:'Instalación hidrosanitaria',dificultad:'Intermedio',monedas:30,actividades:[
    {id:'revision_planos',titulo:'Revisión de planos'},
    {id:'trazo',titulo:'Trazo',razon:'El trazo de tuberías sigue las rutas y pendientes que indican los planos ya revisados.'},
    {id:'pasos_soportes',titulo:'Preparación de pasos y soportes',razon:'Pasos en muro/losa y soportes se preparan en los puntos que ya marcó el trazo.'},
    {id:'montaje',titulo:'Montaje de tuberías',razon:'Las tuberías se montan apoyadas en los pasos y soportes ya preparados.'},
    {id:'hermeticidad',titulo:'Pruebas de hermeticidad',razon:'La hermeticidad solo se prueba con tubería ya montada y conectada.'},
    {id:'liberacion',titulo:'Correcciones y liberación para cierre',razon:'Las correcciones atienden fugas detectadas en la prueba; sin prueba no se sabe qué corregir.'}
  ]},
  {id:'pisos',n:7,titulo:'Instalación de pisos',dificultad:'Intermedio',monedas:30,actividades:[
    {id:'inspeccion_base',titulo:'Inspección de base'},
    {id:'preparacion_superficie',titulo:'Preparación de superficie',razon:'La superficie se prepara según lo que reveló la inspección de la base (nivel, humedad, grietas).'},
    {id:'trazo',titulo:'Trazo',razon:'El trazo de piezas se marca sobre una superficie ya preparada y limpia.'},
    {id:'adhesivo',titulo:'Aplicación de adhesivo',razon:'El adhesivo se aplica siguiendo el trazo, para controlar la alineación de las piezas.'},
    {id:'colocacion',titulo:'Colocación y nivelación',razon:'Las piezas se colocan mientras el adhesivo aún está fresco, nunca antes de aplicarlo.'},
    {id:'juntas',titulo:'Juntas, limpieza y protección',razon:'Las juntas se sellan cuando el piso ya está colocado y nivelado, no antes.'}
  ]},
  {id:'impermeabilizacion',n:8,titulo:'Impermeabilización',dificultad:'Avanzado',monedas:45,actividades:[
    {id:'inspeccion_cubierta',titulo:'Inspección de cubierta'},
    {id:'preparacion',titulo:'Preparación',razon:'La preparación (limpieza, desprendido de material suelto) responde a lo que encontró la inspección.'},
    {id:'reparacion',titulo:'Reparación de puntos críticos',razon:'Reparar grietas o encuentros requiere una superficie ya limpia y preparada para trabajar.'},
    {id:'imprimacion',titulo:'Imprimación si corresponde',razon:'La imprimación se aplica sobre una superficie ya reparada, nunca sobre daños sin resolver.'},
    {id:'instalacion_sistema',titulo:'Instalación del sistema',razon:'El sistema impermeabilizante se instala sobre la imprimación ya aplicada, cuando corresponde.'},
    {id:'revision_prueba',titulo:'Revisión y prueba según especificaciones',razon:'La prueba final evalúa el sistema ya instalado por completo.'}
  ]},
  {id:'losa',n:9,titulo:'Construcción de losa',dificultad:'Avanzado',monedas:45,actividades:[
    {id:'revision_proyecto',titulo:'Revisión del proyecto'},
    {id:'apuntalamiento',titulo:'Apuntalamiento y cimbra',razon:'La cimbra se arma siguiendo las medidas y cargas que define el proyecto ya revisado.'},
    {id:'acero',titulo:'Colocación de acero y elementos previstos',razon:'El acero se coloca sobre la cimbra ya armada y apuntalada.'},
    {id:'inspeccion_previa',titulo:'Inspección previa',razon:'Se inspecciona el armado ya colocado antes de colar, cuando aún es visible.'},
    {id:'colado',titulo:'Colado',razon:'El colado solo procede después de que la inspección previa aprueba acero y cimbra.'},
    {id:'curado',titulo:'Curado',razon:'El curado comienza justo después del colado, mientras el concreto aún está fraguando.'},
    {id:'retiro_apoyos',titulo:'Retiro de apoyos cuando se autorice',razon:'Los apoyos se retiran hasta que el curado garantiza que la losa ya resiste su propio peso.'}
  ]},
  {id:'entrega',n:10,titulo:'Entrega de obra',dificultad:'Avanzado',monedas:50,actividades:[
    {id:'inspeccion_final',titulo:'Inspección final'},
    {id:'lista_pendientes',titulo:'Lista de pendientes',razon:'La lista de pendientes se arma con lo que detectó la inspección final.'},
    {id:'correcciones',titulo:'Correcciones',razon:'Las correcciones atienden justamente los pendientes ya listados.'},
    {id:'pruebas',titulo:'Pruebas y verificaciones',razon:'Las pruebas finales confirman que las correcciones ya resolvieron los pendientes.'},
    {id:'documental',titulo:'Recopilación documental',razon:'La documentación (garantías, planos as-built) se integra una vez que la obra ya pasó sus pruebas.'},
    {id:'recorrido',titulo:'Recorrido de entrega',razon:'El recorrido se hace con la obra ya probada y la documentación ya lista para mostrar.'},
    {id:'acta',titulo:'Acta y cierre',razon:'El acta se firma al final del recorrido de entrega, no antes de mostrar la obra.'}
  ]}
];
let _ordenObraResueltos=new Set();
function ordenObraImg(nivelId,actId){return `assets/retos/orden/${nivelId}/${actId}.jpg`;}
function ordenImgFail(img){const w=img.parentElement;if(w)w.classList.add('img-pendiente');img.remove();}
async function iniciarOrdenObra(){
  await cargarNivelesOrdenObra();
  renderNivelesOrdenObra();
}
async function cargarNivelesOrdenObra(){
  _ordenObraResueltos=new Set();
  if(!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  try{
    const snap=await db.collection('progreso').doc(CURRENT_USER.uid).collection('ordenObraRecompensas').get();
    snap.forEach(d=>_ordenObraResueltos.add(d.id));
  }catch(e){}
}
function renderNivelesOrdenObra(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`${retoHead('Ordena la obra','Misión 05 · 10 escenarios constructivos, elige uno')}
  <div class="orden-niveles">${ORDEN_OBRA_NIVELES.map((nv,i)=>{
    const resuelto=_ordenObraResueltos.has(nv.id);
    const bloqueado=i>0&&!_ordenObraResueltos.has(ORDEN_OBRA_NIVELES[i-1].id);
    return `<button type="button" class="rompe-nivel${bloqueado?' is-locked':''}${resuelto?' is-done':''}" ${bloqueado?'disabled':`onclick="iniciarNivelOrdenObra('${nv.id}')"`}>
      <span class="rompe-nivel-ico">${bloqueado?'🔒':(resuelto?'✓':'↕')}</span>
      <b>Nivel ${nv.n} · ${escHtml(nv.titulo)}</b>
      <span>${nv.dificultad} · ${nv.actividades.length} actividades</span>
      <span class="rompe-nivel-premio">${resuelto?'Completado':`+${nv.monedas} monedas`}</span>
    </button>`;
  }).join('')}</div>
  ${!_tieneAcceso()?'<div class="game-tip">Puedes jugar los 10 escenarios libremente. Las monedas de recompensa requieren membresía activa.</div>':''}`;
}
function ordenObraBarajar(arr){const out=[...arr];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
function iniciarNivelOrdenObra(nivelId){
  const nivel=ORDEN_OBRA_NIVELES.find(x=>x.id===nivelId);if(!nivel)return;
  _ordenObra={nivel:nivelId,pool:ordenObraBarajar(nivel.actividades),timeline:Array(nivel.actividades.length).fill(null),seleccionada:null,errores:new Set(),ganado:false,enviando:false,pista:null};
  renderOrdenObra();
}
function ordenObraReiniciar(){
  const s=_ordenObra;if(!s||s.enviando)return;
  const nivel=ORDEN_OBRA_NIVELES.find(x=>x.id===s.nivel);if(!nivel)return;
  _ordenObra={nivel:s.nivel,pool:ordenObraBarajar(nivel.actividades),timeline:Array(nivel.actividades.length).fill(null),seleccionada:null,errores:new Set(),ganado:false,enviando:false,pista:null};
  renderOrdenObra();
}
function ordenSeleccionarPool(actId){
  const s=_ordenObra;if(!s||s.ganado)return;
  s.seleccionada=s.seleccionada===actId?null:actId;
  renderOrdenObra();
}
function ordenColocarEnSlot(i){
  const s=_ordenObra;if(!s||s.ganado||!s.seleccionada||s.timeline[i])return;
  const idx=s.pool.findIndex(a=>a.id===s.seleccionada);if(idx<0)return;
  const [act]=s.pool.splice(idx,1);
  s.timeline[i]=act;s.seleccionada=null;s._colocada=act.id;
  s.errores.delete(act.id);
  renderOrdenObra();
}
function ordenQuitarDeSlot(i){
  const s=_ordenObra;if(!s||s.ganado||!s.timeline[i])return;
  const [act]=s.timeline.splice(i,1,null);
  s.pool.push(act);s.errores.delete(act.id);
  renderOrdenObra();
}
function ordenArrastrar(ev,actId){ev.dataTransfer.setData('text/plain',actId);}
function ordenSoltar(ev,i){
  ev.preventDefault();
  const s=_ordenObra;if(!s||s.ganado)return;
  const actId=ev.dataTransfer.getData('text/plain');if(!actId)return;
  if(s.timeline[i]){ // slot ocupado: regresa esa actividad al pool antes de soltar la nueva
    const [prev]=s.timeline.splice(i,1,null);s.pool.push(prev);
  }
  const idx=s.pool.findIndex(a=>a.id===actId);if(idx<0)return;
  const [act]=s.pool.splice(idx,1);
  s.timeline[i]=act;s.seleccionada=null;s._colocada=act.id;
  s.errores.delete(act.id);
  renderOrdenObra();
}
function ordenMostrarPista(){
  const s=_ordenObra;if(!s)return;
  const nivel=ORDEN_OBRA_NIVELES.find(x=>x.id===s.nivel);if(!nivel)return;
  const i=s.timeline.findIndex((item,idx)=>!item||item.id!==nivel.actividades[idx].id);
  s.pista=i<0?'Ya tienes la secuencia correcta: presiona "Comprobar secuencia".':`Pista: en la posición ${i+1} va "${nivel.actividades[i].titulo}".`;
  renderOrdenObra();
}
function renderOrdenObra(){
  const a=document.getElementById('juegos-area'),s=_ordenObra;if(!a||!s)return;
  const nivel=ORDEN_OBRA_NIVELES.find(x=>x.id===s.nivel)||ORDEN_OBRA_NIVELES[0];
  const colocadas=s.timeline.filter(Boolean).length,total=nivel.actividades.length,completo=colocadas===total;
  a.innerHTML=`${retoHead('Ordena la obra',`Nivel ${nivel.n} · ${escHtml(nivel.titulo)} · ${nivel.dificultad}`)}
  <div class="visual-game orden-game">
    <div class="game-status"><b>${colocadas}/${total} colocadas</b><span>${s.ganado?'¡Secuencia correcta!':'Arrastra cada tarjeta a su lugar en la línea de tiempo, o tócala y luego toca el espacio.'}</span><button class="btn-ghost" onclick="ordenObraReiniciar()">Mezclar de nuevo</button></div>
    <div class="progress" style="margin-bottom:16px"><i style="width:${total?colocadas/total*100:0}%"></i></div>
    <div class="orden-timeline">${s.timeline.map((item,i)=>{
      if(!item)return `<div class="orden-slot is-empty" ondragover="event.preventDefault()" ondrop="ordenSoltar(event,${i})" onclick="ordenColocarEnSlot(${i})"><span class="orden-slot-num">${i+1}</span><span class="orden-slot-placeholder">Suelta aquí</span></div>`;
      const esError=s.errores.has(item.id);
      return `<div class="orden-slot is-filled ${esError?'is-error':(s.ganado?'is-ok':'')} ${s._colocada===item.id?'is-nueva':''}" ondragover="event.preventDefault()" ondrop="ordenSoltar(event,${i})" onclick="ordenQuitarDeSlot(${i})">
        <span class="orden-slot-num">${i+1}</span>
        <div class="orden-card-img"><img src="${ordenObraImg(nivel.id,item.id)}" alt="${escHtml(item.titulo)}" onerror="ordenImgFail(this)"><span class="orden-img-pendiente-label">🖼️ Imagen pendiente</span></div>
        <b>${escHtml(item.titulo)}</b>
      </div>`;
    }).join('')}</div>
    ${s.pool.length?`<p class="orden-pool-label">Actividades por colocar</p><div class="orden-pool">${s.pool.map(act=>`
      <div class="orden-card ${s.seleccionada===act.id?'is-selected':''}" draggable="true" ondragstart="ordenArrastrar(event,'${act.id}')" onclick="ordenSeleccionarPool('${act.id}')" tabindex="0" role="button" aria-label="Actividad: ${escHtml(act.titulo)}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ordenSeleccionarPool('${act.id}')}">
        <div class="orden-card-img"><img src="${ordenObraImg(nivel.id,act.id)}" alt="${escHtml(act.titulo)}" onerror="ordenImgFail(this)"><span class="orden-img-pendiente-label">🖼️ Imagen pendiente</span></div>
        <b>${escHtml(act.titulo)}</b>
      </div>`).join('')}</div>`:''}
    ${s.errores.size?`<div class="orden-errores">${[...s.errores].map(id=>{
      const act=nivel.actividades.find(x=>x.id===id);if(!act)return '';
      const idxCorrecta=nivel.actividades.findIndex(x=>x.id===id);
      return `<div class="reto-hallazgo"><b>✕ ${escHtml(act.titulo)}</b><span>Va en la posición ${idxCorrecta+1}. ${escHtml(act.razon||'Depende de que la actividad anterior ya esté resuelta.')}</span></div>`;
    }).join('')}</div>`:''}
    ${s.pista&&!s.ganado?`<div class="game-tip">${escHtml(s.pista)}</div>`:''}
    ${s.ganado?`<div class="game-success"><b>¡Secuencia correcta!</b><span>${s.enviando?'Registrando tu recompensa…':'Vuelve a Zona de Retos para seguir con el siguiente escenario.'}</span></div>`:`
    <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">
      <button class="btn-primary" style="width:auto;padding:11px 22px" ${completo?'':'disabled'} onclick="comprobarOrdenObra()">Comprobar secuencia</button>
      <button class="btn-ghost" onclick="ordenMostrarPista()">💡 Mostrar pista</button>
    </div>`}
    <div style="margin-top:14px"><button class="btn-ghost" onclick="renderNivelesOrdenObra()">← Niveles</button></div>
  </div>`;
  delete s._colocada;
}
function comprobarOrdenObra(){
  const s=_ordenObra;if(!s||s.ganado)return;
  const nivel=ORDEN_OBRA_NIVELES.find(x=>x.id===s.nivel);if(!nivel)return;
  if(s.timeline.some(x=>!x))return;
  const errores=new Set();
  s.timeline.forEach((item,i)=>{ if(item.id!==nivel.actividades[i].id) errores.add(item.id); });
  s.errores=errores;
  if(errores.size===0){ s.ganado=true; s.pista=null; confirmarOrdenObra(); }
  renderOrdenObra();
}
async function confirmarOrdenObra(){
  const s=_ordenObra;if(!s||s.enviando)return;
  s.enviando=true;
  try{
    const r=await apiFetch('/orden-obra-completar',{method:'POST',body:{nivel:s.nivel}});
    _ordenObraResueltos.add(s.nivel);
    confetti();
    if(r.monedasGanadas>0){
      actualizarSaldoJuegos(r.monedasGanadas,0);
      toast(`¡Secuencia correcta! +${r.monedasGanadas} monedas 🎉`);
    }else if(r.motivo==='membresia_requerida'){
      toast('¡Secuencia correcta! Activa tu membresía para ganar las monedas de recompensa.');
    }else if(r.motivo==='ya_recompensada'){
      toast('Ya habías ganado la recompensa de este nivel antes.');
    }else{
      toast('¡Secuencia correcta!');
    }
  }catch(e){
    toast('Resuelto, pero no se pudo registrar tu recompensa. Intenta de nuevo más tarde.',{type:'err'});
  }
  s.enviando=false;
  cargarProgresoMisiones();
  renderOrdenObra();
  setTimeout(()=>{ if(_ordenObra===s)renderNivelesOrdenObra(); },1800);
}

/* 4. Laberinto de planos: recorrido sobre una planta conceptual generada al
   azar (laberinto perfecto por backtracking, siempre con un único camino
   garantizado entre acceso y salida -- nunca hace falta regenerar por un
   layout imposible). Igual que el rompecabezas: cada nivel de dificultad
   pide resolver 2 laberintos distintos (rondas), cada uno paga su propia
   recompensa al llegar a la salida, una sola vez para siempre
   (progreso/{uid}/laberintoRecompensas/{nivel}_{ronda}). El trazo del
   laberinto no es secreto (no hay nada que ocultar del servidor): se genera
   y se resuelve todo en el cliente, igual que la mezcla del rompecabezas. */
const LABERINTO_NIVELES=[
  {id:'facil',label:'Fácil',monedas:15,rondas:2,w:7,h:7,misiones:['Reconoce una circulación continua.','Identifica una ruta simple sin bloqueos.']},
  {id:'medio',label:'Medio',monedas:25,rondas:2,w:9,h:9,misiones:['Resuelve una circulación con desvíos intermedios.','Encuentra la mejor ruta entre muros y giros.']},
  {id:'dificil',label:'Difícil',monedas:45,rondas:2,w:11,h:9,misiones:['Analiza el recorrido antes de avanzar.','Domina una circulación compleja con rutas falsas.']}
];
let _laberintoRondasHechas={};
function laberintoNivelResuelto(nivelId){
  const nv=LABERINTO_NIVELES.find(x=>x.id===nivelId);
  return !!nv&&(_laberintoRondasHechas[nivelId]||0)>=nv.rondas;
}
async function iniciarLaberintoPlanos(){
  await cargarNivelesLaberinto();
  renderNivelesLaberinto();
}
async function cargarNivelesLaberinto(){
  _laberintoRondasHechas={};
  if(!CURRENT_USER||CURRENT_USER.uid==='demo')return;
  try{
    const snap=await db.collection('progreso').doc(CURRENT_USER.uid).collection('laberintoRecompensas').get();
    snap.forEach(d=>{
      const nivelId=d.id.split('_')[0];
      _laberintoRondasHechas[nivelId]=(_laberintoRondasHechas[nivelId]||0)+1;
    });
  }catch(e){}
}
function renderNivelesLaberinto(){
  const a=document.getElementById('juegos-area');if(!a)return;
  a.innerHTML=`${retoHead('Laberinto de planos','Misión 06 · elige tu nivel de dificultad')}
  <div class="rompe-niveles">${LABERINTO_NIVELES.map((nv,i)=>{
    const rondasHechas=Math.min(_laberintoRondasHechas[nv.id]||0,nv.rondas);
    const resuelto=rondasHechas>=nv.rondas;
    const bloqueado=i>0&&!laberintoNivelResuelto(LABERINTO_NIVELES[i-1].id);
    return `<button type="button" class="rompe-nivel${bloqueado?' is-locked':''}${resuelto?' is-done':''}" ${bloqueado?'disabled':`onclick="iniciarNivelLaberinto('${nv.id}')"`}>
      <span class="rompe-nivel-ico">${bloqueado?'🔒':(resuelto?'✓':'⌘')}</span>
      <b>${nv.label}</b>
      <span>${nv.w}×${nv.h} · ${rondasHechas}/${nv.rondas} rondas</span>
      <span class="rompe-nivel-premio">${resuelto?'Completado':`+${nv.monedas} monedas por ronda`}</span>
    </button>`;
  }).join('')}</div>
  ${!_tieneAcceso()?'<div class="game-tip">Puedes jugar el laberinto libremente. Las monedas de recompensa requieren membresía activa.</div>':''}`;
}
/* Laberinto perfecto por backtracking recursivo sobre una cuadrícula de
   celdas impares (los muros viven en las posiciones pares). Garantiza un
   único camino conectado entre cualquier par de celdas -- nunca genera un
   layout sin solución. */
function generarLaberinto(w,h){
  const grid=Array.from({length:h},()=>Array(w).fill(1));
  function tallar(r,c){
    grid[r][c]=0;
    const dirs=[[-2,0],[2,0],[0,-2],[0,2]].sort(()=>Math.random()-0.5);
    for(const [dr,dc] of dirs){
      const nr=r+dr,nc=c+dc;
      if(nr>0&&nr<h-1&&nc>0&&nc<w-1&&grid[nr][nc]===1){
        grid[r+dr/2][c+dc/2]=0;
        tallar(nr,nc);
      }
    }
  }
  tallar(1,1);
  return grid;
}
function iniciarNivelLaberinto(nivelId){
  const nivel=LABERINTO_NIVELES.find(x=>x.id===nivelId);if(!nivel)return;
  const ronda=Math.min((_laberintoRondasHechas[nivelId]||0)+1,nivel.rondas);
  _laberinto={nivel:nivelId,ronda,w:nivel.w,h:nivel.h,grid:generarLaberinto(nivel.w,nivel.h),pos:{r:1,c:1},movimientos:0,ganado:false,enviando:false,mensaje:'Toca una flecha para avanzar desde el acceso hasta la salida.'};
  renderLaberintoPlanos();
}
function nuevoLaberintoMismaRonda(){
  const s=_laberinto;if(!s||s.enviando)return;
  s.grid=generarLaberinto(s.w,s.h);s.pos={r:1,c:1};s.movimientos=0;s.ganado=false;
  s.mensaje='Toca una flecha para avanzar desde el acceso hasta la salida.';
  renderLaberintoPlanos();
}
function siguienteRondaLaberinto(){
  const s=_laberinto;if(!s)return;
  const nivel=LABERINTO_NIVELES.find(x=>x.id===s.nivel);if(!nivel)return;
  _laberinto={nivel:s.nivel,ronda:s.ronda+1,w:nivel.w,h:nivel.h,grid:generarLaberinto(nivel.w,nivel.h),pos:{r:1,c:1},movimientos:0,ganado:false,enviando:false,mensaje:'Toca una flecha para avanzar desde el acceso hasta la salida.'};
  renderLaberintoPlanos();
}
function renderLaberintoPlanos(){
  const a=document.getElementById('juegos-area'),s=_laberinto;if(!a||!s)return;
  const nivel=LABERINTO_NIVELES.find(x=>x.id===s.nivel)||LABERINTO_NIVELES[0];
  const esUltimaRonda=s.ronda>=nivel.rondas;
  const salida={r:s.h-2,c:s.w-2};
  a.innerHTML=`${retoHead('Laberinto de planos',`Nivel ${nivel.label} · ronda ${s.ronda}/${nivel.rondas} · ${s.movimientos} movimientos`)}
 <div class="visual-game maze-game"><div class="game-status"><b>${s.ganado?'¡Resuelto!':`${s.movimientos} movimientos`}</b><span>${escHtml(s.mensaje)}</span><button class="btn-ghost" onclick="nuevoLaberintoMismaRonda()">Nuevo laberinto</button></div>
 <div class="maze-legend"><span><i class="maze-swatch maze-swatch-wall"></i>Muro</span><span><i class="maze-swatch maze-swatch-acceso">△</i>Acceso</span><span><i class="maze-swatch maze-swatch-salida">⚑</i>Salida</span></div>
 <div class="maze-grid" role="grid" aria-label="Plano navegable" style="--maze-cols:${s.w}">${s.grid.map((row,r)=>row.map((cell,c)=>{
   const esJugador=s.pos.r===r&&s.pos.c===c;
   const esSalida=r===salida.r&&c===salida.c;
   const esAcceso=r===1&&c===1&&!esJugador;
   return `<div class="maze-cell ${cell===1?'wall':'path'} ${esJugador?'player':''} ${esSalida?'exit':''}">${esJugador?'●':esAcceso?'△':esSalida?'⚑':''}</div>`;
 }).join('')).join('')}</div>
 <div class="maze-controls"><button onclick="moverLaberinto(-1,0)" aria-label="Mover arriba">↑</button><button onclick="moverLaberinto(0,-1)" aria-label="Mover izquierda">←</button><button onclick="moverLaberinto(1,0)" aria-label="Mover abajo">↓</button><button onclick="moverLaberinto(0,1)" aria-label="Mover derecha">→</button></div>
 ${s.ganado&&!s.enviando?`<div class="game-success"><b>¡Ruta encontrada!</b><span>${esUltimaRonda?'Vuelve a Zona de Retos para seguir al siguiente nivel.':'Buen trabajo. Sigue con el siguiente laberinto de este nivel.'}</span>${!esUltimaRonda?'<button class="btn-primary" style="width:auto;margin-top:10px;padding:10px 20px" onclick="siguienteRondaLaberinto()">Siguiente laberinto →</button>':''}</div>`:`<div class="game-tip">Misión: ${escHtml(nivel.misiones[s.ronda-1]||nivel.misiones[0])} Es una simulación didáctica, no una aprobación normativa.</div>`}
 <div style="margin-top:14px"><button class="btn-ghost" onclick="renderNivelesLaberinto()">← Niveles</button></div>
 </div>`;
}
function moverLaberinto(dr,dc){
  const s=_laberinto;if(!s||s.ganado)return;
  const r=s.pos.r+dr,c=s.pos.c+dc;
  if(r<0||r>=s.h||c<0||c>=s.w||s.grid[r][c]===1){s.mensaje='Ese recorrido está bloqueado por un muro.';renderLaberintoPlanos();return;}
  s.pos={r,c};s.movimientos++;
  const salida={r:s.h-2,c:s.w-2};
  if(r===salida.r&&c===salida.c){s.ganado=true;s.mensaje=`¡Ruta encontrada en ${s.movimientos} movimientos!`;confirmarLaberinto();}
  else s.mensaje='Sigue el pasillo disponible hacia la salida.';
  renderLaberintoPlanos();
}
async function confirmarLaberinto(){
  const s=_laberinto;if(!s||s.enviando)return;
  s.enviando=true;
  try{
    const r=await apiFetch('/laberinto-completar',{method:'POST',body:{nivel:s.nivel,ronda:s.ronda}});
    _laberintoRondasHechas[s.nivel]=Math.max(_laberintoRondasHechas[s.nivel]||0,s.ronda);
    const totalRondas=LABERINTO_NIVELES.find(x=>x.id===s.nivel).rondas;
    confetti();
    if(r.monedasGanadas>0){
      actualizarSaldoJuegos(r.monedasGanadas,0);
      toast(`¡Ronda ${s.ronda}/${totalRondas} completada! +${r.monedasGanadas} monedas 🎉`);
    }else if(r.motivo==='membresia_requerida'){
      toast('¡Ronda completada! Activa tu membresía para ganar las monedas de recompensa.');
    }else if(r.motivo==='ya_recompensada'){
      toast('Ya habías ganado la recompensa de esta ronda antes.');
    }else{
      toast('¡Ronda completada!');
    }
  }catch(e){
    toast('Resuelto, pero no se pudo registrar tu recompensa. Intenta de nuevo más tarde.',{type:'err'});
  }
  s.enviando=false;
  cargarProgresoMisiones();
  renderLaberintoPlanos();
}

/* ====== Juego 3: Construye tu proyecto + monedas ======
   El costo/calidad/días/seguridad de cada opción se ve completo ANTES de
   elegir -- no es un quiz con respuesta oculta, es una decisión informada.
   Por eso la simulación corre aquí sin pedir nada al servidor en cada
   etapa; solo al terminar se manda la secuencia de decisiones a
   /simulador-completar, que la recalcula con su propia copia de las etapas
   y paga monedas/XP reales (una vez al día) -- el cliente nunca decide su
   propia recompensa. */
function iniciarSimulador(){
  _simulador={etapa:0,presupuestoInicial:500000,costo:0,dias:0,calidad:50,seguridad:50,correctas:0,decisiones:[],indices:[],seleccion:null};
  renderSimulador();
}
function formatoMoneda(n){return new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(n||0);}
function simPorcentaje(){return Math.round((_simulador.etapa/SIM_ETAPAS.length)*100);}
function simIndicador(nombre,valor,color){return `<div style="min-width:125px;flex:1"><small style="display:block;color:var(--muted);margin-bottom:4px">${nombre}</small><b>${valor}</b><div class="progress" style="height:6px;margin-top:5px"><i style="width:${Math.max(0,Math.min(100,Number(valor)||0))}%;background:${color||'var(--rojo)'}"></i></div></div>`;}
function renderSimulador(){
  const a=document.getElementById('juegos-area'),s=_simulador;if(!a||!s)return;
  if(s.etapa>=SIM_ETAPAS.length){renderResultadoSimulador();return;}
  const e=SIM_ETAPAS[s.etapa],disponible=s.presupuestoInicial-s.costo,visual=Math.max(18,Math.round(((s.etapa+1)/SIM_ETAPAS.length)*100));
  a.innerHTML=`<div class="sec-head"><h3>🏗️ Construye tu proyecto</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Juegos</button></div>
  <div class="card" style="padding:22px;overflow:hidden;background:linear-gradient(135deg,#fff,#fff7f5)">
    <div style="display:flex;gap:22px;align-items:center;flex-wrap:wrap">
      <div style="flex:1;min-width:280px"><span class="pill">ETAPA ${s.etapa+1} DE ${SIM_ETAPAS.length}</span><h2 style="font-family:var(--font-display);margin:9px 0 5px">${e.nombre}</h2><p style="color:var(--muted);margin-bottom:13px">${e.objetivo}</p><div class="progress"><i style="width:${simPorcentaje()}%"></i></div><small style="color:var(--muted)">${simPorcentaje()}% de avance</small></div>
      <div style="flex:1;min-width:280px;position:relative;text-align:center;background:linear-gradient(180deg,#f0e9e5,#fff);border-radius:16px;min-height:200px;overflow:hidden"><img src="assets/simulador-vivienda-isometrica.png" alt="Vivienda virtual en construcción" style="width:100%;height:250px;object-fit:contain;object-position:center;filter:grayscale(${Math.max(0,70-s.etapa*10)}%) brightness(${.75+s.etapa*.04});clip-path:inset(${Math.max(0,72-s.etapa*10)}% 0 0 0);transition:all .45s ease"><div style="position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;padding:12px;background:linear-gradient(transparent 65%,rgba(40,20,15,.7));color:white;font-weight:700">Vivienda virtual · ${e.nombre}</div></div>
    </div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;margin:20px 0;padding:14px;border-radius:12px;background:#fff">${simIndicador('Presupuesto disponible',formatoMoneda(disponible), '#20a35b')}${simIndicador('Calidad',s.calidad+'%','#3d83d8')}${simIndicador('Seguridad',s.seguridad+'%','#20a35b')}${simIndicador('Tiempo',s.dias+' días','#d98b2b')}</div>
    ${s.seleccion===null?`<h3 style="font-family:var(--font-display);font-size:1rem;margin-bottom:10px">Elige cómo resolver esta etapa</h3><div class="tool-row">${e.opciones.map((o,i)=>`<button class="card" style="text-align:left;padding:16px;flex:1;min-width:240px;cursor:pointer" onclick="elegirDecisionSimulador(${i})"><b>${o.titulo}</b><p style="font-size:.86rem;color:var(--muted);margin:8px 0">${o.texto}</p><span style="color:var(--rojo);font-weight:700">Elegir esta opción →</span></button>`).join('')}</div>`:renderDecisionSimulador(e.opciones[s.seleccion])}
  </div><p style="font-size:.78rem;color:var(--muted);margin-top:12px">Simulación educativa: los montos, días e indicadores son ficticios; no sustituyen un presupuesto, proyecto ejecutivo ni supervisión profesional.</p>`;
}
function elegirDecisionSimulador(indice){
  const s=_simulador,e=SIM_ETAPAS[s.etapa],o=e.opciones[indice];if(!s||s.seleccion!==null)return;
  s.seleccion=indice;s.costo+=o.costo;s.dias+=o.dias;s.calidad=Math.max(0,Math.min(100,s.calidad+o.calidad));s.seguridad=Math.max(0,Math.min(100,s.seguridad+o.seguridad));if(o.buena)s.correctas++;s.decisiones.push({etapa:e.nombre,...o});s.indices.push(indice);renderSimulador();
}
function renderDecisionSimulador(o){const s=_simulador,restante=s.presupuestoInicial-s.costo;return `<div class="card" style="padding:17px;border-left:4px solid ${o.buena?'#20a35b':'#e89e28'}"><b>${o.buena?'✓ Decisión con buen control':'! Decisión con áreas de mejora'}</b><p style="color:var(--muted);margin:8px 0">${o.buena?'La decisión prioriza planeación, calidad y seguridad.':'La opción reduce el costo inmediato, pero impacta los indicadores del proyecto.'}</p><p style="font-size:.88rem"><b>Costo:</b> ${formatoMoneda(o.costo)} · <b>Tiempo:</b> ${o.dias} días · <b>Presupuesto restante:</b> ${formatoMoneda(restante)}</p><button class="btn-primary" style="width:auto;margin-top:5px" onclick="siguienteEtapaSimulador()">${s.etapa===SIM_ETAPAS.length-1?'Ver entrega del proyecto':'Continuar a la siguiente etapa'} →</button></div>`;}
function siguienteEtapaSimulador(){if(!_simulador)return;_simulador.etapa++;_simulador.seleccion=null;renderSimulador();}
async function renderResultadoSimulador(){
  const a=document.getElementById('juegos-area'),s=_simulador;if(!a||!s)return;
  const variacion=s.costo-s.presupuestoInicial,mejoras=s.decisiones.filter(d=>!d.buena).map(d=>d.etapa);
  a.innerHTML=`<div class="card"><div class="empty"><b>Calificando tu proyecto…</b></div></div>`;
  let premio={monedasGanadas:0,xpGanada:0,motivo:'error'};
  try{ premio=await apiFetch('/simulador-completar',{method:'POST',body:{decisiones:s.indices}}); }
  catch(e){ toast(e.message||'No se pudo registrar tu resultado',{type:'err'}); }
  if(premio.monedasGanadas)actualizarSaldoJuegos(premio.monedasGanadas,premio.xpGanada);
  const premioTexto=premio.motivo==='recompensada'
    ? `+${premio.monedasGanadas} monedas · +${premio.xpGanada} XP`
    : premio.motivo==='membresia_requerida' ? 'Esto habría ganado monedas con una membresía activa 🔒'
    : premio.motivo==='limite_diario' ? 'Ya canjeaste este juego hoy — vuelve mañana por más'
    : 'No se pudo calcular tu recompensa';
  a.innerHTML=`<div class="sec-head"><h3>🏁 Entrega del proyecto</h3><button class="btn-ghost" onclick="iniciarSimulador()">↻ Nuevo proyecto</button></div><div class="card" style="padding:25px"><div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center"><img src="assets/simulador-vivienda-isometrica.png" alt="Proyecto virtual terminado" style="width:min(100%,430px);height:260px;object-fit:contain;filter:saturate(1.1)"><div style="flex:1;min-width:240px"><span class="pill">SIMULACIÓN COMPLETADA</span><h2 style="font-family:var(--font-display);margin:8px 0">Resumen profesional</h2><p style="color:var(--muted)">Terminaste las siete etapas de la vivienda virtual.</p><div style="display:grid;grid-template-columns:repeat(2,minmax(130px,1fr));gap:10px;margin-top:14px"><div class="card" style="padding:12px"><small>Presupuesto inicial</small><b style="display:block">${formatoMoneda(s.presupuestoInicial)}</b></div><div class="card" style="padding:12px"><small>Costo final</small><b style="display:block">${formatoMoneda(s.costo)}</b></div><div class="card" style="padding:12px"><small>Variación</small><b style="display:block;color:${variacion>0?'#d33':'#20a35b'}">${variacion>0?'+':''}${formatoMoneda(variacion)}</b></div><div class="card" style="padding:12px"><small>Tiempo utilizado</small><b style="display:block">${s.dias} días</b></div><div class="card" style="padding:12px"><small>Calidad obtenida</small><b style="display:block">${s.calidad}%</b></div><div class="card" style="padding:12px"><small>Seguridad</small><b style="display:block">${s.seguridad}%</b></div></div></div></div><hr style="border:0;border-top:1px solid var(--border);margin:20px 0"><p><b>Decisiones con buen control:</b> ${s.correctas} de ${SIM_ETAPAS.length}</p><p><b>Áreas de mejora:</b> ${mejoras.length?escHtml(mejoras.join(', ')): 'Ninguna decisión crítica pendiente en esta simulación.'}</p><div class="calc-result" style="margin-top:10px"><b>Recompensa</b><span>${premioTexto}</span></div><small style="color:var(--muted)">Los montos y días son ficticios; no sustituyen un presupuesto ni supervisión profesional. Solo cuenta una recompensa por día en este juego.</small></div>`;
}
/* ====== Juego 5: Arma el plano ======
   Estudio de diseño 2D con SVG: las reglas aceptan múltiples soluciones, no coordenadas únicas. */
const PLANO_CANVAS={x:34,y:34,w:760,h:500};
const PLANO_MUEBLES={sofa:{nombre:'Sofá',w:1.8,h:.75},cama:{nombre:'Cama',w:1.9,h:1.4},mesa:{nombre:'Mesa',w:1.25,h:1.25},cocina:{nombre:'Mueble de cocina',w:1.8,h:.65},wc:{nombre:'Sanitario',w:.7,h:1.05},lavabo:{nombre:'Lavabo',w:.7,h:.55}};
function planoKey(nivel){return `imdac-plan-v2-${(CURRENT_USER&&CURRENT_USER.uid)||'local'}-${nivel.id}`;}
function planoBase(nivel,indice){return {nivel,indice,tool:'select',furnitureType:'sofa',view:'plan',walls:[{id:'boundary-1',x1:0,y1:0,x2:nivel.ancho,y2:0,fixed:true},{id:'boundary-2',x1:nivel.ancho,y1:0,x2:nivel.ancho,y2:nivel.fondo,fixed:true},{id:'boundary-3',x1:nivel.ancho,y1:nivel.fondo,x2:0,y2:nivel.fondo,fixed:true},{id:'boundary-4',x1:0,y1:nivel.fondo,x2:0,y2:0,fixed:true}],rooms:[],openings:[],furniture:[],selected:null,message:'Elige una herramienta y dibuja tu propuesta sobre el terreno.',evaluation:null,savedAt:null,cloudSaved:false};}
function planoSerializable(p){return {schema:2,walls:p.walls,rooms:p.rooms,openings:p.openings,furniture:p.furniture,evaluation:p.evaluation,savedAt:new Date().toISOString()};}
function restaurarPlano(p,data){if(!data||data.schema!==2)return;p.walls=Array.isArray(data.walls)&&data.walls.length?data.walls:p.walls;p.rooms=Array.isArray(data.rooms)?data.rooms:[];p.openings=Array.isArray(data.openings)?data.openings:[];p.furniture=Array.isArray(data.furniture)?data.furniture:[];p.evaluation=data.evaluation||null;p.savedAt=data.savedAt||null;}
function planoNivelDesbloqueado(indice){if(indice===0)return true;try{const previo=JSON.parse(localStorage.getItem(planoKey(PLANO_NIVELES[indice-1]))||'null');return !!(previo&&previo.evaluation&&previo.evaluation.aprobado);}catch(e){return false;}}
function mostrarNivelesPlano(){const a=document.getElementById('juegos-area');if(!a)return;a.innerHTML=`<div class="sec-head"><h3>Arma el plano</h3><button class="btn-ghost" onclick="renderSection('juegos')">← Juegos</button></div><p style="color:var(--muted);max-width:72ch;margin-bottom:18px">Un estudio de diseño arquitectónico: delimita espacios, coloca accesos, ventanas y mobiliario. Cada nivel acepta distintas soluciones funcionales.</p><div class="plan-levels">${PLANO_NIVELES.map((n,i)=>{const abierto=planoNivelDesbloqueado(i);return `<button class="course plan-level" ${abierto?'':'disabled'} onclick="iniciarPlano(${i})"><span class="pill">${n.dificultad}</span><h4>${escHtml(n.titulo)}</h4><p style="color:var(--muted);font-size:.84rem;line-height:1.45">${escHtml(n.descripcion)}</p><span class="course-open">${abierto?'Abrir estudio →':'Completa el nivel anterior'}</span></button>`;}).join('')}</div><div class="plan-help" style="margin-top:16px"><b>Guardado:</b> tus planos se guardan automáticamente en este dispositivo. Si tu sesión permite la sincronización, también se intenta guardar una copia privada en tu perfil.</div>`;}
async function iniciarPlano(indice){const nivel=PLANO_NIVELES[indice];if(!nivel||!planoNivelDesbloqueado(indice))return;_plano=planoBase(nivel,indice);try{restaurarPlano(_plano,JSON.parse(localStorage.getItem(planoKey(nivel))||'null'));}catch(e){}renderPlano();if(db&&CURRENT_USER&&CURRENT_USER.uid){try{const remote=await db.collection('progreso').doc(CURRENT_USER.uid).collection('planos').doc(nivel.id).get();if(remote.exists&&remote.data().diseno){restaurarPlano(_plano,remote.data().diseno);_plano.cloudSaved=true;renderPlano();}}catch(e){/* el guardado local sigue disponible */}}}
function planoIcon(tipo){const paths={select:'<path d="M5 3l13 9-6 1 3 6-3 2-3-6-4 4z"/>',wall:'<path d="M4 18L18 4M7 21L21 7M3 15l6 6M15 3l6 6"/>',room:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 10h16M10 4v16"/>',door:'<path d="M4 20V4h12v16M4 20h16M16 4a12 12 0 0 0-12 12"/>',window:'<rect x="3" y="8" width="18" height="8" rx="1"/><path d="M9 8v8m6-8v8"/>',furniture:'<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M6 17v3m12-3v3M7 7V4m10 3V4"/>',delete:'<path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6"/>'};return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[tipo]||paths.select}</svg>`;}
function renderPlano(){const a=document.getElementById('juegos-area'),p=_plano;if(!a||!p)return;const n=p.nivel,ev=p.evaluation;const herramientas=[['select','Seleccionar'],['wall','Muros'],['room','Habitación'],['door','Puerta'],['window','Ventana'],['furniture','Mobiliario'],['delete','Eliminar']];a.innerHTML=`<div class="sec-head"><div><h3>Arma el plano · ${escHtml(n.titulo)}</h3><span style="color:var(--muted);font-size:.82rem">${escHtml(n.objetivo)}</span></div><button class="btn-ghost" onclick="mostrarNivelesPlano()">← Niveles</button></div><div class="plan-top-actions"><button class="btn-ghost" onclick="reiniciarPlano()">Reiniciar</button><button class="btn-ghost" onclick="guardarPlano()">Guardar diseño</button><button class="btn-primary" onclick="validarPlanoNuevo()">Evaluar propuesta</button></div><div class="plan-studio"><aside class="plan-tools" aria-label="Herramientas de diseño">${herramientas.map(([id,label])=>`<button class="plan-tool ${p.tool===id?'is-active':''}" title="${label}" aria-label="${label}" aria-pressed="${p.tool===id}" onclick="seleccionarHerramientaPlano('${id}')">${planoIcon(id)}<span>${label}</span></button>`).join('')}</aside><main class="plan-canvas-card"><div class="plan-canvas-head"><div><b>Terreno ${n.ancho} × ${n.fondo} m</b><small> · escala conceptual · arrastra para trazar</small></div><div class="plan-view-toggle"><button class="btn-ghost ${p.view==='plan'?'is-active':''}" onclick="cambiarVistaPlano('plan')">Plano 2D</button><button class="btn-ghost ${p.view==='iso'?'is-active':''}" onclick="cambiarVistaPlano('iso')">Vista 2.5D</button></div></div>${p.view==='plan'?renderSvgPlano(p):renderIsometricoPlano(p)}</main>${renderPropiedadesPlano(p)}</div><div class="plan-help" aria-live="polite"><b>Estado:</b> ${escHtml(p.message||'')}${p.savedAt?` · Guardado ${new Date(p.savedAt).toLocaleString('es-MX',{dateStyle:'short',timeStyle:'short'})}`:''}</div>${ev?renderEvaluacionPlano(ev):''}`;}
function planToSvg(p,x,y){return {x:PLANO_CANVAS.x+x/ p.nivel.ancho*PLANO_CANVAS.w,y:PLANO_CANVAS.y+y/p.nivel.fondo*PLANO_CANVAS.h};}
function planoPoint(ev,p){const svg=document.getElementById('plan-svg'),r=svg.getBoundingClientRect();const x=(ev.clientX-r.left)/r.width*828,y=(ev.clientY-r.top)/r.height*568;return {x:Math.max(0,Math.min(p.nivel.ancho,Math.round(((x-PLANO_CANVAS.x)/PLANO_CANVAS.w*p.nivel.ancho)*2)/2)),y:Math.max(0,Math.min(p.nivel.fondo,Math.round(((y-PLANO_CANVAS.y)/PLANO_CANVAS.h*p.nivel.fondo)*2)/2))};}
function renderSvgPlano(p){const n=p.nivel,grid=[];for(let x=0;x<=n.ancho;x++) {const a=planToSvg(p,x,0),b=planToSvg(p,x,n.fondo);grid.push(`<line class="plan-grid" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);}for(let y=0;y<=n.fondo;y++){const a=planToSvg(p,0,y),b=planToSvg(p,n.ancho,y);grid.push(`<line class="plan-grid" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);}const rooms=p.rooms.map(r=>{const a=planToSvg(p,r.x,r.y),b=planToSvg(p,r.x+r.w,r.y+r.h);return `<g data-entity="room" data-id="${r.id}"><rect class="plan-room" x="${a.x}" y="${a.y}" width="${b.x-a.x}" height="${b.y-a.y}" fill="${r.color||'#ffe5d6'}" fill-opacity=".42"/><text class="plan-room-label" x="${a.x+8}" y="${a.y+22}">${escHtml(r.name)}</text></g>`;}).join('');const walls=p.walls.map(w=>{const a=planToSvg(p,w.x1,w.y1),b=planToSvg(p,w.x2,w.y2);return `<line class="plan-wall ${w.fixed?'plan-wall-fixed':''}" data-entity="wall" data-id="${w.id}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;}).join('');return `<div class="plan-svg-scroll"><svg id="plan-svg" class="plan-svg" viewBox="0 0 828 568" role="application" aria-label="Editor de plano. Usa las herramientas para trazar muros y colocar elementos." onpointerdown="planoPointerDown(event)" onpointermove="planoPointerMove(event)" onpointerup="planoPointerUp(event)" onpointercancel="planoCancelarPointer()"><rect class="plan-terrain" x="${PLANO_CANVAS.x}" y="${PLANO_CANVAS.y}" width="${PLANO_CANVAS.w}" height="${PLANO_CANVAS.h}"/>${grid.join('')}${rooms}${walls}${p.openings.map(o=>renderAberturaPlano(p,o)).join('')}${p.furniture.map(f=>renderMueblePlano(p,f)).join('')}<g id="plan-draft"></g></svg></div>`;}
function renderAberturaPlano(p,o){const w=p.walls.find(x=>x.id===o.wallId);if(!w)return '';const x=w.x1+(w.x2-w.x1)*o.t,y=w.y1+(w.y2-w.y1)*o.t,pt=planToSvg(p,x,y),ang=Math.atan2(w.y2-w.y1,w.x2-w.x1)*180/Math.PI;const size=o.kind==='door'?34:42;if(o.kind==='window')return `<g transform="translate(${pt.x} ${pt.y}) rotate(${ang})"><line class="plan-window" x1="${-size/2}" y1="0" x2="${size/2}" y2="0"/></g>`;return `<g transform="translate(${pt.x} ${pt.y}) rotate(${ang})" data-entity="opening" data-id="${o.id}"><path class="plan-opening" d="M0 0 L${size} 0 M0 0 A${size} ${size} 0 0 1 ${size} ${size}"/></g>`;}
function renderMueblePlano(p,f){const m=PLANO_MUEBLES[f.type]||PLANO_MUEBLES.sofa,a=planToSvg(p,f.x,f.y),b=planToSvg(p,f.x+m.w,f.y+m.h),w=b.x-a.x,h=b.y-a.y,cx=a.x+w/2,cy=a.y+h/2,sel=p.selected&&p.selected.id===f.id;let shape=`<rect x="${a.x}" y="${a.y}" width="${w}" height="${h}" rx="5"/>`;if(f.type==='mesa')shape=`<ellipse cx="${cx}" cy="${cy}" rx="${w/2}" ry="${h/2}"/>`;if(f.type==='wc')shape=`<path d="M${a.x+5} ${a.y+3}h${w-10}v${h*.4}h-5v${h*.45}h-${w-10}v-${h*.45}h-5z"/>`;return `<g class="plan-furniture ${sel?'is-selected':''}" data-entity="furniture" data-id="${f.id}" data-base-x="${f.x}" data-base-y="${f.y}" transform="rotate(${f.rotation||0} ${cx} ${cy})">${shape}<text x="${cx}" y="${cy+4}" text-anchor="middle" style="font:700 10px var(--font);fill:#3c342d;pointer-events:none">${escHtml(m.nombre)}</text></g>`;}
function renderIsometricoPlano(p){const n=p.nivel,rooms=p.rooms;const iso=(x,y,z=0)=>({x:400+(x-y)*21,y:390+(x+y)*10-z});const poly=(pts,cls)=>`<polygon class="${cls}" points="${pts.map(q=>q.x+','+q.y).join(' ')}"/>`;const floor=poly([iso(0,0),iso(n.ancho,0),iso(n.ancho,n.fondo),iso(0,n.fondo)],'plan-iso-wall');const blocks=rooms.map(r=>{const z=Math.min(120,42+r.w*r.h*2),a=iso(r.x,r.y),b=iso(r.x+r.w,r.y),c=iso(r.x+r.w,r.y+r.h),d=iso(r.x,r.y+r.h),at=iso(r.x,r.y,z),bt=iso(r.x+r.w,r.y,z),ct=iso(r.x+r.w,r.y+r.h,z),dt=iso(r.x,r.y+r.h,z);return poly([a,b,bt,at],'plan-iso-wall')+poly([b,c,ct,bt],'plan-iso-wall')+poly([at,bt,ct,dt],'plan-iso-roof');}).join('');const trees=[iso(-.7,n.fondo-.7),iso(n.ancho+.7,.7)].map(q=>`<circle class="plan-iso-tree" cx="${q.x}" cy="${q.y-34}" r="18"/><rect x="${q.x-3}" y="${q.y-18}" width="6" height="22" fill="#79553b"/>`).join('');return `<div class="plan-iso-wrap"><svg class="plan-iso" viewBox="0 0 820 460" role="img" aria-label="Vista isométrica derivada de tu plano">${trees}${floor}${blocks||`<text x="410" y="230" text-anchor="middle" style="font:700 18px var(--font);fill:#777">Dibuja habitaciones para ver el volumen de tu vivienda.</text>`}${p.openings.filter(o=>o.kind==='window').map((_,i)=>`<rect class="plan-iso-window" x="${330+i*28}" y="${285-i*8}" width="18" height="10"/>`).join('')}${p.openings.filter(o=>o.kind==='door').map((_,i)=>`<rect class="plan-iso-door" x="${395+i*23}" y="${326-i*7}" width="12" height="25"/>`).join('')}</svg><p style="margin:0;color:var(--muted);font-size:.8rem">Vista conceptual 2.5D generada a partir de los espacios, puertas y ventanas de tu diseño.</p></div>`;}
function renderPropiedadesPlano(p){const s=planoEntidadSeleccionada(p),base=`<aside class="plan-properties"><h4>Propiedades</h4>`;if(!s)return base+`<p>Selecciona un elemento del plano. También puedes usar la biblioteca para insertar mobiliario y editar sus valores aquí.</p><div class="plan-library"><button onclick="agregarMueblePlano('sofa')">Sofá</button><button onclick="agregarMueblePlano('cama')">Cama</button><button onclick="agregarMueblePlano('mesa')">Mesa</button><button onclick="agregarMueblePlano('cocina')">Cocina</button><button onclick="agregarMueblePlano('wc')">Sanitario</button><button onclick="agregarMueblePlano('lavabo')">Lavabo</button></div>${renderChecklistPlano(p)}</aside>`;if(s.kind==='room')return base+`<p>Habitación · ${Math.round(s.entity.w*s.entity.h*10)/10} m²</p><label>Nombre</label><input value="${escHtml(s.entity.name)}" onchange="actualizarPropiedadPlano('name',this.value)"><label>Ancho (m)</label><input type="number" min="1" step=".5" value="${s.entity.w}" onchange="actualizarPropiedadPlano('w',this.value)"><label>Fondo (m)</label><input type="number" min="1" step=".5" value="${s.entity.h}" onchange="actualizarPropiedadPlano('h',this.value)"><button class="btn-ghost" onclick="eliminarSeleccionPlano()">Eliminar habitación</button>${renderChecklistPlano(p)}</aside>`;if(s.kind==='furniture')return base+`<p>${PLANO_MUEBLES[s.entity.type].nombre}. Arrástralo sobre el plano o ajusta su posición exacta.</p><label>Posición X (m)</label><input type="number" min="0" step=".5" value="${s.entity.x}" onchange="actualizarPropiedadPlano('x',this.value)"><label>Posición Y (m)</label><input type="number" min="0" step=".5" value="${s.entity.y}" onchange="actualizarPropiedadPlano('y',this.value)"><label>Rotación</label><input type="number" step="15" value="${s.entity.rotation||0}" onchange="actualizarPropiedadPlano('rotation',this.value)"><button class="btn-ghost" onclick="rotarSeleccionPlano()">Rotar 90°</button><button class="btn-ghost" onclick="eliminarSeleccionPlano()">Eliminar mueble</button>${renderChecklistPlano(p)}</aside>`;if(s.kind==='opening')return base+`<p>${s.entity.kind==='door'?'Puerta':'Ventana'} vinculada a un muro.</p><label>Ancho (m)</label><input type="number" min=".5" max="2.4" step=".1" value="${s.entity.width}" onchange="actualizarPropiedadPlano('width',this.value)"><button class="btn-ghost" onclick="eliminarSeleccionPlano()">Eliminar elemento</button>${renderChecklistPlano(p)}</aside>`;return base+`<p>Muro ${s.entity.fixed?'perimetral':'interior'} · ${Math.round(Math.hypot(s.entity.x2-s.entity.x1,s.entity.y2-s.entity.y1)*10)/10} m</p>${s.entity.fixed?'<small style="color:var(--muted)">El límite del terreno no se puede eliminar.</small>':'<button class="btn-ghost" onclick="eliminarSeleccionPlano()">Eliminar muro</button>'}${renderChecklistPlano(p)}</aside>`;}
function renderChecklistPlano(p){const checks=evaluarPlano(p).checks;return `<h4 style="margin-top:8px">Criterios del nivel</h4><ul class="plan-checks">${checks.map(c=>`<li class="${c.ok?'ok':'wait'}"><span>${c.ok?'✓':'○'}</span>${escHtml(c.label)}</li>`).join('')}</ul>`;}
function renderEvaluacionPlano(ev){return `<div class="card" style="padding:18px;margin-top:14px"><div class="sec-head" style="margin-bottom:8px"><h3 style="font-size:1rem">Revisión de diseño</h3><span class="pill" style="background:${ev.aprobado?'#e4f7ea':'var(--rojo-50)'};color:${ev.aprobado?'#16834a':'var(--rojo)'}">${ev.aprobado?'PROPUESTA FUNCIONAL':'AJUSTES PENDIENTES'}</span></div><p style="color:var(--muted);font-size:.86rem">${ev.aprobado?'Tu distribución cumple los criterios definidos para este ejercicio. No es un proyecto ejecutivo ni sustituye una revisión profesional.':'La propuesta sigue siendo editable: revisa los criterios pendientes y vuelve a evaluarla.'}</p><ul class="plan-checks" style="margin-top:10px">${ev.checks.map(c=>`<li class="${c.ok?'ok':'wait'}"><span>${c.ok?'✓':'○'}</span>${escHtml(c.label)}</li>`).join('')}</ul></div>`;}
function planoEntidadSeleccionada(p){if(!p.selected)return null;const lists={wall:p.walls,room:p.rooms,opening:p.openings,furniture:p.furniture};const e=(lists[p.selected.kind]||[]).find(x=>x.id===p.selected.id);return e?{kind:p.selected.kind,entity:e}:null;}
function seleccionarHerramientaPlano(tool){if(!_plano)return;_plano.tool=tool;_plano.selected=null;_plano.message=tool==='wall'?'Arrastra dentro del terreno para dibujar un muro.':tool==='room'?'Arrastra para delimitar una habitación.':tool==='door'||tool==='window'?`Toca un muro para colocar ${tool==='door'?'una puerta':'una ventana'}.`:tool==='furniture'?'Elige un mueble en el panel de propiedades y toca el plano.':'Selecciona y mueve elementos del plano.';renderPlano();}
function agregarMueblePlano(type){if(!_plano)return;_plano.tool='furniture';_plano.furnitureType=type;_plano.message=`Mueble seleccionado: ${PLANO_MUEBLES[type].nombre}. Toca el plano para colocarlo.`;renderPlano();}
function cambiarVistaPlano(view){if(_plano){_plano.view=view;renderPlano();}}
function planoPointerDown(ev){const p=_plano;if(!p||p.view!=='plan')return;const pt=planoPoint(ev,p),svg=document.getElementById('plan-svg');if(!svg)return;if(p.tool==='wall'||p.tool==='room'){p.draft={kind:p.tool,start:pt};svg.setPointerCapture&&svg.setPointerCapture(ev.pointerId);p.message=p.tool==='wall'?'Traza el muro y suelta para confirmar.':'Delimita el espacio y suelta para confirmarlo.';actualizarBorradorPlano(pt);return;}if(p.tool==='door'||p.tool==='window'){const hit=muroMasCercano(p,pt);if(!hit||hit.dist>.38){p.message='Selecciona un muro cercano para colocar ese elemento.';renderPlano();return;}const o={id:`open-${Date.now()}`,kind:p.tool,wallId:hit.wall.id,t:Math.max(.05,Math.min(.85,hit.t)),width:p.tool==='door'?.9:1.2};p.openings.push(o);p.selected={kind:'opening',id:o.id};p.message=`${p.tool==='door'?'Puerta':'Ventana'} colocada en el muro.`;guardarPlano(true);renderPlano();return;}if(p.tool==='furniture'){const m=PLANO_MUEBLES[p.furnitureType]||PLANO_MUEBLES.sofa;const f={id:`furn-${Date.now()}`,type:p.furnitureType,x:Math.max(0,Math.min(p.nivel.ancho-m.w,pt.x-m.w/2)),y:Math.max(0,Math.min(p.nivel.fondo-m.h,pt.y-m.h/2)),rotation:0};p.furniture.push(f);p.selected={kind:'furniture',id:f.id};p.message=`${m.nombre} agregado. Arrástralo o ajusta sus valores.`;guardarPlano(true);renderPlano();return;}const hit=muebleEnPunto(p,pt);if(hit){p.selected={kind:'furniture',id:hit.id};p.drag={id:hit.id,offsetX:pt.x-hit.x,offsetY:pt.y-hit.y};svg.setPointerCapture&&svg.setPointerCapture(ev.pointerId);p.message='Arrastra el mueble para cambiar su posición.';actualizarSeleccionPlanoSinRender();return;}const hitWall=muroMasCercano(p,pt);if(hitWall&&hitWall.dist<.25){p.selected={kind:'wall',id:hitWall.wall.id};p.message='Muro seleccionado.';renderPlano();return;}const hitRoom=p.rooms.find(r=>pt.x>=r.x&&pt.x<=r.x+r.w&&pt.y>=r.y&&pt.y<=r.y+r.h);if(hitRoom){p.selected={kind:'room',id:hitRoom.id};p.message='Habitación seleccionada.';renderPlano();return;}p.selected=null;renderPlano();}
function planoPointerMove(ev){const p=_plano;if(!p||p.view!=='plan')return;const pt=planoPoint(ev,p);if(p.draft){p.draft.end=pt;actualizarBorradorPlano(pt);}if(p.drag){const f=p.furniture.find(x=>x.id===p.drag.id),m=f&&PLANO_MUEBLES[f.type];if(f&&m){f.x=Math.max(0,Math.min(p.nivel.ancho-m.w,pt.x-p.drag.offsetX));f.y=Math.max(0,Math.min(p.nivel.fondo-m.h,pt.y-p.drag.offsetY));actualizarMuebleSvg(f);}}}
function planoPointerUp(ev){const p=_plano;if(!p)return;if(p.draft){const d=p.draft,end=planoPoint(ev,p),dx=Math.abs(end.x-d.start.x),dy=Math.abs(end.y-d.start.y);if(d.kind==='wall'&&Math.hypot(dx,dy)>=.7){const w={id:`wall-${Date.now()}`,x1:d.start.x,y1:d.start.y,x2:end.x,y2:end.y,fixed:false};p.walls.push(w);p.selected={kind:'wall',id:w.id};p.message='Muro interior creado.';}else if(d.kind==='room'&&dx>=1&&dy>=1){const r={id:`room-${Date.now()}`,name:`Espacio ${p.rooms.length+1}`,x:Math.min(d.start.x,end.x),y:Math.min(d.start.y,end.y),w:dx,h:dy,color:['#fde0d7','#dceef5','#f7edc8','#e5efd9'][p.rooms.length%4]};p.rooms.push(r);p.selected={kind:'room',id:r.id};p.message='Espacio creado. Renómbralo y ajusta sus medidas en propiedades.';}else p.message='El trazo es muy corto. Intenta nuevamente.';p.draft=null;guardarPlano(true);renderPlano();}if(p.drag){p.drag=null;guardarPlano(true);renderPlano();}}
function planoCancelarPointer(){if(_plano){_plano.draft=null;_plano.drag=null;}}
function actualizarBorradorPlano(pt){const p=_plano,d=p&&p.draft,g=document.getElementById('plan-draft');if(!d||!g)return;const a=planToSvg(p,d.start.x,d.start.y),b=planToSvg(p,pt.x,pt.y);g.innerHTML=d.kind==='wall'?`<line class="plan-draft" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`:`<rect class="plan-draft" x="${Math.min(a.x,b.x)}" y="${Math.min(a.y,b.y)}" width="${Math.abs(a.x-b.x)}" height="${Math.abs(a.y-b.y)}" fill="rgba(227,30,36,.1)"/>`;}
function actualizarMuebleSvg(f){const p=_plano,m=PLANO_MUEBLES[f.type],a=planToSvg(p,f.x,f.y),b=planToSvg(p,f.x+m.w,f.y+m.h),node=document.querySelector(`[data-entity="furniture"][data-id="${f.id}"]`);if(!node)return;const base=planToSvg(p,Number(node.dataset.baseX),Number(node.dataset.baseY));node.setAttribute('transform',`translate(${a.x-base.x} ${a.y-base.y}) rotate(${f.rotation||0} ${(base.x+planToSvg(p,Number(node.dataset.baseX)+m.w,Number(node.dataset.baseY)+m.h).x)/2} ${(base.y+planToSvg(p,Number(node.dataset.baseX)+m.w,Number(node.dataset.baseY)+m.h).y)/2})`);}
function actualizarSeleccionPlanoSinRender(){const p=_plano;document.querySelectorAll('.plan-furniture').forEach(n=>n.classList.toggle('is-selected',n.dataset.id===p.selected.id));}
function muroMasCercano(p,pt){let best=null;p.walls.forEach(w=>{const vx=w.x2-w.x1,vy=w.y2-w.y1,len=vx*vx+vy*vy,t=len?Math.max(0,Math.min(1,((pt.x-w.x1)*vx+(pt.y-w.y1)*vy)/len)):0,x=w.x1+t*vx,y=w.y1+t*vy,d=Math.hypot(pt.x-x,pt.y-y);if(!best||d<best.dist)best={wall:w,t,dist:d};});return best;}
function muebleEnPunto(p,pt){return p.furniture.slice().reverse().find(f=>{const m=PLANO_MUEBLES[f.type];return pt.x>=f.x&&pt.x<=f.x+m.w&&pt.y>=f.y&&pt.y<=f.y+m.h;});}
function actualizarPropiedadPlano(key,value){const p=_plano,s=planoEntidadSeleccionada(p);if(!s)return;const numerical=['w','h','x','y','rotation','width'];s.entity[key]=numerical.includes(key)?Math.max(key==='rotation'?-360:.2,Number(value)||0):value;if(s.kind==='furniture'){const m=PLANO_MUEBLES[s.entity.type];s.entity.x=Math.min(Math.max(0,s.entity.x),p.nivel.ancho-m.w);s.entity.y=Math.min(Math.max(0,s.entity.y),p.nivel.fondo-m.h);}p.message='Propiedad actualizada.';guardarPlano(true);renderPlano();}
function rotarSeleccionPlano(){const s=planoEntidadSeleccionada(_plano);if(s&&s.kind==='furniture'){s.entity.rotation=((s.entity.rotation||0)+90)%360;guardarPlano(true);renderPlano();}}
function eliminarSeleccionPlano(){const p=_plano,s=planoEntidadSeleccionada(p);if(!s)return;if(s.kind==='wall'&&s.entity.fixed){p.message='El límite del terreno no se puede eliminar.';renderPlano();return;}const key={wall:'walls',room:'rooms',opening:'openings',furniture:'furniture'}[s.kind];p[key]=p[key].filter(x=>x.id!==s.entity.id);p.selected=null;p.message='Elemento eliminado.';guardarPlano(true);renderPlano();}
function reiniciarPlano(){if(!_plano)return;const i=_plano.indice;if(!confirm('¿Reiniciar este plano? Se conservará la última versión guardada hasta que confirmes una nueva.'))return;_plano=planoBase(PLANO_NIVELES[i],i);_plano.message='Plano reiniciado. Diseña una nueva propuesta.';guardarPlano(true);renderPlano();}
function evaluarPlano(p){const n=p.nivel,inner=p.walls.filter(w=>!w.fixed).length,validRooms=p.rooms.filter(r=>r.w*r.h>=6).length,doors=p.openings.filter(o=>o.kind==='door').length,windows=p.openings.filter(o=>o.kind==='window').length;let overlaps=0;for(let i=0;i<p.furniture.length;i++)for(let j=i+1;j<p.furniture.length;j++){const a=p.furniture[i],b=p.furniture[j],ma=PLANO_MUEBLES[a.type],mb=PLANO_MUEBLES[b.type];if(a.x<b.x+mb.w&&a.x+ma.w>b.x&&a.y<b.y+mb.h&&a.y+ma.h>b.y)overlaps++;}const checks=[{ok:inner>=n.minWalls,label:`${inner}/${n.minWalls} muros interiores trazados`},{ok:validRooms>=n.minRooms,label:`${validRooms}/${n.minRooms} espacios habitables con área suficiente`},{ok:doors>=n.minDoors,label:`${doors}/${n.minDoors} puertas conectadas a muro`},{ok:windows>=n.minWindows,label:`${windows}/${n.minWindows} ventanas para ventilación`},{ok:p.furniture.length>=n.minFurniture,label:`${p.furniture.length}/${n.minFurniture} muebles incorporados`},{ok:overlaps===0,label:overlaps?`${overlaps} muebles se superponen`:'Mobiliario sin superposiciones'}];return {checks,aprobado:checks.every(c=>c.ok),interiorWalls:inner,validRooms,doors,windows,overlaps};}
function validarPlanoNuevo(){const p=_plano;if(!p)return;const result=evaluarPlano(p);p.evaluation=result;p.message=result.aprobado?'✓ Propuesta funcional: cumpliste los criterios del nivel. El siguiente nivel quedó disponible.':'Aún faltan criterios por resolver. Revisa el panel de propiedades y ajusta la distribución.';guardarPlano(true);renderPlano();if(result.aprobado)toast('Plano guardado. ¡Nivel superado!');}
async function guardarPlano(quiet=false){const p=_plano;if(!p)return;const data=planoSerializable(p);p.savedAt=data.savedAt;try{localStorage.setItem(planoKey(p.nivel),JSON.stringify(data));}catch(e){if(!quiet)toast('No se pudo guardar en este dispositivo',{type:'err'});}if(db&&CURRENT_USER&&CURRENT_USER.uid){try{await db.collection('progreso').doc(CURRENT_USER.uid).collection('planos').doc(p.nivel.id).set({diseno:data,actualizado:new Date().toISOString(),schema:2},{merge:true});p.cloudSaved=true;}catch(e){p.cloudSaved=false;}}if(!quiet)toast(p.cloudSaved?'Diseño guardado en tu perfil.':'Diseño guardado en este dispositivo.');}
function renderQuizSelector(){
  return `<div class="tool-intro">
    <h3 style="font-family:var(--font-display);margin-bottom:4px">🏛️ Quiz del Arquitecto</h3>
    <p style="color:var(--muted);font-size:.88rem;margin-bottom:18px">Preguntas de opción múltiple sobre arquitectura, materiales, estructuras, procesos constructivos, instalaciones, seguridad, planos e ingeniería civil.</p>
    <div class="tool-row">
      <div class="field"><label>Categoría</label><select id="qz-categoria"><option value="">Todas las categorías</option>${QUIZ_CATEGORIAS.map(c=>`<option>${c}</option>`).join('')}</select></div>
      <div class="field"><label>Dificultad</label><select id="qz-dificultad"><option value="">Todas</option><option value="facil">Fácil</option><option value="intermedio">Intermedio</option><option value="dificil">Difícil</option></select></div>
    </div>
    <button class="btn-primary" style="width:auto;padding:13px 30px" onclick="iniciarQuiz()">▶ Comenzar quiz</button>
  </div>`;
}
async function iniciarQuiz(){
  const categoria=encodeURIComponent(val('qz-categoria')||'');
  const dificultad=encodeURIComponent(val('qz-dificultad')||'');
  const area=document.getElementById('juegos-area');
  area.innerHTML=`<div class="card"><div class="empty"><b>Cargando preguntas…</b></div></div>`;
  try{
    const data=await apiFetch(`/preguntas-quiz?categoria=${categoria}&dificultad=${dificultad}&cantidad=10`);
    if(!data.preguntas||!data.preguntas.length){
      area.innerHTML=`<div class="card"><div class="empty"><b>No hay preguntas todavía</b><span>Prueba con otra categoría o dificultad.</span></div></div>`+`<div style="margin-top:14px">${renderQuizSelector()}</div>`;
      return;
    }
    _quiz={preguntas:data.preguntas,i:0,aciertos:0,monedas:0,xp:0,respondida:false};
    renderPreguntaQuiz();
  }catch(e){
    toast(e.message||'No se pudo cargar el quiz',{type:'err'});
    area.innerHTML=renderQuizSelector();
  }
}
function renderPreguntaQuiz(){
  clearInterval(_quiz.timerId);
  const area=document.getElementById('juegos-area'); if(!area||!_quiz)return;
  const p=_quiz.preguntas[_quiz.i];
  const total=_quiz.preguntas.length;
  const dificultadLabel={facil:'Fácil',intermedio:'Intermedio',dificil:'Difícil'}[p.dificultad]||'Fácil';
  _quiz.respondida=false;
  _quiz.tiempoRestante=QUIZ_TIEMPO[p.dificultad]||15;
  area.innerHTML=`<div class="card" style="padding:26px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
      <span class="pill" style="background:var(--rojo-50);color:var(--rojo)">${escHtml(p.categoria||'General')} · ${dificultadLabel}</span>
      <span style="color:var(--muted);font-size:.84rem">${_quiz.modoCamino?'Pregunta de tu camino':`Pregunta ${_quiz.i+1} de ${total}`}</span>
    </div>
    ${_quiz.modoCamino?'':`<div class="progress" style="margin-bottom:18px"><i style="width:${Math.round((_quiz.i)/total*100)}%"></i></div>`}
    <div class="progress" id="qz-timer-bar" style="height:4px;margin-bottom:16px"><i id="qz-timer-fill" style="width:100%;transition:width 1s linear"></i></div>
    <h3 style="font-family:var(--font-display);font-size:1.15rem;margin-bottom:18px">${escHtml(p.pregunta)}</h3>
    <div id="qz-opciones" style="display:flex;flex-direction:column;gap:10px">
      ${p.opciones.map((o,i)=>`<button class="qz-opcion" id="qz-op-${i}" onclick="responderQuiz(${i})">${escHtml(o)}</button>`).join('')}
    </div>
    <div id="qz-resultado"></div>
  </div>`;
  const fill=document.getElementById('qz-timer-fill');
  _quiz.timerId=setInterval(()=>{
    _quiz.tiempoRestante--;
    if(fill)fill.style.width=Math.max(0,_quiz.tiempoRestante/(QUIZ_TIEMPO[p.dificultad]||15)*100)+'%';
    if(_quiz.tiempoRestante<=0){clearInterval(_quiz.timerId);if(!_quiz.respondida)responderQuiz(-1);}
  },1000);
}
async function responderQuiz(opcionIndex){
  if(!_quiz||_quiz.respondida)return;
  _quiz.respondida=true;
  clearInterval(_quiz.timerId);
  document.querySelectorAll('.qz-opcion').forEach(b=>b.disabled=true);
  const p=_quiz.preguntas[_quiz.i];
  try{
    const r=await apiFetch('/quiz-responder',{method:'POST',body:{preguntaId:p.id,opcionIndex}});
    if(opcionIndex>=0){const chosen=document.getElementById('qz-op-'+opcionIndex);if(chosen)chosen.classList.add(r.correcta?'ok':'bad');}
    const correctBtn=document.getElementById('qz-op-'+r.correctaIndex);if(correctBtn)correctBtn.classList.add('ok');
    if(r.correcta){_quiz.aciertos++;_quiz.monedas+=r.monedasGanadas||0;_quiz.xp+=r.xpGanada||0;}
    if(r.monedasGanadas){
      toast(`+${r.monedasGanadas} monedas · +${r.xpGanada} XP`);
      DATA.monedas=(Number(DATA.monedas)||0)+r.monedasGanadas;
      DATA.xp=(Number(DATA.xp)||0)+(r.xpGanada||0);
      const saldos=document.querySelectorAll('.juegos-saldo .js-item b');
      if(saldos[0])saldos[0].textContent=DATA.monedas;
      if(saldos[1])saldos[1].textContent=DATA.xp;
    }
    const esUltima=_quiz.i+1>=_quiz.preguntas.length;
    const resultado=document.getElementById('qz-resultado');
    if(resultado)resultado.innerHTML=`
      <div class="calc-result" style="margin-top:18px"><b>${r.correcta?'✅ ¡Correcto!':'❌ Incorrecto'}</b><span>${escHtml(r.explicacion||'')}</span></div>
      ${r.motivo==='membresia_requerida'?`<p style="color:var(--rojo);font-size:.82rem;margin-top:8px">🔒 Esto habría ganado monedas con una membresía activa.</p>`:''}
      ${r.motivo==='ya_recompensada'?`<p style="color:var(--muted);font-size:.82rem;margin-top:8px">Ya habías ganado la recompensa de esta pregunta antes.</p>`:''}
      ${r.motivo==='limite_diario'?`<p style="color:var(--muted);font-size:.82rem;margin-top:8px">Llegaste al límite de recompensas del día — vuelve mañana por más.</p>`:''}
      <button class="btn-primary" style="width:auto;padding:12px 26px;margin-top:14px" onclick="${_quiz.modoCamino?'volverACaminoQuiz()':(esUltima?'finalizarQuiz()':'siguientePreguntaQuiz()')}">${_quiz.modoCamino?'Volver a tu camino →':(esUltima?'Ver resultados':'Siguiente pregunta →')}</button>`;
  }catch(e){
    toast(e.message||'No se pudo calificar tu respuesta',{type:'err'});
  }
}
function siguientePreguntaQuiz(){ _quiz.i++; renderPreguntaQuiz(); }
function finalizarQuiz(){
  const area=document.getElementById('juegos-area'); if(!area||!_quiz)return;
  const total=_quiz.preguntas.length;
  area.innerHTML=`<div class="card" style="padding:30px;text-align:center">
    <h3 style="font-family:var(--font-display);font-size:1.3rem;margin-bottom:10px">🎉 ¡Quiz terminado!</h3>
    <p style="color:var(--muted);margin-bottom:20px">Acertaste ${_quiz.aciertos} de ${total} preguntas.</p>
    <div class="stats" style="justify-content:center;margin-bottom:20px">
      ${dsStat('Monedas ganadas',_quiz.monedas)}
      ${dsStat('XP ganada',_quiz.xp)}
    </div>
    <button class="btn-primary" style="width:auto;padding:13px 30px" onclick="renderSection('juegos')">Jugar de nuevo</button>
  </div>`;
  _quiz=null;
}

/* ====== Tienda de recompensas ======
   Las monedas se ganan en la Zona de Retos y se gastan aquí: plantillas
   reales para descargar, o un desbloqueo anticipado (de un solo uso por
   cuenta) del curso que esté esperando el goteo de 7 días. El archivo real
   solo se conoce después de canjear -- el listado nunca trae la URL. */
let _tienda=null;
function renderTienda(){
  if(LOADING)return `<h1 class="page-h">Tienda de Recompensas</h1><p class="page-sub">Canjea tus monedas.</p>`+skelGrid(3);
  const member=_tieneAcceso();
  return `<h1 class="page-h">Tienda de Recompensas</h1>
  <p class="page-sub">Cambia las monedas que ganas en la Zona de Retos por plantillas reales o por adelantar tu próximo curso.</p>
  ${member?'':`<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span>Puedes ver la tienda libremente. <b>Canjear</b> requiere tu membresía activa.</span>
    <button onclick="renderPaywall('Canjear en la tienda de recompensas requiere una membresía vigente.')">Activar membresía</button>
  </div>`}
  <div class="juegos-saldo"><div class="js-item"><b>${DATA.monedas||0}</b><span>Monedas</span></div><div class="js-item"><b>${DATA.xp||0}</b><span>XP</span></div></div>
  <div id="tienda-area" style="margin-top:18px"><div class="card"><div class="empty"><b>Cargando tienda…</b></div></div></div>`;
}
async function cargarTienda(){
  const cont=document.getElementById('tienda-area'); if(!cont)return;
  try{
    const data=await apiFetch('/tienda-articulos');
    _tienda={articulos:Array.isArray(data.articulos)?data.articulos:[],monedas:Number(data.monedas)||0};
    cont.innerHTML=renderArticulosTienda();
  }catch(e){ cont.innerHTML=`<div class="card"><div class="empty"><b>No se pudo cargar la tienda</b></div></div>`; }
}
function renderArticulosTienda(){
  if(!_tienda||!_tienda.articulos.length)return `<div class="card"><div class="empty"><b>Aún no hay artículos</b><span>El equipo IMDAC está preparando las primeras recompensas.</span></div></div>`;
  return `<div class="course-grid">${_tienda.articulos.map(tiendaArticuloCardHTML).join('')}</div>`;
}
function tiendaArticuloThumbHTML(a){
  const hasImg=!!(a.img&&String(a.img).trim());
  const cover=hasImg?driveImg(a.img,400):'';
  return `<div class="mc-thumb">
    ${hasImg?`<img class="mc-img" src="${escHtml(cover)}" alt="" loading="lazy" onerror="matImgFail(this)">`:''}
    <span class="mc-fallback-ic" style="display:${hasImg?'none':'flex'}">${a.tipo==='curso_anticipado'?'📚':'📄'}</span>
  </div>`;
}
function tiendaArticuloCardHTML(a){
  const puede=_tienda.monedas>=a.costoMonedas;
  if(a.tipo==='curso_anticipado'){
    return `<div class="material-card" style="cursor:default">${tiendaArticuloThumbHTML(a)}<div class="mc-body"><span class="pill">📚 Curso</span><h4 style="margin:8px 0">${escHtml(a.nombre)}</h4><p style="color:var(--muted);font-size:.86rem">${escHtml(a.descripcion)}</p><b style="display:block;margin:10px 0">${a.costoMonedas} monedas</b>
      ${a.usado?`<span style="color:var(--muted);font-size:.84rem">Ya usaste tu desbloqueo anticipado.</span>`
        :`<button class="btn-primary" style="width:auto" ${puede?'':'disabled'} onclick="abrirSelectorCursoAnticipado('${a.id}')">${puede?'Elegir curso a desbloquear':'Te faltan monedas'}</button>`}
    </div></div>`;
  }
  return `<div class="material-card" style="cursor:default">${tiendaArticuloThumbHTML(a)}<div class="mc-body"><span class="pill">📄 Archivo</span><h4 style="margin:8px 0">${escHtml(a.nombre)}</h4><p style="color:var(--muted);font-size:.86rem">${escHtml(a.descripcion)}</p><b style="display:block;margin:10px 0">${a.comprado?'Ya es tuyo':a.costoMonedas+' monedas'}</b>
    ${a.comprado?`<button class="btn-ghost" style="width:auto" onclick="descargarArticuloTienda('${a.id}')">Descargar de nuevo</button>`
      :`<button class="btn-primary" style="width:auto" ${puede?'':'disabled'} onclick="canjearArticuloTienda('${a.id}')">${puede?'Canjear':'Te faltan monedas'}</button>`}
  </div></div>`;
}
function cursosBloqueadosPorGoteo(){ return (DATA.cursos||[]).filter(c=>dripStatus(c).locked); }
function abrirSelectorCursoAnticipado(articuloId){
  const bloqueados=cursosBloqueadosPorGoteo();
  if(!bloqueados.length)return toast('No tienes ningún curso esperando el goteo de 7 días — no hay nada que adelantar todavía.');
  document.getElementById('modal-content').innerHTML=`<div class="modal-body">
    <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    <h3 style="font-family:var(--font-display);margin-bottom:6px">Elige el curso a desbloquear</h3>
    <p style="color:var(--muted);font-size:.86rem;margin-bottom:14px">Solo puedes hacer esto una vez en tu cuenta — elige con cuidado.</p>
    <div style="display:grid;gap:10px">${bloqueados.map(c=>`<button class="card" style="text-align:left;padding:14px;cursor:pointer" onclick="canjearArticuloTienda('${articuloId}','${escHtml(c.id)}');closeModal()"><b>${escHtml(c.titulo)}</b><p style="color:var(--muted);font-size:.84rem;margin-top:4px">Se desbloquea en ${dripStatus(c).dias} día${dripStatus(c).dias===1?'':'s'}</p></button>`).join('')}</div>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
async function canjearArticuloTienda(articuloId,courseId){
  try{
    const out=await apiFetch('/tienda-canjear',{method:'POST',body:{articuloId,courseId:courseId||''}});
    if(out.url)window.open(out.url,'_blank','noopener');
    DATA.monedas=Number(out.monedasRestantes)||0;
    document.querySelectorAll('.juegos-saldo .js-item b')[0]&&(document.querySelectorAll('.juegos-saldo .js-item b')[0].textContent=DATA.monedas);
    toast(out.yaComprado?'Ya tenías este artículo — aquí está de nuevo':'¡Canjeado!');
    if(courseId)loadData().then(()=>{ if(currentSection==='tienda')cargarTienda(); });
    else cargarTienda();
  }catch(e){
    if(e.code==='membership_required')return renderPaywall('Canjear en la tienda de recompensas requiere una membresía vigente.');
    toast(e.message||'No se pudo completar el canje',{type:'err'});
  }
}
function descargarArticuloTienda(id){
  apiFetch(`/tienda-descarga/${encodeURIComponent(id)}`).then(d=>{ if(d.url)window.open(d.url,'_blank','noopener'); }).catch(e=>toast(e.message||'No se pudo abrir tu descarga'));
}

function renderNormativas(){
  const normas=[
    ['NTC Diseño Estructuras de Concreto','Estructuras','Reglamento de Construcciones CDMX'],
    ['NTC Diseño por Sismo','Estructuras','Diseño sísmico de edificaciones'],
    ['NTC Diseño y Construcción de Cimentaciones','Estructuras','Estudios de mecánica de suelos y cimentación'],
    ['NTC Mampostería','Estructuras','Diseño de estructuras de mampostería'],
    ['NTC Estructuras de Acero','Estructuras','Diseño de estructuras metálicas'],
    ['NOM-001-SEDE Instalaciones Eléctricas','Instalaciones','Utilización de energía eléctrica'],
    ['NOM-008-CNA Agua potable','Instalaciones','Sistemas hidráulicos'],
    ['NOM-031-STPS-2011','Seguridad','Condiciones de seguridad en obras de construcción'],
    ['NOM-017-STPS-2008','Seguridad','Equipo de protección personal en el trabajo'],
    ['NOM-026-STPS-2008','Seguridad','Señalización de seguridad e higiene'],
    ['NOM-020-ENER Eficiencia energética','Sustentabilidad','Envolvente de edificios'],
    ['Ley de Obra Pública','Gestión','Contratación de obra pública'],
    ['Reglamento de Construcciones local','Gestión','Licencias, DRO y trámites municipales'],
  ];
  return `<h1 class="page-h">Guía de Normativas</h1><p class="page-sub">Referencia rápida de normas y reglamentos aplicables a la construcción en México.</p>
  <div class="card tbl-card">
    <table class="norm"><thead><tr><th>Norma / Reglamento</th><th>Área</th><th>Descripción</th></tr></thead>
    <tbody>${normas.map(n=>`<tr><td style="font-weight:600">${n[0]}</td><td><span class="badge-norm">${n[1]}</span></td><td style="color:var(--muted)">${n[2]}</td></tr>`).join('')}</tbody></table>
  </div>
  <p style="color:var(--muted);font-size:.82rem;margin-top:14px">* Guía de referencia. Consulta siempre la versión vigente publicada por la autoridad correspondiente.</p>`;
}

/* ====== 7. DETALLE DE CURSO (vista completa) ====== */
let _cursoActivo=null;
function openCurso(id){
  const c=DATA.cursos.find(x=>x.id===id); if(!c)return;
  _cursoActivo=id;
  document.querySelectorAll('.sb-item').forEach(e=>e.classList.toggle('active',e.dataset.sec==='biblioteca'));
  document.getElementById('content').innerHTML=`<div class="section active">${renderCursoDetalle(id)}</div>`;
  window.scrollTo(0,0);
}
function renderCursoDetalle(id){
  const c=DATA.cursos.find(x=>x.id===id); if(!c)return renderBiblioteca();
  const clases=Array.isArray(c.listaClases)&&c.listaClases.length
    ? c.listaClases
    : Array.from({length:(c.clases||0)},(_,i)=>({titulo:`Clase ${i+1}`,duracion:'2 Horas'}));
  const total=clases.length;
  const schedule=dripStatus(c);
  // seguimiento por clase: si aún no existe, lo sembramos desde el porcentaje guardado
  if(!Array.isArray(DATA.clasesHechas[id])){
    const seed=Math.round((DATA.progresos[id]||0)/100*total);
    DATA.clasesHechas[id]=Array.from({length:seed},(_,k)=>k);
  }
  const hechas=DATA.clasesHechas[id];
  const prog=total?Math.round(hechas.length/total*100):0;
  DATA.progresos[id]=prog;
  return `
  <div class="crumbs"><a onclick="go('inicio')">Inicio</a><span class="sep">›</span><a onclick="go('biblioteca')">Biblioteca</a><span class="sep">›</span><span class="cur">${c.titulo}</span></div>
  <button class="cd-back" onclick="go('biblioteca')"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>Volver a la biblioteca</button>
  <div class="cd-hero">
    <div class="cd-hero-img" style="background-image:url('${driveImg(c.img)}')"></div>
    <div class="cd-hero-body">
      <div class="cat">${c.categoria||'General'}</div>
      <h2>${c.titulo}</h2>
      <p class="desc">${c.desc||'Capacitación profesional enfocada en arquitectura y construcción. Contenido teórico-práctico con criterios aplicables a obra real.'}</p>
      <div class="cd-hero-meta">
        <span><svg fill="none" stroke="currentColor" viewBox="0 0 24 24" style="width:16px;height:16px;display:inline;vertical-align:-2px"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m0 16v1m8-9h1M3 12H2m15.364 6.364l.707.707M5.929 5.929l.707.707M18.364 5.636l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg> Nivel: <b>${c.nivel||'Intermedio'}</b></span>
        ${c.hasSyllabus?`<a href="#" onclick="abrirTemario('${c.id}');return false;" style="color:var(--rojo);font-weight:700;text-decoration:none;font-size:.9rem;display:inline-flex;align-items:center;gap:5px"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24" style="width:16px;height:16px"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-.293.707L16.414 21H7a2 2 0 01-2-2V5z"/></svg> Ver temario ${_tieneAcceso()?'':'· Solo miembros'}</a>`:''}
      </div>
      <div class="cd-clases-badge"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>${total} clases</div>
    </div>
  </div>
  ${(_tieneAcceso()&&!schedule.locked)||puedeGuardarProgreso(id)?`<div class="cd-progress"><span class="lbl">Tu progreso</span><div class="bar"><i style="width:${prog}%"></i></div><span class="pct">${prog}%</span></div>`:(schedule.locked?`<div class="cd-progress"><span class="lbl">🔒 Este curso se habilita en ${schedule.dias} día${schedule.dias===1?'':'s'}.</span></div>`:'<div class="cd-progress"><span class="lbl">Activa tu membresía para continuar.</span></div>')}
  ${_tieneAcceso()&&prog>=100?`<div class="cert-banner"><div class="cbi"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg></div><div><b>¡Curso completado!</b><p>Descarga tu certificado de finalización con folio y QR verificable.</p></div><button onclick="generarCertificado('${id}')">Descargar certificado</button></div>`:''}
  <div class="cd-list-head"><h3>Lista de clases</h3><span>${hechas.length} de ${total} completadas</span></div>
  ${clases.map((cl,i)=>claseRow(cl,i,cl.isPreview===true||(_tieneAcceso()&&!schedule.locked),id,hechas.includes(i),schedule)).join('')}`;
}
function claseRow(cl,i,disp,cursoId,hecha,schedule={locked:false,dias:0}){
  const playIcon='<svg fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  const clock='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
  const checkDone='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6" d="M5 13l4 4L19 7"/></svg>';
  const checkEmpty='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke-width="2"/></svg>';
  const lockIcon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>';
  if(!disp){
    return `<div class="clase lock" onclick="mostrarMembresiaClase()" style="cursor:pointer">
      <div class="cst">${lockIcon}</div>
      <div class="cinfo"><b>${cl.titulo||('Clase '+(i+1))}</b><span class="est">${schedule.locked?`Disponible en ${schedule.dias} día${schedule.dias===1?'':'s'}`:'Solo miembros'}</span>
        <div class="dur">${clock}${cl.duracion||'2 Horas'}</div></div>
    </div>`;
  }
  const preview=cl.isPreview===true;
  const canTrack=puedeGuardarProgreso(cursoId);
  return `<div class="clase disp ${hecha?'done':''}">
    ${canTrack?`<button class="cst chk ${hecha?'on':''}" onclick="toggleClaseHecha('${cursoId}',${i})" title="${hecha?'Marcar como pendiente':'Marcar como completada'}">${hecha?checkDone:checkEmpty}</button>`:`<div class="cst">${playIcon}</div>`}
    <div class="cinfo" onclick="playClase('${cursoId}',${i})" style="cursor:pointer"><b>${cl.titulo||('Clase '+(i+1))}</b><span class="est">${preview&&!canTrack?'Curso de prueba':(hecha?'Completada':'Disponible')}</span>
      <div class="dur">${clock}${cl.duracion||'2 Horas'}</div></div>
    <div class="play" onclick="playClase('${cursoId}',${i})" style="cursor:pointer">${playIcon}</div>
  </div>`;
}

function mostrarMembresiaClase(){renderPaywall('Esta clase requiere una membresía vigente. En los cursos de prueba gratuita, la última clase y el certificado son exclusivos para miembros.');}
function mostrarCursoProgramado(c){const s=dripStatus(c);toast(`Este curso se desbloquea en ${s.dias} día${s.dias===1?'':'s'}.`);}

async function abrirTemario(courseId){
  if(!_tieneAcceso())return renderPaywall('Puedes ver el temario del curso; abrir el documento completo requiere membresía.');
  const course=DATA.cursos.find(c=>c.id===courseId);
  if(course&&dripStatus(course).locked)return mostrarCursoProgramado(course);
  try{
    const data=await apiFetch('/temario-acceso',{method:'POST',body:{courseId}});
    if(data.url)window.open(data.url,'_blank','noopener');
  }catch(err){toast(err.message||'Temario no disponible');}
}
async function playClase(cursoId,i){
  const c=DATA.cursos.find(x=>x.id===cursoId); if(!c)return;
  const cl=(c.listaClases||[])[i];
  if(!cl||!cl.hasVideo){toast('Esta clase aún no tiene video cargado');return;}
  if(cl.isPreview!==true&&!_tieneAcceso())return mostrarMembresiaClase();
  if(cl.isPreview!==true&&dripStatus(c).locked)return mostrarCursoProgramado(c);
  try{
    const data=await apiFetch('/reproduccion',{method:'POST',body:{courseId:cursoId,lessonId:cl.lessonId||cl.id}});
    abrirVideoModal(data.embedUrl, cl.titulo||('Clase '+(i+1)), cursoId, i);
  }catch(err){
    if(err.code==='membership_required')return mostrarMembresiaClase();
    if(err.code==='course_locked')return toast(err.message||'Este curso todavía no está disponible');
    if(err.code==='video_not_migrated'||err.code==='bunny_not_configured')return toast('Esta clase está pendiente de vincular con Bunny Stream');
    toast(err.message||'No se pudo reproducir la clase');
  }
}
function marcarHechaSilencio(cursoId,i){
  if(!puedeGuardarProgreso(cursoId))return false;
  const c=DATA.cursos.find(x=>x.id===cursoId); if(!c)return false;
  const total=(c.listaClases&&c.listaClases.length)||c.clases||0; if(!total)return false;
  const set=new Set(DATA.clasesHechas[cursoId]||[]);
  const yaCompleto=set.size>=total;
  set.add(i);
  const arr=[...set].filter(x=>x<total).sort((a,b)=>a-b);
  DATA.clasesHechas[cursoId]=arr;
  const prog=Math.round(arr.length/total*100);
  DATA.progresos[cursoId]=prog;
  guardarProgreso(cursoId,prog,arr);
  return (arr.length>=total&&!yaCompleto); // true si justo se completó el curso
}
async function siguienteClase(cursoId,i){
  const c=DATA.cursos.find(x=>x.id===cursoId); if(!c)return;
  const cl=(c.listaClases||[])[i];
  // Si esta clase tiene una actividad (ahorcado, V/F, etc.), se muestra antes
  // de avanzar -- pero nunca bloquea: si falla la carga o el socio la salta,
  // igual avanza (misma filosofía que el resto de Zona de Retos: jugar es
  // opcional, el premio es lo que requiere membresía).
  if(cl&&cl.actividad&&cl.actividad.tipo){
    cerrarVideoModal();
    try{
      const data=await apiFetch(`/clase-actividad/${cursoId}/${i}`);
      abrirActividadClaseModal(cursoId,i,data);
      return;
    }catch(err){ /* sin actividad disponible: se avanza como siempre */ }
  }
  avanzarDespuesDeClase(cursoId,i);
}
function avanzarDespuesDeClase(cursoId,i){
  const c=DATA.cursos.find(x=>x.id===cursoId); if(!c)return;
  const total=(c.listaClases&&c.listaClases.length)||c.clases||0;
  const seCompleto=puedeGuardarProgreso(cursoId)?marcarHechaSilencio(cursoId,i):false;
  const next=i+1;
  const hayNext = next<total && (c.listaClases||[])[next] && (c.listaClases[next].hasVideo);
  // refrescar el detalle de fondo (barra + bolitas)
  if(_cursoActivo===cursoId)openCurso(cursoId);
  if(hayNext){
    cerrarVideoModal();
    playClase(cursoId,next);
  }else{
    cerrarVideoModal();
    if(seCompleto){confetti();setTimeout(()=>toast('¡Felicidades! Completaste el curso 🎉'),250);setTimeout(()=>mostrarModalResena(cursoId),1800);}
    else toast('Clase completada ✓');
  }
}

/* ====== Reseña al terminar un curso ======
   Una sola vez por curso (el servidor también lo bloquea en
   /resena-curso) -- se marca en localStorage apenas se muestra, para
   no insistir si el socio vuelve a entrar a un curso ya terminado. */
function resenaKey(cursoId){return 'imdac_resena_'+((CURRENT_USER&&CURRENT_USER.uid)||'anon')+'_'+cursoId;}
function resenaYaMostrada(cursoId){try{return localStorage.getItem(resenaKey(cursoId))==='1';}catch(e){return false;}}
function marcarResenaMostrada(cursoId){try{localStorage.setItem(resenaKey(cursoId),'1');}catch(e){}}
let _resenaEstrellas=0;
function mostrarModalResena(cursoId){
  if(resenaYaMostrada(cursoId))return;
  const c=DATA.cursos.find(x=>x.id===cursoId);
  _resenaEstrellas=0;
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="text-align:center;padding:32px 28px">
    <div style="font-size:2rem;margin-bottom:10px">🎉</div>
    <h3 style="font-family:var(--font-display);font-size:1.2rem;margin-bottom:6px">¡Completaste ${c?escHtml(c.titulo):'el curso'}!</h3>
    <p style="color:var(--muted);font-size:.86rem;line-height:1.5;margin-bottom:18px">¿Qué te pareció? Tu calificación ayuda a otros socios a elegir su siguiente curso.</p>
    <div id="resena-estrellas" style="display:flex;justify-content:center;gap:6px;font-size:2rem;margin-bottom:16px">${[1,2,3,4,5].map(n=>`<span onclick="elegirEstrellaResena(${n})" style="cursor:pointer;color:var(--line)" data-n="${n}">★</span>`).join('')}</div>
    <textarea id="resena-comentario" placeholder="Cuéntanos qué te gustó (opcional)" style="width:100%;min-height:80px;padding:12px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);font-family:inherit;resize:vertical;margin-bottom:16px;box-sizing:border-box"></textarea>
    <div style="display:flex;gap:10px">
      <button class="btn-ghost" style="flex:1" onclick="omitirResena('${cursoId}')">Omitir</button>
      <button class="btn-primary" style="flex:1" onclick="enviarResena('${cursoId}')">Enviar reseña</button>
    </div>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function elegirEstrellaResena(n){
  _resenaEstrellas=n;
  document.querySelectorAll('#resena-estrellas span').forEach(s=>{s.style.color=(+s.dataset.n<=n)?'#f5b301':'var(--line)';});
}
function omitirResena(cursoId){marcarResenaMostrada(cursoId);closeModal();}
async function enviarResena(cursoId){
  if(!_resenaEstrellas)return toast('Elige de 1 a 5 estrellas');
  const comentario=(document.getElementById('resena-comentario').value||'').trim();
  marcarResenaMostrada(cursoId);
  try{
    await apiFetch('/resena-curso',{method:'POST',body:{cursoId,estrellas:_resenaEstrellas,comentario}});
    closeModal();
    toast('¡Gracias por tu reseña! 🙌');
  }catch(e){ closeModal(); }
}

/* ====== Actividad de refuerzo al terminar cada clase ======
   El admin captura 7 tipos de actividad por clase (ahorcado, V/F, opción
   múltiple, sopa de letras, memorama, crucigrama, rompecabezas). Son
   refuerzo de lo visto en la clase -- NO dan monedas ni XP, eso solo se
   gana en Zona de Retos (Quiz, retos, etc.). La respuesta nunca viaja
   hasta que se califica -- /clase-actividad/:cursoId/:claseIndex entrega
   el contenido ya saneado según el tipo, y /responder califica contra la
   copia real en Firestore. Jugar es opcional (se puede "saltar"). */
let _actClase={};
const ACTIVIDAD_RENDER={
  ahorcado:renderActAhorcado, vf:renderActVF, opcion:renderActOpcion,
  sopa:renderActSopa, memorama:renderActMemorama,
  crucigrama:renderActCrucigrama, rompecabezas:renderActRompecabezas
};
function abrirActividadClaseModal(cursoId,i,data){
  if(data.completado){
    document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="text-align:center;padding:36px 30px 30px">
      <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
      <div style="font-size:2.6rem;margin-bottom:10px">✅</div>
      <h2 style="font-family:var(--font-display);margin-bottom:8px">Actividad ya completada</h2>
      <p style="color:var(--muted);margin-bottom:22px">Ya resolviste esta actividad de refuerzo.</p>
      <button class="btn-primary" style="width:100%" onclick="closeModal();avanzarDespuesDeClase('${cursoId}',${i})">Continuar a la siguiente clase →</button>
    </div>`;
    document.getElementById('modal').classList.add('open');
    return;
  }
  const render=ACTIVIDAD_RENDER[data.tipo];
  const html=render?render(cursoId,i,data):'<p>Actividad no disponible.</p>';
  document.getElementById('modal-content').innerHTML=`<div class="modal-body actividad-clase-modal">
    <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    ${html}
    <p style="text-align:center;margin-top:16px"><a style="color:var(--muted);font-size:.82rem;cursor:pointer" onclick="closeModal();avanzarDespuesDeClase('${cursoId}',${i})">Saltar por ahora →</a></p>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function actHeaderHTML(titulo,icono){
  return `<div style="text-align:center;margin-bottom:16px"><div style="font-size:2.2rem">${icono}</div><h2 style="font-family:var(--font-display);margin:6px 0 2px">${titulo}</h2><p style="color:var(--muted);font-size:.84rem">Refuerza lo que acabas de ver en la clase.</p></div>`;
}
async function reintentarActividad(){
  try{
    const data=await apiFetch(`/clase-actividad/${_actClase.cursoId}/${_actClase.i}`);
    abrirActividadClaseModal(_actClase.cursoId,_actClase.i,data);
  }catch(err){toast(err.message||'No se pudo recargar la actividad');}
}
async function calificarActividad(payload){
  try{
    const r=await apiFetch(`/clase-actividad/${_actClase.cursoId}/${_actClase.i}/responder`,{method:'POST',body:payload});
    renderActResultado(r);
  }catch(err){toast(err.message||'No se pudo registrar tu resultado');}
}
function renderActResultado(r){
  const exito=r.completo||r.correctas>=r.total;
  const texto=exito?'¡Actividad completada!':(r.correctas>0?`Llevas ${r.correctas}/${r.total} correctas.`:'Todavía no es correcto.');
  if(exito)confetti();
  const botones=exito
    ?`<button class="btn-primary" style="width:100%;margin-top:14px" onclick="closeModal();avanzarDespuesDeClase('${_actClase.cursoId}',${_actClase.i})">Continuar a la siguiente clase →</button>`
    :`<div style="display:flex;gap:10px;margin-top:14px"><button class="btn-ghost" style="flex:1" onclick="reintentarActividad()">Intentar de nuevo</button><button class="btn-primary" style="flex:1" onclick="closeModal();avanzarDespuesDeClase('${_actClase.cursoId}',${_actClase.i})">Continuar →</button></div>`;
  document.getElementById('modal-content').innerHTML=`<div class="modal-body actividad-clase-modal" style="text-align:center;padding:30px 26px">
    <button class="modal-x" onclick="closeModal()" aria-label="Cerrar">✕</button>
    <div style="font-size:2.4rem;margin-bottom:8px">${exito?'🎉':'🤔'}</div>
    <p style="color:var(--muted)">${texto}</p>
    ${botones}
  </div>`;
}

/* --- Ahorcado: el servidor nunca manda la palabra, solo confirma letra por letra --- */
function renderActAhorcado(cursoId,i,data){
  _actClase={cursoId,i,tipo:'ahorcado',longitud:data.longitud,reveladas:Array(data.longitud).fill(''),intentos:0,maxIntentos:6};
  return `${actHeaderHTML('Ahorcado','🔤')}
    <p style="text-align:center;color:var(--muted);margin-bottom:10px"><b>Pista:</b> ${escHtml(data.pista)}</p>
    <div id="ahorcado-palabra" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:14px">${ahorcadoCasillasHTML()}</div>
    <div id="ahorcado-estado" style="text-align:center;color:var(--muted);font-size:.84rem;margin-bottom:12px">Intentos fallidos: 0 / 6</div>
    <div id="ahorcado-teclado" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:420px;margin:0 auto">${ahorcadoTecladoHTML()}</div>
    <div id="ahorcado-resultado" style="margin-top:16px;text-align:center"></div>`;
}
function ahorcadoCasillasHTML(){
  return _actClase.reveladas.map(ch=>`<span style="width:26px;height:32px;border-bottom:3px solid var(--rojo);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.05rem">${ch||''}</span>`).join('');
}
function ahorcadoTecladoHTML(){
  return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=>`<button type="button" class="btn-ghost" data-letra="${l}" style="width:30px;height:30px;padding:0;font-weight:700" onclick="ahorcadoProbarLetra('${l}',this)">${l}</button>`).join('');
}
async function ahorcadoProbarLetra(letra,btn){
  if(btn.disabled)return; btn.disabled=true; btn.style.opacity=.35;
  try{
    const data=await apiFetch(`/clase-actividad/${_actClase.cursoId}/${_actClase.i}/letra`,{method:'POST',body:{letra}});
    if(data.acierto){
      data.posiciones.forEach(p=>_actClase.reveladas[p]=letra);
      document.getElementById('ahorcado-palabra').innerHTML=ahorcadoCasillasHTML();
      if(!_actClase.reveladas.includes(''))ahorcadoFinalizar(true);
    }else{
      _actClase.intentos++;
      const estadoEl=document.getElementById('ahorcado-estado');
      if(estadoEl)estadoEl.textContent=`Intentos fallidos: ${_actClase.intentos} / ${_actClase.maxIntentos}`;
      if(_actClase.intentos>=_actClase.maxIntentos)ahorcadoFinalizar(false);
    }
  }catch(err){toast(err.message||'No se pudo revisar la letra');}
}
function ahorcadoFinalizar(gano){
  document.querySelectorAll('#ahorcado-teclado button').forEach(b=>b.disabled=true);
  if(!gano){
    document.getElementById('ahorcado-resultado').innerHTML=`<p style="color:var(--muted)">Se acabaron los intentos. <a style="color:var(--rojo);cursor:pointer;font-weight:700" onclick="reintentarActividad()">Intentar de nuevo</a></p>`;
    return;
  }
  calificarActividad({palabra:_actClase.reveladas.join('')});
}

/* --- Verdadero o falso --- */
function renderActVF(cursoId,i,data){
  _actClase={cursoId,i,tipo:'vf'};
  return `${actHeaderHTML('Verdadero o falso','✅')}
    <p style="text-align:center;font-weight:700;margin-bottom:22px;font-size:1.05rem">${escHtml(data.enunciado)}</p>
    <div style="display:flex;gap:12px;justify-content:center">
      <button class="btn-primary" style="flex:1;max-width:160px" onclick="calificarActividad({respuesta:true})">Verdadero</button>
      <button class="btn-ghost" style="flex:1;max-width:160px" onclick="calificarActividad({respuesta:false})">Falso</button>
    </div>`;
}

/* --- Opción múltiple --- */
function renderActOpcion(cursoId,i,data){
  _actClase={cursoId,i,tipo:'opcion'};
  return `${actHeaderHTML('Opción múltiple','📝')}
    <p style="text-align:center;font-weight:700;margin-bottom:18px;font-size:1.05rem">${escHtml(data.pregunta)}</p>
    <div style="display:grid;gap:10px">${(data.opciones||[]).map((o,idx)=>`<button type="button" class="card" style="text-align:left;padding:14px;cursor:pointer" onclick="calificarActividad({indice:${idx}})">${String.fromCharCode(65+idx)}. ${escHtml(o)}</button>`).join('')}</div>`;
}

/* --- Sopa de letras: grid generado en el cliente (las palabras no son
   secreto, hay que verlas para buscarlas), el servidor solo confirma que
   todas las encontradas sean de verdad las palabras reales --- */
function sopaGenerarGrid(palabras){
  const N=Math.max(10,Math.max(...palabras.map(w=>w.length))+2);
  const grid=Array.from({length:N},()=>Array(N).fill(''));
  const dirs=[[0,1],[1,0],[1,1],[1,-1],[0,-1],[-1,0],[-1,-1],[-1,1]];
  palabras.forEach(w=>{
    for(let intento=0;intento<250;intento++){
      const [dx,dy]=dirs[Math.floor(Math.random()*dirs.length)];
      const r0=Math.floor(Math.random()*N), c0=Math.floor(Math.random()*N);
      const r1=r0+dx*(w.length-1), c1=c0+dy*(w.length-1);
      if(r1<0||r1>=N||c1<0||c1>=N)continue;
      let cabe=true;
      for(let k=0;k<w.length;k++){const r=r0+dx*k,c=c0+dy*k;const ex=grid[r][c];if(ex&&ex!==w[k]){cabe=false;break;}}
      if(!cabe)continue;
      for(let k=0;k<w.length;k++){const r=r0+dx*k,c=c0+dy*k;grid[r][c]=w[k];}
      break;
    }
  });
  const ABC='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(!grid[r][c])grid[r][c]=ABC[Math.floor(Math.random()*ABC.length)];
  return {grid,N};
}
function renderActSopa(cursoId,i,data){
  const palabras=data.palabras||[];
  const {grid,N}=sopaGenerarGrid(palabras);
  _actClase={cursoId,i,tipo:'sopa',palabras,grid,N,encontradas:[],foundCells:new Set(),drag:null,sel:[]};
  return `${actHeaderHTML('Sopa de letras','🔎')}
    <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:14px">${palabras.map(w=>`<span id="sopa-chip-${escHtml(w)}" class="tag gray" style="font-size:.74rem">${escHtml(w)}</span>`).join('')}</div>
    <div id="sopa-grid" style="display:grid;grid-template-columns:repeat(${N},22px);gap:2px;justify-content:center;margin:0 auto;max-width:100%;overflow-x:auto;touch-action:none"
      onpointerdown="sopaPointerDown(event)" onpointermove="sopaPointerMove(event)" onpointerup="sopaPointerUp(event)" onpointercancel="sopaPointerUp(event)">${sopaGridHTML()}</div>
    <p style="text-align:center;color:var(--muted);font-size:.78rem;margin-top:10px">Mantén presionada la primera letra y arrastra hasta la última, como una sola trazada (en línea recta).</p>`;
}
function sopaGridHTML(){
  let html='';
  for(let r=0;r<_actClase.N;r++)for(let c=0;c<_actClase.N;c++){
    html+=`<span data-r="${r}" data-c="${c}" style="width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:.7rem;font-weight:700;border-radius:4px;background:#f1f1f1;user-select:none">${_actClase.grid[r][c]}</span>`;
  }
  return html;
}
/* Arrastre de celda a celda (mouse y táctil unificados vía Pointer Events):
   se presiona la primera letra y, sin soltar, se recorre hasta la última de
   la palabra -- igual que el de DulceLab -- en vez de tocar inicio y fin
   por separado. Mientras arrastra se previsualiza la selección en vivo; al
   soltar se valida igual que antes (línea recta, palabra real sin usar). */
function sopaCelda(r,c){return document.querySelector(`#sopa-grid [data-r="${r}"][data-c="${c}"]`);}
function sopaCeldaDesdePunto(x,y){
  const el=document.elementFromPoint(x,y);
  const cell=el&&el.closest?el.closest('[data-r]'):null;
  return cell?{r:Number(cell.dataset.r),c:Number(cell.dataset.c)}:null;
}
function sopaPathCeldas(r0,c0,r1,c1){
  const dr=r1-r0,dc=c1-c0;
  if(dr===0&&dc===0)return [[r0,c0]];
  if(dr!==0&&dc!==0&&Math.abs(dr)!==Math.abs(dc))return null; // solo horizontal/vertical/diagonal real
  const stepR=dr===0?0:(dr>0?1:-1),stepC=dc===0?0:(dc>0?1:-1);
  const len=Math.max(Math.abs(dr),Math.abs(dc))+1,celdas=[];
  for(let k=0;k<len;k++){
    const r=r0+stepR*k,c=c0+stepC*k;
    if(r<0||r>=_actClase.N||c<0||c>=_actClase.N)return null;
    celdas.push([r,c]);
  }
  return celdas;
}
function sopaPintarSeleccion(path,color){
  sopaLimpiarSeleccion();
  path.forEach(([r,c])=>{
    if(_actClase.foundCells.has(r+','+c))return;
    const el=sopaCelda(r,c); if(el)el.style.background=color;
  });
  _actClase.sel=path;
}
function sopaLimpiarSeleccion(){
  (_actClase.sel||[]).forEach(([r,c])=>{
    if(_actClase.foundCells.has(r+','+c))return;
    const el=sopaCelda(r,c); if(el)el.style.background='#f1f1f1';
  });
  _actClase.sel=[];
}
function sopaPointerDown(ev){
  const cell=sopaCeldaDesdePunto(ev.clientX,ev.clientY);
  if(!cell)return;
  ev.preventDefault();
  _actClase.drag={r0:cell.r,c0:cell.c,r1:cell.r,c1:cell.c};
  sopaPintarSeleccion([[cell.r,cell.c]],'#ffe6a3');
}
function sopaPointerMove(ev){
  if(!_actClase.drag)return;
  const cell=sopaCeldaDesdePunto(ev.clientX,ev.clientY);
  if(!cell)return;
  ev.preventDefault();
  const path=sopaPathCeldas(_actClase.drag.r0,_actClase.drag.c0,cell.r,cell.c);
  if(!path)return; // fuera de línea recta: se mantiene la última selección válida
  _actClase.drag.r1=cell.r;_actClase.drag.c1=cell.c;
  sopaPintarSeleccion(path,'#ffe6a3');
}
function sopaPointerUp(ev){
  if(!_actClase.drag)return;
  const {r0,c0,r1,c1}=_actClase.drag;
  const path=sopaPathCeldas(r0,c0,r1,c1);
  sopaLimpiarSeleccion();
  _actClase.drag=null;
  if(path&&path.length>1)sopaConfirmarPalabra(path);
}
function sopaConfirmarPalabra(path){
  let str='';path.forEach(([r,c])=>str+=_actClase.grid[r][c]);
  const rev=str.split('').reverse().join('');
  const match=_actClase.palabras.find(w=>!_actClase.encontradas.includes(w)&&(w===str||w===rev));
  if(!match)return;
  _actClase.encontradas.push(match);
  path.forEach(([r,c])=>{_actClase.foundCells.add(r+','+c);const el=sopaCelda(r,c);if(el)el.style.background='#c8f7c5';});
  const chip=document.getElementById('sopa-chip-'+match); if(chip){chip.classList.remove('gray');chip.style.textDecoration='line-through';}
  if(_actClase.encontradas.length===_actClase.palabras.length)calificarActividad({encontradas:_actClase.encontradas});
}

/* --- Memorama: pares término/definición, no hay secreto (encontrar los
   pares es el juego en sí) --- */
function renderActMemorama(cursoId,i,data){
  const parejas=data.parejas||[];
  const cards=[];
  parejas.forEach((p,idx)=>{cards.push({par:idx,texto:p.termino});cards.push({par:idx,texto:p.definicion});});
  for(let k=cards.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[cards[k],cards[j]]=[cards[j],cards[k]];}
  _actClase={cursoId,i,tipo:'memorama',cards,flip:[],matched:[]};
  return `${actHeaderHTML('Memorama','🎴')}
    <div id="memo-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px">${cards.map((c,pos)=>memoCardHTML(pos)).join('')}</div>`;
}
function memoCardHTML(pos){
  const c=_actClase.cards[pos];
  const volteada=_actClase.flip.includes(pos)||_actClase.matched.includes(c.par);
  return `<button type="button" data-pos="${pos}" onclick="memoClick(${pos})" style="min-height:64px;padding:8px;font-size:.76rem;font-weight:700;border-radius:10px;border:none;display:flex;align-items:center;justify-content:center;text-align:center;cursor:pointer;background:${volteada?'#fff':'var(--rojo)'};color:${volteada?'#111':'#fff'};box-shadow:0 1px 4px rgba(0,0,0,.12)">${volteada?escHtml(c.texto):'?'}</button>`;
}
function memoRepintar(){document.getElementById('memo-grid').innerHTML=_actClase.cards.map((c,p)=>memoCardHTML(p)).join('');}
function memoClick(pos){
  if(_actClase.flip.includes(pos)||_actClase.matched.includes(_actClase.cards[pos].par)||_actClase.flip.length>=2)return;
  _actClase.flip.push(pos);
  memoRepintar();
  if(_actClase.flip.length===2){
    const [a,b]=_actClase.flip;
    if(_actClase.cards[a].par===_actClase.cards[b].par){
      _actClase.matched.push(_actClase.cards[a].par);
      _actClase.flip=[];
      memoRepintar();
      if(_actClase.matched.length===_actClase.cards.length/2)calificarActividad({completado:true});
    }else{
      setTimeout(()=>{_actClase.flip=[];memoRepintar();},900);
    }
  }
}

/* --- Crucigrama: cuadrícula real con intersecciones. El servidor calcula
   fila/columna/orientación de cada palabra (es el único que tiene las
   palabras reales) y aquí solo se arma la cuadrícula visual a partir de esa
   geometría -- ninguna letra llega al cliente hasta que el socio la escribe
   y se envía a calificar. Cuando dos palabras se cruzan comparten la MISMA
   casilla/input, igual que en un crucigrama real. */
function cruciCeldasDe(w){
  const celdas=[];
  for(let k=0;k<w.longitud;k++){
    celdas.push(w.orientacion==='H'?[w.fila,w.columna+k]:[w.fila+k,w.columna]);
  }
  return celdas;
}
function renderActCrucigrama(cursoId,i,data){
  const cw=data.crucigrama||{filas:0,columnas:0,palabras:[]};
  const palabras=cw.palabras||[];
  if(!palabras.length){
    _actClase={cursoId,i,tipo:'crucigrama',palabras:[]};
    return `${actHeaderHTML('Crucigrama','🧩')}<p style="text-align:center;color:var(--muted)">Esta actividad todavía no tiene pistas cargadas.</p>`;
  }
  _actClase={cursoId,i,tipo:'crucigrama',palabras};

  // numera cada casilla que sea inicio de alguna palabra, en orden de
  // lectura (arriba->abajo, izquierda->derecha); si una casilla es inicio de
  // una horizontal Y una vertical a la vez, comparten el mismo número.
  const inicioKeys=new Set(palabras.map(w=>w.fila+','+w.columna));
  const numeroPorCelda=new Map();
  let siguienteNumero=1;
  for(let r=0;r<cw.filas;r++)for(let c=0;c<cw.columnas;c++){
    const key=r+','+c;
    if(inicioKeys.has(key))numeroPorCelda.set(key,siguienteNumero++);
  }

  const celdasActivas=new Set();
  palabras.forEach(w=>cruciCeldasDe(w).forEach(([r,c])=>celdasActivas.add(r+','+c)));

  let gridHtml='';
  for(let r=0;r<cw.filas;r++)for(let c=0;c<cw.columnas;c++){
    const key=r+','+c;
    if(celdasActivas.has(key)){
      const n=numeroPorCelda.get(key);
      gridHtml+=`<div class="cruci-cell">${n?`<span class="cruci-num">${n}</span>`:''}<input maxlength="1" data-r="${r}" data-c="${c}" oninput="cruciInput(this)" onkeydown="cruciKeydown(event,this)"></div>`;
    }else{
      gridHtml+=`<div class="cruci-cell cruci-blank"></div>`;
    }
  }

  const horizontales=[],verticales=[];
  palabras.forEach(w=>{
    const n=numeroPorCelda.get(w.fila+','+w.columna)||'';
    const li=`<li><b>${n}.</b> ${escHtml(w.clue||'')} <span class="cruci-letras">(${w.longitud})</span></li>`;
    (w.orientacion==='H'?horizontales:verticales).push(li);
  });

  return `${actHeaderHTML('Crucigrama','🧩')}
    <div class="cruci-scroll"><div class="cruci-grid" style="grid-template-columns:repeat(${cw.columnas},28px)">${gridHtml}</div></div>
    <div class="cruci-pistas">
      ${horizontales.length?`<div><h4>Horizontales</h4><ul>${horizontales.join('')}</ul></div>`:''}
      ${verticales.length?`<div><h4>Verticales</h4><ul>${verticales.join('')}</ul></div>`:''}
    </div>
    <button type="button" class="btn-primary" style="width:100%;margin-top:18px" onclick="crucigramaEnviar()">Revisar respuestas</button>`;
}
function cruciInput(el){
  el.value=(el.value||'').toUpperCase().replace(/[^A-ZÑ]/g,'').slice(0,1);
  if(!el.value)return;
  const r=Number(el.dataset.r),c=Number(el.dataset.c);
  const siguiente=document.querySelector(`.cruci-cell input[data-r="${r}"][data-c="${c+1}"]`)
    ||document.querySelector(`.cruci-cell input[data-r="${r+1}"][data-c="${c}"]`);
  if(siguiente)siguiente.focus();
}
function cruciKeydown(ev,el){
  if(ev.key!=='Backspace'||el.value)return;
  const r=Number(el.dataset.r),c=Number(el.dataset.c);
  const anterior=document.querySelector(`.cruci-cell input[data-r="${r}"][data-c="${c-1}"]`)
    ||document.querySelector(`.cruci-cell input[data-r="${r-1}"][data-c="${c}"]`);
  if(anterior)anterior.focus();
}
function crucigramaEnviar(){
  const respuestas={};
  (_actClase.palabras||[]).forEach(w=>{
    let texto='';
    cruciCeldasDe(w).forEach(([r,c])=>{
      const input=document.querySelector(`.cruci-cell input[data-r="${r}"][data-c="${c}"]`);
      texto+=input?(input.value||''):'';
    });
    respuestas[w.indice]=texto;
  });
  calificarActividad({respuestas});
}

/* --- Rompecabezas: imagen cortada en piezas con CSS (background-position),
   arrastrar y soltar para reordenar; se envían las posiciones finales --- */
function renderActRompecabezas(cursoId,i,data){
  const filas=data.filas||3, columnas=data.columnas||3;
  const n=filas*columnas;
  const orden=Array.from({length:n},(_,k)=>k);
  for(let k=orden.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[orden[k],orden[j]]=[orden[j],orden[k]];}
  _actClase={cursoId,i,tipo:'rompecabezas',orden,filas,columnas,imgUrl:driveImg(data.imagen,800)};
  return `${actHeaderHTML('Rompecabezas','🧩')}
    ${data.instruccion?`<p style="text-align:center;color:var(--muted);margin-bottom:10px">${escHtml(data.instruccion)}</p>`:''}
    <div id="puzzle-grid" style="display:grid;grid-template-columns:repeat(${columnas},1fr);gap:2px;max-width:320px;aspect-ratio:1;margin:0 auto">${puzzleTilesHTML()}</div>
    <p style="text-align:center;color:var(--muted);font-size:.78rem;margin-top:10px">Arrastra las piezas para armar la imagen.</p>`;
}
function puzzleTilesHTML(){
  const {orden,filas,columnas,imgUrl}=_actClase;
  return orden.map((piezaId,pos)=>{
    const fr=Math.floor(piezaId/columnas), fc=piezaId%columnas;
    const bgX=columnas>1?(fc*100/(columnas-1)):0, bgY=filas>1?(fr*100/(filas-1)):0;
    return `<div class="puzzle-tile" draggable="true" data-pos="${pos}" ondragstart="puzzleDragStart(event)" ondragover="event.preventDefault()" ondrop="puzzleDrop(event)"
      style="aspect-ratio:1;background-image:url('${imgUrl}');background-size:${columnas*100}% ${filas*100}%;background-position:${bgX}% ${bgY}%;cursor:grab;border-radius:4px"></div>`;
  }).join('');
}
let _puzzleDragPos=null;
function puzzleDragStart(e){_puzzleDragPos=Number(e.currentTarget.dataset.pos);}
function puzzleDrop(e){
  e.preventDefault();
  const destPos=Number(e.currentTarget.dataset.pos);
  if(_puzzleDragPos===null||destPos===_puzzleDragPos)return;
  const o=_actClase.orden;
  [o[_puzzleDragPos],o[destPos]]=[o[destPos],o[_puzzleDragPos]];
  _puzzleDragPos=null;
  document.getElementById('puzzle-grid').innerHTML=puzzleTilesHTML();
  if(o.every((v,idx)=>v===idx))calificarActividad({orden:o});
}
function abrirVideoModal(src,titulo,cursoId,i){
  let m=document.getElementById('video-modal');
  if(!m){m=document.createElement('div');m.id='video-modal';m.className='video-modal';document.body.appendChild(m);}
  let btn='';
  if(cursoId!=null&&i!=null){
    const c=DATA.cursos.find(x=>x.id===cursoId);
    const total=c?((c.listaClases&&c.listaClases.length)||c.clases||0):0;
    const esUltima=(i+1)>=total;
    btn=`<button class="video-next" onclick="siguienteClase('${cursoId}',${i})">${esUltima?'Finalizar curso':'Siguiente clase'}</button>`;
  }
  m.innerHTML=`<div class="video-box">
    <div class="video-head"><span>${titulo||'Clase'}</span><button class="video-x" onclick="cerrarVideoModal()">✕</button></div>
    <div class="video-frame"><iframe src="${src}" allow="autoplay; encrypted-media" allowfullscreen frameborder="0"></iframe></div>
    ${btn?`<div class="video-foot">${btn}</div>`:''}
  </div>`;
  m.style.display='flex';
  document.body.style.overflow='hidden';
}
function cerrarVideoModal(){
  const m=document.getElementById('video-modal'); if(m){m.style.display='none';m.innerHTML='';}
  document.body.style.overflow='';
}
function toggleClaseHecha(cursoId,i){
  if(!puedeGuardarProgreso(cursoId))return renderPaywall('El progreso se guarda en tu curso de prueba. Los certificados se habilitan con una membresía vigente.');
  const c=DATA.cursos.find(x=>x.id===cursoId); if(!c)return;
  const total=(c.listaClases&&c.listaClases.length)||c.clases||0; if(!total)return;
  const set=new Set(DATA.clasesHechas[cursoId]||[]);
  const yaCompleto=set.size>=total;
  if(set.has(i))set.delete(i); else set.add(i);
  const arr=[...set].filter(x=>x<total).sort((a,b)=>a-b);
  DATA.clasesHechas[cursoId]=arr;
  const prog=Math.round(arr.length/total*100);
  DATA.progresos[cursoId]=prog;
  guardarProgreso(cursoId,prog,arr);
  if(_cursoActivo===cursoId)openCurso(cursoId);
  if(arr.length>=total&&!yaCompleto){confetti();setTimeout(()=>toast('¡Felicidades! Completaste el curso 🎉'),250);}
}
function guardarProgreso(cursoId,prog,arr){
  if(!puedeGuardarProgreso(cursoId)||!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo')return Promise.resolve(false);
  return apiFetch('/progreso-clase',{method:'POST',body:{courseId:cursoId,clases:arr}}).then(data=>{
    DATA.clasesHechas[cursoId]=data.clases||arr;
    DATA.progresos[cursoId]=Number(data.porcentaje??prog);
    return true;
  }).catch(e=>{
    toast(e.message||'No se pudo guardar el avance');
    // Restablece desde el servidor el dato confirmado; no dejamos un 100%
    // falso en pantalla si hubo problema de red o de permisos.
    loadData().then(()=>{if(_cursoActivo===cursoId)openCurso(cursoId);}).catch(()=>{});
    return false;
  });
}
function puedeGuardarProgreso(cursoId){return _tieneAcceso()||String(DATA.cursoPrueba||'')===String(cursoId||'');}
function closeModal(){
  document.getElementById('modal').classList.remove('open');
  // El paso "perfil" del onboarding reutiliza el modal normal de la tarjeta
  // del Directorio (abrirMiTarjeta/guardarTarjeta) tal cual, sin tocarlo —
  // solo se arma esta bandera antes de abrirlo para saber que hay que
  // continuar la secuencia cuando se cierre, sea guardando o cancelando.
  if(window._onboardingEsperandoCierre){window._onboardingEsperandoCierre=false;siguientePasoOnboarding();}
}

/* ====== CERTIFICADO ====== */
function genFolio(cursoId){
  const s=(CURRENT_USER?.uid||'demo')+'_'+cursoId;let h=0;
  for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;
  return 'IMDAC-'+new Date().getFullYear()+'-'+h.toString(36).toUpperCase().padStart(6,'0').slice(0,6);
}
function buildVerifyURL(data){
  const url=new URL('verify.html',document.baseURI);
  url.searchParams.set('d',btoa(unescape(encodeURIComponent(JSON.stringify(data)))));
  return url.href;
}
function qrDataURL(text,ok,fail){
  const url='https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data='+encodeURIComponent(text);
  const xhr=new XMLHttpRequest();xhr.open('GET',url);xhr.responseType='blob';
  xhr.onload=()=>{if(xhr.status===200){const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=fail;fr.readAsDataURL(xhr.response);}else fail();};
  xhr.onerror=fail;xhr.send();
}
function getLogoDataURL(cb){
  try{
    const img=document.querySelector('.sb-brand img')||document.querySelector('#login img');
    if(!img){cb(null);return;}
    const toData=el=>{try{const cv=document.createElement('canvas');cv.width=el.naturalWidth||el.width||300;cv.height=el.naturalHeight||el.height||300;cv.getContext('2d').drawImage(el,0,0);cb(cv.toDataURL('image/png'));}catch(e){cb(null);}};
    if(img.complete&&(img.naturalWidth||0)>0)toData(img);
    else{const i2=new Image();i2.onload=()=>toData(i2);i2.onerror=()=>cb(null);i2.src=img.src;}
  }catch(e){cb(null);}
}
async function generarCertificado(cursoId){
  if(!requiereMembresiaAccion('Los certificados son exclusivos para miembros.'))return;
  const c=DATA.cursos.find(x=>x.id===cursoId);if(!c)return;
  try{
    await apiFetch('/certificado-elegible',{method:'POST',body:{courseId:cursoId}});
  }catch(e){
    toast(e.message||'Aún no se confirmó el avance del curso');
    return;
  }
  registrarCertDescargado(cursoId);
  const curso=c.titulo;
  const fecha=new Date().toLocaleDateString('es-MX',{day:'2-digit',month:'long',year:'numeric'});
  const totalCl=c.listaClases?c.listaClases.length:(c.clases||0);
  let horas=0;(c.listaClases||[]).forEach(cl=>{const m=String(cl.duracion||'').match(/[\d.]+/);if(m)horas+=parseFloat(m[0]);});
  const horasTxt=horas?(horas+' horas'):(totalCl?totalCl+' clases':'el programa completo');
  const folio=genFolio(cursoId);
  toast('Generando certificado...');
  const render=(nombre)=>{
    loadJsPDF(()=>{
      const verifyURL=buildVerifyURL({nombre,curso,folio,fecha,horas:horasTxt});
      const fin=(logo,qr)=>buildCertPDF({nombre,curso,fecha,folio,horasTxt,qrImg:qr,logoImg:logo});
      const withLogo=logo=>qrDataURL(verifyURL,qr=>fin(logo,qr),()=>fin(logo,null));
      if(window.IMDAC_LOGO_B64)withLogo(window.IMDAC_LOGO_B64);
      else getLogoDataURL(withLogo);
    });
  };
  // nombre real: Firestore miembros/{uid}.nombre (fuente actualizada) -> displayName -> default
  const fallback=CURRENT_USER?.displayName||'Miembro IMDAC';
  if(FB_OK && window.db && CURRENT_USER?.uid && CURRENT_USER.uid!=='demo'){
    db.collection('miembros').doc(CURRENT_USER.uid).get()
      .then(s=>{const n=(s.exists&&s.data().nombre)?String(s.data().nombre).trim():'';render(n||fallback);})
      .catch(()=>render(fallback));
  }else render(fallback);
}
function buildCertPDF({nombre,curso,fecha,folio,horasTxt,qrImg,logoImg}){
  const {jsPDF}=window.jspdf;const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'letter'});
  const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(); // ~279.4 x 215.9 (Carta)
  // centrado real con tracking (jsPDF ignora charSpace al centrar -> corre a la izq)
  const trackC=(text,y,gap,xc)=>{const cxp=(xc===undefined)?W/2:xc;const ws=Array.from(text).map(c=>doc.getTextWidth(c));const tot=ws.reduce((a,b)=>a+b,0)+gap*(text.length-1);let x=cxp-tot/2;for(let i=0;i<text.length;i++){doc.text(text[i],x,y);x+=ws[i]+gap;}};
  // paleta IMDAC
  const rojo=[255,44,44],rojoDark=[198,30,30],negro=[13,13,13],gris=[110,110,116],humo=[246,247,249];
  // fuente caligráfica para el nombre
  let nameFont='times',nameStyle='bolditalic';
  if(window.GREATVIBES_B64){try{doc.addFileToVFS('GreatVibes.ttf',window.GREATVIBES_B64);doc.addFont('GreatVibes.ttf','GreatVibes','normal');nameFont='GreatVibes';nameStyle='normal';}catch(e){}}
  // fondo blanco
  doc.setFillColor(255,255,255);doc.rect(0,0,W,H,'F');
  // ===== marca de agua: skyline IMDAC al pie =====
  const base=H-13, bx0=20, bx1=W-20;
  const edif=[7,12,9,16,11,20,10,14,8,13,9,17,12,9,15,11,8,14,10,16,9,12,8,15,11,9,13,10,16,12,8,14];
  doc.setFillColor(humo[0],humo[1],humo[2]);
  let bx=bx0, bw=(bx1-bx0)/edif.length;
  for(let i=0;i<edif.length;i++){doc.rect(bx, base-edif[i], bw-0.6, edif[i],'F');bx+=bw;}
  // ===== doble marco con esquinas =====
  doc.setDrawColor(negro[0],negro[1],negro[2]);doc.setLineWidth(1.6);doc.roundedRect(8,8,W-16,H-16,3,3,'S');
  doc.setDrawColor(rojo[0],rojo[1],rojo[2]);doc.setLineWidth(0.5);doc.roundedRect(11.5,11.5,W-23,H-23,2,2,'S');
  // cuadritos rojos en esquinas internas
  doc.setFillColor(rojo[0],rojo[1],rojo[2]);const cs=2.4;
  [[11.5,11.5],[W-11.5-cs,11.5],[11.5,H-11.5-cs],[W-11.5-cs,H-11.5-cs]].forEach(p=>doc.rect(p[0],p[1],cs,cs,'F'));
  // ===== logo + bajada institucional =====
  const lw=42,lh=lw/1.473;
  if(logoImg){try{doc.addImage(logoImg,'PNG',W/2-lw/2,15,lw,lh);}catch(e){logoImg=null;}}
  if(!logoImg){doc.setFont('helvetica','bold');doc.setFontSize(24);const tw=doc.getTextWidth('IMDAC');doc.setTextColor(negro[0],negro[1],negro[2]);doc.text('IM',W/2-tw/2,36);doc.setTextColor(rojo[0],rojo[1],rojo[2]);doc.text('DAC',W/2-tw/2+doc.getTextWidth('IM'),36);}
  doc.setFont('helvetica','normal');doc.setFontSize(7.2);doc.setTextColor(gris[0],gris[1],gris[2]);
  trackC('INSTITUTO MEXICANO DE ARQUITECTURA Y CONSTRUCCIÓN',50,0.9);
  // ===== título =====
  doc.setFont('helvetica','bold');doc.setFontSize(26);doc.setTextColor(negro[0],negro[1],negro[2]);
  trackC('CERTIFICADO DE FINALIZACIÓN',63,1.2);
  // subrayado rojo con remates
  doc.setDrawColor(rojo[0],rojo[1],rojo[2]);doc.setLineWidth(1.4);doc.line(W/2-30,68,W/2+30,68);
  doc.setFillColor(rojo[0],rojo[1],rojo[2]);doc.rect(W/2-31.4,67.3,1.4,1.4,'F');doc.rect(W/2+30,67.3,1.4,1.4,'F');
  // se certifica que
  doc.setFont('helvetica','bold');doc.setFontSize(8.6);doc.setTextColor(rojo[0],rojo[1],rojo[2]);
  trackC('SE CERTIFICA QUE',79,2.2);
  // nombre
  let fsz=nameFont==='GreatVibes'?50:34;
  doc.setFont(nameFont,nameStyle);doc.setFontSize(fsz);
  const maxw=W-94;let nwid=doc.getTextWidth(nombre);
  if(nwid>maxw){fsz=fsz*maxw/nwid;doc.setFontSize(fsz);}
  doc.setTextColor(negro[0],negro[1],negro[2]);
  doc.text(nombre,W/2,99,{align:'center'});
  // divisor con rombo central
  doc.setDrawColor(200,200,206);doc.setLineWidth(0.4);
  doc.line(70,107,W/2-9,107);doc.line(W/2+9,107,W-70,107);
  doc.setFillColor(rojo[0],rojo[1],rojo[2]);
  doc.triangle(W/2-4,107,W/2,104,W/2+4,107,'F');doc.triangle(W/2-4,107,W/2,110,W/2+4,107,'F');
  // párrafo
  doc.setFont('helvetica','normal');doc.setFontSize(11.5);doc.setTextColor(66,66,72);
  const para=`completó satisfactoriamente el curso "${curso}", cubriendo un total de ${horasTxt} de formación profesional en arquitectura y construcción impartida por IMDAC.`;
  doc.text(doc.splitTextToSize(para,184),W/2,117,{align:'center',lineHeightFactor:1.5});
  // ===== QR de verificación (centro) =====
  const cx=W/2, qs=24, qx=cx-qs/2, qy=138;
  const fx0=qx-2.5, fy0=qy-2.5, fx1=qx+qs+2.5, fy1=qy+qs+2.5;
  // recuadro blanco + marco negro (tapa la marca de agua)
  doc.setFillColor(255,255,255);doc.rect(fx0,fy0,qs+5,qs+5,'F');
  doc.setDrawColor(negro[0],negro[1],negro[2]);doc.setLineWidth(0.5);doc.rect(fx0,fy0,qs+5,qs+5,'S');
  // QR
  if(qrImg){try{doc.addImage(qrImg,'PNG',qx,qy,qs,qs);}catch(e){doc.setFontSize(6);doc.setTextColor(gris[0],gris[1],gris[2]);doc.text('QR',cx,qy+qs/2,{align:'center'});}}
  // ===== firmas =====
  const sy=169;
  const drawFirma=(b64,arf,cxs)=>{if(!b64||!arf)return;const boxW=56,boxH=24;let w=boxW,h=boxW/arf;if(h>boxH){h=boxH;w=boxH*arf;}try{doc.addImage(b64,'PNG',cxs-w/2,sy-2-h,w,h);}catch(e){}};
  drawFirma(window.FIRMA1_B64,window.FIRMA1_AR,71);
  drawFirma(window.FIRMA2_B64,window.FIRMA2_AR,W-71);
  doc.setDrawColor(negro[0],negro[1],negro[2]);doc.setLineWidth(0.4);
  doc.line(42,sy,100,sy);doc.line(W-100,sy,W-42,sy);
  doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(negro[0],negro[1],negro[2]);
  doc.text('Katya Arredondo Martínez',71,sy+5,{align:'center'});
  doc.text('Coordinación de Certificación',W-71,sy+5,{align:'center'});
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(gris[0],gris[1],gris[2]);
  doc.text('Dirección Académica · IMDAC',71,sy+9.5,{align:'center'});
  doc.text('IPCI Latinoamericano',W-71,sy+9.5,{align:'center'});
  // ===== folio + fecha =====
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90,90,96);
  doc.text('ID del certificado: '+folio,W/2,186,{align:'center'});
  doc.text('Fecha de emisión: '+fecha,W/2,192,{align:'center'});
  doc.save('certificado-imdac-'+folio+'.pdf');
  toast('Certificado generado');
}

/* ====== 8. COUNTDOWN ====== */
let cdTimer=null;
function startCountdown(){
  if(cdTimer)clearInterval(cdTimer);
  const w=DATA.webinars[0];
  const target=w&&w.fechaISO?new Date(w.fechaISO).getTime():0;
  function tick(){
    const el=document.getElementById('countdown'); if(!el)return clearInterval(cdTimer);
    let diff=target-Date.now();
    if(!target||diff<0)diff=0;
    const d=Math.floor(diff/86400000),h=Math.floor(diff%86400000/3600000),m=Math.floor(diff%3600000/60000),s=Math.floor(diff%60000/1000);
    const set=(k,v)=>{const n=el.querySelector(`[data-cd="${k}"]`);if(n)n.textContent=String(v).padStart(2,'0');};
    set('d',d);set('h',h);set('m',m);set('s',s);
  }
  tick();cdTimer=setInterval(tick,1000);
}

/* ====== PRO: skeletons / empty / confetti / ⌘K ====== */
function skelGrid(n){return `<div class="course-grid">${Array.from({length:n},()=>`<div class="skel-card"><div class="skel" style="aspect-ratio:16/10"></div><div style="padding:16px"><div class="skel skel-line" style="width:80%"></div><div class="skel skel-line" style="width:50%"></div><div class="skel skel-line" style="width:100%;margin-top:14px"></div></div></div>`).join('')}</div>`;}
function skelNews(n){return Array.from({length:n},()=>`<div class="skel-card" style="display:flex;gap:14px;padding:14px;margin-bottom:12px"><div class="skel" style="width:120px;height:80px;border-radius:10px;flex-shrink:0"></div><div style="flex:1"><div class="skel skel-line" style="width:30%"></div><div class="skel skel-line" style="width:85%"></div><div class="skel skel-line" style="width:60%"></div></div></div>`).join('');}
function skelInicio(){
  return `<div class="home-dashboard">
    <div class="home-summary">
      <div><div class="skel skel-line" style="width:220px;height:19px;margin:7px 0 12px"></div><div class="skel" style="height:294px;border-radius:22px"></div></div>
      <div class="skel" style="height:365px;border-radius:22px"></div>
    </div>
    <div class="home-quick-row">${Array.from({length:4},()=>'<div class="skel" style="height:66px;border-radius:15px"></div>').join('')}</div>
    <div class="home-feature-row"><div class="skel" style="height:167px;border-radius:20px"></div><div class="skel" style="height:167px;border-radius:20px"></div></div>
    <div class="skel skel-line" style="width:235px;height:20px;margin:8px 0 16px"></div>
    ${skelGrid(4)}
  </div>`;
}
function emptyIllus(title,desc,actionLabel,actionFn){
  const illus=`<svg viewBox="0 0 200 160" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="40" y="55" width="120" height="80" rx="10" fill="var(--gris-100)"/><path d="M40 70l60 38 60-38" stroke="var(--gris-300)" stroke-width="3" fill="none"/><rect x="64" y="30" width="72" height="48" rx="8" fill="var(--surface)" stroke="var(--rojo)" stroke-width="3"/><circle cx="100" cy="50" r="9" fill="var(--rojo)" opacity=".25"/><path d="M100 45v8m0 4h.01" stroke="var(--rojo)" stroke-width="3" stroke-linecap="round"/></svg>`;
  return `<div class="card"><div class="empty-illus">${illus}<b>${title}</b><span>${desc}</span>${actionLabel?`<br><button class="ea" onclick="${actionFn}">${actionLabel}</button>`:''}</div></div>`;
}
function confetti(){
  let cv=document.getElementById('confetti-canvas');
  if(!cv){cv=document.createElement('canvas');cv.id='confetti-canvas';document.body.appendChild(cv);}
  cv.width=innerWidth;cv.height=innerHeight;const ctx=cv.getContext('2d');
  const cols=['#FF2C2C','#0d0d0d','#ff7a7a','#ffd5d5','#888'];
  const P=Array.from({length:140},()=>({x:innerWidth/2,y:innerHeight/3,vx:(Math.random()-.5)*14,vy:Math.random()*-15-4,r:Math.random()*6+3,c:cols[Math.random()*cols.length|0],a:1,rot:Math.random()*6}));
  let t=0;
  (function run(){ctx.clearRect(0,0,cv.width,cv.height);t++;let alive=false;
    P.forEach(p=>{p.vy+=.45;p.x+=p.vx;p.y+=p.vy;p.rot+=.2;p.a-=.012;if(p.a>0){alive=true;ctx.save();ctx.globalAlpha=Math.max(0,p.a);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.c;ctx.fillRect(-p.r,-p.r,p.r*2,p.r*1.4);ctx.restore();}});
    if(alive&&t<160)requestAnimationFrame(run);else ctx.clearRect(0,0,cv.width,cv.height);
  })();
}
let _cmdkItems=[],_cmdkSel=0;
function openCmdK(){document.getElementById('cmdk-bg').classList.add('open');const i=document.getElementById('cmdk-input');i.value='';cmdkSearch('');setTimeout(()=>i.focus(),50);}
function closeCmdK(){document.getElementById('cmdk-bg').classList.remove('open');}
function cmdkSearch(q){
  q=q.toLowerCase().trim();const res=[];
  NAV.forEach(g=>g.items.forEach(it=>{if(it.label.toLowerCase().includes(q))res.push({t:it.label,s:'Sección',ic:'M4 6h16M4 12h16M4 18h16',fn:`go('${it.id}');closeCmdK()`});}));
  DATA.cursos.filter(c=>c.titulo.toLowerCase().includes(q)).slice(0,5).forEach(c=>res.push({t:c.titulo,s:'Curso · '+(c.categoria||''),ic:'M12 6.253v13',fn:`closeCmdK();openCurso('${c.id}')`}));
  DATA.material.filter(m=>m.titulo.toLowerCase().includes(q)).slice(0,4).forEach(m=>res.push({t:m.titulo,s:'Material PDF',ic:'M9 12h6m-6 4h6',fn:`go('material');closeCmdK()`}));
  DATA.noticias.filter(n=>n.titulo.toLowerCase().includes(q)).slice(0,4).forEach(n=>res.push({t:n.titulo,s:'Noticia',ic:'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1',fn:`go('noticias');closeCmdK()`}));
  _cmdkItems=res;_cmdkSel=0;
  const box=document.getElementById('cmdk-results');
  box.innerHTML=res.length?res.map((r,i)=>`<div class="cmdk-item ${i===0?'sel':''}" onclick="${r.fn}"><div class="ci"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${r.ic}"/></svg></div><div><div class="ct">${r.t}</div><div class="cs">${r.s}</div></div></div>`).join(''):'<div class="cmdk-empty">Sin resultados</div>';
}
function cmdkKey(e){
  if(e.key==='ArrowDown'){e.preventDefault();_cmdkSel=Math.min(_cmdkSel+1,_cmdkItems.length-1);cmdkHighlight();}
  else if(e.key==='ArrowUp'){e.preventDefault();_cmdkSel=Math.max(_cmdkSel-1,0);cmdkHighlight();}
  else if(e.key==='Enter'){const it=_cmdkItems[_cmdkSel];if(it){closeCmdK();eval(it.fn);}}
}
function cmdkHighlight(){document.querySelectorAll('.cmdk-item').forEach((el,i)=>el.classList.toggle('sel',i===_cmdkSel));}

/* ====== 9. AUTH ====== */
function switchTab(t){
  document.getElementById('tab-login').classList.toggle('active',t==='login');
  document.getElementById('tab-register').classList.toggle('active',t==='register');
  document.getElementById('pane-login').style.display=t==='login'?'block':'none';
  document.getElementById('pane-register').style.display=t==='register'?'block':'none';
  hideErr();
}
function showErr(m){const e=document.getElementById('auth-err');e.textContent=m;e.style.display='block';}
function hideErr(){document.getElementById('auth-err').style.display='none';}
const authMsg=c=>({'auth/invalid-email':'Correo inválido','auth/user-not-found':'Usuario no encontrado','auth/wrong-password':'Contraseña incorrecta','auth/email-already-in-use':'Este correo ya está registrado','auth/weak-password':'La contraseña debe tener al menos 6 caracteres','auth/invalid-credential':'Credenciales inválidas','auth/unauthorized-domain':'El acceso con Google no está habilitado para este dominio.'}[c]||'Ocurrió un error. Intenta de nuevo.');

function doLogin(){
  hideErr();const email=val('li-email'),pass=val('li-pass');
  if(!email||!pass)return showErr('Completa todos los campos.');
  if(!FB_OK)return demoLogin(email);
  auth.signInWithEmailAndPassword(email,pass).catch(e=>showErr(authMsg(e.code)));
}
function doRegister(){
  hideErr();const name=val('rg-name'),email=val('rg-email'),pass=val('rg-pass');
  if(!name||!email||!pass)return showErr('Completa todos los campos.');
  if(!document.getElementById('rg-terms').checked)return showErr('Debes aceptar los Términos y la Política de Privacidad.');
  if(!FB_OK)return demoLogin(email,name);
  // Auth puede avisar que la sesión inició antes de que se resuelva este
  // promise. Esta bandera evita que un registro nuevo entre como usuario
  // normal y se salte toda la bienvenida.
  window._registroEnProceso=true;
  auth.createUserWithEmailAndPassword(email,pass).then(cred=>{
    cred.user.updateProfile({displayName:name});
    db.collection('miembros').doc(cred.user.uid).set({nombre:name,email,creado:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
    window._esRegistroNuevo=true; // onLogged() lo revisa para lanzar el onboarding
    marcarOnboardingPendiente(cred.user.uid);
    if(CURRENT_USER&&CURRENT_USER.uid===cred.user.uid)iniciarOnboardingRegistro();
  }).catch(e=>{window._registroEnProceso=false;showErr(authMsg(e.code));});
}
function doGoogle(){
  hideErr();
  if(!FB_OK)return demoLogin('miembro@imdac.mx','Miembro IMDAC');
  const provider=new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider).then(res=>{
    if(res&&res.user&&res.additionalUserInfo&&res.additionalUserInfo.isNewUser){
      db.collection('miembros').doc(res.user.uid).set({nombre:res.user.displayName||'',email:res.user.email||'',creado:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).catch(()=>{});
      window._esRegistroNuevo=true;
      marcarOnboardingPendiente(res.user.uid);
      if(CURRENT_USER&&CURRENT_USER.uid===res.user.uid)iniciarOnboardingRegistro();
    }
  }).catch(e=>{
    if(e.code!=='auth/popup-closed-by-user')showErr(authMsg(e.code));
  });
}
function doReset(){
  const email=val('li-email');
  if(!email)return showErr('Escribe tu correo para enviarte el enlace de recuperación.');
  if(!FB_OK)return toast('(Demo) Enlace de recuperación enviado a '+email);
  auth.sendPasswordResetEmail(email).then(()=>toast('Enlace enviado a '+email+' — revisa tu bandeja y spam')).catch(e=>showErr(authMsg(e.code)));
}
function doLogout(){
  window._onboardingIniciado=false;
  document.getElementById('maint-overlay')?.remove();
  if(FB_OK)auth.signOut();
  else mostrarLogin();
}
function mostrarLogin(registro=false){
  CURRENT_USER=null;
  document.body.classList.remove('logged');
  document.getElementById('login').classList.remove('hidden');
  switchTab(registro?'register':'login');
  mostrarRutaAcceso(registro);
}
function demoLogin(email,name){
  CURRENT_USER={email,displayName:name||email.split('@')[0],uid:'demo',metadata:{creationTime:new Date().toISOString()}};
  onLogged();
}

/* ====== 10. CARGA DE DATOS ====== */
// --- Noticias automáticas del sector (vía backend) ---
// La clave de NewsData.io ya no vive aquí: este repositorio es público. El backend
// consulta, filtra y normaliza; aquí sólo se pinta lo que llega.
const NEWSDATA_CACHE_KEY='imdac_news_cache_v1';
function fetchAutoNews(){
  return apiFetch('/api/news').then(data=>{
    const noticias=(data&&Array.isArray(data.noticias))?data.noticias:[];
    if(noticias.length){try{localStorage.setItem(NEWSDATA_CACHE_KEY,JSON.stringify({timestamp:Date.now(),noticias}));}catch(e){}}
    return noticias;
  }).catch(()=>{
    // Respaldo ante un fallo puntual: lo último que se pintó en este navegador.
    try{const raw=localStorage.getItem(NEWSDATA_CACHE_KEY);if(raw){const c=JSON.parse(raw);return c.noticias||[];}}catch(e){}
    return [];
  });
}
function cargarNoticiasAuto(){
  fetchAutoNews().then(autos=>{
    if(!autos||!autos.length)return;
    const manuales=(DATA.noticias||[]).filter(n=>!n._auto);
    const vistos={}; const todas=[];
    manuales.forEach(n=>{const k=(n.titulo||'').toLowerCase().replace(/\s+/g,' ').trim();if(k)vistos[k]=true;todas.push(n);});
    autos.forEach(n=>{const k=(n.titulo||'').toLowerCase().replace(/\s+/g,' ').trim();if(!k||vistos[k])return;vistos[k]=true;todas.push(n);});
    DATA.noticias=todas;
    if(currentSection==='inicio'||currentSection==='noticias')renderSection(currentSection);
  }).catch(()=>{});
}
/* ====== STRIPE (candado de membresía) ======
   Pega aquí la URL de Railway cuando el webhook esté desplegado.
   Mientras diga REEMPLAZAR, el candado está APAGADO (acceso libre). */
const WEBHOOK_URL='https://imdac-club-webhook-production.up.railway.app'; // candado ENCENDIDO
const CANDADO_ON=()=>WEBHOOK_URL.indexOf('REEMPLAZAR')===-1;
window._miMiembro={};

/* ====== Métricas de visitas (panel admin > Métricas) ======
   Registro anónimo y ligero de páginas vistas. Nunca bloquea la app: si
   falla (sin internet, bloqueador de rastreo, etc.) se ignora en silencio.
   Si hay sesión, se manda el token para que el webhook pueda marcar
   esAdmin y excluirlo del conteo con el checkbox del panel. */
function _imdacVid(){
  try{
    let v=localStorage.getItem('imdac_vid');
    if(!v){v=(crypto.randomUUID?crypto.randomUUID():'v-'+Date.now()+'-'+Math.random().toString(16).slice(2));localStorage.setItem('imdac_vid',v);}
    return v;
  }catch(e){return 'anon-'+Math.random().toString(16).slice(2);}
}
function _imdacDispositivo(){
  const ua=navigator.userAgent||'';
  if(/Tablet|iPad/i.test(ua))return 'tablet';
  if(/Mobi|Android|iPhone/i.test(ua))return 'movil';
  return 'computadora';
}
function imdacTrack(pagina){
  try{
    const body={vid:_imdacVid(),ruta:location.pathname+location.hash,pagina:pagina||document.title||location.pathname,dispositivo:_imdacDispositivo(),referrer:document.referrer||'',origen:'club'};
    const tokenP=(CURRENT_USER&&CURRENT_USER.uid!=='demo'&&typeof CURRENT_USER.getIdToken==='function')?CURRENT_USER.getIdToken().catch(()=>null):Promise.resolve(null);
    tokenP.then(token=>{
      const headers={'Content-Type':'application/json'};
      if(token)headers['Authorization']='Bearer '+token;
      fetch(WEBHOOK_URL+'/track',{method:'POST',headers,body:JSON.stringify(body),keepalive:true}).catch(()=>{});
    });
  }catch(e){}
}
function _tieneAcceso(){
  if(window._imdacAdmin)return true;
  const m=window._miMiembro||{};
  if(m.hasAccess===true)return true;
  if((m.estado||'')==='Activo')return true;
  const fechas=[m.vigenciaHasta,m.cortesiaHasta,m.accesoHasta,m.cancelaAlFinal?m.renovacion:null].filter(Boolean);
  if(fechas.some(x=>new Date(x+'T23:59:59')>=new Date()))return true;
  return false;
}

/* Acceso temporal a Herramientas Pro, otorgado por un cupón (ver
   renderConfig/canjearCuponUI) -- nunca desbloquea cursos ni Zona de
   Retos, solo estas calculadoras/fichas/checklist. Igual criterio que
   _tieneAcceso() pero sumando esta fecha límite aparte. */
async function canjearCuponUI(){
  const el=document.getElementById('cfg-cupon');
  const clave=(el&&el.value||'').trim();
  if(!clave)return toast('Escribe la clave del cupón');
  try{
    const r=await apiFetch('/canjear-cupon',{method:'POST',body:{clave}});
    if(r.tipo==='monedas'){
      DATA.monedas=Number(r.monedas)||DATA.monedas;
      toast(`¡Cupón canjeado! +${r.otorgado} monedas 🎉`);
    }else if(r.tipo==='herramientas_pro'){
      window._miMiembro=window._miMiembro||{};
      window._miMiembro.herramientasProHasta=r.herramientasProHasta;
      toast('¡Cupón canjeado! Ya puedes usar las Herramientas Pro por tiempo limitado 🎉');
    }
    if(el)el.value='';
  }catch(e){
    toast(e.message||'No se pudo canjear el cupón',{type:'err'});
  }
}
function tieneAccesoHerramientas(){
  if(_tieneAcceso())return true;
  const hasta=(window._miMiembro||{}).herramientasProHasta;
  if(!hasta)return false;
  try{ return new Date(hasta)>new Date(); }catch(e){ return false; }
}
function requiereMembresiaAccion(message){
  if(tieneAccesoHerramientas())return true;
  mostrarModalHerramientaPro(message);
  return false;
}
// Las herramientas se pueden ver sin membresia (campos, textos, resultados
// de ejemplo); solo CAPTURAR datos, calcular o exportar requiere pagar. Por
// eso esto es un modal que no saca de la pagina de la herramienta -- antes
// requiereMembresiaAccion mandaba de lleno al paywall de planes y el socio
// perdia de vista la calculadora que estaba explorando.
function mostrarModalHerramientaPro(message){
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="text-align:center;padding:36px 30px 30px">
    <div class="hpm-lock"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg></div>
    <h3 style="font-family:var(--font-display);font-size:1.2rem;margin:18px 0 10px">Función exclusiva para miembros</h3>
    <p style="color:var(--muted);line-height:1.6;margin-bottom:24px">${escHtml(message||'Esta acción requiere una membresía vigente.')}</p>
    <button class="btn-primary" style="width:100%;margin-bottom:10px" onclick='closeModal();renderPaywall(${JSON.stringify(message||'')})'>Suscribirme ahora →</button>
    <button class="btn-ghost" style="width:100%" onclick="closeModal()">Seguir explorando</button>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function bannerHerramientaPro(){
  if(tieneAccesoHerramientas())return '';
  return `<div class="dir-visitor-banner">
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
    <span><b>Vista previa de Herramientas Pro.</b> Puedes conocer cada calculadora. Para capturar datos, calcular resultados o descargar reportes, activa tu membresía o canjea un cupón de acceso.</span>
    <button onclick="renderPaywall('Activa tu membresía para usar esta herramienta, ver sus resultados y descargar tus reportes en PDF.')">Activar membresía</button>
  </div>`;
}

async function apiFetch(path,{method='GET',body}={}){
  if(!CURRENT_USER||CURRENT_USER.uid==='demo'||typeof CURRENT_USER.getIdToken!=='function')throw new Error('Inicia sesión para continuar');
  const token=await CURRENT_USER.getIdToken();
  const response=await fetch(WEBHOOK_URL+path,{
    method,
    headers:{'Authorization':'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,
    cache:'no-store'
  });
  let data={};try{data=await response.json();}catch(e){}
  if(!response.ok){const err=new Error(data.error||'No se pudo completar la solicitud');err.code=data.code||'';err.status=response.status;throw err;}
  return data;
}

async function loadData(){
  // El catálogo premium se obtiene saneado desde el backend: las URLs privadas nunca llegan aquí.
  DATA.cursos=[]; DATA.webinars=[]; DATA.noticias=[];
  DATA.foro=[]; DATA.material=[]; DATA.progresos={}; DATA.clasesHechas={}; DATA.directorio=[]; DATA.xp=0; DATA.monedas=0; DATA.cursoPrueba=''; DATA.desbloqueoAnticipadoUsado=false; DATA.avatar='';
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo'){
    DATA.cursos=DEMO.cursos; DATA.webinars=DEMO.webinars; DATA.noticias=DEMO.noticias;
    DATA.foro=DEMO.foro; DATA.material=DEMO.material; DATA.progresos=DEMO.progresos;
    await sleep(650);LOADING=false;return;
  }
  try{
    const catalog=await apiFetch('/catalogo');
    DATA.cursos=Array.isArray(catalog.courses)?catalog.courses:[];
    DATA.webinars=Array.isArray(catalog.webinars)?catalog.webinars:[];
    DATA.material=Array.isArray(catalog.materials)?catalog.materials:[];
    window._miMiembro=catalog.membership||{};
    DATA.cursoPrueba=String(catalog.trialCourseId||'');
    BUNNY_READY=!!catalog.bunnyReady;
    try{window._imdacAdmin=(await db.collection('admins').doc(CURRENT_USER.uid).get()).exists;}catch(e){window._imdacAdmin=false;}
    const cd=catalog.config||{};
      if(Array.isArray(cd.categorias)&&cd.categorias.length)CATS=['Todos',...cd.categorias];
      if(cd.precio)IMDAC.precio=cd.precio;
      if(cd.cupon)IMDAC.cupon=cd.cupon;
      if(cd.canal)IMDAC.canalWA=cd.canal;
      if(cd.wa1){IMDAC.soporte.l1=waDigits(cd.wa1);IMDAC.soporte.l1Label=cd.wa1;IMDAC.whatsapp=waDigits(cd.wa1);}
      if(cd.wa2){IMDAC.soporte.l2=waDigits(cd.wa2);IMDAC.soporte.l2Label=cd.wa2;}
      window._mantenimiento=!!cd.mantenimiento;
    try{const not=await db.collection('noticias').orderBy('fecha','desc').limit(20).get();DATA.noticias=not.docs.map(d=>({id:d.id,...d.data()})).filter(n=>n.img);}catch(e){DATA.noticias=[];}
    try{const miembro=await db.collection('miembros').doc(CURRENT_USER.uid).get();DATA.avatar=(miembro.exists&&miembro.data().avatar)||'';}catch(e){DATA.avatar='';}
    // El saldo de bienvenida y el curso de prueba viven en el documento
    // progreso/{uid}; se leen aun sin membresía para que no desaparezcan al
    // recargar después de registrarse.
    try{const perfilProgreso=await db.collection('progreso').doc(CURRENT_USER.uid).get();if(perfilProgreso.exists){const p=perfilProgreso.data()||{};DATA.xp=Number(p.xp)||0;DATA.monedas=Number(p.monedas)||0;DATA.cursoPrueba=String(p.cursoPrueba||DATA.cursoPrueba||'');DATA.desbloqueoAnticipadoUsado=Boolean(p.desbloqueoAnticipadoUsado);}}catch(e){}
    if(_tieneAcceso()||DATA.cursoPrueba){
      try{const foro=await db.collection('foro_temas').orderBy('fecha','desc').limit(30).get();DATA.foro=foro.docs.map(d=>({id:d.id,...d.data()}));}catch(e){DATA.foro=[];}
      try{const prog=await db.collection('progreso').where('uid','==',CURRENT_USER.uid).get();prog.forEach(d=>{const x=d.data();DATA.progresos[x.cursoId]=x.porcentaje||0;if(Array.isArray(x.clases))DATA.clasesHechas[x.cursoId]=x.clases;});}catch(e){}
      try{const dir=await db.collection('directorio').get();DATA.directorio=dir.docs.map(d=>({uid:d.id,...d.data()})).filter(x=>x.visible!==false);}catch(e){DATA.directorio=[];}
    }
  }catch(e){console.warn('Catálogo:',e.message);toast('No se pudo cargar el catálogo. Intenta recargar.');}
  LOADING=false;
}

/* ====== 11. UI helpers ====== */
function initials(){const n=CURRENT_USER?.displayName||CURRENT_USER?.email||'U';return n.trim().split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();}
/* Galería de avatares para "Mi Perfil": un socio puede elegir uno de estos en
   vez de quedarse con el círculo de iniciales. No hay subida de foto propia
   -- eso requeriría Firebase Storage, que hoy no está activo en el proyecto
   (ver DIRECTORIO_FOTOS_ACTIVAS=false más arriba) -- así que la elección se
   guarda como un id de este catálogo fijo, nunca un archivo. */
const AVATARES=Array.from({length:12},(_, i)=>`assets/avatares/avatar-${String(i+1).padStart(2,'0')}.png`);
function avatarUrl(){
  const id=DATA.avatar;
  return (id&&AVATARES.includes(id))?id:'';
}
function avHTML(px,radius){
  const u=avatarUrl();
  if(!u)return initials();
  return `<img src="${escHtml(u)}" alt="" style="width:${px}px;height:${px}px;object-fit:cover;border-radius:${radius||'50%'};display:block">`;
}
function elegirAvatar(id){
  DATA.avatar=id;
  refreshUserUI();
  if(currentSection==='mi-perfil')renderSection('mi-perfil');
  if(!FB_OK||!CURRENT_USER||CURRENT_USER.uid==='demo'){toast('Avatar actualizado (demo)');return;}
  db.collection('miembros').doc(CURRENT_USER.uid).set({avatar:id},{merge:true})
    .then(()=>toast('Avatar actualizado'))
    .catch(()=>toast('No se pudo guardar el avatar'));
}
function refreshUserUI(){
  document.getElementById('u-name').textContent=CURRENT_USER?.displayName||'Miembro';
  document.getElementById('u-email').textContent=CURRENT_USER?.email||'';
  document.getElementById('u-av').innerHTML=avHTML(38,'12px');
  const topAvatar=document.getElementById('u-av-top');if(topAvatar)topAvatar.innerHTML=avHTML(40);
}
function toggleSidebar(open){
  const sb=document.getElementById('sidebar'),bd=document.getElementById('sb-backdrop');
  if(open===undefined)open=!sb.classList.contains('open');
  sb.classList.toggle('open',open);bd.classList.toggle('open',open);
  // Sin esto la pagina de detras se arrastra al deslizar sobre el drawer.
  document.body.classList.toggle('nav-open',open);
  document.querySelectorAll('[aria-controls="sidebar"]').forEach(b=>b.setAttribute('aria-expanded',String(open)));
}

/* Mostrar u ocultar la contrasena: en movil no se puede revisar lo tecleado. */
function togglePw(id,btn){
  const inp=document.getElementById(id);
  if(!inp)return;
  const ver=inp.type==='password';
  inp.type=ver?'text':'password';
  btn.setAttribute('aria-pressed',String(ver));
  btn.setAttribute('aria-label',ver?'Ocultar contraseña':'Mostrar contraseña');
  inp.focus({preventScroll:true});
}
function toggleTheme(){
  const cur=document.documentElement.dataset.theme==='dark'?'light':'dark';
  document.documentElement.dataset.theme=cur;
  try{localStorage.setItem('imdac-theme',cur);}catch(e){}
  updateThemeIcon();
}
function updateThemeIcon(){
  const btn=document.getElementById('theme-btn'); if(!btn)return;
  const dark=document.documentElement.dataset.theme==='dark';
  const sun='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/></svg>';
  const moon='<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>';
  btn.innerHTML=dark?sun:moon;
  btn.title=dark?'Modo claro':'Modo oscuro';
}
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),2600);}
function loadJsPDF(cb){
  if(window.jspdf)return cb();
  const s=document.createElement('script');s.src='https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js';s.onload=cb;document.head.appendChild(s);
}

/* ====== 12. ARRANQUE ====== */
async function onLogged(){
  document.body.classList.add('logged');
  document.getElementById('login').classList.add('hidden');
  renderSidebar();refreshUserUI();updateThemeIcon();
  LOADING=true; go('inicio',{actualizarUrl:false});
  await loadData();
  refreshUserUI();
  aplicarVistaPreview();
  if(window._mantenimiento && !window._imdacAdmin){renderMantenimiento();return;}
  const q=new URLSearchParams(location.search);
  go(seccionInicial(),{reemplazar:true});
  if((window._esRegistroNuevo||window._registroEnProceso||onboardingPendiente(CURRENT_USER?.uid)) && !_previewModo){
    iniciarOnboardingRegistro();
  }else if(!_previewModo&&!_tieneAcceso()&&!DATA.cursoPrueba){
    // Cuentas existentes sin prueba elegida reciben solo este paso, sin repetir
    // el tour ni los demás datos de bienvenida.
    setTimeout(mostrarSelectorCursoPrueba,700);
  }
  if(q.get('pago')==='ok'){
    toast('Pago recibido, activando tu membresía…');
    let intentos=0;
    const re=setInterval(async()=>{
      intentos++;
      try{const data=await apiFetch('/mi-acceso');window._miMiembro=data.membership||{};}catch(e){}
      if(_tieneAcceso()){
        clearInterval(re);history.replaceState(null,'',location.pathname);await loadData();go('inicio');
        toast('¡Membresía activa, bienvenido!');
      }else if(intentos>=10){clearInterval(re);toast('Tu pago está en proceso; puedes seguir explorando mientras se activa.');}
    },2000);
  }
  cargarNoticiasAuto();
  if(_tieneAcceso())escucharNotis();
  registrarVisita();
}
/* ====== VISTA PREVIA DE ADMIN ("Ver panel de usuario" en Configuración) ======
   Llega con ?vtok=<custom token>&preview=todo|miembro&volver=<url del admin>.
   El sign-in con vtok ya pasó en DOMContentLoaded; aquí solo se decide qué
   simular y se deja un banner fijo para volver al panel admin. */
let _previewModo=null, _previewVolver='';
function aplicarVistaPreview(){
  const q=new URLSearchParams(location.search);
  const modo=q.get('preview');
  if(!modo)return;
  _previewModo=modo;
  _previewVolver=q.get('volver')||'';
  if(modo==='miembro'){
    // Simulado solo en memoria del navegador — nunca se escribe en Firestore,
    // así que la cuenta real del admin no termina con una membresía falsa.
    window._imdacAdmin=false;
    window._miMiembro={estado:'Activo',plan:'Mensual',hasAccess:true,_simulado:true};
    window._previewEnrollDate=new Date();
  }
  renderBannerPreview();
}
function renderBannerPreview(){
  if(!_previewModo || document.getElementById('preview-banner'))return;
  const texto=_previewModo==='miembro'
    ?'👁️ Viendo como lo vería un miembro VIP · membresía simulada desde hoy'
    :'👁️ Viendo con todo desbloqueado, como administrador';
  const b=document.createElement('div');
  b.id='preview-banner';
  b.innerHTML=`<span>${texto}</span>${_previewVolver?`<a href="${escHtml(_previewVolver)}">← Volver al panel admin</a>`:''}`;
  document.body.appendChild(b);
}
/* ====== ONBOARDING DE REGISTRO NUEVO ======
   Igual que DulceLab: tour guiado → nombre para certificados → tarjeta del
   Directorio → regalo de XP → elegir curso de prueba. Solo corre para quien
   se acaba de registrar (window._esRegistroNuevo, armado en doRegister/
   doGoogle), nunca para un login normal ni para la vista previa de admin.
   Simplificado a propósito frente a DulceLab: un solo orquestador secuencial
   en vez de una cola de prioridades — IMDAC no tiene los otros popups
   (splash de pago, cofres, instalar app) con los que DulceLab sí necesita
   coordinarse, así que esa complejidad no hacía falta aquí. */
const TOUR_PASOS=[
  {sel:'.sb-item[data-sec="inicio"]',titulo:'Bienvenido al Club IMDAC',texto:'Este es tu panel: tu progreso, tus próximas clases y lo nuevo del Club, todo en un solo lugar.'},
  {sel:'.sb-item[data-sec="biblioteca"]',titulo:'Tus cursos',texto:'Todos los cursos del Club, con tu avance y las clases que vayas completando.'},
  {sel:'.sb-item[data-sec="webinar"]',titulo:'Clases en vivo',texto:'Sesiones en vivo con expertos — y sus grabaciones, si no llegas a tiempo.'},
  {sel:'.sb-item[data-sec="material"]',titulo:'PDFs y material',texto:'Guías, planos tipo y documentos descargables del Club IMDAC.'},
  {sel:'.sb-group[data-group="Zona de Retos"] .sb-group-t',titulo:'Zona de Retos',texto:'Quiz, retos y simuladores — aquí es donde en verdad ganas monedas y XP. Pulsa la flechita para desplegarlos.'},
  {sel:'.sb-item[data-sec="logros"]',titulo:'Tus logros',texto:'Tu avance, insignias y certificados quedan registrados aquí.'},
  {sel:'.sb-group[data-group="Herramientas"] .sb-group-t',titulo:'Tus herramientas',texto:'Ficha, checklist, calculadoras y conversores. Pulsa la flechita para desplegarlas.'},
  {sel:'.sb-group[data-group="Comunidad"] .sb-group-t',titulo:'Comunidad',texto:'El foro, el directorio VIP y el canal privado. Pulsa la flechita para desplegarlos.'},
  {sel:'.sb-item[data-sec="mi-perfil"]',titulo:'Mi cuenta',texto:'Tu perfil, tu suscripción y la configuración del Club, todo desde aquí.'},
  {sel:'#help-btn',titulo:'Vuelve a consultar esta guía',texto:'Cuando necesites recordar dónde está algo, pulsa este botón de ayuda para repetir el recorrido.'},
];
let _tourPaso=0;
let _tourForzado=false;
function tourKey(){return 'imdac_tour_v1_'+((CURRENT_USER&&CURRENT_USER.uid)||'anon');}
function tourVisto(){try{return localStorage.getItem(tourKey())==='1';}catch(e){return false;}}
function marcarTourVisto(){try{localStorage.setItem(tourKey(),'1');}catch(e){}}
function iniciarTour(forzado){
  if(!forzado&&tourVisto())return siguientePasoOnboarding();
  _tourForzado=!!forzado;
  _tourPaso=0;
  mostrarPasoTour();
}
function cerrarTour(){
  document.getElementById('tour-spot')?.remove();
  document.getElementById('tour-card')?.remove();
  marcarTourVisto();
  // En móvil el recorrido abre el drawer de la barra lateral para poder
  // señalar sus secciones (ver mostrarPasoTour) -- hay que cerrarlo al
  // terminar, si no se queda abierto tapando la pantalla.
  if(window.innerWidth<=1100)toggleSidebar(false);
  // Reabierto a mano desde el botón de ayuda (fuera del registro): solo se
  // cierra, sin seguir con nombre/perfil/regalo/curso de prueba -- esos
  // pasos ya se completaron hace tiempo para un socio existente.
  if(_tourForzado){_tourForzado=false;return;}
  siguientePasoOnboarding();
}
function mostrarPasoTour(){
  const paso=TOUR_PASOS[_tourPaso];
  if(!paso)return cerrarTour();
  // En móvil la barra lateral (.sb-item/.sb-group) vive escondida dentro
  // del drawer de "Más" -- sin abrirlo primero, el elemento a señalar mide
  // 0x0 y el recorrido se ve como una tarjeta flotando sobre nada. El botón
  // de ayuda (#help-btn) sí vive siempre visible en la barra superior, así
  // que para ese paso el drawer se cierra en vez de abrirse.
  if(window.innerWidth<=1100){
    const esSidebar=paso.sel.indexOf('.sb-item')>-1||paso.sel.indexOf('.sb-group')>-1;
    toggleSidebar(esSidebar);
  }
  const el=document.querySelector(paso.sel);
  if(!el){_tourPaso++;return mostrarPasoTour();}
  el.scrollIntoView({block:'center',behavior:'smooth'});
  // 400ms: el drawer de la barra lateral en móvil tarda .3s en deslizarse
  // (transition en .sidebar) -- hay que esperar a que termine antes de medir
  // su posición, si no el recuadro que resalta el paso sale fuera de pantalla.
  setTimeout(()=>posicionarTour(el,paso),400);
}
function posicionarTour(el,paso){
  const r=el.getBoundingClientRect();
  let spot=document.getElementById('tour-spot');
  if(!spot){spot=document.createElement('div');spot.id='tour-spot';document.body.appendChild(spot);}
  spot.style.cssText=`position:fixed;left:${r.left-6}px;top:${r.top-6}px;width:${r.width+12}px;height:${r.height+12}px;border-radius:14px;box-shadow:0 0 0 9999px rgba(13,13,13,.72);z-index:8100;pointer-events:none;transition:.25s`;
  let card=document.getElementById('tour-card');
  if(!card){card=document.createElement('div');card.id='tour-card';document.body.appendChild(card);}
  let top=r.bottom+14, left=Math.min(Math.max(r.left,16),window.innerWidth-316);
  if(top+170>window.innerHeight)top=Math.max(16,r.top-170);
  card.style.cssText=`position:fixed;left:${left}px;top:${top}px;width:min(300px,calc(100vw - 32px));z-index:8101`;
  card.innerHTML=`<div class="tour-card-in">
    <div class="tour-card-step">GUÍA IMDAC · PASO ${_tourPaso+1} DE ${TOUR_PASOS.length}</div>
    <h4>${escHtml(paso.titulo)}</h4><p>${escHtml(paso.texto)}</p>
    <div class="tour-card-acts">
      <button class="btn-ghost" onclick="cerrarTour()">Saltar</button>
      <button class="btn-primary" onclick="tourSiguiente()">${_tourPaso===TOUR_PASOS.length-1?'Terminar':'Siguiente'}</button>
    </div>
  </div>`;
}
function tourSiguiente(){_tourPaso++;mostrarPasoTour();}

const ONBOARDING_PASOS=['tour','nombre','perfil','regalo','cursoPrueba'];
let _onboardingIdx=-1;
function onboardingStorageKey(uid){return uid?`imdac-onboarding-pendiente-${uid}`:'';}
function onboardingState(uid){
  try{
    const raw=localStorage.getItem(onboardingStorageKey(uid));
    if(!raw)return null;
    // La versión anterior solo guardaba "1". Esas personas ya habían iniciado
    // el flujo, así que las llevamos al único paso pendiente útil: su prueba.
    if(raw==='1')return {step:'cursoPrueba'};
    const state=JSON.parse(raw);
    return state&&ONBOARDING_PASOS.includes(state.step)?state:null;
  }catch(e){return null;}
}
function guardarPasoOnboarding(step){
  try{const key=onboardingStorageKey(CURRENT_USER?.uid);if(key)localStorage.setItem(key,JSON.stringify({step}));}catch(e){}
}
function marcarOnboardingPendiente(uid){
  if(onboardingState(uid))return;
  try{const key=onboardingStorageKey(uid);if(key)localStorage.setItem(key,JSON.stringify({step:'tour'}));}catch(e){}
}
function onboardingPendiente(uid){return !!onboardingState(uid);}
function completarOnboarding(){try{const key=onboardingStorageKey(CURRENT_USER?.uid);if(key)localStorage.removeItem(key);}catch(e){}window._registroEnProceso=false;window._esRegistroNuevo=false;}
function iniciarOnboardingRegistro(){
  if(window._onboardingIniciado)return;
  window._onboardingIniciado=true;
  window._registroEnProceso=false;window._esRegistroNuevo=false;
  marcarOnboardingPendiente(CURRENT_USER?.uid);
  setTimeout(iniciarOnboarding,900);
}
function iniciarOnboarding(){
  const state=onboardingState(CURRENT_USER?.uid);
  const index=state?ONBOARDING_PASOS.indexOf(state.step):-1;
  _onboardingIdx=index-1;
  siguientePasoOnboarding();
}
function siguientePasoOnboarding(){
  _onboardingIdx++;
  const paso=ONBOARDING_PASOS[_onboardingIdx];
  if(paso)guardarPasoOnboarding(paso);
  if(paso==='tour')return iniciarTour();
  if(paso==='nombre')return mostrarModalNombreOnboarding();
  if(paso==='perfil')return mostrarModalPerfilOnboarding();
  if(paso==='regalo')return mostrarModalRegaloOnboarding();
  if(paso==='cursoPrueba')return mostrarSelectorCursoPrueba();
  // fin de la secuencia: nada más que hacer
}
function mostrarModalNombreOnboarding(){
  const nombreActual=(CURRENT_USER&&CURRENT_USER.displayName)||'';
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="text-align:center;padding:32px 26px">
    <div style="font-size:2.2rem;margin-bottom:10px">🎓</div>
    <h3 style="font-family:var(--font-display);font-size:1.2rem;margin-bottom:8px">¿Cómo quieres que aparezca tu nombre?</h3>
    <p style="color:var(--muted);font-size:.86rem;line-height:1.5;margin-bottom:18px">Este es el nombre que aparecerá en <b>tus certificados oficiales IMDAC</b>. Escríbelo completo y bien escrito (nombre y apellidos).</p>
    <input id="ob-nombre" value="${escHtml(nombreActual)}" style="width:100%;padding:13px 15px;border:1.5px solid var(--line);border-radius:11px;background:var(--base);color:var(--text);text-align:center;font-weight:600;margin-bottom:16px;box-sizing:border-box">
    <button class="btn-primary" style="width:100%;margin-bottom:10px" onclick="guardarNombreOnboarding()">Guardar y continuar</button>
    <button class="btn-ghost" style="width:100%" onclick="closeModal();siguientePasoOnboarding()">Lo dejo así por ahora</button>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function guardarNombreOnboarding(){
  const nombre=(document.getElementById('ob-nombre').value||'').trim();
  if(!nombre)return toast('Escribe un nombre');
  if(CURRENT_USER.updateProfile)CURRENT_USER.updateProfile({displayName:nombre}).catch(()=>{});
  db.collection('miembros').doc(CURRENT_USER.uid).set({nombre},{merge:true}).catch(()=>{});
  closeModal();
  siguientePasoOnboarding();
}
function mostrarModalPerfilOnboarding(){
  abrirMiTarjeta(true);
}
async function mostrarModalRegaloOnboarding(){
  let data;
  try{ data=await apiFetch('/regalo-bienvenida',{method:'POST'}); }
  catch(e){ return siguientePasoOnboarding(); } // si falla, no se traba el onboarding por esto
  DATA.monedas=Number(data.monedas)||(Number(DATA.monedas)||0);
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="text-align:center;padding:32px 26px">
    <div style="width:62px;height:62px;border-radius:18px;background:var(--rojo-50);display:grid;place-items:center;margin:0 auto 14px;position:relative">
      <svg width="28" height="28" fill="none" stroke="var(--rojo)" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 12v10H4V12M2 7h20v5H2V7zm10 0v15M12 7a2.5 2.5 0 11-2.5-2.5h2.5v2.5zm0 0a2.5 2.5 0 102.5-2.5H12v2.5z"/></svg>
      <span style="position:absolute;top:-8px;right:-14px;background:var(--rojo);color:#fff;font-size:.68rem;font-weight:800;padding:3px 7px;border-radius:50px">+${data.regalo}</span>
    </div>
    <div style="font-size:.68rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:8px">Regalo de bienvenida</div>
    <h3 style="font-family:var(--font-display);font-size:1.25rem;margin-bottom:10px">¡Tienes ${data.regalo} monedas de regalo!</h3>
    <p style="color:var(--muted);font-size:.86rem;line-height:1.55;margin-bottom:18px">Te las damos por unirte al Club IMDAC. Ya están en tu saldo, pero necesitas tu membresía activa para poder canjearlas en la Tienda de Recompensas. Sigue el Club para ganar más.</p>
    <div class="calc-result" style="margin-bottom:18px"><b>${data.monedas} monedas</b><span>Tu saldo actual</span></div>
    <div style="display:flex;gap:10px">
      <button class="btn-ghost" style="flex:1" onclick="closeModal();siguientePasoOnboarding()">Más tarde</button>
      <button class="btn-primary" style="flex:1" onclick="closeModal();go('tienda');setTimeout(siguientePasoOnboarding,3000)">Ver la tienda →</button>
    </div>
  </div>`;
  document.getElementById('modal').classList.add('open');
}
function courseIsFreeTrialCliente(c){
  const v=c&&c.esPruebaGratuita;
  if(v===true)return true;
  return String(v||'').trim().toLowerCase()==='true';
}
function mostrarSelectorCursoPrueba(){
  // La elección es entre todos los cursos publicados que tengan al menos dos
  // clases: el usuario verá todas menos la última hasta activar membresía.
  const elegibles=(DATA.cursos||[]).filter(c=>(c.listaClases||[]).length>=2);
  if(!elegibles.length){
    // Si el catálogo todavía estaba cargando, no reiniciamos la bienvenida:
    // mantenemos el paso y reintentamos una vez con los datos recién leídos.
    if(!window._cursoPruebaReintento){
      window._cursoPruebaReintento=true;
      setTimeout(()=>loadData().then(mostrarSelectorCursoPrueba).catch(()=>toast('No se pudieron cargar los cursos todavía')),900);
    }else toast('Aún no hay cursos disponibles. Tu bienvenida seguirá pendiente.');
    return;
  }
  window._cursoPruebaReintento=false;
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="padding:30px 28px"><div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><div style="width:48px;height:48px;border-radius:14px;background:var(--rojo-50);display:grid;place-items:center;color:var(--rojo);font-size:1.4rem">▷</div><div><h3 style="font-family:var(--font-display);font-size:1.2rem;margin:0">Tu prueba gratuita</h3><span style="color:var(--muted);font-size:.82rem">Una función para usuarios nuevos</span></div></div><div style="border-top:1px solid var(--line);padding-top:18px"><p style="font-size:1rem;line-height:1.55;margin:0 0 12px">Al ser nuevo, puedes elegir <b>un curso de tu interés</b> como prueba gratuita.</p><p style="color:var(--muted);font-size:.9rem;line-height:1.55;margin:0 0 20px">Verás todas sus clases menos la última. El certificado se habilita al activar tu membresía.</p></div><button class="btn-primary" style="width:auto;float:right;padding:13px 22px" onclick="mostrarListaCursosPrueba()">Elegir mi curso</button><div style="clear:both"></div></div>`;
  document.getElementById('modal').classList.add('open');
}
function mostrarListaCursosPrueba(){
  if(!(DATA.cursos||[]).some(c=>(c.listaClases||[]).length>=2))return toast('Aún no hay cursos disponibles para prueba');
  _eligiendoCursoPrueba=true;
  closeModal();
  go('biblioteca');
}
function confirmarCursoPrueba(cursoId){
  const c=(DATA.cursos||[]).find(x=>x.id===cursoId);if(!c)return;
  document.getElementById('modal-content').innerHTML=`<div class="modal-body" style="padding:28px 26px"><div style="display:flex;gap:12px;align-items:center;margin-bottom:16px"><div style="width:45px;height:45px;border-radius:13px;background:var(--rojo-50);display:grid;place-items:center;color:var(--rojo);font-size:1.3rem">▷</div><div><h3 style="font-family:var(--font-display);font-size:1.15rem;margin:0">¿Seguro que deseas este curso?</h3><span style="color:var(--muted);font-size:.8rem">Tu prueba gratuita</span></div></div><div style="border-top:1px solid var(--line);padding-top:16px">${c.img?`<div style="height:130px;border-radius:12px;background:url('${driveImg(c.img)}') center/cover;margin-bottom:16px"></div>`:''}<h3 style="font-family:var(--font-display);font-size:1.1rem;margin-bottom:10px">${escHtml(c.titulo)}</h3><p style="color:var(--muted);line-height:1.55">Será tu prueba gratuita y podrás ver todas sus clases menos la última, que se abre con la membresía.</p><p style="font-weight:700;line-height:1.45">Solo puedes elegir uno y después no se puede cambiar.</p></div><button class="btn-ghost" style="width:100%;margin:8px 0" onclick="mostrarListaCursosPrueba()">No, ver otros cursos</button><button class="btn-primary" style="width:100%" onclick='confirmarCursoPruebaOnboarding(${JSON.stringify(cursoId)})'>Sí, es mi prueba gratuita</button></div>`;
  document.getElementById('modal').classList.add('open');
}
async function confirmarCursoPruebaOnboarding(cursoId){
  const confirmBtn=document.querySelector('#modal-content .btn-primary');
  if(confirmBtn){
    if(confirmBtn.disabled)return;
    confirmBtn.disabled=true;
    confirmBtn.textContent='Guardando tu elección…';
    confirmBtn.style.opacity='.72';
    confirmBtn.style.cursor='wait';
  }
  try{
    const data=await apiFetch('/curso-prueba',{method:'POST',body:{cursoId}});
    DATA.cursoPrueba=String(data.cursoId||cursoId);
    _eligiendoCursoPrueba=false;
    completarOnboarding();
    // Hay que esperar esta recarga sí o sí: el catálogo que ya teníamos se
    // pidió ANTES de elegir el curso, así que trae isPreview=false en todas
    // las clases (nadie tenía curso de prueba todavía). Abrir el curso con
    // esos datos viejos mostraba el candado de membresía incluso en tu
    // propia prueba gratuita — por eso se refrescaba "detrás" y nunca se
    // veía el desbloqueo hasta recargar la página a mano.
    if(confirmBtn)confirmBtn.textContent='Preparando tu curso…';
    // Nunca se queda pegado esperando: si la recarga tarda demasiado (mala
    // señal, red lenta en el teléfono), igual se abre el curso a los 8s --
    // mejor eso que un modal congelado que obliga a recargar la página a
    // mano. Si loadData() termina después, igual deja los datos al día.
    await Promise.race([loadData().catch(()=>{}), new Promise(r=>setTimeout(r,8000))]);
    closeModal();
    openCurso(cursoId);
    toast('¡Listo! Ya puedes ver las clases de tu curso de prueba.');
  }catch(e){
    if(confirmBtn){confirmBtn.disabled=false;confirmBtn.textContent='Sí, es mi prueba gratuita';confirmBtn.style.opacity='';confirmBtn.style.cursor='';}
    toast(e.message||'No se pudo guardar tu curso de prueba',{type:'err'});
  }
}

/* ====== PAYWALL (activa tu membresía) ====== */
let _planes=null;
function renderPaywall(reason){
  document.getElementById('content').innerHTML=`<div class="section active" style="max-width:860px;margin:0 auto">
    <div style="text-align:center;margin:30px 0 26px">
      <h1 class="page-h">Activa tu membresía</h1>
      <p class="page-sub">${reason||'Elige tu plan para desbloquear clases premium y funciones privadas del Club IMDAC.'}</p>
    </div>
    <div class="plan-grid">
      <div class="plan-card">
        <div class="plan-name">Mensual</div>
        <div class="plan-price" id="pp-mensual">$—</div>
        <div class="plan-per">MXN / mes</div>
        <ul class="plan-feats"><li>${DATA.cursos.length?`${DATA.cursos.length} curso${DATA.cursos.length===1?'':'s'} con certificado`:'Cursos con certificado'}</li><li>Clases en vivo</li><li>Material PDF y herramientas</li><li>Foro y canal privado</li><li>20% de descuento adicional</li></ul>
        <button class="btn-primary" onclick="irAPagar('mensual')">Elegir Mensual</button>
        <div class="plan-note">Cancela cuando quieras</div>
      </div>
      <div class="plan-card destacado">
        <div class="plan-tag">Mejor precio</div>
        <div class="plan-name">Anual</div>
        <div class="plan-price" id="pp-anual">$—</div>
        <div class="plan-per">MXN / año</div>
        <ul class="plan-feats"><li>Todo lo del plan mensual</li><li>Un solo pago al año</li><li>Ahorra vs plan mensual</li></ul>
        <button class="btn-primary" onclick="irAPagar('anual')">Elegir Anual</button>
        <div class="plan-note">12 meses de acceso</div>
      </div>
    </div>
    <div style="text-align:center;margin-top:24px;color:var(--muted);font-size:.9rem">
      <a href="#" style="color:var(--rojo);font-weight:700" onclick="go('biblioteca');return false">← Seguir explorando cursos</a><br><br>
      ¿Ya pagaste? <a href="#" style="color:var(--rojo);font-weight:700" onclick="location.reload();return false">Recarga aquí</a> ·
      ¿Dudas? <a style="color:var(--rojo);font-weight:700" href="https://wa.me/${IMDAC.whatsapp}?text=Hola%2C%20tengo%20dudas%20para%20activar%20mi%20membres%C3%ADa%20IMDAC" target="_blank">Escríbenos por WhatsApp</a><br>
      <a href="#" style="color:var(--muted);font-size:.85rem" onclick="doLogout();return false">Cerrar sesión</a>
    </div>
  </div>`;
  cargarPlanes();
}
function cargarPlanes(){
  if(_planes){pintarPlanes();return;}
  fetch(WEBHOOK_URL+'/planes').then(r=>r.json()).then(p=>{_planes=p;pintarPlanes();}).catch(()=>{});
}
function pintarPlanes(){
  if(!_planes)return;
  const f=n=>'$'+Number(n).toLocaleString('es-MX');
  const m=document.getElementById('pp-mensual'); if(m&&_planes.mensual)m.textContent=f(_planes.mensual.monto);
  const a=document.getElementById('pp-anual'); if(a&&_planes.anual)a.textContent=f(_planes.anual.monto);
}
/* ====== PAGO EN POPUP (ventana emergente con Stripe Checkout) ====== */
function irAPagar(plan){
  if(!CURRENT_USER||!FB_OK)return toast('Inicia sesión para continuar');
  // abrir la ventana DE INMEDIATO (dentro del clic, así el navegador no la bloquea)
  const w=480,h=780,x=Math.max(0,(screen.width-w)/2),y=Math.max(0,(screen.height-h)/2);
  const pop=window.open('','imdac_pago',`width=${w},height=${h},left=${x},top=${y}`);
  if(!pop){console.warn('[pago] popup bloqueado → redirect');return irAPagarRedirect(plan);}
  try{pop.document.write('<title>Pago seguro · IMDAC</title><body style="margin:0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:96vh;color:#555;background:#fafafa">Cargando pago seguro…</body>');}catch(e){}
  apiFetch('/crear-checkout',{method:'POST',body:{plan}}).then(d=>{
      if(!d.url){try{pop.close();}catch(e){} toast('No se pudo abrir el pago');return;}
      pop.location=d.url;
      vigilarPago(pop);
    }).catch(()=>{try{pop.close();}catch(e){} toast('No se pudo abrir el pago, intenta de nuevo');});
}
function vigilarPago(pop){
  toast('Completa tu pago en la ventana emergente');
  let intentos=0,cerradoHace=0;
  const re=setInterval(async()=>{
    intentos++;
    try{const data=await apiFetch('/mi-acceso');window._miMiembro=data.membership||{};}catch(e){}
    if(_tieneAcceso()){
      clearInterval(re);
      try{if(!pop.closed)pop.close();}catch(e){}
      go('inicio');cargarNoticiasAuto();escucharNotis();registrarVisita();
      toast('¡Membresía activa, bienvenido!');return;
    }
    if(pop.closed){cerradoHace++;if(cerradoHace>=3){clearInterval(re);}} // cerró sin pagar: 2 chequeos extra por si pagó y cerró rápido
    if(intentos>=240)clearInterval(re); // tope ~8 min
  },2000);
}
function irAPagarRedirect(plan){
  apiFetch('/crear-checkout',{method:'POST',body:{plan}})
    .then(d=>{if(d.url)location.href=d.url;else toast('No se pudo abrir el pago');})
    .catch(()=>toast('No se pudo abrir el pago, intenta de nuevo'));
}
function cancelarSub(){
  if(!confirm('¿Cancelar tu suscripción? No se te volverá a cobrar y conservas tu acceso hasta el final del periodo que ya pagaste.'))return;
  toast('Cancelando…');
  apiFetch('/cancelar',{method:'POST',body:{}}).then(d=>{
      if(!d.ok)return toast(d.error||'No se pudo cancelar');
      window._miMiembro.cancelaAlFinal=true;
      if(d.fin)window._miMiembro.renovacion=d.fin;
      renderSection('suscripcion');
      toast('Suscripción cancelada — conservas tu acceso hasta el '+(d.fin||'final del periodo'));
    }).catch(()=>toast('No se pudo cancelar, intenta de nuevo'));
}
function reactivarSub(){
  toast('Reactivando…');
  apiFetch('/reactivar',{method:'POST',body:{}}).then(d=>{
      if(!d.ok)return toast(d.error||'No se pudo reactivar');
      window._miMiembro.cancelaAlFinal=false;
      renderSection('suscripcion');
      toast('¡Suscripción reactivada! Tu plan continúa normal');
    }).catch(()=>toast('No se pudo reactivar, intenta de nuevo'));
}
function abrirPortal(){
  if(!CANDADO_ON())return toast('Gestión de pago vía Stripe (pendiente activar)');
  toast('Abriendo portal de pagos…');
  apiFetch('/portal',{method:'POST',body:{}})
    .then(d=>{if(d.url)location.href=d.url;else toast('Aún no tienes una suscripción de pago');})
    .catch(()=>toast('No se pudo abrir el portal'));
}
function renderMantenimiento(){
  if(document.getElementById('maint-overlay'))return;
  const ov=document.createElement('div');
  ov.id='maint-overlay';
  ov.style.cssText='position:fixed;inset:0;z-index:5500;background:var(--negro);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;gap:8px';
  ov.innerHTML=`
    <img src="assets/logo-imdac.png" style="width:80px;height:80px;border-radius:18px;background:#fff;padding:5px;margin-bottom:10px">
    <h1 style="font-family:var(--font-display);font-size:1.8rem">Estamos en mantenimiento 🛠️</h1>
    <p style="color:#b5b5bd;max-width:420px;line-height:1.6">Estamos actualizando el Club IMDAC para mejorar tu experiencia. Vuelve en un momento, ¡no tardamos!</p>
    <button onclick="doLogout()" style="margin-top:18px;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.18);padding:12px 24px;border-radius:11px;font-weight:600;cursor:pointer">Cerrar sesión</button>`;
  document.body.appendChild(ov);
}
function bootDone(){document.getElementById('boot').classList.add('hide');}

window.addEventListener('DOMContentLoaded',()=>{
  // tema guardado
  try{const t=localStorage.getItem('imdac-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}
  const qp=new URLSearchParams(location.search);
  const esRegistro=qp.get('registro')==='1'||(location.origin===IMDAC.sitioOficial&&/^\/membresia\/?$/.test(location.pathname)&&!qp.has('pago')&&qp.get('acceso')!=='1');
  // PWA: service worker + prompt de instalación
  if('serviceWorker' in navigator){try{navigator.serviceWorker.register(location.origin===IMDAC.sitioOficial?'/club-sw.js':'sw.js').catch(()=>{});}catch(e){}}
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();_deferredPrompt=e;updatePwaInstallUI();});
  window.addEventListener('appinstalled',()=>{_deferredPrompt=null;updatePwaInstallUI();toast('Club IMDAC quedó instalado.');});
  updatePwaInstallUI();
  // Command palette ⌘K / Ctrl+K
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(document.body.classList.contains('logged')){document.getElementById('cmdk-bg').classList.contains('open')?closeCmdK():openCmdK();}}
    else if(e.key==='Escape'){closeCmdK();const pop=document.getElementById('notis-pop');if(pop)pop.classList.remove('open');}
  });
  // Dropdown de notificaciones: se cierra al tocar fuera de él.
  document.addEventListener('click',e=>{
    const pop=document.getElementById('notis-pop');
    if(pop&&pop.classList.contains('open')&&!pop.contains(e.target))pop.classList.remove('open');
  });
  if(FB_OK){
    // "Ver panel de usuario" desde el panel admin (Configuración): llega con
    // ?vtok=<custom token>&preview=todo|miembro&volver=<url del panel admin>.
    // Con el token entra firmado como el propio admin, sin pedirle contraseña.
    const vtok=qp.get('vtok');
    if(vtok) auth.signInWithCustomToken(vtok).catch(e=>showErr(authMsg(e.code)));
    // Regreso del login con Google (redirect): crear miembro si es nuevo
    auth.getRedirectResult().then(res=>{
      if(res&&res.user&&res.additionalUserInfo&&res.additionalUserInfo.isNewUser){
        db.collection('miembros').doc(res.user.uid).set({nombre:res.user.displayName||'',email:res.user.email||'',creado:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).catch(()=>{});
      }
    }).catch(e=>showErr(authMsg(e.code)));
    auth.onAuthStateChanged(u=>{
      bootDone();
      if(u){CURRENT_USER=u;onLogged();}
      else{mostrarLogin(!CURRENT_USER&&esRegistro);imdacTrack('Inicio de sesión');}
    });
  }else{
    // Modo demo (Firebase aún sin credenciales reales)
    bootDone();mostrarLogin(esRegistro);
  }
});

/* ====== 13. DATOS DEMO (borrar cuando Firestore tenga contenido real) ====== */
const DEMO={
  cursos:[
    {id:'c1',titulo:'Diseño Estructural de Concreto Reforzado',categoria:'Estructuras',nivel:'Intermedio',clases:8,dripDias:0,desc:'Fundamentos del diseño de elementos de concreto según NTC.',img:'https://images.unsplash.com/photo-1503387762-592deb58ef4e?w=600&q=70'},
    {id:'c2',titulo:'Presupuestos y Precios Unitarios de Obra',categoria:'Costos y Presupuestos',nivel:'Básico',clases:6,dripDias:0,desc:'Aprende a integrar precios unitarios y presupuestar obra.',img:'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=600&q=70'},
    {id:'c3',titulo:'AutoCAD para Planos Arquitectónicos',categoria:'Diseño CAD',nivel:'Básico',clases:10,dripDias:8,desc:'Domina AutoCAD para dibujo arquitectónico profesional.',img:'https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=600&q=70'},
    {id:'c4',titulo:'Instalaciones Hidrosanitarias',categoria:'Instalaciones',nivel:'Intermedio',clases:7,dripDias:21,desc:'Diseño de redes hidráulicas y sanitarias en edificaciones.',img:'https://images.unsplash.com/photo-1607400201889-565b1ee75f8e?w=600&q=70'},
    {id:'c5',titulo:'Topografía Aplicada a la Construcción',categoria:'Topografía',nivel:'Intermedio',clases:9,dripDias:34,desc:'Levantamientos, nivelación y trazo de obra.',img:'https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=600&q=70'},
    {id:'c6',titulo:'Construcción Sustentable y Certificación LEED',categoria:'Sustentabilidad',nivel:'Avanzado',clases:8,dripDias:47,desc:'Criterios de edificación sustentable y certificación.',img:'https://images.unsplash.com/photo-1518005020951-eccb494ad742?w=600&q=70'},
  ],
  webinars:[],
  noticias:[
    {titulo:'Nuevas Normas Técnicas Complementarias entran en vigor',fuente:'CMIC',resumen:'Actualización de los requisitos de diseño estructural para edificaciones en zonas sísmicas.',fecha:'30/5/2026',img:'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=400&q=70',url:'#'},
    {titulo:'El sector construcción crece en el primer trimestre de 2026',fuente:'INEGI',resumen:'La industria de la construcción registró un repunte impulsado por obra pública e infraestructura.',fecha:'30/5/2026',img:'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=400&q=70',url:'#'},
    {titulo:'Tendencias en materiales sustentables para 2026',fuente:'Obras Web',resumen:'Concreto de bajo carbono y madera estructural ganan terreno en proyectos mexicanos.',fecha:'29/5/2026',img:'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&q=70',url:'#'},
  ],
  material:[],
  foro:[
    {titulo:'¿Qué software usan para presupuestar?',texto:'Estoy entre Opus y Neodata, ¿cuál recomiendan para obra residencial?',autor:'Arq. Demo',tag:'Costos',fecha:'14/5/2026',vistas:12,likes:3},
  ],
  progresos:{c1:35,c2:0}
};
