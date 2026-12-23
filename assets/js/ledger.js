/* Libro público · lee la Contabilidad on chain (0x7FdE…34Ab) y pinta los agregados en el lobby.
   Solo lectura, sin wallet. Si el RPC falla, la sección muestra "sin datos" y nunca inventa cifras. */
(function(){
  if(window.Ledger) return;
  var C='0x7FdE85E0bD53208F380980cfE317A9D4982434Ab';
  var RPCS=['https://bsc-dataseed.binance.org','https://bsc-rpc.publicnode.com','https://rpc.ankr.com/bsc'];
  /* selectores keccak precalculados (sin dependencias) */
  var SEL={generadoTotalUSD:'0xcb04d934',operacionesTotal:'0x08ae1492',walletsUnicas:'0x47026b25',
           generadoPorServicio:'0x52717134',operacionesPorServicio:'0xe1000d57',generadoEnMes:'0xbfd60fd0',operacionesEnMes:'0x20476d9b',walletsNuevasEnMes:'0xe010784c'};
  var SERV={swap:'Swap',gridbot:'SwapEngine',mercadotokens:'List Your Token',launchpad:'Launchpad',featuretokens:'Featured spots',terminal:'Terminal',analisis:'Analysis Pass',spot:'Spot',walletshield:'Shield'};
  var HASH={}; /* keccak256(nombre) rellenado abajo */
  function rpc(data){
    var i=0; function go(){ if(i>=RPCS.length) return Promise.reject(new Error('rpc'));
      var u=RPCS[i++]; return fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[{to:C,data:data},'latest']})})
        .then(function(r){return r.json();}).then(function(j){ if(!j||!j.result||j.result==='0x') throw new Error('vacio'); return BigInt(j.result); }).catch(function(){ return go(); }); }
    return go();
  }
  function pad(h){ h=h.replace(/^0x/,''); while(h.length<64) h='0'+h; return h; }
  function usd(b){ var n=Number(b)/1e18; return '$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function num(b){ return Number(b).toLocaleString('en-US'); }
  function mesKey(d){ return d.getUTCFullYear()*100+(d.getUTCMonth()+1); }
  function nomMes(k){ var m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return m[(k%100)-1]+' '+Math.floor(k/100); }
  function txt(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; }
  function pintar(el){
    var tot={}; var ps=['generadoTotalUSD','operacionesTotal','walletsUnicas'].map(function(k){ return rpc(SEL[k]).then(function(v){tot[k]=v;}); });
    Promise.all(ps).then(function(){
      txt('lb-ops',num(tot.operacionesTotal)); txt('lb-wal',num(tot.walletsUnicas)); txt('lb-gen',usd(tot.generadoTotalUSD));
      el.classList.add('lb-ok');
    }).catch(function(){ el.classList.add('lb-err'); ['lb-ops','lb-wal','lb-gen','lb-mes-act'].forEach(function(id){ txt(id,'sin datos'); }); });
    /* por servicio */
    var keys=Object.keys(SERV); var rows=[];
    Promise.all(keys.map(function(k){ return Promise.all([rpc(SEL.generadoPorServicio+HASH[k]),rpc(SEL.operacionesPorServicio+HASH[k])]).then(function(r){ rows.push({k:k,n:SERV[k],g:r[0],o:r[1]}); }).catch(function(){}); })).then(function(){
      rows.sort(function(a,b){ return a.g===b.g?Number(b.o-a.o):(a.g>b.g?-1:1); });
      var max=rows.reduce(function(m,r){ return r.g>m?r.g:m; },0n);
      var h=rows.filter(function(r){ return r.g>0n||r.o>0n; }).map(function(r){ var w=max>0n?Number(r.g*1000n/max)/10:0;
        return '<div class="lb-row"><span class="lb-n">'+r.n+'</span><span class="lb-track"><i style="width:'+w+'%"></i></span><span class="lb-v">'+usd(r.g)+'</span><span class="lb-o">'+num(r.o)+' ops</span></div>'; }).join('');
      var box=document.getElementById('lb-serv'); if(box) box.innerHTML=h||'<div class="lb-row"><span class="lb-n">Sin actividad registrada todavía</span></div>';
    });
    /* últimos 3 meses */
    var d=new Date(), ms=[]; for(var i=0;i<3;i++){ ms.push(mesKey(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-i,1)))); }
    Promise.all(ms.map(function(m){ var hm=pad(m.toString(16)); return Promise.all([rpc(SEL.generadoEnMes+hm),rpc(SEL.operacionesEnMes+hm),rpc(SEL.walletsNuevasEnMes+hm)]).then(function(r){ return {m:m,g:r[0],o:r[1],w:r[2]}; }).catch(function(){ return null; }); })).then(function(rs){
      var box=document.getElementById('lb-mes'); if(!box) return;
      var act=rs[0]; if(act) txt('lb-mes-act',usd(act.g));
      box.innerHTML=rs.filter(Boolean).map(function(r){ return '<div class="lb-m"><b>'+nomMes(r.m)+'</b><span>'+usd(r.g)+'</span><span>'+num(r.o)+' ops</span><span>'+num(r.w)+' new wallets</span></div>'; }).join('');
    });
  }
  /* keccak256 mínimo (para los nombres de servicio). Implementación compacta de Keccak-f[1600]. */
  function keccak256(str){
    var RC=[1n,0x8082n,0x800000000000808an,0x8000000080008000n,0x808bn,0x80000001n,0x8000000080008081n,0x8000000000008009n,0x8an,0x88n,0x80008009n,0x8000000an,0x8000808bn,0x800000000000008bn,0x8000000000008089n,0x8000000000008003n,0x8000000000008002n,0x8000000000000080n,0x800an,0x800000008000000an,0x8000000080008081n,0x8000000000008080n,0x80000001n,0x8000000080008008n];
    var R=[0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14];
    var M=(1n<<64n)-1n; var rot=function(x,n){ n=BigInt(n); return ((x<<n)|(x>>(64n-n)))&M; };
    var S=[]; for(var i=0;i<25;i++) S.push(0n);
    var bytes=new TextEncoder().encode(str); var rate=136; var P=new Uint8Array(Math.ceil((bytes.length+1)/rate)*rate); P.set(bytes); P[bytes.length]^=0x01; P[P.length-1]^=0x80;
    for(var off=0;off<P.length;off+=rate){
      for(var w=0;w<17;w++){ var v=0n; for(var b=7;b>=0;b--) v=(v<<8n)|BigInt(P[off+w*8+b]); S[w]^=v; }
      for(var r=0;r<24;r++){
        var Cc=[]; for(var x=0;x<5;x++) Cc[x]=S[x]^S[x+5]^S[x+10]^S[x+15]^S[x+20];
        for(var x=0;x<5;x++){ var D=Cc[(x+4)%5]^rot(Cc[(x+1)%5],1); for(var y=0;y<25;y+=5) S[y+x]^=D; }
        var B=[]; for(var x=0;x<5;x++) for(var y=0;y<5;y++){ var idx=x+5*y; B[y+5*((2*x+3*y)%5)]=rot(S[idx],R[idx]); }
        for(var y=0;y<25;y+=5) for(var x=0;x<5;x++) S[y+x]=B[y+x]^((~B[y+(x+1)%5])&M&B[y+(x+2)%5]);
        S[0]^=RC[r];
      }
    }
    var out=''; for(var w=0;w<4;w++){ var v=S[w]; for(var b=0;b<8;b++){ out+=((v>>BigInt(8*b))&0xffn).toString(16).padStart(2,'0'); } }
    return out;
  }
  Object.keys(SERV).forEach(function(k){ HASH[k]=keccak256(k); });
  window.Ledger={montar:function(id){ var el=document.getElementById(id); if(!el) return; var go=function(){ pintar(el); };
    if('IntersectionObserver' in window){ var io=new IntersectionObserver(function(es){ if(es.some(function(e){return e.isIntersecting;})){ io.disconnect(); go(); } },{rootMargin:'300px'}); io.observe(el); } else go(); }, keccak256:keccak256};
})();
