'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const U={K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'},V={P:1,N:3,B:3,R:5,Q:9};
const LBL={best:'Best',exc:'Excellent',good:'Good',inacc:'Inaccuracy',mist:'Mistake',blun:'Blunder'},SYM={inacc:'?!',mist:'?',blun:'??'},NAG={inacc:'$6',mist:'$2',blun:'$4'};
const wp=cp=>50+50*(2/(1+Math.exp(-0.00368208*Math.max(-1000,Math.min(1000,cp))))-1);
const fmtE=e=>e.mate!=null?(e.mate===0?'#':(e.mate>0?'+':'-')+'M'+Math.abs(e.mate)):(e.cp>0?'+':'')+(e.cp/100).toFixed(2);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const setStatus=t=>$('#status').textContent=t;
let lib=[],G=null,cur=0,flipped=false,busy=false;const cache=new Map();

/* ---------- Stockfish worker pool ---------- */
const NW=Math.max(1,Math.min(4,Math.floor((navigator.hardwareConcurrency||2)/2)));
const pool=[...Array(NW)].map(()=>{const o={w:new Worker('engine/stockfish-19-lite-single.js'),last:null,res:null};
 o.ready=new Promise(r=>o.rdy=r);
 o.w.onmessage=e=>{const l=String(e.data);
  if(l==='uciok'){o.w.postMessage('setoption name Hash value 16');o.w.postMessage('isready')}
  else if(l==='readyok'){o.rdy();setStatus('Engine ready ('+NW+' thread'+(NW>1?'s':'')+')')}
  else if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const m=l.match(/score (cp|mate) (-?\d+)/);if(m)o.last={t:m[1],v:+m[2],pv:l.split(' pv ')[1].trim().split(' ')}}
  else if(l.startsWith('bestmove')){const r=o.res;o.res=null;r&&r({...o.last,best:l.split(' ')[1]})}};
 o.w.onerror=()=>setStatus('Engine failed to load - upload the engine/ folder next to index.html');
 o.w.postMessage('uci');return o});
const ask=(o,fen,d)=>new Promise(r=>{o.last=null;o.res=r;o.w.postMessage('position fen '+fen);o.w.postMessage('go depth '+d)});

/* ---------- Import ---------- */
const now=new Date(),ym=d=>d.toISOString().slice(0,7);
$('#to').value=ym(now);$('#from').value=ym(new Date(now.getFullYear(),now.getMonth()-1,1));
const tag=(p,n)=>(p.match(new RegExp('\\['+n+' "([^"]*)"'))||[])[1]||'?';
function addGames(arr){arr.forEach(x=>{if(!lib.some(l=>l.pgn===x.pgn))lib.push(x)});renderLib()}
$('#load').onclick=async()=>{const u=$('#user').value.trim().toLowerCase(),f=$('#from').value,t=$('#to').value;if(!u)return;
 setStatus('Fetching archives…');
 try{const r=await fetch(`https://api.chess.com/pub/player/${u}/games/archives`);if(!r.ok)throw 0;
  const urls=(await r.json()).archives.filter(a=>{const m=a.slice(-7).replace('/','-');return(!f||m>=f)&&(!t||m<=t)});
  let n=0;for(const a of urls){setStatus(`Loading ${a.slice(-7)}…`);const d=await(await fetch(a)).json();
   addGames(d.games.filter(g=>g.pgn).reverse().map(g=>({pgn:g.pgn,tc:g.time_class,date:new Date(g.end_time*1000).toLocaleDateString()})));n+=d.games.length}
  setStatus(`Imported ${n} games`)}catch{setStatus('User not found or chess.com API error')}};
const splitPgn=t=>t.split(/\r?\n\s*\r?\n(?=\[Event )/).map(s=>s.trim()).filter(s=>s.includes('['));
$('#file').onchange=async e=>{for(const f of e.target.files)addGames(splitPgn(await f.text()).map(pgn=>({pgn})));e.target.value=''};
$('#usepgn').onclick=()=>{const a=splitPgn($('#pgn').value);addGames(a.map(pgn=>({pgn})));if(a.length)open(lib.find(l=>l.pgn===a[0]))};
function renderLib(){const me=$('#user').value.trim().toLowerCase();
 $('#lib').innerHTML=lib.map((g,i)=>{const w=tag(g.pgn,'White'),b=tag(g.pgn,'Black'),r=tag(g.pgn,'Result'),mw=w.toLowerCase()===me,mb=b.toLowerCase()===me;
  const c=r==='1/2-1/2'?'D':(r==='1-0')===mw&&(mw||mb)?'W':(mw||mb)?'L':'D';
  return`<div class="g${G===g?' on':''}" data-i="${i}"><span>${mb?'⬛':'⬜'} ${esc(w)} vs ${esc(b)}${g.G&&g.G.done?`<span class="acc">${g.G.acc.w.toFixed(0)}% / ${g.G.acc.b.toFixed(0)}%</span>`:''}</span><span><b class="${c}">${esc(r)}</b> <span class="mut">${esc(g.tc||'')} ${esc(g.date||tag(g.pgn,'Date'))}</span></span></div>`}).join('')}
$('#lib').onclick=e=>{const el=e.target.closest('.g');if(el)open(lib[+el.dataset.i])};

/* ---------- Game model ---------- */
function open(item){if(busy)return;const c=new Chess();if(!c.load_pgn(item.pgn)){setStatus('Could not parse that PGN');return}
 if(item.G){G=item.G}else{const h=c.header(),mv=c.history({verbose:true}),r=new Chess();if(h.FEN&&h.SetUp==='1')r.load(h.FEN);
  const fens=[r.fen()];mv.forEach(m=>{r.move({from:m.from,to:m.to,promotion:m.promotion});fens.push(r.fen())});
  G=item.G={h,mv,fens,item,opening:openingName(h,mv),ev:[],cls:[],done:false}}
 const me=$('#user').value.trim().toLowerCase();flipped=!!me&&(G.h.Black||'').toLowerCase()===me;
 cur=0;$('#go').disabled=false;$('#all').disabled=!lib.length;renderLib();render();setStatus('Game loaded - press Analyze')}
const FB=[['e4 e5 Nf3 Nc6 Bb5','Ruy Lopez'],['e4 e5 Nf3 Nc6 Bc4','Italian Game'],['e4 c5','Sicilian Defense'],['e4 e6','French Defense'],['e4 c6','Caro-Kann Defense'],['e4 d5','Scandinavian Defense'],['e4 Nf6',"Alekhine's Defense"],['e4 e5',"King's Pawn Game"],['d4 d5 c4',"Queen's Gambit"],['d4 Nf6 c4 g6',"King's Indian Defense"],['d4 Nf6','Indian Defense'],['d4 d5',"Queen's Pawn Game"],['Nf3','Reti Opening'],['c4','English Opening'],['e4',"King's Pawn Opening"],['d4',"Queen's Pawn Opening"]];
function openingName(h,mv){const u=h.ECOUrl;if(u){const seg=u.split('/').pop().split('-'),i=seg.findIndex(s=>/^\d+\.|^\d+\.\.\./.test(s));return(i<0?seg:seg.slice(0,i)).join(' ')}
 if(h.Opening&&h.Opening!=='?')return h.Opening;const s=mv.slice(0,8).map(m=>m.san).join(' ');const f=FB.find(([k])=>s.startsWith(k));return f?f[1]:'Unknown opening'}

/* ---------- Analysis ---------- */
async function analyze(g,d,onp){g.ev=new Array(g.fens.length);let done=0;const q=g.fens.map((_,i)=>i);
 await Promise.all(pool.map(async o=>{await o.ready;
  for(let i;(i=q.shift())!==undefined;){const f=g.fens[i],stm=f.split(' ')[1]==='w'?1:-1,c=new Chess(f);
   if(c.game_over()){const mt=c.in_checkmate();g.ev[i]={cp:mt?-stm*10000:0,mate:mt?0:null,pv:[]}}
   else{const k=f+d;let r=cache.get(k);if(!r){r=await ask(o,f,d);cache.set(k,r)}
    g.ev[i]={cp:r.t==='mate'?Math.sign(stm*r.v)*(10000-Math.abs(r.v)*10):stm*(r.v||0),mate:r.t==='mate'?stm*r.v:null,best:r.best,pv:r.pv||[r.best]}}
   onp(++done/g.fens.length)}}));
 classify(g);g.done=true}
const sanOf=(fen,u)=>{try{const m=new Chess(fen).move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});return m?m.san:u}catch{return u}};
const mat=f=>{let s=0;for(const ch of f.split(' ')[0])if(V[ch.toUpperCase()])s+=(ch===ch.toUpperCase()?1:-1)*V[ch.toUpperCase()];return s};
const nonPawn=f=>[...f.split(' ')[0]].reduce((t,ch)=>t+(/[NBRQnbrq]/.test(ch)?V[ch.toUpperCase()]:0),0);
function play(fen,pv,n){const c=new Chess(fen),san=[];for(const u of pv.slice(0,n)){const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;san.push(m.san)}return{fen:c.fen(),san}}
function classify(g){g.cls=g.mv.map((m,i)=>{const s=m.color==='w'?1:-1,b=g.ev[i],a=g.ev[i+1],wb=wp(s*b.cp),wa=wp(s*a.cp),diff=Math.max(0,wb-wa);
 const uci=m.from+m.to+(m.promotion||''),k=uci===b.best?'best':diff<2?'exc':diff<5?'good':diff<10?'inacc':diff<20?'mist':'blun';
 const acc=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*diff)-3.1669));
 const phase=i<20?'Opening':nonPawn(g.fens[i])<=20?'Endgame':'Middlegame',bad=['inacc','mist','blun'].includes(k);
 return{k,diff,acc,wb,wa,phase,bad,...(k==='best'?{text:"The engine's top choice.",tags:[]}:explain(g,i,s,b,a,diff,k,phase))}});
 const side=c=>{const a=g.cls.filter((_,i)=>g.mv[i].color===c);return a.reduce((t,x)=>t+x.acc,0)/(a.length||1)};g.acc={w:side('w'),b:side('b')}}
function explain(g,i,s,b,a,diff,k,phase){const bs=sanOf(g.fens[i],b.best||'');let t='',tags=[];const bad=['inacc','mist','blun'].includes(k);
 const lb=play(g.fens[i],b.pv,4),lp=play(g.fens[i+1],a.pv,3);
 if(b.mate!=null&&s*b.mate>0&&b.mate!==0){tags.push('Missed mate');t+=`${bs} leads to a forced mate in ${Math.abs(b.mate)}. `}
 else if(a.mate!=null&&s*a.mate<0){tags.push('Allows mate');t+=`This lets the opponent force mate in ${Math.abs(a.mate)}. `}
 else if(wp(s*b.cp)>=80&&wp(s*a.cp)<60&&diff>=10){tags.push('Missed win');t+=`You were clearly winning (${fmtE(b)}); this gives it away. `}
 const gain=s*(mat(lb.fen)-mat(lp.fen));
 if(!tags.length&&gain>=1&&diff>=5){tags.push('Missed tactic');t+=`${bs} wins about ${gain} pawn${gain>1?'s':''} of material (${lb.san.join(' ')}). `}
 else if(!tags.length&&/[x+#]/.test(bs)&&diff>=10){tags.push('Missed tactic');t+=`${bs} was a strong forcing ${bs.includes('x')?'capture':'check'}. `}
 if(bad&&phase==='Opening')tags.push('Opening mistake');if(bad&&phase==='Endgame')tags.push('Endgame error');
 t+=`${bs} keeps the evaluation near ${fmtE(b)} instead of ${fmtE(a)}.`;return{text:t,tags}}

/* ---------- Rendering ---------- */
const moveLbl=i=>`${Math.floor(i/2)+1}${i%2?'...':'.'} ${G.mv[i].san}`;
function render(){if(!G)return;drawBoard();drawPlayers();drawCm();drawMoves();drawGraph();drawSummary()}
function drawBoard(){const rows=G.fens[cur].split(' ')[0].split('/').map(r=>[...r].flatMap(c=>/\d/.test(c)?Array(+c).fill(''):[c])),lm=cur?G.mv[cur-1]:null;let h='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const ry=flipped?7-y:y,rx=flipped?7-x:x,p=rows[ry][rx],sq='abcdefgh'[rx]+(8-ry);
  h+=`<div class="sq ${(rx+ry)%2?'d':'l'}${lm&&(lm.from===sq||lm.to===sq)?' h':''}">${p?`<span class="${p===p.toUpperCase()?'pw':'pb'}">${U[p.toUpperCase()]}</span>`:''}</div>`}
 $('#board').innerHTML=h;const e=G.ev[cur];$('#barw').style.height=(e?wp(e.cp):50)+'%';$('#bar').style.transform=flipped?'rotate(180deg)':'';
 let ar='';const c=G.cls[cur-1];if(c&&c.k!=='best'&&G.ev[cur-1].best)ar=arrow(G.ev[cur-1].best,'#81b64c')+arrow(lm.from+lm.to,'#fa412d',.6);$('#arr').innerHTML=ar}
function arrow(u,col,op=.85){const p=s=>{let f='abcdefgh'.indexOf(s[0]),r=8-+s[1];if(flipped){f=7-f;r=7-r}return[f+.5,r+.5]},[x1,y1]=p(u.slice(0,2)),[x2,y2]=p(u.slice(2,4)),a=Math.atan2(y2-y1,x2-x1),L=.3,ex=x2-Math.cos(a)*L,ey=y2-Math.sin(a)*L;
 return`<g opacity="${op}"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width=".16" stroke-linecap="round"/><polygon fill="${col}" points="${x2},${y2} ${ex+Math.sin(a)*.2},${ey-Math.cos(a)*.2} ${ex-Math.sin(a)*.2},${ey+Math.cos(a)*.2}"/></g>`}
function drawPlayers(){const w=`⬜ ${esc(G.h.White)} (${esc(G.h.WhiteElo||'?')})${G.done?` <span class="acc">${G.acc.w.toFixed(1)}%</span>`:''}`,b=`⬛ ${esc(G.h.Black)} (${esc(G.h.BlackElo||'?')})${G.done?` <span class="acc">${G.acc.b.toFixed(1)}%</span>`:''}`;
 $('#top').innerHTML=`<span>${flipped?w:b}</span>`;$('#bot').innerHTML=`<span>${flipped?b:w}</span><span class="mut">${esc(G.h.Result)}</span>`}
function drawCm(){const el=$('#cm'),e=G.ev[cur];if(!cur){el.innerHTML=`<h3>${esc(G.opening)}</h3><span class="mut">${esc(G.h.Event||'')} · ${esc(G.h.Date||'')} · ${esc(G.h.Termination||'')}</span>`+(e?`<p>Start evaluation ${fmtE(e)}</p>`:'');return}
 const c=G.cls[cur-1];if(!c){el.innerHTML=`<h3>${moveLbl(cur-1)}</h3><span class="mut">Press Analyze to evaluate this game.</span>`;return}
 const ev=G.ev[cur],pct=wp(ev.cp);
 el.innerHTML=`<h3>${moveLbl(cur-1)} <span class="badge ${c.k}">${LBL[c.k]}${SYM[c.k]?' '+SYM[c.k]:''}</span></h3>
 <div>Eval <b>${fmtE(ev)}</b> <span class="mut">(${ev.mate!=null?'mate':Math.round(ev.cp)+' cp'})</span> · Win chance: White <b>${pct.toFixed(0)}%</b> / Black <b>${(100-pct).toFixed(0)}%</b></div>
 <div class="mut">Win chance lost by this move: ${c.diff.toFixed(1)}% · ${c.phase}</div>${c.tags.map(t=>`<span class="chip">${t}</span>`).join('')}
 <p>${c.k==='best'?c.text:`<b>Best: ${sanOf(G.fens[cur-1],G.ev[cur-1].best||'')}</b> - ${esc(c.text)}`}</p>`}
function drawMoves(){let h='';G.mv.forEach((m,i)=>{if(!(i%2))h+=`<span class="n">${i/2+1}.</span>`;const c=G.cls[i];h+=`<span class="mv ${c?c.k:''}${cur===i+1?' on':''}" data-i="${i+1}">${m.san}${c&&SYM[c.k]?SYM[c.k]:''}</span>`});$('#moves').innerHTML=h}
$('#moves').onclick=e=>{const i=e.target.dataset.i;if(i){cur=+i;render()}};
function drawGraph(){const c=$('#graph'),x=c.getContext('2d'),W=c.width,H=c.height;x.clearRect(0,0,W,H);if(!G.done)return;
 const X=i=>i/(G.fens.length-1||1)*W,Y=i=>H-wp(G.ev[i].cp)/100*H;x.fillStyle='#f0efec';x.globalAlpha=.9;x.beginPath();x.moveTo(0,H);G.ev.forEach((_,i)=>x.lineTo(X(i),Y(i)));x.lineTo(W,H);x.fill();x.globalAlpha=1;
 x.fillStyle='#fa412d';G.cls.forEach((c,i)=>{if(c.k==='blun'){x.beginPath();x.arc(X(i+1),Y(i+1),4,0,7);x.fill()}});x.fillStyle='#81b64c';x.fillRect(X(cur)-1,0,2,H)}
$('#graph').onclick=e=>{if(!G||!G.done)return;const r=e.target.getBoundingClientRect();cur=Math.round((e.clientX-r.left)/r.width*(G.fens.length-1));render()};
function drawSummary(){if(!G.done){$('#sum').innerHTML='';$('#key').innerHTML='';return}
 const cnt=(col,k)=>G.cls.filter((c,i)=>G.mv[i].color===col&&c.k===k).length,tg=(col,t)=>G.cls.filter((c,i)=>G.mv[i].color===col&&c.tags.includes(t)).length;
 const rows=Object.keys(LBL).map(k=>`<tr><td><span class="badge ${k}">${LBL[k]}</span></td><td>${cnt('w',k)}</td><td>${cnt('b',k)}</td></tr>`).join('')+
 ['Missed win','Missed tactic','Missed mate','Opening mistake','Endgame error'].map(t=>`<tr><td class="mut">${t}</td><td>${tg('w',t)}</td><td>${tg('b',t)}</td></tr>`).join('');
 const top=G.cls.map((c,i)=>({c,i})).filter(o=>o.c.bad).sort((a,b)=>b.c.diff-a.c.diff),t0=top[0];
 const txt=`${esc(G.h.White)} (${G.acc.w.toFixed(1)}%) vs ${esc(G.h.Black)} (${G.acc.b.toFixed(1)}%), result ${esc(G.h.Result)}. Opening: ${esc(G.opening)}. `+(t0?`The most critical moment was ${moveLbl(t0.i)} (${LBL[t0.c.k].toLowerCase()}, -${t0.c.diff.toFixed(0)}% win chance).`:'Both sides played very accurately.');
 $('#sum').innerHTML=`<h3>Game summary</h3><p>${txt}</p><table><tr><th></th><th>White ${G.acc.w.toFixed(1)}%</th><th>Black ${G.acc.b.toFixed(1)}%</th></tr>${rows}</table>`;
 $('#key').innerHTML=`<h3>Key positions</h3>`+(top.slice(0,5).map(o=>`<div class="k" data-i="${o.i+1}"><span class="badge ${o.c.k}">${LBL[o.c.k]}</span> ${moveLbl(o.i)} <span class="mut">${o.c.tags.join(', ')}</span></div>`).join('')||'<span class="mut">No significant errors.</span>')}
$('#key').onclick=e=>{const k=e.target.closest('.k');if(k){cur=+k.dataset.i;render();scrollTo({top:0,behavior:'smooth'})}};

/* ---------- Controls ---------- */
const go=n=>{if(!G)return;cur=Math.max(0,Math.min(G.mv.length,n));render()};
$('#prev').onclick=()=>go(cur-1);$('#next').onclick=()=>go(cur+1);$('#first').onclick=()=>go(0);$('#last').onclick=()=>go(G?G.mv.length:0);$('#flip').onclick=()=>{flipped=!flipped;render()};
onkeydown=e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='ArrowLeft')go(cur-1);if(e.key==='ArrowRight')go(cur+1)};
$$('.tabs button').forEach(b=>b.onclick=()=>{$$('.tabs button').forEach(x=>x.classList.toggle('on',x===b));$$('.pan').forEach(p=>p.hidden=p.id!=='p-'+b.dataset.t)});
const prog=p=>$('#pb').style.width=(p*100)+'%';
async function run(g,label){setStatus('Analyzing'+label+'…');await analyze(g,+$('#depth').value,p=>{prog(p);if(g===G&&Math.round(p*100)%10===0)setStatus(`Analyzing${label} ${Math.round(p*100)}%`)})}
$('#go').onclick=async()=>{if(!G||busy)return;busy=true;$('#go').disabled=$('#all').disabled=true;await run(G,'');busy=false;$('#go').disabled=$('#all').disabled=false;setStatus('Analysis complete');renderLib();render()};
$('#all').onclick=async()=>{if(busy)return;busy=true;$('#go').disabled=$('#all').disabled=true;let n=0;
 for(const it of lib){if(!it.G){const c=new Chess();if(!c.load_pgn(it.pgn))continue;busy=false;open(it);busy=true}else G=it.G;if(G.done)continue;await run(G,` ${++n}/${lib.length}`);renderLib();render()}
 busy=false;$('#go').disabled=$('#all').disabled=false;setStatus('All games analyzed')};

/* ---------- Export ---------- */
const dl=(name,text,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3)};
function pgnOut(g){let h=Object.entries(g.h).filter(([k])=>k!=='Annotator').map(([k,v])=>`[${k} "${v}"]`).join('\n')+'\n[Annotator "ChessLens / Stockfish 19"]\n\n';
 return h+g.mv.map((m,i)=>{const c=g.cls[i],e=g.ev[i+1];return(m.color==='w'?`${i/2+1}. `:(i===0?`${Math.ceil(i/2)+1}... `:''))+m.san+(c&&NAG[c.k]?' '+NAG[c.k]:'')+(e?` {[%eval ${e.mate!=null?'#'+e.mate:(e.cp/100).toFixed(2)}] ${LBL[c.k]}${c.k!=='best'&&g.ev[i].best?'; best was '+sanOf(g.fens[i],g.ev[i].best):''}}`:'')}).join(' ')+' '+(g.h.Result||'*')+'\n'}
const jsonOut=g=>({headers:g.h,opening:g.opening,accuracy:g.acc,moves:g.mv.map((m,i)=>({ply:i+1,san:m.san,fen:g.fens[i+1],eval_cp:g.ev[i+1].cp,mate:g.ev[i+1].mate,class:g.cls[i].k,win_chance_lost:+g.cls[i].diff.toFixed(1),best:g.ev[i].best,explanation:g.cls[i].text,tags:g.cls[i].tags,phase:g.cls[i].phase}))});
function report(g){const r=g.mv.map((m,i)=>{const c=g.cls[i];return`<tr><td>${moveLbl(i)}</td><td>${LBL[c.k]}</td><td>${fmtE(g.ev[i+1])}</td><td>${c.k==='best'?'':esc(sanOf(g.fens[i],g.ev[i].best||''))}</td><td>${esc(c.k==='best'?'':c.text)}</td></tr>`}).join('');
 return`<!DOCTYPE html><meta charset="utf-8"><title>Game report</title><style>body{font:14px system-ui;max-width:900px;margin:20px auto}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}table{border-collapse:collapse;width:100%}</style><h1>${esc(g.h.White)} vs ${esc(g.h.Black)}</h1><p>${esc(g.h.Date||'')} · ${esc(g.h.Result)} · ${esc(g.opening)}</p><p>Accuracy: White ${g.acc.w.toFixed(1)}%, Black ${g.acc.b.toFixed(1)}% (Stockfish 19, depth ${$('#depth').value})</p><table><tr><th>Move</th><th>Rating</th><th>Eval</th><th>Best</th><th>Why</th></tr>${r}</table>`}
$('#p-export').onclick=e=>{const x=e.target.dataset.x;if(!x)return;const all=lib.filter(l=>l.G&&l.G.done).map(l=>l.G);
 if(x.startsWith('all')){if(!all.length)return setStatus('Analyze a game first');return x==='allpgn'?dl('analyzed-games.pgn',all.map(pgnOut).join('\n'),'application/x-chess-pgn'):dl('analyzed-games.json',JSON.stringify(all.map(jsonOut),null,1),'application/json')}
 if(!G||!G.done)return setStatus('Analyze this game first');const n=`${G.h.White}-vs-${G.h.Black}`.replace(/\W+/g,'_');
 x==='pgn'?dl(n+'.pgn',pgnOut(G),'application/x-chess-pgn'):x==='json'?dl(n+'.json',JSON.stringify(jsonOut(G),null,1),'application/json'):dl(n+'-report.html',report(G),'text/html')};
