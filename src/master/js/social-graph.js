/* SOUSA Sphere — botoes sociais sempre visiveis: Seguir, amizade, metricas. */
(function () {
  var q = new URLSearchParams(location.search);
  try { q = new URLSearchParams(window.parent.location.search); } catch (e) {}
  var viewedHandle = /^[A-Za-z0-9_.-]{1,64}$/.test(q.get('u') || '') ? q.get('u') : null; var currentUser = null; var handle = viewedHandle;
  function send(m) { m.payload = { handle: viewedHandle, viewedHandle: viewedHandle, currentUser: currentUser }; window.parent.postMessage(m, window.location.origin); }
  function bar() { if (!viewedHandle) return;
    if (!document.body || document.getElementById('sousa-social-graph')) return;
    var el = document.createElement('div');
    el.id = 'sousa-social-graph';
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:12px;border:1px solid #FFD700;border-radius:16px;background:rgba(10,22,66,.96);color:#fff;font:600 14px system-ui;box-shadow:0 8px 32px rgba(0,0,0,.45)';
    el.innerHTML = '<strong>@' + handle + '</strong>' +
      '<span id="ssg-metrics">Seguidores — · Seguindo — · Amigos — · Visualizacoes —</span>' +
      '<button id="ssg-follow" style="background:#FFD700;color:#0A1642;border:0;border-radius:999px;padding:9px 18px;font-weight:800;cursor:pointer">Seguir</button>' +
      '<button id="ssg-friend" style="background:#fff;color:#0A1642;border:0;border-radius:999px;padding:9px 18px;font-weight:800;cursor:pointer">Adicionar amigo</button>' +
      '<span id="ssg-status"></span>';
    document.body.appendChild(el);
    var st = document.getElementById('ssg-status');
    document.getElementById('ssg-follow').onclick = function () { send({ type: 'follow-request' }); st.textContent = 'Seguindo…'; };
    document.getElementById('ssg-friend').onclick = function () { send({ type: 'friend-request' }); st.textContent = 'Solicitacao enviada…'; };
    send({ type: 'profile-view' });
    send({ type: 'profile-metrics' }); var __mt = setInterval(function () { var e = document.getElementById('ssg-metrics'); if (e && e.textContent.indexOf('—') === -1) { clearInterval(__mt); return; } send({ type: 'profile-metrics' }); }, 4000);
  }
  window.addEventListener('message', function (ev) { if (ev.source !== window.parent || ev.origin !== window.location.origin) return;
    var d = ev.data || {};
    if (d.type === 'profile-metrics-result' && d.metrics) {
      var m = d.metrics, el = document.getElementById('ssg-metrics'); try { Object.keys(sessionStorage).filter(function (k) { return k.indexOf('sousa:metrics:') === 0 && k !== 'sousa:metrics:' + (m.id || m.uid || viewedHandle); }).forEach(function (k) { sessionStorage.removeItem(k); }); sessionStorage.setItem('sousa:metrics:' + (m.id || m.uid || viewedHandle), JSON.stringify(m)); } catch (e) {} window.__sousaFollowers=m.followers; window.__sousaMetrics = m;
      if (el) { var f=function(v){return typeof v==='number'?v:'…'}; var meta=typeof m.followers==='number'?' · '+m.followers+'/5.000 · faltam '+Math.max(0,5000-m.followers).toLocaleString('pt-BR'):''; el.textContent='Seguidores '+f(m.followers)+' · Seguindo '+f(m.following)+' · Amigos '+f(m.friends)+' · Visualizacoes '+f(m.views)+meta; var bar=document.getElementById('ssg-social-graph'); if(bar){bar.dataset.handle=d.handle||''; bar.querySelectorAll('#ssg-follow,#ssg-friend').forEach(function(x){x.style.display=d.self?'none':''});} }
    }
    if (d.type === 'friend-request-result' || d.type === 'follow-result') {
      var s = document.getElementById('ssg-status');
      if (s) s.textContent = d.ok ? 'Feito ✓' : 'Entre com sua conta para concluir';
    }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bar); else bar();
  setInterval(bar,10000); setInterval(function(){document.querySelectorAll('a[href*="eliaspereiradesousa77.blogspot.com"]').forEach(function(a){a.target='_blank';a.rel='noopener noreferrer';a.title='Abrir blog Tecnologia Viva em nova aba';});},5000);
})();

window.addEventListener('message',function(ev){var d=ev.data||{};if(d.type==='profile-metrics-result'&&d.self){['ssg-follow','ssg-friend'].forEach(function(id){var b=document.getElementById(id);if(b)b.style.display='none';});var s=document.getElementById('ssg-status');if(s)s.textContent='Seu perfil · online';}});

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-kin'))return;var s=document.createElement('select');s.id='ssg-kin';s.title='Grau de parentesco';s.style.cssText='border-radius:999px;padding:8px;font-weight:700';s.innerHTML='<option value="">Parentesco</option>'+['Filho','Filha','Sobrinho','Sobrinha','Primo','Prima','Pai','Mae','Irmao','Irma','Conjuge','Outro'].map(function(o){return '<option>'+o+'</option>';}).join('');s.onchange=function(){if(s.value)window.parent.postMessage({type:'kinship-set',payload:{handle:(new URLSearchParams(location.search).get('u')||'eliaspereira77'),relation:s.value}}, window.location.origin);};bar.appendChild(s);},2000);

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar)return;var m=document.getElementById('ssg-metrics');if(m&&m.textContent.indexOf('—')>-1)window.parent.postMessage({type:'profile-metrics',payload:{handle:'eliaspereira77'}}, window.location.origin);if(document.getElementById('ssg-sync'))return;function btn(id,label,fn){var b=document.createElement('button');b.id=id;b.textContent=label;b.style.cssText='background:#0A1642;color:#FFD700;border:1px solid #FFD700;border-radius:999px;padding:9px 16px;font-weight:800;cursor:pointer';b.onclick=fn;bar.appendChild(b);}btn('ssg-sync','Sincronizar contatos',function(){window.parent.postMessage({type:'contacts-sync-request'}, window.location.origin);var s=document.getElementById('ssg-status');if(s)s.textContent='Sincronizando contatos autorizados…';});btn('ssg-invite','Convidar',function(){var url='https://eliaspereira77-sudo.github.io/sousa-sphere-app/?u=eliaspereira77';var txt='Venha para a SOUSA Sphere: '+url;if(navigator.share)navigator.share({title:'SOUSA Sphere',text:txt,url:url}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(txt);var s=document.getElementById('ssg-status');if(s)s.textContent='Convite pronto para compartilhar';});},3000);

setInterval(function(){var t=document.body?document.body.textContent:'';if(t.indexOf('Perfil ativo')>-1&&t.indexOf('Elias Pereira')>-1){['ssg-follow','ssg-friend'].forEach(function(id){var b=document.getElementById(id);if(b)b.style.display='none';});var s=document.getElementById('ssg-status');if(s&&!s.textContent)s.textContent='Seu perfil · online';}},2000);

setInterval(function(){var t=document.body?document.body.textContent:'';if(t.indexOf('Fundador #001')>-1&&t.indexOf('Elias Pereira de Sousa')>-1){['ssg-follow','ssg-friend'].forEach(function(id){var b=document.getElementById(id);if(b)b.remove();});var s=document.getElementById('ssg-status');if(s)s.textContent='Seu perfil · ● online';}},5000);

setInterval(function(){var t=document.body?document.body.textContent:'';if(t.indexOf('Elias Pereira de Sousa')>-1&&t.indexOf('Fundador da SOUSA Sphere')>-1){['ssg-follow','ssg-friend'].forEach(function(id){var b=document.getElementById(id);if(b)b.remove();});var s=document.getElementById('ssg-status');if(s)s.textContent='Seu perfil · ● online';}},5000);

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-verify'))return;function vb(id,label,type){var b=document.createElement('button');b.id=id;b.textContent=label;b.style.cssText='background:#fff;color:#0A1642;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer';b.onclick=function(){window.parent.postMessage({type:type}, window.location.origin);var s=document.getElementById('ssg-status');if(s)s.textContent=label+'…';};bar.appendChild(b);}vb('ssg-verify','Confirmar e-mail','verify-email-resend');vb('ssg-whats','Confirmar WhatsApp','verify-whatsapp');},2500);

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-forgot'))return;function ab(id,label,fn){var b=document.createElement('button');b.id=id;b.textContent=label;b.style.cssText='background:#FFD700;color:#0A1642;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer';b.onclick=fn;bar.appendChild(b);}ab('ssg-forgot','Esqueci minha senha',function(){var e=prompt('Digite seu e-mail ou celular para receber link/codigo de recuperacao');if(e)window.parent.postMessage({type:'password-reset',payload:{contact:e}}, window.location.origin);});ab('ssg-signup','Criar conta',function(){window.parent.postMessage({type:'open-signup'}, window.location.origin);});var inp=document.createElement('input');inp.id='ssg-code';inp.placeholder='Digite o codigo recebido';inp.style.cssText='border-radius:999px;padding:8px 12px;border:0';bar.appendChild(inp);ab('ssg-code-ok','Confirmar codigo',function(){window.parent.postMessage({type:'verify-code',payload:{code:inp.value}}, window.location.origin);});},2500);

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-google'))return;bar.style.maxHeight='38vh';bar.style.overflowY='auto';[['ssg-google','Entrar com Google','google'],['ssg-facebook','Entrar com Facebook','facebook'],['ssg-x','Entrar com X','twitter']].forEach(function(x){var b=document.createElement('button');b.id=x[0];b.textContent=x[1];b.style.cssText='background:#fff;color:#0A1642;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer';b.onclick=function(){window.parent.postMessage({type:'social-login',payload:{provider:x[2]}}, window.location.origin);};bar.appendChild(b);});},2500);

setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-ms'))return;var lab=document.createElement('label');lab.style.cssText='color:#fff;font-weight:700';lab.innerHTML='<input type="checkbox" id="ssg-terms"> Aceito os termos';bar.appendChild(lab);var b=document.createElement('button');b.id='ssg-ms';b.textContent='Entrar com Microsoft';b.disabled=true;b.style.cssText='background:#555;color:#fff;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer;opacity:.5';b.onclick=function(){window.parent.postMessage({type:'social-login',payload:{provider:'microsoft'}}, window.location.origin);};bar.appendChild(b);lab.querySelector('input').onchange=function(e){b.disabled=!e.target.checked;b.style.background=e.target.checked?'#00A4EF':'#555';b.style.opacity=e.target.checked?'1':'.5';};},2500);
setInterval(function(){var bar=document.getElementById('sousa-social-graph');if(!bar||document.getElementById('ssg-toggle'))return;var open=false;try{open=localStorage.getItem('ssg-open')==='1';}catch(e){}var t=document.createElement('button');t.id='ssg-toggle';t.style.cssText='background:#FFD700;color:#0A1642;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer;order:-1';function paint(){Array.prototype.forEach.call(bar.children,function(c){if(c.id==='ssg-toggle'||c.id==='ssg-metrics'||c.tagName==='STRONG')c.style.display='';else c.style.display=open?'':'none';});bar.style.maxHeight=open?'38vh':'none';bar.style.overflowY=open?'auto':'visible';t.textContent=open?'✕ Fechar':'☰ Abrir ferramentas';}t.onclick=function(){open=!open;try{localStorage.setItem('ssg-open',open?'1':'0');}catch(e){}paint();};bar.insertBefore(t,bar.firstChild);paint();},5000);
setInterval(function(){var bar=document.getElementById('sousa-social-graph');var t=document.getElementById('ssg-toggle');if(!bar||!t)return;var open=false;try{open=localStorage.getItem('ssg-open')==='1';}catch(e){}Array.prototype.forEach.call(bar.children,function(c){if(c.id==='ssg-toggle'||c.id==='ssg-metrics'||c.tagName==='STRONG')c.style.display='';else c.style.display=open?'':'none';});t.textContent=open?'✕ Fechar':'☰ Abrir ferramentas';},5000);

/* Zero honesto: sem metrica local simulada; so nuvem ou 0. */
(function(){

(function(){
var unread=0;
function paint(){
var b=document.querySelector('button[aria-label="Notifica\u00e7\u00f5es"]');
if(b){var leaf=null;
b.querySelectorAll('*').forEach(function(el){if(!el.children.length&&/^\d+$/.test((el.textContent||'').trim()))leaf=el;});
if(leaf)leaf.textContent=String(unread);
else{var s=document.createElement('span');s.textContent=String(unread);b.appendChild(s);}
b.title='Notifica\u00e7\u00f5es n\u00e3o lidas: '+unread;}
var bar=document.getElementById('sousa-social-graph');
if(bar&&!document.getElementById('ssg-bell')){var x=document.createElement('span');x.id='ssg-bell';bar.appendChild(x);}
var bell=document.getElementById('ssg-bell');
if(bell)bell.textContent='\uD83D\uDD14 '+unread+' n\u00e3o lida(s)';
}
window.addEventListener('message',function(ev){var d=ev.data||{};
if(d.type==='notifications-result'){if(typeof d.unread==='number')unread=d.unread;paint();}});
function ask(){window.parent.postMessage({type:'notifications-request'}, window.location.origin);paint();}
setInterval(ask,5000);ask();
})();

(function(){
function fix(el){var w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),n;
while(n=w.nextNode()){var t=n.nodeValue||'';if(/^\d+$/.test(t.trim())&&/^(Amei|Abra\u00e7o|Inspirador|Brilhante|Aplausos|Messenger)\b/.test((el.textContent||'').trim())){n.nodeValue='0';continue;}
var z=t.replace(/(Amei|Abra\u00e7o|Inspirador|Brilhante|Aplausos|Messenger)\s*\d+/g,'$1 0')
.replace(/[\d.]+(\s+post\(s\))/g,'0$1').replace(/[\d.]+(\s+em alta)/g,'0$1');
if(z!==t)n.nodeValue=z;}}
function z3(){document.querySelectorAll('button').forEach(function(b){
var t=(b.textContent||'').trim();
if(/^(Amei|Abra\u00e7o|Inspirador|Brilhante|Aplausos)\b/.test(t)||/^Messenger\s+\d+$/.test(t)||/post\(s\)/.test(t))fix(b);});
document.querySelectorAll('span,div,small,strong').forEach(function(el){
if(!el.children.length&&/^[\d.]+\s+em alta$/.test((el.textContent||'').trim()))el.textContent='0 em alta';});}
setInterval(z3,5000);z3();
})();

(function(){
var sent=false;
function add(){
var bar=document.getElementById('sousa-social-graph');if(!bar)return;
if(!sent){sent=true;window.parent.postMessage({type:'handle-ensure'}, window.location.origin);}
if(document.getElementById('ssg-handle'))return;
var b=document.createElement('button');b.id='ssg-handle';b.textContent='Trocar @usuario';
b.style.cssText='background:#fff;color:#0A1642;border:0;border-radius:999px;padding:9px 18px;font-weight:800;cursor:pointer';
b.onclick=function(){var h=prompt('Novo @usuario (letras, numeros, . ou _):');
if(h)window.parent.postMessage({type:'handle-change',handle:h}, window.location.origin);};
bar.appendChild(b);
}
window.addEventListener('message',function(ev){var d=ev.data||{};
if(d.type==='handle-result'&&d.handle){var s=document.getElementById('ssg-status');
if(s)s.textContent='Seu @usuario: @'+d.handle;}});
setInterval(add,5000);add();
})();

(function(){
function z2(){
document.querySelectorAll('[aria-label="M\u00e9tricas da publica\u00e7\u00e3o"]').forEach(function(el){el.remove();});
document.querySelectorAll('button,span,div,strong,small').forEach(function(el){
if(el.children.length)return;
var t=(el.textContent||'').trim();
var z=t.replace(/^(Amei|Abra\u00e7o|Inspirador|Brilhante|Aplausos)\s+\d+$/,'$1 0')
.replace(/^Messenger\s+\d+$/,'Messenger 0')
.replace(/^[\d.]+\s+em alta$/,'0 em alta')
.replace(/(\u00b7\s*)[\d.]+(\s+post\(s\))/g,'$10$2')
.replace(/^\d[\d.]*\s*\/\s*5\.000 seguidores.*$/,((window.__sousaFollowers||parseInt(((document.body.textContent.match(/Seguidores (\d+) · Seguindo/)||[])[1]||'0'),10))+' / 5.000 seguidores da meta de conversão · Faltam '+(5000-(window.__sousaFollowers||parseInt(((document.body.textContent.match(/Seguidores (\d+) · Seguindo/)||[])[1]||'0'),10))).toLocaleString('pt-BR')+' para liberar a conversão'));
if(z!==t)el.textContent=z;
});
}
setInterval(z2,5000);z2();
})();
try{localStorage.removeItem('sousa-sphere-social-metrics-v1');}catch(e){}
function zero(){
document.querySelectorAll('.sc-post-metrics-bar,.sc-profile-metrics-strip,#sc-profile-metrics-panel').forEach(function(el){el.remove();});
var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;
while(n=w.nextNode()){
var t=n.nodeValue;if(!t)continue;
var z=t.replace(/\u00b7\s*[\d.]+\s+posts/g,'\u00b7 0 posts')
.replace(/[\d.]+\s+em alta/g,'0 em alta')
.replace(/\b\d[\d.]*\s*\/\s*5\.000 seguidores/g,((window.__sousaFollowers||parseInt(((document.body.textContent.match(/Seguidores (\d+) · Seguindo/)||[])[1]||'0'),10))+' / 5.000 seguidores'))
.replace(/(Amei|Abraco|Abra\u00e7o|Inspirador|Brilhante|Aplausos)\s+\d+/g,'$1 0');
if(z!==t)n.nodeValue=z;
}
}
setInterval(zero,5000);zero();
})();

/* Video persistente: envia video local ao host e recebe video da nuvem. */
(function(){
var sent={};
function api(){return window.SousaSphereAPI||null;}
function sendVideo(post,dataUrl){
  var key=String(post.id)+':'+dataUrl.length;
  if(sent[key])return; sent[key]=1;
  window.parent.postMessage({type:'feed-publish-video',payload:{localId:String(post.id),content:post.content||'Vídeo',mediaDataUrl:dataUrl}}, window.location.origin);
}
function scan(){
  var a=api(); if(!a||!a.state||!Array.isArray(a.state.posts))return;
  a.state.posts.forEach(function(post){
    if(!post||!post.media||post.media.kind!=='video')return;
    var src=post.media.dataUrl||post.media.videoUrl||post.media.url||'';
    if(typeof src!=='string')return;
    if(src.indexOf('data:video')===0){sendVideo(post,src);return;}
    if(src.indexOf('blob:')===0&&!sent[String(post.id)+':blob']){
      sent[String(post.id)+':blob']=1;
      fetch(src).then(function(r){return r.blob();}).then(function(blob){
        var reader=new FileReader();
        reader.onload=function(){sendVideo(post,String(reader.result||''));};
        reader.readAsDataURL(blob);
      }).catch(function(){});
    }
  });
}
window.addEventListener('message',function(ev){
  var d=ev.data||{};
  if(d.type!=='cloud-feed-video'||!Array.isArray(d.posts))return;
  var a=api(); if(!a||!a.state||!Array.isArray(a.state.posts))return;
  var changed=false;
  d.posts.forEach(function(cp){
    if(!cp||!cp.mediaDataUrl)return;
    var existing=null;
    a.state.posts.forEach(function(p){if(String(p.id)===String(cp.localId)||String(p.id)===String(cp.id)||String(p.cloudId||'')===String(cp.id))existing=p;});
    if(existing){
      if(!existing.media||existing.media.kind!=='video'||!existing.media.dataUrl){
        existing.media={kind:'video',dataUrl:cp.mediaDataUrl,videoUrl:''};
        existing.cloudId=cp.id; changed=true;
      }
      return;
    }
    var template=a.state.posts[0]||{};
    var post=Object.assign({},template,{
      id:cp.id,cloudId:cp.id,author:cp.authorName||'SOUSA Sphere',
      authorRole:'Membro',content:cp.content||'Vídeo',
      media:{kind:'video',dataUrl:cp.mediaDataUrl,videoUrl:''},
      likes:cp.likes||0,dislikes:cp.dislikes||0,comments:[]
    });
    a.state.posts.unshift(post); changed=true;
  });
  if(changed&&typeof a.renderFeed==='function')a.renderFeed();
});
setInterval(scan,8000); scan();
})();
