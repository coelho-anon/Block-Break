/* Fruit Break — narrador nordestino.
   Cada fala tem o áudio em audio-data.js (chave nar_<id>, MP3 em base64) e uma legenda que aparece na tela no tempo certo da voz.
   PARA CORRIGIR UMA LEGENDA: edite só o texto na tabela FALAS (linhas marcadas com "?" são as que a
   transcrição automática deixou em dúvida: vale ouvir e conferir).
   Formato:  ['id', duração em segundos, [[segundo em que a frase começa, 'texto da legenda'], ...]]

   API (usada pelo index.html):
     FruitBreakNarrator.init({ctx, decode, enabled, onSpeak, onEnd})
     FruitBreakNarrator.say('tempo'|'combo'|'absurda', {pool:[números das falas], cool:segundos})
     FruitBreakNarrator.preload() / stop() / reset()
   Prioridade: tempo (3) > jogada absurda (2) > combo (1). Fala de prioridade maior interrompe a menor. */
(()=>{
'use strict';
const FALAS={
 tempo:[
  ['tempo_1',4.78,[[0,"Arrupia, doido!"],[3.35,"Cuida ligeiro, macho!"]]], // ? conferir ouvindo
  ['tempo_2',3.62,[[0,"O tempo tá só num trisquinho, olha!"],[2.15,"Cuida, cuida, cuida, cuida!"]]],
  ['tempo_3',2.09,[[0,"Arrocha, caroço de manga chupada!"]]], // ? conferir ouvindo
  ['tempo_4',8.58,[[0,"Arrupia, doido!"],[3.4,"Cuida ligeiro, macho! O tempo tá só num trisquinho, olha!"],[7.1,"Cuida, cuida, cuida, cuida!"]]], // ? conferir ouvindo
  ['tempo_5',2.14,[[0,"Cuida que chegou a hora da onça beber água!"]]],
  ['tempo_6',2.52,[[0,"Cuida que já tá em tempo de nós ir simbora, doido!"]]], // ? conferir ouvindo
  ['tempo_7',1.09,[[0,"Ligeiro, macho!"]]],
  ['tempo_8',2.92,[[0,"Ligeiro, macho! Tá pensando que nós vai lhe esperar?"]]],
 ],
 combo:[
  ['combo_1',2.19,[[0,"Oxente! Quebrou foi tudo!"]]], // ? conferir ouvindo
  ['combo_2',2.06,[[0,"Eita, fruta arretada!"]]],
  ['combo_3',2.87,[[0,"Vixe, foi fruta pra todo lado!"]]],
  ['combo_4',2.46,[[0,"Mainha, olha esse combo!"]]], // ? conferir ouvindo
  ['combo_5',2.52,[[0,"Ave Maria, que lapada!"]]],
  ['combo_6',1.28,[[0,"Tá só o mel!"]]], // ? conferir ouvindo
  ['combo_7',1.55,[[0,"Deu caldo, visse!"]]],
  ['combo_8',2.63,[[0,"Que jogada da gota serena!"]]],
  ['combo_9',2.14,[[0,"O cabra é bom de fruta!"]]],
  ['combo_10',2.97,[[0,"Isso foi mais bonito que São João!"]]],
  ['combo_11',2.69,[[0,"Segura essa lapada de fruta!"]]],
  ['combo_12',2.74,[[0,"Misericórdia, que estrago!"]]],
  ['combo_13',2.03,[[0,"Foi de rodo, meu patrão!"]]],
  ['combo_14',2.55,[[0,"Oxe! Tá podendo demais!"]]],
  ['combo_15',2.79,[[0,"Quebrou mais que castanha no pilão!"]]],
 ],
 absurda:[
  ['absurda_1',1.77,[[0,"Eita, o cabra endoidou foi!"]]],
  ['absurda_2',1.65,[[0,"Chama mainha, que eu tô famoso!"]]], // ? conferir ouvindo
  ['absurda_3',1.96,[[0,"Valha-me Deus, segura esse sujeito!"]]],
  ['absurda_4',1.5,[[0,"Tu tá com um cão no corpo!"]]],
  ['absurda_5',1.58,[[0,"O homem tá virado na gota!"]]], // ? conferir ouvindo
  ['absurda_6',2.17,[[0,"Misericórdia, não sobra uma fruta!"]]],
  ['absurda_7',1.86,[[0,"Até o bode ficou aperreado!"]]],
  ['absurda_8',2.25,[[0,"Rapaz, tu nasceu foi pra isso!"]]],
  ['absurda_9',2.45,[[0,"Isso é jogador ou máquina de fazer suco, homem?"]]],
  ['absurda_10',2.15,[[0,"Oxe! Respeite o pai das frutas!"]]],
 ]
};
const PRI={tempo:3,absurda:2,combo:1};
const COOL={tempo:0,absurda:4,combo:6};   // intervalo mínimo entre falas da mesma categoria (s)
const VOLUME=.9;
let cfg=null,out=null,outCtx=null,cur=null,cap=null,timers=[];
const bufs={},loading={},deck={},lastId={},lastStart={};

const all=()=>Object.values(FALAS).flat();
const byId=id=>all().find(l=>l[0]===id);

/* ---------- carregamento ---------- */
function decode(ctx,data){return new Promise((ok,no)=>{const p=ctx.decodeAudioData(data,ok,no);if(p&&p.catch)p.catch(no)})}
function load(id){
  if(bufs[id])return Promise.resolve(bufs[id]);if(loading[id])return loading[id];
  const ctx=cfg&&cfg.ctx();if(!ctx)return Promise.resolve(null);
  loading[id]=Promise.resolve(cfg.decode(ctx,id)).then(b=>{delete loading[id];if(b)bufs[id]=b;return b}).catch(e=>{delete loading[id];console.warn('Narrador: falha ao decodificar '+id,e);return null});
  return loading[id];
}
/* Baixa/decodifica aos poucos (as falas de tempo primeiro, são as mais importantes), sem competir com o jogo. */
function preload(){
  if(!cfg)return;const ids=['tempo','absurda','combo'].flatMap(c=>FALAS[c].map(l=>l[0]));let i=0;
  const next=()=>{if(i>=ids.length)return;load(ids[i++]).then(()=>setTimeout(next,60))};
  next();next();
}

/* ---------- legenda ---------- */
function ensureCap(){
  if(cap&&cap.isConnected)return cap;
  if(!document.getElementById('narrStyle')){const st=document.createElement('style');st.id='narrStyle';st.textContent=`
#narr{position:absolute;left:50%;top:-34px;z-index:6;width:max-content;max-width:min(98%,440px);transform:translateX(-50%);pointer-events:none;text-align:center;opacity:0}
#narr .nb{display:inline-block;padding:9px 16px 10px;border-radius:20px;border:3px solid #fff;color:#fff;font:900 clamp(15px,4.3vw,20px)/1.15 Nunito,system-ui,sans-serif;text-shadow:0 2px 0 rgba(0,0,0,.28);box-shadow:0 5px 0 rgba(0,0,0,.25),0 10px 26px rgba(0,0,0,.25);background:linear-gradient(160deg,#ffb300,#ff7a00)}
#narr.tempo .nb{background:linear-gradient(160deg,#ff5a5a,#d7152f)}
#narr.combo .nb{background:linear-gradient(160deg,#ffbf1f,#ff8a00)}
#narr.absurda .nb{background:linear-gradient(160deg,#a066ff,#6a33d6)}
#narr.on{opacity:1;animation:narr-pop .32s cubic-bezier(.2,1.6,.4,1) both}
#narr.off{opacity:0;transition:opacity .25s ease-out}
@keyframes narr-pop{from{transform:translateX(-50%) scale(.6) rotate(-3deg);opacity:0}to{transform:translateX(-50%) scale(1) rotate(0);opacity:1}}
@media (prefers-reduced-motion:reduce){#narr.on{animation:none}}`;document.head.appendChild(st)}
  cap=document.createElement('div');cap.id='narr';cap.setAttribute('role','status');cap.setAttribute('aria-live','polite');cap.innerHTML='<span class="nb"></span>';
  (document.getElementById('bw')||document.body).appendChild(cap);return cap;
}
function showText(text,cat){const c=ensureCap(),b=c.firstChild;b.textContent=text;c.className=cat+' on';c.style.animation='none';void c.offsetWidth;c.style.animation=''}
function hideText(){if(cap){cap.classList.remove('on');cap.classList.add('off')}}
function clearTimers(){timers.forEach(clearTimeout);timers=[]}

/* ---------- fala ---------- */
function pick(cat,pool){
  const list=FALAS[cat];if(!list)return null;
  let ok=list.filter((l,i)=>!pool||pool.includes(i+1));if(!ok.length)ok=list;
  const key=cat+(pool?':'+pool.join(','):'');
  if(!deck[key]||!deck[key].length){deck[key]=ok.map(l=>l[0]).sort(()=>Math.random()-.5);if(deck[key][deck[key].length-1]===lastId[cat]&&deck[key].length>1)deck[key].unshift(deck[key].pop())}
  const id=deck[key].pop();lastId[cat]=id;return byId(id);
}
function finish(){
  if(!cur)return;const c=cur;cur=null;clearTimers();hideText();
  try{c.src.onended=null;c.src.stop()}catch(e){}
  cfg&&cfg.onEnd&&cfg.onEnd();
}
function say(cat,o={}){
  if(!cfg||!cfg.enabled()||document.hidden)return false;
  const ctx=cfg.ctx();if(!ctx)return false;
  const pri=PRI[cat]||1,now=ctx.currentTime;
  if(cur){if(pri<=cur.pri)return false;finish()}
  if(now-(lastStart[cat]===undefined?-99:lastStart[cat])<(o.cool===undefined?COOL[cat]:o.cool))return false;
  const line=pick(cat,o.pool);if(!line)return false;
  const buf=bufs[line[0]];if(!buf){load(line[0]);return false}      // ainda carregando: toca na próxima vez
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  if(!out||outCtx!==ctx){out=ctx.createGain();out.gain.value=VOLUME;out.connect(ctx.destination);outCtx=ctx}
  const src=ctx.createBufferSource();src.buffer=buf;src.connect(out);
  const me={src,pri,cat};cur=me;lastStart[cat]=now;src.onended=()=>{if(cur===me)finish()};
  try{src.start()}catch(e){cur=null;return false}
  cfg.onSpeak&&cfg.onSpeak(line[1]);
  line[2].forEach(([t,txt])=>{timers.push(setTimeout(()=>{if(cur===me)showText(txt,cat)},t*1000))});
  timers.push(setTimeout(()=>{if(cur===me)finish()},(line[1]+.5)*1000));
  return true;
}
function reset(){finish();Object.keys(lastStart).forEach(k=>delete lastStart[k])}
window.FruitBreakNarrator={init(c){cfg=c},say,preload,stop:finish,reset,isBusy:()=>!!cur};
})();
