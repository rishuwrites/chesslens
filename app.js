'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const V={P:1,N:3,B:3,R:5,Q:9};
const LBL={brilliant:'Brilliant',great:'Great',best:'Best',excellent:'Excellent',good:'Good',book:'Book',inacc:'Inaccuracy',mist:'Mistake',miss:'Miss',blun:'Blunder'};
const SYM={brilliant:'!!',great:'!',best:'★',excellent:'👍',good:'✓',book:'📖',inacc:'?!',mist:'?',miss:'✕',blun:'??'};
const ANN={brilliant:'!!',great:'!',inacc:'?!',mist:'?',miss:'?',blun:'??'},NAG={brilliant:'$3',great:'$1',inacc:'$6',mist:'$2',miss:'$2',blun:'$4'};
const PHR={brilliant:'is brilliant',great:'is a great move',best:'is the best move',excellent:'is excellent',good:'is good',book:'is a book move',inacc:'is an inaccuracy',mist:'is a mistake',miss:'is a miss',blun:'is a blunder'};
const BAD=['inacc','mist','miss','blun'];
const wp=cp=>50+50*(2/(1+Math.exp(-0.00368208*Math.max(-1000,Math.min(1000,cp))))-1);
const fmtE=e=>e.mate!=null?(e.mate===0?'#':(e.mate>0?'+':'-')+'M'+Math.abs(e.mate)):(e.cp>0?'+':'')+(e.cp/100).toFixed(2);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const setStatus=t=>$('#status').textContent=t;
const mk=(k,c='')=>`<i class="mk ${k} ${c}">${SYM[k]}</i>`;
let lib=[],G=null,cur=0,flipped=false,busy=false;const cache=new Map();

/* ---------- Stockfish worker pool (MultiPV 2) ---------- */
const NW=Math.max(1,Math.min(4,Math.floor((navigator.hardwareConcurrency||2)/2)));
const pool=[...Array(NW)].map(()=>{const o={w:new Worker('engine/stockfish-19-lite-single.js'),mp:{},res:null};
 o.ready=new Promise(r=>o.rdy=r);
 o.w.onmessage=e=>{const l=String(e.data);
  if(l==='uciok'){o.w.postMessage('setoption name Hash value 16');o.w.postMessage('setoption name MultiPV value 2');o.w.postMessage('isready')}
  else if(l==='readyok'){o.rdy();setStatus('Stockfish 19 ready ('+NW+' thread'+(NW>1?'s':'')+')')}
  else if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const m=l.match(/score (cp|mate) (-?\d+)/),n=+((l.match(/multipv (\d)/)||[])[1]||1);if(m)o.mp[n]={t:m[1],v:+m[2],pv:l.split(' pv ')[1].trim().split(' ')}}
  else if(l.startsWith('bestmove')){const r=o.res;o.res=null;r&&r({...o.mp[1],best:l.split(' ')[1],alt:o.mp[2]||null})}};
 o.w.onerror=()=>setStatus('Engine failed to load - upload the engine/ folder next to index.html');
 o.w.postMessage('uci');return o});
const ask=(o,fen,d)=>new Promise(r=>{o.mp={};o.res=r;o.w.postMessage('position fen '+fen);o.w.postMessage('go depth '+d)});
const cpOf=x=>x.t==='mate'?Math.sign(x.v)*(10000-Math.abs(x.v)*10):x.v;

/* ---------- Import ---------- */
const now=new Date(),ym=d=>d.toISOString().slice(0,7);
$('#to').value=ym(now);$('#from').value=ym(new Date(now.getFullYear(),now.getMonth()-1,1));
const tag=(p,n)=>(p.match(new RegExp('\\['+n+' "([^"]*)"'))||[])[1]||'?';
function addGames(arr){arr.forEach(x=>{if(!lib.some(l=>l.pgn===x.pgn))lib.push(x)});renderLib()}
$('#load').onclick=async()=>{const u=$('#user').value.trim().toLowerCase(),f=$('#from').value,t=$('#to').value;if(!u)return;setStatus('Fetching archives…');
 try{const r=await fetch(`https://api.chess.com/pub/player/${u}/games/archives`);if(!r.ok)throw 0;
  const urls=(await r.json()).archives.filter(a=>{const m=a.slice(-7).replace('/','-');return(!f||m>=f)&&(!t||m<=t)}).reverse();let n=0;
  for(const a of urls){setStatus(`Loading ${a.slice(-7)}…`);const d=await(await fetch(a)).json();
   addGames(d.games.filter(g=>g.pgn).reverse().map(g=>({pgn:g.pgn,tc:g.time_class,date:new Date(g.end_time*1000).toLocaleDateString()})));n+=d.games.length}
  setStatus(`Imported ${n} games`)}catch{setStatus('User not found or chess.com API error')}};
const splitPgn=t=>t.split(/\r?\n\s*\r?\n(?=\[Event )/).map(s=>s.trim()).filter(s=>s.includes('['));
$('#file').onchange=async e=>{for(const f of e.target.files)addGames(splitPgn(await f.text()).map(pgn=>({pgn})));e.target.value=''};
$('#usepgn').onclick=()=>{const a=splitPgn($('#pgn').value);addGames(a.map(pgn=>({pgn})));if(a.length)open(lib.find(l=>l.pgn===a[0]))};
function renderLib(){const me=$('#user').value.trim().toLowerCase();
 $('#lib').innerHTML=lib.map((g,i)=>{const w=tag(g.pgn,'White'),b=tag(g.pgn,'Black'),r=tag(g.pgn,'Result'),mw=w.toLowerCase()===me,mb=b.toLowerCase()===me;
  const c=r==='1/2-1/2'||!(mw||mb)?'D':((r==='1-0')===mw)?'W':'L';
  return`<div class="g${G===g.G&&G?' on':''}" data-i="${i}"><span>${mb?'⬛':'⬜'} ${esc(w)} vs ${esc(b)}${g.G&&g.G.done?` <span class="mut">${g.G.acc.w.toFixed(0)}% · ${g.G.acc.b.toFixed(0)}%</span>`:''}</span><span><b class="${c}">${esc(r)}</b> <span class="mut">${esc(g.tc||'')} ${esc(g.date||tag(g.pgn,'Date'))}</span></span></div>`}).join('')}
$('#lib').onclick=e=>{const el=e.target.closest('.g');if(el)open(lib[+el.dataset.i])};

/* ---------- Game model ---------- */
const FB=[['e4 e5 Nf3 Nc6 Bb5','Ruy Lopez'],['e4 e5 Nf3 Nc6 Bc4','Italian Game'],['e4 c5','Sicilian Defense'],['e4 e6','French Defense'],['e4 c6','Caro-Kann Defense'],['e4 d5','Scandinavian Defense'],['e4 Nf6',"Alekhine's Defense"],['e4 e5',"King's Pawn Game"],['d4 d5 c4',"Queen's Gambit"],['d4 Nf6 c4 g6',"King's Indian Defense"],['d4 Nf6','Indian Defense'],['d4 d5',"Queen's Pawn Game"],['Nf3','Reti Opening'],['c4','English Opening'],['e4',"King's Pawn Opening"],['d4',"Queen's Pawn Opening"]];
function openingInfo(h,mv){const u=h.ECOUrl;if(u){const seg=u.split('/').pop().split('-'),i=seg.findIndex(s=>/^\d+\./.test(s)),name=(i<0?seg:seg.slice(0,i)).join(' ');
  const ms=[...u.split('/').pop().matchAll(/(\d+)(\.\.\.|\.)/g)],l=ms[ms.length-1];return{name,ply:l?(l[2]==='.'?2*l[1]-1:2*l[1]):4}}
 const s=mv.slice(0,8).map(m=>m.san).join(' '),f=FB.find(([k])=>s.startsWith(k));
 return h.Opening&&h.Opening!=='?'?{name:h.Opening,ply:f?f[0].split(' ').length:4}:f?{name:f[1],ply:f[0].split(' ').length}:{name:'Unknown opening',ply:0}}
function open(item){if(busy)return;const c=new Chess();if(!c.load_pgn(item.pgn)){setStatus('Could not parse that PGN');return}
 if(item.G)G=item.G;else{const h=c.header(),mv=c.history({verbose:true}),r=new Chess();if(h.FEN&&h.SetUp==='1')r.load(h.FEN);
  const fens=[r.fen()];mv.forEach(m=>{r.move({from:m.from,to:m.to,promotion:m.promotion});fens.push(r.fen())});
  const op=openingInfo(h,mv);G=item.G={h,mv,fens,opening:op.name,bookPly:op.ply,ev:[],cls:[],done:false}}
 const me=$('#user').value.trim().toLowerCase();flipped=!!me&&(G.h.Black||'').toLowerCase()===me;
 cur=0;$('#go').disabled=false;$('#all').disabled=false;renderLib();render();setStatus('Game loaded - start the review')}

/* ---------- Analysis ---------- */
async function analyze(g,d,onp){g.ev=new Array(g.fens.length);let done=0;const q=g.fens.map((_,i)=>i);
 await Promise.all(pool.map(async o=>{await o.ready;
  for(let i;(i=q.shift())!==undefined;){const f=g.fens[i],stm=f.split(' ')[1]==='w'?1:-1,c=new Chess(f);
   if(c.game_over()){const mt=c.in_checkmate();g.ev[i]={cp:mt?-stm*10000:0,mate:mt?0:null,pv:[],alt:null}}
   else{const k=f+d;let r=cache.get(k);if(!r){r=await ask(o,f,d);cache.set(k,r)}
    g.ev[i]={cp:stm*cpOf(r.t?r:{t:'cp',v:0}),mate:r.t==='mate'?stm*r.v:null,best:r.best,pv:r.pv||[r.best],alt:r.alt?stm*cpOf(r.alt):null}}
   onp(++done/g.fens.length)}}));
 classify(g);g.done=true}
const sanOf=(fen,u)=>{try{const m=new Chess(fen).move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});return m?m.san:u}catch{return u}};
const mat=f=>{let s=0;for(const ch of f.split(' ')[0])if(V[ch.toUpperCase()])s+=(ch===ch.toUpperCase()?1:-1)*V[ch.toUpperCase()];return s};
const nonPawn=f=>[...f.split(' ')[0]].reduce((t,ch)=>t+(/[NBRQnbrq]/.test(ch)?V[ch.toUpperCase()]:0),0);
function play(fen,pv,n){const c=new Chess(fen),san=[];for(const u of pv.slice(0,n)){const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;san.push(m.san)}return{fen:c.fen(),san}}
function classify(g){g.cls=g.mv.map((m,i)=>{const s=m.color==='w'?1:-1,b=g.ev[i],a=g.ev[i+1],wb=wp(s*b.cp),wa=wp(s*a.cp),diff=Math.max(0,wb-wa);
 const uci=m.from+m.to+(m.promotion||''),isBest=uci===b.best;
 const acc=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*diff)-3.1669));
 const phase=i<20?'Opening':nonPawn(g.fens[i])<=20?'Endgame':'Middlegame';
 let k=isBest?'best':diff<2?'excellent':diff<5?'good':diff<10?'inacc':diff<20?'mist':'blun';
 const ex=isBest?{text:"The engine's top choice.",tags:[]}:explain(g,i,s,b,a,diff,k,phase);
 if(BAD.includes(k)||k==='blun'){if(diff>=10&&diff<25&&ex.tags.some(t=>/^Missed/.test(t)))k='miss'}
 if(i<g.bookPly&&diff<8)k='book';
 else if(k==='best'||diff<3){
  const lp=a.pv&&a.pv.length?play(g.fens[i+1],a.pv,1):{fen:g.fens[i+1]},sac=s*(mat(lp.fen)-mat(g.fens[i]));
  if(sac<=-2&&wa>=45&&wb<92&&V[(m.piece||'p').toUpperCase()]>=3&&!m.captured)k='brilliant';
  else if(isBest&&b.alt!=null&&wb<96&&wb-wp(s*b.alt)>=15)k='great'}
 return{k,diff,acc,wb,wa,phase,...ex}});
 const side=c=>{const a=g.cls.filter((_,i)=>g.mv[i].color===c);return a.reduce((t,x)=>t+x.acc,0)/(a.length||1)};g.acc={w:side('w'),b:side('b')}}
function explain(g,i,s,b,a,diff,k,phase){const bs=sanOf(g.fens[i],b.best||'');let t='',tags=[];const bad=BAD.includes(k);
 const lb=play(g.fens[i],b.pv,4),lp=play(g.fens[i+1],a.pv,3);
 if(b.mate!=null&&s*b.mate>0&&b.mate!==0){tags.push('Missed mate');t+=`${bs} forces mate in ${Math.abs(b.mate)}. `}
 else if(a.mate!=null&&s*a.mate<0){tags.push('Allows mate');t+=`This lets the opponent force mate in ${Math.abs(a.mate)}. `}
 else if(wp(s*b.cp)>=80&&wp(s*a.cp)<60&&diff>=10){tags.push('Missed win');t+=`You were clearly winning (${fmtE(b)}) and this gives it away. `}
 const gain=s*(mat(lb.fen)-mat(lp.fen));
 if(!tags.length&&gain>=1&&diff>=5){tags.push('Missed tactic');t+=`${bs} wins about ${gain} pawn${gain>1?'s':''} of material (${lb.san.join(' ')}). `}
 else if(!tags.length&&/[x+#]/.test(bs)&&diff>=10){tags.push('Missed tactic');t+=`${bs} was a strong forcing ${bs.includes('x')?'capture':'check'}. `}
 if(bad&&phase==='Opening')tags.push('Opening mistake');if(bad&&phase==='Endgame')tags.push('Endgame error');
 t+=`${bs} keeps the evaluation near ${fmtE(b)} instead of ${fmtE(a)}.`;return{text:t,tags}}
const rating=a=>{const P=[[30,300],[50,500],[65,800],[75,1100],[85,1500],[90,1800],[94,2100],[97,2500],[100,2900]];if(a<=30)return 300;for(let i=1;i<P.length;i++)if(a<=P[i][0]){const[x0,y0]=P[i-1],[x1,y1]=P[i];return Math.round((y0+(y1-y0)*(a-x0)/(x1-x0))/50)*50}return 2900};

/* ---------- Rendering ---------- */
const moveLbl=i=>`${Math.floor(i/2)+1}${i%2?'...':'.'} ${G.mv[i].san}`;
function render(){if(!G)return;drawBoard();drawPlayers();drawCoach();drawMoves();drawGraph();drawSummary()}
const piece=p=>`<img src="pieces/${p===p.toUpperCase()?'w':'b'}${p.toUpperCase()}.svg" alt="" draggable="false">`;
function drawBoard(){const rows=G.fens[cur].split(' ')[0].split('/').map(r=>[...r].flatMap(c=>/\d/.test(c)?Array(+c).fill(''):[c])),lm=cur?G.mv[cur-1]:null,c=G.cls[cur-1];let h='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const ry=flipped?7-y:y,rx=flipped?7-x:x,p=rows[ry][rx],sq='abcdefgh'[rx]+(8-ry);
  h+=`<div class="sq ${(rx+ry)%2?'d':'l'}${lm&&(lm.from===sq||lm.to===sq)?' h':''}">${x===0?`<span class="co r">${8-ry}</span>`:''}${y===7?`<span class="co f">${'abcdefgh'[rx]}</span>`:''}${p?piece(p):''}${c&&lm.to===sq?mk(c.k):''}</div>`}
 $('#board').innerHTML=h;const e=G.ev[cur],f=e?wp(e.cp):50;
 $('#barw').style.cssText=`height:${f}%;${flipped?'top:0':'bottom:0'}`;const lb=$('#barl');
 if(e){const wl=e.cp>=0;lb.textContent=e.mate!=null?(e.mate===0?'#':'M'+Math.abs(e.mate)):Math.abs(e.cp/100).toFixed(1);lb.style.cssText=`${wl!==flipped?'bottom:0':'top:0'};color:${wl?'#222':'#fff'}`}else lb.textContent='';
 let ar='';if(c&&BAD.includes(c.k)&&G.ev[cur-1].best)ar=arrow(G.ev[cur-1].best,'#81b64c');$('#arr').innerHTML=ar}
function arrow(u,col){const p=s=>{let f='abcdefgh'.indexOf(s[0]),r=8-+s[1];if(flipped){f=7-f;r=7-r}return[f+.5,r+.5]},[x1,y1]=p(u.slice(0,2)),[x2,y2]=p(u.slice(2,4)),a=Math.atan2(y2-y1,x2-x1),ex=x2-Math.cos(a)*.3,ey=y2-Math.sin(a)*.3;
 return`<g opacity=".85"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width=".17" stroke-linecap="round"/><polygon fill="${col}" points="${x2},${y2} ${ex+Math.sin(a)*.22},${ey-Math.cos(a)*.22} ${ex-Math.sin(a)*.22},${ey+Math.cos(a)*.22}"/></g>`}
function drawPlayers(){const pl=(n,elo,k,a)=>`<div class="av ${k?'k':''}">${esc((n||'?')[0].toUpperCase())}</div><span>${esc(n)}<small>(${esc(elo||'?')})</small></span>${G.done?`<span class="ac">${a.toFixed(1)}%</span>`:''}`;
 const w=pl(G.h.White,G.h.WhiteElo,0,G.done&&G.acc.w),b=pl(G.h.Black,G.h.BlackElo,1,G.done&&G.acc.b);$('#top').innerHTML=flipped?w:b;$('#bot').innerHTML=flipped?b:w}
function coachText(i){const c=G.cls[i],m=G.mv[i],bs=sanOf(G.fens[i],G.ev[i].best||'');
 const sub={brilliant:'A clever sacrifice that holds the position together.',great:'A critical move - the alternatives are clearly worse.',best:"It's the engine's top choice.",excellent:'Almost as strong as the best move.',good:'A decent move, but there was a slightly better one.',book:G.opening}[c.k];
 return{title:`<b>${esc(m.san)}</b> ${PHR[c.k]}`,sub:sub||`Best was <b>${esc(bs)}</b>. ${esc(c.text)}`}}
function drawCoach(){const el=$('#coach');
 if(!cur){el.innerHTML=`<div class="ch"><img src="logo.svg" width="44" alt=""><div><h2>${esc(G.opening)}</h2><p>${esc(G.h.White)} vs ${esc(G.h.Black)} · ${esc(G.h.Date||'')} · ${esc(G.h.Result||'')}</p></div></div>`+(G.ev[0]?`<div class="evl"><span class="chip">Start ${fmtE(G.ev[0])}</span></div>`:'');return}
 const c=G.cls[cur-1];if(!c){el.innerHTML=`<div class="ch"><div><h2>${moveLbl(cur-1)}</h2><p>Start the review to see the coach's verdict.</p></div></div>`;return}
 const t=coachText(cur-1),e=G.ev[cur],p=wp(e.cp);
 el.innerHTML=`<div class="ch">${mk(c.k)}<div><h2>${t.title}</h2><p>${t.sub}</p></div></div><div class="evl"><span class="chip">Eval ${fmtE(e)}${e.mate==null?' ('+Math.round(e.cp)+' cp)':''}</span><span class="chip">White ${p.toFixed(0)}% · Black ${(100-p).toFixed(0)}%</span><span class="chip">${c.phase}</span>${c.tags.map(x=>`<span class="chip t">${x}</span>`).join('')}</div>`}
function drawMoves(){$('#mvp').hidden=!G.mv.length;let h='';for(let i=0;i<G.mv.length;i+=2){h+=`<div class="mr"><span class="mn">${i/2+1}</span>`;for(let j=i;j<i+2;j++){const m=G.mv[j];h+=m?`<span class="mc${cur===j+1?' on':''}" data-i="${j+1}">${G.cls[j]?mk(G.cls[j].k,'s'):''}${m.san}</span>`:'<span></span>'}h+='</div>'}
 const box=$('#moves');box.innerHTML=h;const on=box.querySelector('.on');if(on)box.scrollTop=on.offsetTop-box.clientHeight/2}
$('#moves').onclick=e=>{const c=e.target.closest('.mc');if(c){cur=+c.dataset.i;render()}};
function drawGraph(){$('#gr').hidden=!G.done;if(!G.done)return;const c=$('#graph'),x=c.getContext('2d'),W=c.width,H=c.height;x.clearRect(0,0,W,H);x.fillStyle='#403d39';x.fillRect(0,0,W,H);
 const X=i=>i/(G.fens.length-1||1)*W,Y=i=>H-wp(G.ev[i].cp)/100*H;x.fillStyle='#fff';x.beginPath();x.moveTo(0,H);G.ev.forEach((_,i)=>x.lineTo(X(i),Y(i)));x.lineTo(W,H);x.fill();
 x.fillStyle='#fa412d';G.cls.forEach((c,i)=>{if(c.k==='blun'){x.beginPath();x.arc(X(i+1),Y(i+1),4,0,7);x.fill()}});x.fillStyle='#81b64c';x.fillRect(X(cur)-1,0,2.5,H)}
$('#graph').onclick=e=>{if(!G||!G.done)return;const r=e.target.getBoundingClientRect();cur=Math.round((e.clientX-r.left)/r.width*(G.fens.length-1));render()};
function drawSummary(){['#sum','#key','#exp'].forEach(s=>$(s).hidden=!G.done);if(!G.done)return;
 const cnt=(col,k)=>G.cls.filter((c,i)=>G.mv[i].color===col&&c.k===k).length,tg=(col,t)=>G.cls.filter((c,i)=>G.mv[i].color===col&&c.tags.includes(t)).length;
 const rows=Object.keys(LBL).map(k=>`<tr><td>${mk(k,'s')} ${LBL[k]}</td><td>${cnt('w',k)}</td><td>${cnt('b',k)}</td></tr>`).join('')+
 ['Missed win','Missed tactic','Missed mate','Opening mistake','Endgame error'].map(t=>`<tr><td class="mut">${t}</td><td>${tg('w',t)}</td><td>${tg('b',t)}</td></tr>`).join('');
 const top=G.cls.map((c,i)=>({c,i})).filter(o=>BAD.includes(o.c.k)).sort((a,b)=>b.c.diff-a.c.diff),t0=top[0];
 $('#sum').innerHTML=`<h3>Game Review</h3><div class="acs"><div class="acb w"><span>${esc(G.h.White)}</span><b>${G.acc.w.toFixed(1)}</b><span>Accuracy</span></div><div class="acb k"><span>${esc(G.h.Black)}</span><b>${G.acc.b.toFixed(1)}</b><span>Accuracy</span></div></div>
 <div class="rate"><span>Est. game rating</span><span><b>${rating(G.acc.w)}</b> · <b>${rating(G.acc.b)}</b></span></div>
 <p class="mut">${esc(G.opening)}. ${t0?`Most critical moment: ${moveLbl(t0.i)} (${LBL[t0.c.k].toLowerCase()}, -${t0.c.diff.toFixed(0)}% win chance).`:'Both sides played very accurately.'}</p>
 <table><tr><th></th><th>White</th><th>Black</th></tr>${rows}</table>`;
 $('#key').innerHTML=`<h3>Key moments</h3>`+(top.slice(0,5).map(o=>`<div class="k" data-i="${o.i+1}">${mk(o.c.k,'s')} ${moveLbl(o.i)} <span class="mut">${o.c.tags.join(', ')}</span></div>`).join('')||'<span class="mut">No significant errors.</span>')}
$('#key').onclick=e=>{const k=e.target.closest('.k');if(k){cur=+k.dataset.i;render();scrollTo({top:0,behavior:'smooth'})}};

/* ---------- Controls ---------- */
const go=n=>{if(!G)return;cur=Math.max(0,Math.min(G.mv.length,n));render()};
$('#prev').onclick=()=>go(cur-1);$('#next').onclick=()=>go(cur+1);$('#first').onclick=()=>go(0);$('#last').onclick=()=>go(G?G.mv.length:0);$('#flip').onclick=()=>{flipped=!flipped;render()};
onkeydown=e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='ArrowLeft')go(cur-1);if(e.key==='ArrowRight')go(cur+1);if(e.key==='ArrowUp')go(0);if(e.key==='ArrowDown')go(G?G.mv.length:0)};
async function run(g,label){setStatus('Reviewing'+label+'…');await analyze(g,+$('#depth').value,p=>{$('#pb').style.width=p*100+'%';if(g===G)setStatus(`Reviewing${label} ${Math.round(p*100)}%`)})}
const lock=v=>{busy=v;$('#go').disabled=$('#all').disabled=v};
$('#go').onclick=async()=>{if(!G||busy)return;lock(true);await run(G,'');lock(false);setStatus('Review complete');renderLib();cur=0;render()};
$('#all').onclick=async()=>{if(busy)return;let n=0;for(const it of lib){busy=false;open(it);if(!G||G.done)continue;lock(true);await run(G,` ${++n}`);lock(false);renderLib();render()}setStatus('All games reviewed')};

/* ---------- Export ---------- */
const dl=(name,text,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3)};
function pgnOut(g){const h=Object.entries(g.h).filter(([k])=>k!=='Annotator').map(([k,v])=>`[${k} "${v}"]`).join('\n')+'\n[Annotator "ChessLens / Stockfish 19"]\n\n';
 return h+g.mv.map((m,i)=>{const c=g.cls[i],e=g.ev[i+1];return(m.color==='w'?`${i/2+1}. `:'')+m.san+(c&&NAG[c.k]?' '+NAG[c.k]:'')+(e?` {[%eval ${e.mate!=null?'#'+e.mate:(e.cp/100).toFixed(2)}] ${LBL[c.k]}${!['best','brilliant','great','book'].includes(c.k)&&g.ev[i].best?'; best was '+sanOf(g.fens[i],g.ev[i].best):''}}`:'')}).join(' ')+' '+(g.h.Result||'*')+'\n'}
const jsonOut=g=>({headers:g.h,opening:g.opening,accuracy:g.acc,moves:g.mv.map((m,i)=>({ply:i+1,san:m.san,fen:g.fens[i+1],eval_cp:g.ev[i+1].cp,mate:g.ev[i+1].mate,class:g.cls[i].k,win_chance_lost:+g.cls[i].diff.toFixed(1),best:g.ev[i].best,explanation:g.cls[i].text,tags:g.cls[i].tags,phase:g.cls[i].phase}))});
function report(g){const r=g.mv.map((m,i)=>{const c=g.cls[i],b=!['best','brilliant','great','book','excellent','good'].includes(c.k);return`<tr><td>${Math.floor(i/2)+1}${i%2?'...':'.'} ${esc(m.san)}</td><td>${LBL[c.k]}</td><td>${fmtE(g.ev[i+1])}</td><td>${b?esc(sanOf(g.fens[i],g.ev[i].best||'')):''}</td><td>${b?esc(c.text):''}</td></tr>`}).join('');
 return`<!DOCTYPE html><meta charset="utf-8"><title>Game report</title><style>body{font:14px system-ui;max-width:900px;margin:20px auto}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}table{border-collapse:collapse;width:100%}</style><h1>${esc(g.h.White)} vs ${esc(g.h.Black)}</h1><p>${esc(g.h.Date||'')} · ${esc(g.h.Result)} · ${esc(g.opening)}</p><p>Accuracy: White ${g.acc.w.toFixed(1)}%, Black ${g.acc.b.toFixed(1)}% (Stockfish 19)</p><table><tr><th>Move</th><th>Rating</th><th>Eval</th><th>Best</th><th>Why</th></tr>${r}</table>`}
$('#exp').onclick=e=>{const x=e.target.dataset.x;if(!x)return;const all=lib.filter(l=>l.G&&l.G.done).map(l=>l.G);
 if(x.startsWith('all')){if(!all.length)return setStatus('Review a game first');return x==='allpgn'?dl('analyzed-games.pgn',all.map(pgnOut).join('\n'),'application/x-chess-pgn'):dl('analyzed-games.json',JSON.stringify(all.map(jsonOut),null,1),'application/json')}
 if(!G||!G.done)return setStatus('Review this game first');const n=`${G.h.White}-vs-${G.h.Black}`.replace(/\W+/g,'_');
 x==='pgn'?dl(n+'.pgn',pgnOut(G),'application/x-chess-pgn'):x==='json'?dl(n+'.json',JSON.stringify(jsonOut(G),null,1),'application/json'):dl(n+'-report.html',report(G),'text/html')};
