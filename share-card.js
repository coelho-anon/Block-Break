/* Fruit Break — imagem de compartilhar (1080×1920, formato vertical para Status/Stories do WhatsApp).
   API: FruitBreakShareCard.render({won,tied,hasRival,myName,rivalName,myScore,rivalScore,myRank,rivalRank,subtitle,url}) -> Promise<Blob>
   Os blocos e frutas são o mesmo desenho da tela de abertura (loader.js), para manter a identidade. */
(()=>{
const W=1080,H=1920;
let copy;   // textos do idioma atual (definido em render, usado também em playerCard)
const FB='"Arial Black","Segoe UI",Impact,system-ui,sans-serif',FN='Nunito,"Segoe UI",system-ui,sans-serif';
const P=[[255,209,64],[178,120,255],[255,105,130],[88,214,141],[255,150,60],[96,206,255]];
const rgb=(c,k=1,a=1)=>`rgba(${Math.min(255,c[0]*k)|0},${Math.min(255,c[1]*k)|0},${Math.min(255,c[2]*k)|0},${a})`;
const TROPHY='M6 3h12v2h3v2.5A4.5 4.5 0 0 1 17 12a5.5 5.5 0 0 1-4 3.4V18h3v3H8v-3h3v-2.6A5.5 5.5 0 0 1 7 12a4.5 4.5 0 0 1-4-4.5V5h3zm0 4H5v.5A2.5 2.5 0 0 0 6.2 9.6 7 7 0 0 1 6 8zm12 0v1a7 7 0 0 1-.2 1.6A2.5 2.5 0 0 0 19 7.5V7z';
const THEMES={
  win:{main:[255,205,70],deep:[176,112,10],bg:'#17306e',title:'VITÓRIA!',face:['#fff6c9','#ffd24a'],depth:'#a8600a'},
  tie:{main:[100,200,255],deep:[20,100,170],bg:'#173a78',title:'EMPATE',face:['#ffffff','#a9e4ff'],depth:'#17608f'},
  loss:{main:[255,110,150],deep:[150,30,80],bg:'#2d2260',title:'FIM DE JOGO',face:['#fff0f4','#ffa0bb'],depth:'#8b2750'}
};
let x;
const mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f);

/* --- desenho copiado de loader.js (blocos, estrela, frutas) --- */
function rr(a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
function blk(c,s,al){const h=s/2,r=s*.23;x.globalAlpha=al;
 rr(-h,-h+s*.1,s,s*.9,r);x.fillStyle=rgb(c,.66);x.fill();
 rr(-h,-h,s,s*.9,r);const g=x.createLinearGradient(0,-h,0,h*.8);g.addColorStop(0,rgb(c,1.2));g.addColorStop(1,rgb(c));x.fillStyle=g;x.fill();
 x.save();rr(-h,-h,s,s*.9,r);x.clip();x.fillStyle='rgba(255,255,255,.24)';x.beginPath();x.ellipse(0,-h*1.05,h*.95,h*.6,0,0,6.3);x.fill();x.restore();x.globalAlpha=1}
function star(px,py,r,al,rot=0){x.save();x.translate(px,py);x.rotate(rot);x.globalAlpha=al;x.fillStyle='#fff';x.beginPath();
 for(let i=0;i<8;i++){const a=Math.PI/4*i-Math.PI/2,q=i%2?r*.22:r;x.lineTo(Math.cos(a)*q,Math.sin(a)*q)}x.fill();x.restore();x.globalAlpha=1}

function fruit(k,s,al){const r=s/2;x.globalAlpha=al;
 const ball=(a,b,q,c)=>{const g=x.createRadialGradient(a-q*.3,b-q*.35,q*.1,a,b,q);g.addColorStop(0,rgb(c,1.3));g.addColorStop(1,rgb(c,.82));x.fillStyle=g;x.beginPath();x.arc(a,b,q,0,6.283);x.fill()},
 leaf=(a,b,l,an)=>{x.save();x.translate(a,b);x.rotate(an);x.fillStyle='rgb(80,200,105)';x.beginPath();x.ellipse(l*.5,0,l*.5,l*.24,0,0,6.283);x.fill();x.restore()};
 if(k===0){ball(-r*.28,0,r*.78,[240,60,70]);ball(r*.28,0,r*.78,[240,60,70]);x.strokeStyle='rgb(130,85,45)';x.lineWidth=r*.12;x.lineCap='round';x.beginPath();x.moveTo(0,-r*.6);x.lineTo(r*.12,-r);x.stroke();leaf(r*.1,-r*.85,r*.6,-.5)}
 else if(k===1){ball(0,0,r*.95,[255,150,40]);leaf(0,-r*.9,r*.5,-.4)}
 else if(k===2){x.save();x.rotate(-.4);x.scale(1.25,.85);ball(0,0,r*.9,[255,226,70]);x.restore()}
 else if(k===3){[[-.5,-.4],[0,-.45],[.5,-.4],[-.25,.05],[.25,.05],[0,.55]].forEach(q=>ball(q[0]*r,q[1]*r,r*.38,[165,105,245]));leaf(0,-r*.75,r*.55,-.6)}
 else if(k===4){const g=x.createLinearGradient(0,-r,0,r);g.addColorStop(0,'rgb(255,110,130)');g.addColorStop(1,'rgb(220,40,70)');x.fillStyle=g;x.beginPath();x.moveTo(-r*.8,-r*.4);x.bezierCurveTo(-r*.8,-r*.95,r*.8,-r*.95,r*.8,-r*.4);x.bezierCurveTo(r*.8,r*.3,r*.2,r*.95,0,r*.95);x.bezierCurveTo(-r*.2,r*.95,-r*.8,r*.3,-r*.8,-r*.4);x.fill();
  x.fillStyle='rgb(255,235,150)';[[-.4,-.2],[0,-.3],[.4,-.2],[-.2,.15],[.2,.15],[0,.55],[-.5,.1],[.5,.1]].forEach(q=>{x.beginPath();x.ellipse(q[0]*r,q[1]*r,r*.05,r*.08,0,0,6.283);x.fill()});
  for(let i=-1;i<=1;i++)leaf(0,-r*.7,r*.55,-1.57+i*.8)}
 else{x.save();x.translate(0,-r*.3);[[1,'rgb(60,170,90)'],[.86,'rgb(240,250,235)'],[.74,'rgb(255,85,110)']].forEach(q=>{x.fillStyle=q[1];x.beginPath();x.arc(0,0,r*q[0],0,Math.PI);x.closePath();x.fill()});
  x.fillStyle='rgb(40,30,40)';[[-.3,.3],[0,.45],[.3,.3]].forEach(q=>{x.beginPath();x.ellipse(q[0]*r,q[1]*r,r*.05,r*.09,0,0,6.283);x.fill()});x.restore()}
 x.globalAlpha=1}
/* --- fim --- */

function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function fit(text,maxW,size,weight,fam){x.font=`${weight} ${size}px ${fam}`;const w=x.measureText(text).width;return w>maxW?Math.max(10,Math.floor(size*maxW/w)):size}
function spaced(text,cx,y,ls){x.save();x.textAlign='left';let w=0;const ws=[...text].map(c=>{const m=x.measureText(c).width;w+=m+ls;return m});w-=ls;let px=cx-w/2;[...text].forEach((c,i)=>{x.fillText(c,px,y);px+=ws[i]+ls});x.restore()}
function title3D(text,cx,y,size,face,depthCol,depth,glow){
  x.save();x.textAlign='center';x.textBaseline='alphabetic';x.font=`900 ${size}px ${FB}`;x.lineJoin='round';
  x.fillStyle=depthCol;x.strokeStyle=depthCol;x.lineWidth=size*.1;
  for(let i=depth;i>0;i--){
    if(glow&&i===depth){x.shadowColor=glow;x.shadowBlur=44}else x.shadowBlur=0;  // brilho só na camada mais funda
    x.fillText(text,cx,y+i);x.strokeText(text,cx,y+i)}
  x.shadowBlur=0;
  const g=x.createLinearGradient(0,y-size*.8,0,y);g.addColorStop(0,face[0]);g.addColorStop(1,face[1]);
  x.fillStyle=g;x.fillText(text,cx,y);
  x.lineWidth=size*.03;x.strokeStyle='rgba(255,255,255,.55)';x.strokeText(text,cx,y);
  x.restore();
}

function background(th,R,kind){
  const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#081028');g.addColorStop(.42,th.bg);g.addColorStop(1,'#070d22');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.save();x.translate(540,700);const n=28;for(let i=0;i<n;i++){const a0=i/n*Math.PI*2,a1=(i+.5)/n*Math.PI*2;x.fillStyle=rgb(th.main,1,.075);x.beginPath();x.moveTo(0,0);x.arc(0,0,1800,a0,a1);x.closePath();x.fill()}x.restore();
  const gl=x.createRadialGradient(540,700,30,540,700,820);gl.addColorStop(0,rgb(th.main,1,.42));gl.addColorStop(.5,rgb(th.main,1,.12));gl.addColorStop(1,rgb(th.main,1,0));x.fillStyle=gl;x.fillRect(0,0,W,1600);
  for(let i=0;i<58;i++){const d=R(),s=34+d*d*130+R()*26,px=R()*W,py=R()*H;x.save();x.translate(px,py);x.rotate((R()-.5)*1.3);blk(P[(R()*6)|0],s,.16+d*.46);x.restore()}
  for(let i=0;i<13;i++){const side=R()<.5,px=(side?R()*.2:.8+R()*.2)*W,py0=(.04+R()*.92)*H,py=(py0>1030&&py0<1150)?py0+170:py0,s=80+R()*80;x.save();x.translate(px,py);x.rotate((R()-.5)*.9);fruit(i%6,s,.9);x.restore()}
  for(let i=0;i<40;i++){star(R()*W,R()*H,5+R()*12,.2+R()*.5,R())}
  if(kind==='win'){for(let i=0;i<70;i++){const px=R()*W,py=420+R()*760,c=[[255,209,64],[255,105,130],[96,206,255],[88,214,141],[178,120,255]][i%5];x.save();x.translate(px,py);x.rotate(R()*6.28);x.fillStyle=rgb(c,1,.35+R()*.5);x.fillRect(-9,-4,18,8);x.restore()}}
  const v=x.createRadialGradient(540,960,420,540,960,1250);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(2,6,20,.62)');x.fillStyle=v;x.fillRect(0,0,W,H);
}

function medal(kind,cx,cy,th,icon){
  x.save();x.translate(cx,cy);
  const halo=x.createRadialGradient(0,0,100,0,0,260);halo.addColorStop(0,rgb(th.main,1,.55));halo.addColorStop(1,rgb(th.main,1,0));x.fillStyle=halo;x.beginPath();x.arc(0,0,260,0,6.283);x.fill();
  const og=x.createLinearGradient(0,-150,0,150);og.addColorStop(0,rgb(th.main,1.25));og.addColorStop(1,rgb(th.deep,1));
  x.fillStyle=rgb(th.deep,.8);x.beginPath();x.arc(0,12,150,0,6.283);x.fill();
  x.fillStyle=og;x.beginPath();x.arc(0,0,150,0,6.283);x.fill();
  const ig=x.createRadialGradient(0,-40,10,0,0,128);ig.addColorStop(0,'#2b4f9e');ig.addColorStop(1,'#0e1f4a');x.fillStyle=ig;x.beginPath();x.arc(0,0,126,0,6.283);x.fill();
  x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=4;x.beginPath();x.arc(0,0,126,0,6.283);x.stroke();
  if(kind==='win'){
    x.save();x.translate(-90,-96);x.scale(7.5,7.5);const tg=x.createLinearGradient(0,3,0,21);tg.addColorStop(0,'#fff1a8');tg.addColorStop(1,'#ffb81f');x.fillStyle=tg;x.shadowColor='rgba(255,200,60,.9)';x.shadowBlur=24;x.fill(new Path2D(TROPHY));x.restore();
  }else if(kind==='tie'){
    x.fillStyle='#bfeaff';x.shadowColor='rgba(120,210,255,.9)';x.shadowBlur=22;rr(-70,-52,140,30,15);x.fill();rr(-70,22,140,30,15);x.fill();x.shadowBlur=0;
  }else{
    if(icon){x.save();x.beginPath();x.arc(0,0,112,0,6.283);x.clip();x.drawImage(icon,-112,-112,224,224);x.restore()}
    else{x.save();x.translate(0,0);blk([255,105,130],150,1);x.restore()}
  }
  x.restore();
}

function crown(cx,cy,s){
  x.save();x.translate(cx,cy);x.scale(s,s);
  const g=x.createLinearGradient(0,-30,0,20);g.addColorStop(0,'#fff0a0');g.addColorStop(1,'#ffb81f');x.fillStyle=g;x.shadowColor='rgba(255,200,60,.9)';x.shadowBlur=16;
  x.beginPath();x.moveTo(-40,18);x.lineTo(-46,-24);x.lineTo(-22,-4);x.lineTo(0,-34);x.lineTo(22,-4);x.lineTo(46,-24);x.lineTo(40,18);x.closePath();x.fill();
  x.restore();
}

function playerCard(px,py,w,h,o){
  const col=o.side==='me'?[60,170,255]:[255,100,130];
  x.save();
  if(o.winner){x.shadowColor='rgba(255,210,80,.8)';x.shadowBlur=46}
  rr(px,py,w,h,46);const pg=x.createLinearGradient(0,py,0,py+h);pg.addColorStop(0,'rgba(12,28,70,.86)');pg.addColorStop(1,'rgba(6,14,40,.9)');x.fillStyle=pg;x.fill();
  x.shadowBlur=0;x.lineWidth=o.winner?7:4;x.strokeStyle=o.winner?'#ffd24a':rgb(col,1,.75);rr(px,py,w,h,46);x.stroke();
  const cx=px+w/2;
  // avatar
  const ay=py+118,ag=x.createRadialGradient(cx-20,ay-30,8,cx,ay,78);ag.addColorStop(0,rgb(col,1.35));ag.addColorStop(1,rgb(col,.78));
  x.fillStyle=ag;x.beginPath();x.arc(cx,ay,76,0,6.283);x.fill();x.lineWidth=6;x.strokeStyle='rgba(255,255,255,.75)';x.stroke();
  x.fillStyle='#fff';x.textAlign='center';x.textBaseline='alphabetic';x.font=`900 84px ${FB}`;x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=8;x.fillText((o.name.trim()[0]||'?').toUpperCase(),cx,ay+30);x.shadowBlur=0;
  if(o.winner)crown(cx,ay-92,1.15);
  // rank
  if(o.rank&&o.rank!=='—'){const t='#'+o.rank;x.font=`900 28px ${FB}`;const tw=x.measureText(t).width+34;rr(px+22,py+22,tw,46,23);x.fillStyle='rgba(255,255,255,.14)';x.fill();x.fillStyle='#fff';x.textAlign='center';x.fillText(t,px+22+tw/2,py+55)}
  // nome
  const ns=fit(o.name,w-50,44,800,FN);x.font=`800 ${ns}px ${FN}`;x.fillStyle='#fff';x.textAlign='center';x.fillText(o.name,cx,py+250);
  // pontos
  const ss=fit(o.score,w-50,110,900,FB);x.font=`900 ${ss}px ${FB}`;x.shadowColor=rgb(col,1.2,.9);x.shadowBlur=30;x.fillStyle=o.side==='me'?'#bfe6ff':'#ffc2d0';x.fillText(o.score,cx,py+362);x.shadowBlur=0;
  x.font=`800 24px ${FN}`;x.fillStyle='rgba(255,255,255,.62)';spaced(copy.points,cx,py+408,6);
  x.restore();
}

async function loadIcon(url){try{const im=new Image();im.decoding='async';im.src=url;await im.decode();return im}catch(e){return null}}
async function fonts(){try{await Promise.race([Promise.all([document.fonts.load('800 40px Nunito'),document.fonts.load('900 40px Nunito')]),new Promise(r=>setTimeout(r,1200))])}catch(e){}}

async function render(o){
  const kind=o.won?'win':o.tied?'tie':'loss',th=THEMES[kind],lang=o.lang||'en';
  copy=lang==='pt-BR'?{tag:'QUEBRE AS FRUTAS. SUBA NO RANKING.',points:'PONTOS',ranked:'DESAFIO RANQUEADO • 1 MINUTO',casual:'PARTIDA RANQUEADA • 1 MINUTO',cta:'JOGUE GRÁTIS • ENTRE NO RANKING',you:'VOCÊ',challenger:'DESAFIANTE'}:lang==='es'?{tag:'ROMPE FRUTAS. SUBE EN LA CLASIFICACIÓN.',points:'PUNTOS',ranked:'DESAFÍO CLASIFICATORIO • 1 MINUTO',casual:'PARTIDA CLASIFICATORIA • 1 MINUTO',cta:'JUEGA GRATIS • ENTRA EN LA CLASIFICACIÓN',you:'TÚ',challenger:'DESAFIANTE'}:{tag:'BREAK FRUIT. CLIMB THE LEADERBOARD.',points:'POINTS',ranked:'RANKED CHALLENGE • 1 MINUTE',casual:'RANKED MATCH • 1 MINUTE',cta:'PLAY FREE • JOIN THE LEADERBOARD',you:'YOU',challenger:'CHALLENGER'};
  const [icon]=await Promise.all([loadIcon(o.iconUrl||'./break-fruit-icon.svg'),fonts()]);
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;x=cv.getContext('2d');
  const R=rng(hash((o.myName||'')+'|'+(o.rivalName||'')+'|'+o.myScore+'|'+o.rivalScore));
  background(th,R,kind);

  // topo: ícone + marca
  if(icon){x.save();x.shadowColor='rgba(0,0,0,.5)';x.shadowBlur=30;x.shadowOffsetY=10;x.drawImage(icon,540-62,70,124,124);x.restore()}
  const ws=fit('FRUIT BREAK',900,124,900,FB);title3D('FRUIT BREAK',540,352,ws,['#ffffff','#cfe7ff'],'#0f4d86',16,'rgba(80,170,255,.7)');
  x.fillStyle='#9fd6ff';x.font=`800 30px ${FN}`;x.textAlign='center';spaced(copy.tag,540,412,5);

  // medalha + resultado
  medal(kind,540,660,th,icon);
  const ts=fit(th.title,920,150,900,FB);title3D(th.title,540,930,ts,th.face,th.depth,16,rgb(th.main,1,.85));
  if(o.subtitle){x.font=`800 36px ${FN}`;const tw=Math.min(940,x.measureText(o.subtitle).width+80);rr(540-tw/2,968,tw,70,35);x.fillStyle='rgba(255,255,255,.13)';x.fill();x.strokeStyle='rgba(255,255,255,.25)';x.lineWidth=3;x.stroke();x.fillStyle='#fff';x.textAlign='center';x.fillText(o.subtitle,540,1015)}
  x.fillStyle='rgba(255,255,255,.7)';x.font=`800 26px ${FN}`;spaced(o.hasRival?copy.ranked:copy.casual,540,1100,5);

  // placar
  const cy=1150,cw=440,ch=450;
  playerCard(70,cy,cw,ch,{side:'me',name:o.myName||copy.you,score:o.myScore,rank:o.myRank,winner:!!o.won});
  playerCard(W-70-cw,cy,cw,ch,{side:'rival',name:o.hasRival?(o.rivalName||copy.challenger):'—',score:o.hasRival?o.rivalScore:'—',rank:o.hasRival?o.rivalRank:'',winner:o.hasRival&&!o.won&&!o.tied});
  x.save();x.translate(540,cy+ch/2-10);x.shadowColor='rgba(255,200,60,.8)';x.shadowBlur=30;const vg=x.createLinearGradient(0,-60,0,60);vg.addColorStop(0,'#fff0a0');vg.addColorStop(1,'#f5b92b');x.fillStyle=vg;x.beginPath();x.arc(0,0,60,0,6.283);x.fill();x.shadowBlur=0;x.lineWidth=6;x.strokeStyle='#fff';x.stroke();x.fillStyle='#2a3558';x.font=`900 56px ${FB}`;x.textAlign='center';x.fillText('VS',0,20);x.restore();

  // chamada para jogar
  const by=1700;
  rr(70,by+10,940,140,40);x.fillStyle='#0f4d9a';x.fill();
  rr(70,by,940,140,40);const cg=x.createLinearGradient(70,by,1010,by+140);cg.addColorStop(0,'#2a8ef2');cg.addColorStop(1,'#37cbee');x.fillStyle=cg;x.fill();
  x.save();rr(70,by,940,140,40);x.clip();x.fillStyle='rgba(255,255,255,.16)';x.beginPath();x.ellipse(540,by-30,520,70,0,0,6.283);x.fill();x.restore();
  if(icon)x.drawImage(icon,96,by+22,96,96);
  x.textAlign='center';x.fillStyle='#fff';x.shadowColor='rgba(0,40,100,.45)';x.shadowBlur=6;
  const cs=fit(copy.cta,700,40,900,FB);x.font=`900 ${cs}px ${FB}`;x.fillText(copy.cta,610,by+66);
  x.shadowBlur=0;x.font=`800 30px ${FN}`;x.fillStyle='rgba(255,255,255,.95)';x.fillText(o.url||'coelho-anon.github.io/Block-Break',610,by+112);

  return new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(new Error('Não foi possível gerar a imagem')),'image/jpeg',.92));
}
window.FruitBreakShareCard={render};
})();
