/* Break Fruit — tela de abertura (5 s), desenhada em canvas.
   Requer em index.html:  <div id="fb-loader"><canvas id="fb-c"></canvas></div>  antes deste script.
   API: FruitBreakLoader.done  (Promise resolvida quando a animação termina)
        FruitBreakLoader.skip() (encerra na hora)
   Sem iframe e sem postMessage: não há como a abertura "esquecer" de avisar o jogo. */
(()=>{
let resolveDone;const done=new Promise(r=>{resolveDone=r});
const R=document.getElementById('fb-loader'),cv=document.getElementById('fb-c'),x=cv.getContext('2d');
const LOADER_LANG=(()=>{try{return localStorage.getItem('break-fruit-language')||'en'}catch(e){return 'en'}})();
const LOADER_COPY=LOADER_LANG==='pt-BR'?{tag:'Quebre as frutas. Suba no ranking.',loading:'Carregando…',credit:'Desenvolvido por'}:LOADER_LANG==='es'?{tag:'Rompe frutas. Sube en la clasificación.',loading:'Cargando…',credit:'Desarrollado por'}:{tag:'Break fruit. Climb the leaderboard.',loading:'Loading…',credit:'Developed by'};
const P=[[255,209,64],[178,120,255],[255,105,130],[88,214,141],[255,150,60],[96,206,255]],
WHITE=[255,255,255],BLUE=[24,140,210],DUR=5,
RM=matchMedia('(prefers-reduced-motion:reduce)').matches,
F=(w,s)=>`${w} ${s}px "Arial Black","Segoe UI",Impact,system-ui,sans-serif`;
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),eo=v=>1-Math.pow(1-cl(v),3),
eio=v=>{v=cl(v);return v<.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2},
eb=v=>{v=cl(v);return 1+2.7*Math.pow(v-1,3)+1.7*Math.pow(v-1,2)},
mix=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f),
rgb=(c,k=1,a=1)=>`rgba(${Math.min(255,c[0]*k)|0},${Math.min(255,c[1]*k)|0},${Math.min(255,c[2]*k)|0},${a})`,
pal=(k)=>{k=Math.max(0,k);return mix(P[Math.floor(k)%6],P[(Math.floor(k)+1)%6],k%1)};
let W,H,D,u,rain,fruits,parts,rings,flags,fl,shake,pz,pulse,t0,last,raf,lastBlur=-1;

function rs(){D=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D;u=Math.max(.55,Math.min(W,H)/700)}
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
function mkRain(d0){const d=.3+Math.random()*.7;return{d,s:u*(30+95*d)*(.75+Math.random()*.5),v:u*(360+900*d),
 x:-W*.1+Math.random()*W*1.5,y:-H*.15+Math.random()*H*1.3,r:Math.random()*1.2-.6,vr:(Math.random()-.5)*1.4,c:P[Math.random()*6|0]}}
function respawn(b){if(Math.random()<.6){b.x=Math.random()*W*1.5;b.y=-b.s*2}else{b.x=W+b.s*2;b.y=-H*.2+Math.random()*H*.7}b.c=P[Math.random()*6|0]}
function burst(px,py,n,pw){for(let i=0;i<n;i++){const a=Math.random()*6.283,sp=pw*u*(.25+Math.random()*.9);
 parts.push({x:px,y:py,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-120*u,l:0,m:.6+Math.random()*.7,s:u*(8+Math.random()*20),c:P[Math.random()*6|0],k:Math.random()*3|0,r:Math.random()*6,vr:(Math.random()-.5)*14})}}
function ring(px,py,c,delay=0){rings.push({x:px,y:py,c,t:-delay})}
function hit(px,py,sh,n,pw,fo){shake=Math.max(shake,sh*(RM?.25:1));pz=.07;pulse=1;fl=fo;burst(px,py,n,pw);for(let i=0;i<3;i++)ring(px,py,P[(Math.random()*6)|0],i*.07)}

function start(){rs();rain=[];for(let i=0;i<72;i++)rain.push(mkRain());rain.sort((a,b)=>a.d-b.d);fruits=[];for(let i=0;i<18;i++){const b=mkRain();b.k=i%6;b.s=u*(70+90*b.d);b.v*=.55;b.r=Math.random()*6;b.vr=(Math.random()-.5)*.8;fruits.push(b)}fruits.sort((a,b)=>a.d-b.d);
 parts=[];rings=[];flags={};fl=0;shake=0;pz=0;pulse=0;t0=performance.now();last=t0;R.style.transition='none';R.style.opacity=1;R.style.display='';
 cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)}

function chars(str,cx,cy,fs,i0,face,dcol,dep,al,bounce,t){
 x.font=F(900,fs);x.textBaseline='middle';x.textAlign='left';const ls=fs*.03,ws=[...str].map(ch=>x.measureText(ch).width+ls),tot=ws.reduce((a,b)=>a+b,0);
 let px=cx-tot/2;[...str].forEach((ch,i)=>{let yy=cy;if(bounce&&t>1.3){yy+=Math.sin((t-1.3)*14-(i+i0)*.6)*fs*.07*Math.exp(-(t-1.3)*2.4)}
  x.globalAlpha=al;x.fillStyle=dcol;for(let k=dep;k>0;k-=1.5)x.fillText(ch,px,yy+k);x.fillStyle=face(i+i0);x.fillText(ch,px,yy);px+=ws[i]});x.globalAlpha=1;return tot}

function frame(now){
 const dt=cl((now-last)/1000,0,.05);last=now;const t=Math.max(0,(now-t0)/1000);
 if(t>=DUR){finish();return}
 const portrait=W/H<.95,cx=W/2;
 // --- eventos (uma vez cada) ---
 const ev=(k,at,fn)=>{if(t>=at&&!flags[k]){flags[k]=1;fn()}};
 const tcy=H*(portrait?.34:.36);
 ev('slam',1.12,()=>hit(cx,tcy,26*u,90,900,.85));
 ev('wow',1.3,()=>{for(let i=0;i<6;i++)setTimeout(()=>burst(Math.random()*W,Math.random()*H*.6,10,400),i*60)});
 ev('cred',3.6,()=>hit(cx,H*.76,18*u,70,800,.55));
 ev('end',4.3,()=>{shake=Math.max(shake,8*u);burst(cx,H*.76,40,600)});
 shake*=Math.pow(.0009,dt);if(shake<.2)shake=0;pz*=Math.pow(.004,dt);pulse*=Math.pow(.006,dt);fl*=Math.pow(.002,dt);
 const zoom=1+.32*(1-eo(t/1.2))+pz+(t>4.5?.14*eo((t-4.5)/.5):0);
 // blur do container (CSS)
 const bl=Math.round((14*(1-eo(t/.9))+pulse*7+(t>4.55?6*eo((t-4.55)/.45):0))*2)/2;
 if(bl!==lastBlur){R.style.filter=bl>0?`blur(${bl}px)`:'none';lastBlur=bl}
 if(t>4.55&&!flags.fade){flags.fade=1;R.style.transition='opacity .45s ease-in';R.style.opacity=0}
 x.setTransform(D,0,0,D,0,0);
 // --- fundo + jogo de cores ---
 x.fillStyle='#0c161e';x.fillRect(0,0,W,H);
 const g=pal(t*2.4);let gr=x.createRadialGradient(cx,H*.45,0,cx,H*.45,Math.max(W,H)*.75);
 gr.addColorStop(0,rgb(g,.8,.42));gr.addColorStop(.55,rgb(mix(g,[20,50,70],.6),.6,.18));gr.addColorStop(1,'rgba(12,22,30,0)');x.fillStyle=gr;x.fillRect(0,0,W,H);
 x.save();
 const sx=(Math.random()-.5)*shake*2,sy=(Math.random()-.5)*shake*2;
 x.translate(cx+sx,H/2+sy);x.scale(zoom,zoom);x.translate(-cx,-H/2);
 // --- frutas ao fundo ---
 for(const b of fruits){b.x-=b.v*.5*dt;b.y+=b.v*dt;b.r+=b.vr*dt;if(b.y>H*1.2+b.s||b.x<-W*.2-b.s)respawn(b);
  x.save();x.translate(b.x,b.y+Math.sin(t*2+b.k*1.7)*u*6);x.rotate(Math.sin(b.r)*.5);fruit(b.k,b.s,.5+.45*b.d);x.restore()}
 // --- chuva diagonal de bloquinhos ---
 const sf=1+1.8*Math.max(0,1-t/1.5)+(t>3.5?.5:0);
 for(const b of rain){b.x-=b.v*.5*sf*dt;b.y+=b.v*sf*dt;b.r+=b.vr*dt;if(b.y>H*1.2+b.s||b.x<-W*.2-b.s)respawn(b);
  const al=.3+.6*b.d;
  if(b.d>.6)for(let k=3;k>0;k--){x.save();x.translate(b.x+b.v*.5*.026*k*sf,b.y-b.v*.026*k*sf);x.rotate(b.r);blk(b.c,b.s,al*.16/k);x.restore()}
  x.save();x.translate(b.x,b.y);x.rotate(b.r);blk(b.c,b.s,al);x.restore()}
 // --- anéis de choque ---
 for(let i=rings.length-1;i>=0;i--){const r=rings[i];r.t+=dt;if(r.t<0)continue;const p=r.t/.7;if(p>1){rings.splice(i,1);continue}
  x.strokeStyle=rgb(r.c,1,1-p);x.lineWidth=u*(20*(1-p)+2);x.beginPath();x.arc(r.x,r.y,u*(40+720*eo(p)),0,6.283);x.stroke()}
 // --- título ---
 const lines=portrait?['FRUIT','BREAK']:['FRUIT BREAK'];x.font=F(900,100);
 const mw=Math.max(...lines.map(l=>x.measureText(l).width))*1.03/100;
 const fs=Math.min(portrait?H*.14:H*.24,(W*(portrait?.86:.8))/mw),lh=fs*1.02,settle=eo((t-1.6)/.9);
 const wave=Math.floor(t*9);
 if(t>.85){const u0=(t-.85)/.45,sc=1+1.7*(1-eb(u0)),al=Math.min(1,u0*3);
  x.save();x.translate(cx,tcy);x.scale(sc,sc);x.translate(-cx,-tcy);
  const dcol=rgb(mix(pal(t*2.4+3),BLUE,settle),.62);let idx=0;
  lines.forEach((l,i)=>{chars(l,cx,tcy+(i-(lines.length-1)/2)*lh,fs,idx,j=>rgb(mix(P[(j+wave)%6],WHITE,settle)),dcol,fs*.11,al,1,t);idx+=l.length});
  x.restore()}
 const tg=Math.max(14,fs*.19),ty=tcy+(lines.length/2)*lh+tg*.9;
 if(t>1.7){x.globalAlpha=eo((t-1.7)/.4);x.font=F(700,tg);x.textAlign='center';x.fillStyle='rgb(205,236,255)';x.fillText(LOADER_COPY.tag,cx,ty+(1-eo((t-1.7)/.4))*20);x.globalAlpha=1}
 // --- barra de progresso ---
 const bw=Math.min(W*.8,640),bh=Math.max(14,u*20),by=H*(portrait?.64:.7),p=eio((t-.5)/3),ba=eo((t-1.1)/.35)*(1-eo((t-3.5)/.3));
 if(ba>.01){x.globalAlpha=ba;rr(cx-bw/2,by,bw,bh,bh/2);x.fillStyle='rgba(8,16,22,.85)';x.fill();
  x.strokeStyle='rgba(0,160,255,.55)';x.lineWidth=2;rr(cx-bw/2,by,bw,bh,bh/2);x.stroke();
  const fw=Math.max(bh,bw*p),lg=x.createLinearGradient(cx-bw/2,0,cx+bw/2,0);lg.addColorStop(0,'rgb(20,80,255)');lg.addColorStop(.6,'rgb(0,175,255)');lg.addColorStop(1,'rgb(0,240,255)');
  x.shadowColor='rgb(0,200,255)';x.shadowBlur=u*(22+8*Math.sin(t*10));rr(cx-bw/2,by,fw,bh,bh/2);x.fillStyle=lg;x.fill();x.shadowBlur=0;
  x.save();rr(cx-bw/2,by,fw,bh,bh/2);x.clip();x.fillStyle='rgba(255,255,255,.3)';x.fillRect(cx-bw/2,by,fw,bh*.4);
  const sp=cx-bw/2+((t*1.3)%1.4-.2)*fw,sg=x.createLinearGradient(sp-bh*2,0,sp+bh*2,0);sg.addColorStop(0,'rgba(200,250,255,0)');sg.addColorStop(.5,'rgba(220,252,255,.85)');sg.addColorStop(1,'rgba(200,250,255,0)');x.fillStyle=sg;x.fillRect(sp-bh*2,by,bh*4,bh);x.restore();
  x.save();x.translate(cx-bw/2+fw,by+bh/2);x.rotate(t*3);blk([0,190,255],bh*1.9,1);x.restore();
  x.globalAlpha=ba;x.font=F(700,Math.max(14,u*22));x.textAlign='center';x.fillStyle='rgb(110,225,255)';x.fillText(`${LOADER_COPY.loading} ${Math.round(p*100)}%`,cx,by-bh*1.5);x.globalAlpha=1}
 // --- créditos ---
 if(t>3.6){const q=t-3.6,s=eb(q/.5),pw=Math.min(W*.88,760);x.font=F(900,100);const nw=x.measureText('CoelhoAnon').width/100;
  const nf=Math.min(pw*.82/nw,pw*.15),ph=nf*2.6,py=H*(portrait?.76:.78);
  x.save();x.translate(cx,py);x.scale(s,s);x.globalAlpha=cl(q*4);
  const bc=pal(t*3);rr(-pw/2,-ph/2,pw,ph,ph*.28);const pg=x.createLinearGradient(0,-ph/2,0,ph/2);pg.addColorStop(0,'rgb(34,70,92)');pg.addColorStop(1,'rgb(18,40,54)');x.fillStyle=pg;x.fill();
  x.shadowColor=rgb(bc);x.shadowBlur=u*26;x.strokeStyle=rgb(bc);x.lineWidth=Math.max(3,u*5);x.stroke();x.shadowBlur=0;
  x.textAlign='center';x.textBaseline='middle';x.font=F(700,nf*.4);x.fillStyle='rgb(170,220,250)';x.fillText(LOADER_COPY.credit,0,-ph*.27);
  chars('CoelhoAnon',0,ph*.1,nf,0,j=>rgb(mix(P[(j+Math.floor(t*8))%6],WHITE,.55+.45*settle)),rgb(BLUE,.8),nf*.09,1,0,t);
  star(pw*.5-ph*.1,-ph*.5+ph*.05,ph*.22*(.7+.3*Math.sin(t*9)),1,t);star(-pw*.5+ph*.08,ph*.38,ph*.15*(.7+.3*Math.sin(t*7+2)),1,-t);
  x.restore()}
 // --- partículas ---
 for(let i=parts.length-1;i>=0;i--){const q=parts[i];q.l+=dt;if(q.l>q.m){parts.splice(i,1);continue}
  q.vy+=1500*u*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.r+=q.vr*dt;const a=1-q.l/q.m;
  if(q.k===2)star(q.x,q.y,q.s*1.1,a,q.r);else{x.save();x.translate(q.x,q.y);x.rotate(q.r);if(q.k===1){x.globalAlpha=a;x.fillStyle=rgb(q.c);x.beginPath();x.arc(0,0,q.s*.5,0,6.283);x.fill()}else blk(q.c,q.s*1.3,a);x.restore()}}
 x.restore();
 // --- vinheta + flash ---
 const vg=x.createRadialGradient(cx,H/2,Math.min(W,H)*.3,cx,H/2,Math.max(W,H)*.8);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(4,8,12,.6)');x.fillStyle=vg;x.fillRect(0,0,W,H);
 if(fl>.01){x.fillStyle=`rgba(255,255,255,${fl})`;x.fillRect(0,0,W,H)}
 raf=requestAnimationFrame(frame)}

function finish(){cancelAnimationFrame(raf);removeEventListener('resize',rs);R.style.display='none';resolveDone()}
addEventListener('resize',rs);
window.FruitBreakLoader={done,skip:finish};
start();
})();
