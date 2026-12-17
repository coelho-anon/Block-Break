/* Fruit Break — ranking (acesso ao servidor + tela cheia de ranking).
   Todo acesso ao Supabase passa por funções (RPC) validadas no servidor; este arquivo não escreve direto em tabela.
   Uso: FruitBreakRanking.init({url,key,getId,setId,uuid,getName,setName,validateName,fmt,esc,onPlay})
        FruitBreakRanking.submitScore({score,matchId,events}) -> {ok,improved,score,rank,total,nickname}
        FruitBreakRanking.getRanking(force) / getRivals(target,nickname) / flushPending() / open() / close() */
(()=>{
'use strict';
let cfg=null,cache=null,lastFocus=null;
const CACHE_MS=20000,PEND_KEY='frutinhas-pending',SEC_KEY='frutinhas-secret';
const AV=['#ffb300','#9b6bff','#ff5d7d','#2fbf71','#ff8a2a','#2aa8ff'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hex=n=>{const a=new Uint8Array(n);(self.crypto||{}).getRandomValues?crypto.getRandomValues(a):a.forEach((_,i)=>a[i]=Math.random()*256);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('')};
let memSecret='';
function secret(){let s=null;try{s=localStorage.getItem(SEC_KEY)}catch(e){}if(!s||s.length<32){s=memSecret||hex(32);try{localStorage.setItem(SEC_KEY,s)}catch(e){memSecret=s}}return s}
function rotateSecret(){memSecret='';try{localStorage.removeItem(SEC_KEY)}catch(e){}return secret()}
const hue=n=>{let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))>>>0;return AV[h%AV.length]};
const ini=n=>(String(n||'?').trim()[0]||'?').toUpperCase();

/* ---------- servidor ---------- */
async function rpc(name,args,ms=10000){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{
    const r=await fetch(cfg.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.key,Authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:c.signal});
    if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;e.code=r.status===404?'no_function':'http';try{const j=await r.json();if(j&&j.code==='PGRST202')e.code='no_function'}catch(_){ }throw e}
    return await r.json();
  }finally{clearTimeout(t)}
}
const SECS=()=>(cfg&&cfg.seconds)||60,CAP=300000;       // CAP: mesmo teto do servidor (bb_submit_score)
function cleanEvents(ev){
  const maxT=SECS()+1;
  let a=(Array.isArray(ev)?ev:[]).map(e=>({t:Math.round(Math.max(0,Math.min(maxT,Number(e.t)||0))*100)/100,s:Math.max(0,Math.round(Number(e.s)||0))}));
  if(a.length>500){const keep=[a[0]],step=(a.length-2)/497;for(let i=1;i<=497;i++)keep.push(a[Math.round(i*step)]);keep.push(a[a.length-1]);a=keep}
  return a;
}
const offlineErr=()=>{const e=new Error('offline');e.code='offline';return e};
async function submitScore({score,matchId,events}){
  if(!(score>=0&&score<=CAP)){const e=new Error('bad_score');e.code='bad_score';throw e}
  if(navigator.onLine===false)throw offlineErr();
  const call=()=>rpc('bb_submit_score',{p_player_id:cfg.getId(),p_secret:secret(),p_nickname:cfg.getName(),p_score:Math.round(score),p_match_id:matchId,p_events:cleanEvents(events),p_duration:SECS()});
  let res=await call();
  if(!res.ok&&res.error==='not_owner'){cfg.setId(cfg.uuid());rotateSecret();res=await call()}   // o id antigo foi "assumido" por outro aparelho: recomeça como jogador novo
  if(!res.ok&&res.error==='conflict'){await sleep(400);res=await call()}
  if(!res.ok){const e=new Error(res.error||'erro');e.code=res.error||'erro';throw e}
  cache=null;return res;
}

/* ---------- cópia em disco do ranking e dos rivais (para jogar sem internet) ---------- */
const RK_KEY='frutinhas-rk-cache',RV_KEY='frutinhas-rv-cache';
function cyrb53(str,seed=0){let h1=0xdeadbeef^seed,h2=0x41c6ce57^seed;for(let i=0,ch;i<str.length;i++){ch=str.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(4294967296*(2097151&h2)+(h1>>>0)).toString(36)}
const who=()=>cyrb53(String(cfg.getId()));
function diskGet(key){try{const o=JSON.parse(localStorage.getItem(key)||'null');return o&&o.who===who()?o:null}catch(e){return null}}
function diskSet(key,val){try{localStorage.setItem(key,JSON.stringify({who:who(),at:Date.now(),val}))}catch(e){}}
const fromDisk=()=>{const o=diskGet(RK_KEY);return o?{...o.val,_cached:true,_at:o.at}:null};
async function getRanking(force,ms){
  if(!force&&cache&&Date.now()-cache.at<CACHE_MS)return cache.data;
  if(navigator.onLine===false){const d=fromDisk();if(d)return d;throw offlineErr()}
  try{const data=await rpc(SECS()===30?'bb_get_ranking':'bb_get_ranking_v2',{p_player_id:cfg.getId(),p_limit:100,...(SECS()===30?{}:{p_duration:SECS()})},ms);cache={at:Date.now(),data};diskSet(RK_KEY,data);return data}
  catch(e){if(e.code==='no_function')throw e;const d=fromDisk();if(d)return d;throw e}
}

/* Rivais para jogar sem internet: só jogadores reais. Cada vez que a lista chega do servidor, ela é somada à cópia
   guardada no aparelho (até 40 rivais, os mais recentes primeiro). Sem internet o jogo escolhe entre eles; se não houver
   nenhum guardado, a partida segue sem rival (não existem bots). */
const rk=r=>String(r.id||r.nickname);
function saveRivals(list){
  const o=diskGet(RV_KEY),old=o&&Array.isArray(o.val)?o.val:[],seen=new Set(),out=[];
  for(const r of list.concat(old)){if(!r||!r.nickname||!Array.isArray(r.score_events))continue;const k=rk(r);if(seen.has(k))continue;seen.add(k);out.push(r);if(out.length>=40)break}
  diskSet(RV_KEY,out);
}
async function getRivals(target,nickname,ms){
  const offline=()=>{const o=diskGet(RV_KEY);const list=o&&Array.isArray(o.val)?o.val:[];
    if(nickname){const f=list.find(r=>r.nickname===nickname);return f?[{...f,offline:true}]:[]}
    return list.slice().sort((a,b)=>Math.abs((a.score||0)-target)-Math.abs((b.score||0)-target)).slice(0,12).map(r=>({...r,offline:true}))};
  if(navigator.onLine===false)return offline();
  try{const list=await rpc(SECS()===30?'bb_get_rivals':'bb_get_rivals_v2',{p_player_id:cfg.getId(),p_target:Math.round(target||0),p_nickname:nickname||null,p_limit:12,...(SECS()===30?{}:{p_duration:SECS()})},ms);if(list&&list.length)saveRivals(list);return list}
  catch(e){if(e.code==='no_function')throw e;return offline()}
}
async function rename(nick){
  if(navigator.onLine===false)throw offlineErr();
  const res=await rpc('bb_rename',{p_player_id:cfg.getId(),p_secret:secret(),p_nickname:nick});
  if(!res.ok){const e=new Error(res.error||'erro');e.code=res.error||'erro';throw e}
  cache=null;return res;
}

/* ---------- partida guardada (sem internet / falha) ----------
   Só a MELHOR partida pendente fica guardada, assinada com a chave deste aparelho: editar o localStorage na mão
   invalida a assinatura e a partida é descartada. O servidor continua conferindo tudo quando ela for enviada. */
const PERMANENT={bad_identity:1,bad_nickname:1,bad_score:1,bad_match:1,bad_events:1};
const signRun=r=>cyrb53([secret(),r.matchId,Math.round(r.score),JSON.stringify(cleanEvents(r.events))].join('|'));
function readPending(){try{return JSON.parse(localStorage.getItem(PEND_KEY)||'null')}catch(e){return null}}
function savePending(run){
  try{
    const old=readPending();
    if(old&&old.sig===signRun(old)&&old.matchId!==run.matchId&&Number(old.score)>=Number(run.score))return;   // já há uma partida melhor guardada
    const p={matchId:run.matchId,score:Math.round(run.score),events:cleanEvents(run.events),name:cfg.getName(),at:Date.now()};p.sig=signRun(p);
    localStorage.setItem(PEND_KEY,JSON.stringify(p));
  }catch(e){}
}
function clearPending(){try{localStorage.removeItem(PEND_KEY)}catch(e){}}
async function flushPending(){
  const p=readPending();
  if(!p||!p.matchId||Date.now()-p.at>7*864e5||!(p.score>=0&&p.score<=CAP)||p.sig!==signRun(p)){if(p)clearPending();return null}
  if(navigator.onLine===false)return null;
  try{const res=await submitScore(p);clearPending();window.dispatchEvent(new CustomEvent('fruitbreak:synced',{detail:res}));return res}
  catch(e){if(PERMANENT[e.code])clearPending();throw e}
}

/* ---------- tela ---------- */
const CSS=`
#rankScreen{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;background:var(--bg);color:var(--tx);font-family:inherit;padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
#rankScreen.show{display:flex;animation:rk-in .22s ease-out}
@keyframes rk-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#rankScreen.show{animation:none}}
.rk-head{flex:none;display:flex;align-items:center;gap:8px;padding:10px 12px 8px}
.rk-ibtn{flex:none;width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;border-radius:14px;background:var(--track);color:var(--tx);box-shadow:0 3px 0 rgba(0,0,0,.12);cursor:pointer;touch-action:manipulation}
.rk-ibtn:active{transform:translateY(2px);box-shadow:none}
.rk-ibtn:focus-visible,.rk-btn:focus-visible,.rk-pin:focus-visible,.rk-edit:focus-visible{outline:3px solid #1cb0f6;outline-offset:2px}
.rk-ibtn svg{width:22px;height:22px}
.rk-ibtn.spin svg{animation:rk-spin .8s linear infinite}
@keyframes rk-spin{to{transform:rotate(360deg)}}
.rk-title{flex:1;min-width:0;text-align:center;font-size:21px;font-weight:900;letter-spacing:.3px}
.rk-title small{display:block;font-size:12px;font-weight:800;color:var(--mut);letter-spacing:0}
.rk-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:4px 12px calc(28px + env(safe-area-inset-bottom));scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){.rk-scroll{scroll-behavior:auto}}
.rk-wrap{max-width:560px;margin:0 auto}
/* cartão do jogador */
.rk-hero{position:relative;overflow:hidden;margin:2px 0 14px;padding:14px;border-radius:22px;color:#fff;background:linear-gradient(150deg,#1d3a82,#2f6be0 60%,#3fa6ff);box-shadow:0 5px 0 #17408f}
.rk-hero:after{content:"";position:absolute;right:-30px;top:-40px;width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,.1)}
.rk-hero-top{position:relative;z-index:1;display:flex;align-items:center;gap:12px}
.rk-av{flex:none;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;font-weight:900;font-size:24px;color:#fff;border:3px solid rgba(255,255,255,.85);text-shadow:0 1px 3px rgba(0,0,0,.3)}
.rk-av.sm{width:34px;height:34px;font-size:16px;border-width:2px}
.rk-hero-id{flex:1;min-width:0}
.rk-hero-name{display:flex;align-items:center;gap:6px;font-size:19px;font-weight:900;min-width:0}
.rk-hero-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rk-edit{flex:none;width:30px;height:30px;display:grid;place-items:center;padding:0;border:0;box-shadow:none;border-radius:10px;background:rgba(255,255,255,.18);color:#fff;cursor:pointer}
.rk-edit svg{width:16px;height:16px}
.rk-hero-sub{font-size:13px;font-weight:800;opacity:.9}
.rk-hero-rank{flex:none;text-align:right;line-height:1}
.rk-hero-rank b{display:block;font-size:34px;font-weight:900;text-shadow:0 3px 0 rgba(0,0,0,.2)}
.rk-hero-rank small{font-size:12px;font-weight:800;opacity:.9}
.rk-goal{position:relative;z-index:1;margin-top:12px;padding-top:10px;border-top:2px solid rgba(255,255,255,.18);font-size:14px;font-weight:800}
.rk-bar{margin-top:7px;height:9px;border-radius:9px;background:rgba(0,0,0,.25);overflow:hidden}
.rk-bar i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#ffe066,#ffb300)}
.rk-chips{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rk-chip{font-size:12px;font-weight:900;padding:5px 9px;border-radius:99px;background:rgba(255,255,255,.18)}
.rk-hero.empty{background:linear-gradient(150deg,#2b3a67,#3d5aa8)}
.rk-hero.empty p{position:relative;z-index:1;margin:0 0 10px;font-size:15px;font-weight:800}
.rk-edit-row{display:flex;gap:6px;align-items:center;margin-top:2px}
.rk-edit-row input{flex:1;min-width:0;margin:0;padding:8px 10px;font-size:16px;border-radius:12px}
.rk-edit-row button{flex:none;width:40px;height:40px;border:0;box-shadow:none;border-radius:12px;font-weight:900;font-size:18px;cursor:pointer}
.rk-edit-ok{background:#58cc02;color:#fff}.rk-edit-no{background:rgba(255,255,255,.22);color:#fff}
.rk-err{position:relative;z-index:1;min-height:0;margin-top:6px;font-size:12px;font-weight:800;color:#ffd0d0}
.rk-btn{position:relative;z-index:1;width:100%;padding:12px;border:0;border-radius:14px;background:linear-gradient(135deg,#ffd45a,#ffb300);color:#513000;box-shadow:0 4px 0 #a96b08;font:inherit;font-size:15px;font-weight:900;cursor:pointer;touch-action:manipulation}
.rk-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #a96b08}
.rk-btn.ghost{margin-top:10px;background:rgba(255,255,255,.18);color:#fff;box-shadow:none}
/* pódio */
.rk-podium{display:grid;grid-template-columns:1fr 1.12fr 1fr;gap:8px;align-items:end;margin:6px 0 12px}
.rk-pod{display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center}
.rk-pod .rk-av{width:56px;height:56px;font-size:25px}
.rk-pod.p1 .rk-av{width:68px;height:68px;font-size:30px;border-color:#ffd24a;box-shadow:0 0 0 3px rgba(255,210,74,.35),0 0 22px rgba(255,200,60,.65)}
.rk-crown{width:30px;height:20px;margin-bottom:-4px;filter:drop-shadow(0 2px 4px rgba(255,190,40,.7))}
.rk-pod .nm{max-width:100%;margin-top:6px;font-size:14px;font-weight:900;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rk-pod .sc{font-size:13px;font-weight:900;color:#2f9d00;font-variant-numeric:tabular-nums}
.rk-pod .st{width:100%;margin-top:6px;display:grid;place-items:start center;padding-top:8px;border-radius:14px 14px 0 0;font-size:26px;font-weight:900;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.25)}
.rk-pod.p1 .st{height:84px;background:linear-gradient(180deg,#ffd24a,#e8a40c)}
.rk-pod.p2 .st{height:62px;background:linear-gradient(180deg,#cfd8e3,#97a6b9)}
.rk-pod.p3 .st{height:48px;background:linear-gradient(180deg,#e0a06a,#b8743a)}
.rk-pod.me .nm{color:#1cb0f6}
.rk-pod.me .rk-av{box-shadow:0 0 0 3px #1cb0f6}
/* lista */
.rk-list{list-style:none;margin:0;padding:0}
.rk-row{display:flex;align-items:center;gap:10px;padding:8px 10px;margin-bottom:6px;border-radius:16px;background:var(--track);font-size:15px;font-weight:800}
.rk-row .pos{flex:none;width:2.4em;text-align:center;color:var(--mut);font-weight:900;font-variant-numeric:tabular-nums}
.rk-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rk-row .sc{flex:none;color:#2f9d00;font-weight:900;font-variant-numeric:tabular-nums}
.rk-row.me{background:rgba(28,176,246,.16);box-shadow:inset 0 0 0 2px #1cb0f6}
.rk-row.me .nm{color:#1cb0f6}
.rk-offline{margin:0 0 10px;padding:9px 12px;border-radius:14px;background:rgba(255,179,0,.16);box-shadow:inset 0 0 0 2px rgba(255,179,0,.5);font-size:13px;font-weight:800}
.rk-gap{margin:4px 0 10px;text-align:center;color:var(--mut);font-size:12px;font-weight:900;letter-spacing:1px}
.rk-sect{margin:14px 4px 8px;font-size:12px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:var(--mut)}
.rk-msg{padding:34px 12px;text-align:center;color:var(--mut);font-weight:800}
.rk-msg button{margin-top:12px;max-width:260px}
.rk-skel{height:46px;margin-bottom:6px;border-radius:16px;background:var(--track);animation:rk-pulse 1.1s ease-in-out infinite}
@keyframes rk-pulse{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){.rk-skel{animation:none}}
/* barra fixa com a sua posição quando você sai da tela */
.rk-pin{position:absolute;left:12px;right:12px;display:none;align-items:center;gap:10px;max-width:536px;margin:0 auto;padding:9px 12px;border:0;border-radius:16px;background:#1d6fe0;color:#fff;box-shadow:0 5px 0 #144f9e,0 8px 22px rgba(0,0,0,.28);font:inherit;font-size:15px;font-weight:900;cursor:pointer;text-align:left;touch-action:manipulation}
.rk-pin.show{display:flex}
.rk-pin.up{top:calc(70px + env(safe-area-inset-top))}
.rk-pin.down{bottom:calc(14px + env(safe-area-inset-bottom))}
.rk-pin .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rk-pin svg{flex:none;width:18px;height:18px}
`;
let el=null,io=null,state={data:null,loading:false,error:'',editing:false,editErr:''};
const $=(s)=>el.querySelector(s);
const IC={
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/></svg>',
  crown:'<svg class="rk-crown" viewBox="0 0 46 30"><path fill="#ffc933" d="M3 26L1 6l13 10L23 1l9 15L45 6l-2 20z"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>'
};
function build(){
  if(el)return;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  el=document.createElement('div');el.id='rankScreen';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','rkTitle');
  el.innerHTML='<div class="rk-head"><button type="button" class="rk-ibtn" id="rkBack" aria-label="Voltar">'+IC.back+'</button><div class="rk-title" id="rkTitle">Ranking global<small id="rkSub"></small></div><button type="button" class="rk-ibtn" id="rkRefresh" aria-label="Atualizar ranking">'+IC.refresh+'</button></div><div class="rk-scroll" id="rkScroll"><div class="rk-wrap" id="rkBody"></div></div><button type="button" class="rk-pin" id="rkPin"></button>';
  document.body.appendChild(el);
  $('#rkBack').onclick=close;$('#rkRefresh').onclick=()=>load(true);
  // Esc fecha só o ranking (mesmo que o foco tenha se perdido) e não chega ao resto do jogo
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()){e.stopImmediatePropagation();e.preventDefault();close()}},true);
}
function ago(t){const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?'há '+m+' min':m<1440?'há '+Math.round(m/60)+' h':'há '+Math.round(m/1440)+' dia(s)'}
const fmt=n=>cfg.fmt(n),pts=n=>fmt(n)+(Number(n)===1?' pt':' pts');
function avatar(name,cls=''){return '<span class="rk-av '+cls+'" style="background:'+hue(name)+'" aria-hidden="true">'+cfg.esc(ini(name))+'</span>'}
function allRows(d){const m=new Map();(d.top||[]).concat(d.around||[]).forEach(r=>m.set(r.rank,r));return m}
function hero(d){
  const me=d.me,name=cfg.getName();
  if(!me){
    return '<div class="rk-hero empty"><p>'+(d.total?'Você ainda não está no ranking.':'Ninguém no ranking ainda. Seja o primeiro!')+'<br>Jogue uma partida ranqueada para entrar.</p><button type="button" class="rk-btn" id="rkPlay">Jogar ranqueado</button></div>';
  }
  const rows=allRows(d),above=rows.get(me.rank-1),below=rows.get(me.rank+1);
  let goal='';
  if(me.rank===1){goal='<div class="rk-goal">👑 Você é o número 1!'+(below?' Vantagem de <b>'+pts(me.score-below.score)+'</b> sobre '+cfg.esc(below.nickname)+'.':'')+'</div>'}
  else if(above){const gap=Math.max(1,above.score-me.score+1),pct=Math.max(4,Math.min(100,me.score/Math.max(1,above.score)*100));goal='<div class="rk-goal">'+(gap===1?'Falta':'Faltam')+' <b>'+pts(gap)+'</b> para passar <b>'+cfg.esc(above.nickname)+'</b> (#'+above.rank+')<div class="rk-bar"><i style="width:'+pct+'%"></i></div></div>'}
  const top=Math.max(1,Math.ceil(me.rank/Math.max(1,d.total)*100));
  const chips='<div class="rk-chips">'+(d.total>=10&&me.rank>3&&top<=75?'<span class="rk-chip">Top '+top+'%</span>':'')+'<span class="rk-chip">'+d.total+' jogador'+(d.total===1?'':'es')+'</span></div>';
  const nameRow=state.editing
    ?'<div class="rk-edit-row"><input id="rkNameIn" maxlength="12" autocomplete="off" aria-label="Novo nome" value="'+cfg.esc(name||me.nickname)+'"><button type="button" class="rk-edit-ok" id="rkNameOk" aria-label="Salvar nome">✓</button><button type="button" class="rk-edit-no" id="rkNameNo" aria-label="Cancelar">✕</button></div><div class="rk-err" id="rkNameErr">'+cfg.esc(state.editErr)+'</div>'
    :'<div class="rk-hero-name"><span>'+cfg.esc(me.nickname)+'</span><button type="button" class="rk-edit" id="rkEdit" aria-label="Trocar nome">'+IC.edit+'</button></div><div class="rk-hero-sub">Recorde: <b>'+fmt(me.score)+'</b></div>';
  const goto=me.rank>8?'<button type="button" class="rk-btn ghost" id="rkGoto">Ir para minha posição</button>':'';
  return '<div class="rk-hero"><div class="rk-hero-top">'+avatar(me.nickname)+'<div class="rk-hero-id">'+nameRow+'</div><div class="rk-hero-rank"><b>#'+me.rank+'</b><small>de '+d.total+'</small></div></div>'+goal+chips+goto+'</div>';
}
function podium(top){
  const by=n=>top.find(r=>r.rank===n);
  const slot=(n)=>{const r=by(n);if(!r)return '<div></div>';return '<div class="rk-pod p'+n+(r.me?' me':'')+'">'+(n===1?IC.crown:'')+avatar(r.nickname)+'<div class="nm">'+cfg.esc(r.nickname)+'</div><div class="sc">'+fmt(r.score)+'</div><div class="st">'+n+'</div></div>'};
  return '<div class="rk-podium" aria-label="Pódio">'+slot(2)+slot(1)+slot(3)+'</div>';
}
const row=r=>'<li class="rk-row'+(r.me?' me':'')+'"'+(r.me?' id="rkMeRow"':'')+'><span class="pos">'+r.rank+'</span>'+avatar(r.nickname,'sm')+'<span class="nm">'+cfg.esc(r.nickname)+(r.me?' <small>(você)</small>':'')+'</span><span class="sc">'+fmt(r.score)+'</span></li>';
function render(){
  const body=$('#rkBody'),d=state.data;
  $('#rkSub').textContent=d?(d.total+' jogador'+(d.total===1?'':'es')):'';
  if(!d){
    body.innerHTML=state.error?'<div class="rk-msg">'+cfg.esc(state.error)+'<br><button type="button" class="rk-btn" id="rkRetry">Tentar de novo</button></div>':'<div class="rk-skel" style="height:120px"></div><div class="rk-skel"></div><div class="rk-skel"></div><div class="rk-skel"></div><div class="rk-skel"></div>';
    const rt=$('#rkRetry');if(rt)rt.onclick=()=>load(true);
    watchMe();return;
  }
  let h=(d._cached?'<div class="rk-offline">📴 Sem conexão. Mostrando o ranking salvo '+ago(d._at)+'.</div>':'')+hero(d);
  if(d.total===0){body.innerHTML=h;bind();watchMe();return}
  const top=d.top||[];
  h+=podium(top);
  const rest=top.filter(r=>r.rank>3);
  if(rest.length)h+='<ol class="rk-list" aria-label="Classificação">'+rest.map(row).join('')+'</ol>';
  if(d.around&&d.around.length){
    const first=d.around[0].rank,lastTop=top.length?top[top.length-1].rank:0;
    if(first>lastTop+1)h+='<div class="rk-gap">⋯ '+(first-lastTop-1)+' posições ⋯</div>';
    h+='<div class="rk-sect">Perto de você</div><ol class="rk-list">'+d.around.map(row).join('')+'</ol>';
  }
  body.innerHTML=h;bind();watchMe();
}
function bind(){
  const g=s=>$(s);
  if(g('#rkPlay'))g('#rkPlay').onclick=()=>{close();cfg.onPlay&&cfg.onPlay()};
  if(g('#rkGoto'))g('#rkGoto').onclick=()=>{const m=$('#rkMeRow');if(m)m.scrollIntoView({block:'center'})};
  if(g('#rkEdit'))g('#rkEdit').onclick=()=>{state.editing=true;state.editErr='';render();const i=$('#rkNameIn');if(i){i.focus();i.select()}};
  if(g('#rkNameNo'))g('#rkNameNo').onclick=()=>{state.editing=false;render()};
  if(g('#rkNameOk'))g('#rkNameOk').onclick=saveName;
  if(g('#rkNameIn'))g('#rkNameIn').onkeydown=e=>{if(e.key==='Enter')saveName();else if(e.key==='Escape'){e.stopPropagation();state.editing=false;render()}};
}
async function saveName(){
  const v=($('#rkNameIn').value||'').trim(),err=cfg.validateName?cfg.validateName(v):'';
  if(err){state.editErr=err;$('#rkNameErr').textContent=err;return}
  const ok=$('#rkNameOk');ok.disabled=true;
  try{await rename(v);cfg.setName(v);state.editing=false;await load(true);$('#rkBack').focus()}
  catch(e){state.editErr=e.code==='offline'?'Sem conexão. Troque o nome quando estiver online.':e.code==='bad_nickname'?'Esse nome não é permitido.':e.code==='no_function'?'Servidor ainda não atualizado.':'Não foi possível salvar. Tente de novo.';ok.disabled=false;$('#rkNameErr').textContent=state.editErr}
}
/* mostra a barra fixa "#N Você" quando a sua linha sai da tela */
function watchMe(){
  if(io){io.disconnect();io=null}
  const pin=$('#rkPin'),m=$('#rkMeRow'),d=state.data;
  pin.className='rk-pin';
  if(!m||!d||!d.me)return;
  const base='<b>#'+d.me.rank+'</b><span class="nm">'+cfg.esc(d.me.nickname)+' (você)</span><b>'+fmt(d.me.score)+'</b>';
  pin.innerHTML=base;
  pin.onclick=()=>m.scrollIntoView({block:'center'});
  io=new IntersectionObserver(([e])=>{
    if(e.isIntersecting){pin.classList.remove('show');return}
    const above=e.boundingClientRect.top<(e.rootBounds?e.rootBounds.top:0);
    pin.className='rk-pin show '+(above?'up':'down');
    pin.innerHTML=base+(above?IC.up:IC.down);
  },{root:$('#rkScroll'),threshold:.6});
  io.observe(m);
}
async function load(force){
  if(state.loading)return;state.loading=true;state.error='';
  const rb=$('#rkRefresh');rb.classList.add('spin');
  if(!state.data)render();
  try{
    try{await flushPending()}catch(_){ }
    state.data=await getRanking(force);
  }catch(e){
    state.error=e.code==='no_function'?'O servidor do jogo ainda não foi atualizado. Avise o administrador.':(e.code==='offline'||navigator.onLine===false)?'Sem conexão. Conecte-se para ver o ranking global.':'Não foi possível carregar o ranking agora.';
    if(!state.data)state.data=null;
  }finally{state.loading=false;rb.classList.remove('spin')}
  render();
}
function open(){
  if(!cfg)return;build();
  lastFocus=document.activeElement;
  state.editing=false;state.editErr='';
  el.classList.add('show');$('#rkBack').focus();window.dispatchEvent(new Event('fruitbreak:rank-toggle'));
  state.data=cache?cache.data:null;render();load(!cache||Date.now()-cache.at>CACHE_MS);
}
function close(){
  if(!el||!el.classList.contains('show'))return;
  el.classList.remove('show');window.dispatchEvent(new Event('fruitbreak:rank-toggle'));if(io){io.disconnect();io=null}
  if(lastFocus&&lastFocus.focus)try{lastFocus.focus()}catch(e){}
}
const isOpen=()=>!!el&&el.classList.contains('show');
window.addEventListener('online',()=>{if(cfg)flushPending().catch(()=>{})});
window.FruitBreakRanking={init(c){cfg=c},submitScore,getRanking,getRivals,flushPending,savePending,clearPending,rename,open,close,isOpen,secret};
})();
