/* Menú de clic derecho del lobby: accesos rápidos en vez del menú del navegador. */
(function(){
  if(window.__ctxLobby) return; window.__ctxLobby=true;
  var ITEMS=[['Analysis','/app?abrir=analisis'],['Signals','/signals'],['Spot','/modules/spot/spot'],['Swap','/app?abrir=swap'],['Launchpad','/modules/launchpad/launchpad'],['Terminal','/modules/terminal/terminal'],['Rewards','/rewards'],['Shield','/modules/shield/shield']];
  var css='.ctxm{position:fixed;z-index:99999;min-width:168px;padding:6px;border-radius:12px;background:linear-gradient(155deg,rgba(232,184,75,.5),rgba(232,184,75,.1) 30%,rgba(0,0,0,.5) 65%,rgba(232,184,75,.28));box-shadow:0 18px 40px rgba(0,0,0,.7);opacity:0;transform:scale(.92) translateY(-4px);transform-origin:top left;transition:opacity .16s ease,transform .18s cubic-bezier(.22,.85,.3,1);pointer-events:none;font-family:Inter,system-ui,sans-serif}'
   +'.ctxm::before{content:"";position:absolute;inset:1.5px;border-radius:10.5px;background:linear-gradient(180deg,rgba(14,17,22,.98),rgba(6,8,11,.99))}'
   +'.ctxm.on{opacity:1;transform:none;pointer-events:auto}'
   +'.ctxm a{position:relative;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:8px;color:#e6edf3;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:.01em;transition:background .15s,color .15s}'
   +'.ctxm a::before{content:"";width:5px;height:5px;border-radius:50%;background:#E8B84B;box-shadow:0 0 8px rgba(232,184,75,.8);opacity:.75}'
   +'.ctxm a:hover{background:rgba(232,184,75,.1);color:#f7db8d}'
   +'.ctxm .ctxm-h{position:relative;font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:#E8B84B;padding:6px 12px 5px;opacity:.9}';
  var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);
  var m=document.createElement('nav'); m.className='ctxm'; m.setAttribute('aria-label','Quick access');
  m.innerHTML='<div class="ctxm-h">DecFreedom</div>'+ITEMS.map(function(i){return '<a href="'+i[1]+'">'+i[0]+'</a>';}).join('');
  document.body.appendChild(m);
  function hide(){ m.classList.remove('on'); }
  document.addEventListener('contextmenu',function(e){
    if(!e.target.closest('#pt')) return;   // SOLO en el lobby (#pt). Dentro de secciones/overlays (que se montan fuera de #pt) manda su propio clic derecho.
    if(e.target.closest('input,textarea,[contenteditable="true"]')) return;   // en campos de texto, el menú normal
    e.preventDefault();
    var W=m.offsetWidth||180,H=m.offsetHeight||300;
    var x=Math.min(e.clientX,window.innerWidth-W-8), y=Math.min(e.clientY,window.innerHeight-H-8);
    m.style.left=Math.max(8,x)+'px'; m.style.top=Math.max(8,y)+'px';
    m.classList.remove('on'); void m.offsetWidth; m.classList.add('on');
  });
  document.addEventListener('click',function(e){ if(!m.contains(e.target)) hide(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') hide(); });
  window.addEventListener('scroll',hide,{passive:true}); window.addEventListener('resize',hide);
  document.addEventListener('dragstart',function(e){ if(e.target&&e.target.tagName==='IMG') e.preventDefault(); });
})();
