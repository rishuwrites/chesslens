'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const PV={P:1,N:3,B:3,R:5,Q:9};
const LBL={brilliant:'Brilliant',great:'Great',best:'Best',excellent:'Excellent',good:'Good',book:'Book',inacc:'Inaccuracy',mist:'Mistake',miss:'Miss',blun:'Blunder'};
const SYM={brilliant:'!!',great:'!',best:'★',excellent:'👍',good:'✓',book:'📖',inacc:'?!',mist:'?',miss:'✕',blun:'??'};
const ANN={brilliant:'!!',great:'!',inacc:'?!',mist:'?',miss:'?',blun:'??'},NAG={brilliant:'$3',great:'$1',inacc:'$6',mist:'$2',miss:'$2',blun:'$4'};
const PHR={brilliant:'is brilliant',great:'is a great move',best:'is the best move',excellent:'is excellent',good:'is good',book:'is a book move',inacc:'is an inaccuracy',mist:'is a mistake',miss:'is a miss',blun:'is a blunder'};
const BAD=['inacc','mist','miss','blun'];
const wp=cp=>50+50*(2/(1+Math.exp(-0.00368208*Math.max(-1000,Math.min(1000,cp))))-1);
const fmtE=e=>e.mate!=null?(e.mate===0?'#':(e.mate>0?'+':'-')+'M'+Math.abs(e.mate)):(e.cp>0?'+':'')+(e.cp/100).toFixed(2);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let toastT;const setStatus=t=>{$('#status').textContent=t;const el=$('#toast');if(el){el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),2600)}};
const mk=(k,c='')=>`<i class="mk ${k} ${c}">${SYM[k]}</i>`;
let lib=[],G=null,cur=0,flipped=false,busy=false,V=null,sel=null,hint=false,liveOn=true;const cache=new Map();

/* ---------- Engine factory: native Stockfish inside the Android app, WebAssembly otherwise ---------- */
const NATIVE=!!(window.AndroidBridge&&AndroidBridge.nativeOk&&AndroidBridge.nativeOk());
const NMAP={};window.__nativeOut=(id,l)=>{const w=NMAP[id];if(w&&w.onmessage)w.onmessage({data:l})};
class NativeWorker{constructor(){this.id=AndroidBridge.engineStart();NMAP[this.id]=this;this.onmessage=null;this.onerror=null}
 postMessage(c){AndroidBridge.engineSend(this.id,c)}terminate(){AndroidBridge.engineStop(this.id)}}
const mkEngine=()=>{if(NATIVE){const w=new NativeWorker();if(w.id>0)return w}return new Worker('engine/stockfish-19-lite-single.js')};
/* ---------- Stockfish worker pool (MultiPV 2) ---------- */
const CORES=navigator.hardwareConcurrency||4;
if(NATIVE){const dsel=document.getElementById('depth');if(dsel)dsel.value='16'}
const NW=NATIVE?Math.max(1,Math.min(4,CORES-1)):Math.max(1,Math.min(6,CORES-1));
const pool=[...Array(NW)].map(()=>{const o={w:mkEngine(),mp:{},res:null};
 o.ready=new Promise(r=>o.rdy=r);
 o.w.onmessage=e=>{const l=String(e.data);
  if(l==='uciok'){o.w.postMessage('setoption name Hash value 16');o.w.postMessage('setoption name MultiPV value 2');o.w.postMessage('isready')}
  else if(l==='readyok'){o.rdy();setStatus('Stockfish '+(NATIVE?'(native)':'19 (web)')+' ready · '+NW+' engine'+(NW>1?'s':''))}
  else if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const m=l.match(/score (cp|mate) (-?\d+)/),n=+((l.match(/multipv (\d)/)||[])[1]||1);if(m)o.mp[n]={t:m[1],v:+m[2],pv:l.split(' pv ')[1].trim().split(' ')}}
  else if(l.startsWith('bestmove')){const r=o.res;o.res=null;r&&r({...o.mp[1],best:l.split(' ')[1],alt:o.mp[2]||null})}};
 o.w.onerror=()=>setStatus('Engine failed to load - upload the engine/ folder next to index.html');
 o.w.postMessage('uci');return o});
const ask=(o,fen,d)=>new Promise(r=>{o.mp={};o.res=r;o.w.postMessage('position fen '+fen);o.w.postMessage('go depth '+d)});
const cpOf=x=>x.t==='mate'?Math.sign(x.v)*(10000-Math.abs(x.v)*10):x.v;

/* ---------- Storage + saved username + auto-refresh ---------- */
const LS={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const hash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return(h>>>0).toString(36)+s.length.toString(36)};
const tag=(p,n)=>(p.match(new RegExp('\\['+n+' "([^"]*)"'))||[])[1]||'?';
const userName=()=>$('#user').value.trim().toLowerCase();
let ARCH=[],archIdx=0,reviewing=null,revPct=0,screen='games';
function sortLib(){lib.sort((a,b)=>(b.ts||0)-(a.ts||0))}
function cacheGames(){const u=userName();if(u)LS.set('cl_games:'+u,JSON.stringify(lib.slice(0,150).map(l=>({pgn:l.pgn,tc:l.tc,date:l.date,ts:l.ts}))))}
function addGames(arr){let n=0;arr.forEach(x=>{if(!lib.some(l=>l.pgn===x.pgn)){lib.push(x);n++}});sortLib();renderLib();return n}
async function fetchMonth(url){const d=await(await fetch(url)).json();return d.games.filter(g=>g.pgn).map(g=>({pgn:g.pgn,tc:g.time_class,ts:g.end_time,date:new Date(g.end_time*1000).toLocaleDateString()}))}
function updInfo(){const u=userName(),t=+LS.get('cl_upd:'+u);$('#libInfo').textContent=t?'Updated '+new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):''}
async function loadGames(o={}){const u=userName();if(!u){setStatus('Enter your chess.com username');return}
 if($('#remember').checked)LS.set('cl_user',u);else LS.del('cl_user');
 const c=LS.get('cl_games:'+u);if(c&&!lib.length){try{addGames(JSON.parse(c))}catch{}}
 $('#refreshBtn').classList.add('spin');if(!o.quiet)setStatus('Loading games…');
 try{const r=await fetch(`https://api.chess.com/pub/player/${u}/games/archives`);if(!r.ok)throw 0;ARCH=(await r.json()).archives.reverse();
  const f=$('#from').value,t=$('#to').value,range=o.range&&(f||t);
  const urls=range?ARCH.filter(a=>{const m=a.slice(-7).replace('/','-');return(!f||m>=f)&&(!t||m<=t)}):ARCH.slice(0,2);
  archIdx=range?ARCH.length:Math.min(ARCH.length,2);let n=0;for(const a of urls)n+=addGames(await fetchMonth(a));
  cacheGames();LS.set('cl_upd:'+u,String(Date.now()));updInfo();if(!o.quiet)setStatus(n?`${n} new game${n>1?'s':''}`:'Games are up to date');
 }catch{setStatus(navigator.onLine===false?'Offline - showing saved games':'Could not load games - check the username')}
 $('#refreshBtn').classList.remove('spin');$('#older').hidden=archIdx>=ARCH.length}
async function loadOlder(){if(archIdx>=ARCH.length)return;try{addGames(await fetchMonth(ARCH[archIdx++]));cacheGames()}catch{setStatus('Could not load older games')}$('#older').hidden=archIdx>=ARCH.length}
$('#load').onclick=()=>{lib=lib.filter(l=>l.G);loadGames()};$('#loadr').onclick=()=>{lib=lib.filter(l=>l.G);loadGames({range:true})};
$('#refreshBtn').onclick=()=>loadGames();$('#older').onclick=loadOlder;$('#user').onkeydown=e=>{if(e.key==='Enter')$('#load').click()};
$('#fres').onchange=$('#ftc').onchange=()=>renderLib();
addEventListener('visibilitychange',()=>{if(!document.hidden&&screen==='games'&&userName()&&!busy)loadGames({quiet:true})});
const splitPgn=t=>t.split(/\r?\n\s*\r?\n(?=\[Event )/).map(s=>s.trim()).filter(s=>s.includes('['));
$('#file').onchange=async e=>{for(const f of e.target.files)addGames(splitPgn(await f.text()).map(pgn=>({pgn})));e.target.value=''};
$('#usepgn').onclick=()=>{const a=splitPgn($('#pgn').value);addGames(a.map(pgn=>({pgn})));if(a.length)open(lib.find(l=>l.pgn===a[0]))};
function renderLib(){const me=userName(),fr=$('#fres').value,ft=$('#ftc').value;
 const rows=lib.map((g,i)=>{const w=tag(g.pgn,'White'),b=tag(g.pgn,'Black'),r=tag(g.pgn,'Result'),mw=w.toLowerCase()===me,mb=b.toLowerCase()===me,mine=mw||mb;
  const c=r==='1/2-1/2'||!mine?'D':((r==='1-0')===mw)?'W':'L';if(fr&&c!==fr)return'';if(ft&&g.tc!==ft)return'';
  const elo=mb?tag(g.pgn,'WhiteElo'):tag(g.pgn,'BlackElo'),acc=LS.get('cl_acc:'+hash(g.pgn)),label=mine?esc(mb?w:b)+` <small>(${esc(elo)})</small>`:esc(w)+' vs '+esc(b);
  return`<div class="g" data-i="${i}"><span class="sq2 ${mb?'k':''}"></span><span class="gm"><b>${label}</b><br><span class="mut">${esc(g.tc||'')} ${esc(g.date||tag(g.pgn,'Date'))}</span></span><span class="gr"><b class="${c}">${c==='W'?'Win':c==='L'?'Loss':'Draw'}</b>${acc?`<br><span class="acc2">${acc.split(',')[mb?1:0]}%</span>`:''}</span></div>`}).join('');
 $('#lib').innerHTML=rows||'<p class="mut" style="padding:14px">No games yet. Enter your username above and tap Load.</p>'}
$('#lib').onclick=e=>{const el=e.target.closest('.g');if(el)open(lib[+el.dataset.i])};
/* ---------- Review cache (instant re-open) ---------- */
function saveRev(it,g,d){const k=hash(it.pgn);LS.set('cl_rev:'+k,JSON.stringify({d,ev:g.ev.map(e=>[Math.round(e.cp),e.mate,e.best||'',(e.pv||[]).slice(0,6).join(' '),e.alt==null?null:Math.round(e.alt)])}));
 LS.set('cl_acc:'+k,g.acc.w.toFixed(0)+','+g.acc.b.toFixed(0));let idx=[];try{idx=JSON.parse(LS.get('cl_revidx')||'[]')}catch{}idx=idx.filter(x=>x!==k);idx.push(k);
 while(idx.length>60){const o=idx.shift();LS.del('cl_rev:'+o);LS.del('cl_acc:'+o)}LS.set('cl_revidx',JSON.stringify(idx))}
function loadRev(it,g,minD){const raw=LS.get('cl_rev:'+hash(it.pgn));if(!raw)return false;try{const o=JSON.parse(raw);if(o.d<minD||o.ev.length!==g.fens.length)return false;
 g.ev=o.ev.map(a=>({cp:a[0],mate:a[1],best:a[2]||undefined,pv:a[3]?a[3].split(' '):[],alt:a[4]}));classify(g);g.done=true;return true}catch{return false}}
/* ---------- Screens (games list <-> review) ---------- */
function setScreen(s,fromPop){screen=s;$('#gamesScreen').hidden=s!=='games';$('#reviewScreen').hidden=s!=='review';document.body.classList.toggle('rv',s==='review');
 if(s==='review'&&!fromPop)history.pushState({s:'review'},'');if(s==='games')scrollTo(0,0)}
addEventListener('popstate',()=>{if(screen==='review'){setScreen('games',true);renderLib();loadGames({quiet:true})}});
$('#backBtn').onclick=()=>{if(history.state&&history.state.s==='review')history.back();else{setScreen('games',true);renderLib()}};
const closeSheets=()=>{$('#sheet').hidden=true;$('#setsheet').hidden=true};
const showSum=()=>{if(G&&G.done){$('#sheet').hidden=false;drawGraph()}else setStatus('Review the game first')};
$('#sumBtn').onclick=showSum;$('#setBtn').onclick=()=>$('#setsheet').hidden=false;
$$('.xbtn').forEach(b=>b.onclick=()=>closeSheets());$$('.sheet').forEach(sh=>sh.onclick=e=>{if(e.target===sh)closeSheets()});
$('#startRev').onclick=()=>{closeSheets();cur=0;V=null;refresh()};
/* ---------- Game model ---------- */
const FB=[['e4 e5 Nf3 Nc6 Bb5','Ruy Lopez'],['e4 e5 Nf3 Nc6 Bc4','Italian Game'],['e4 c5','Sicilian Defense'],['e4 e6','French Defense'],['e4 c6','Caro-Kann Defense'],['e4 d5','Scandinavian Defense'],['e4 Nf6',"Alekhine's Defense"],['e4 e5',"King's Pawn Game"],['d4 d5 c4',"Queen's Gambit"],['d4 Nf6 c4 g6',"King's Indian Defense"],['d4 Nf6','Indian Defense'],['d4 d5',"Queen's Pawn Game"],['Nf3','Reti Opening'],['c4','English Opening'],['e4',"King's Pawn Opening"],['d4',"Queen's Pawn Opening"]];
function openingInfo(h,mv){const u=h.ECOUrl;if(u){const seg=u.split('/').pop().split('-'),i=seg.findIndex(s=>/^\d+\./.test(s)),name=(i<0?seg:seg.slice(0,i)).join(' ');
  const ms=[...u.split('/').pop().matchAll(/(\d+)(\.\.\.|\.)/g)],l=ms[ms.length-1];return{name,ply:l?(l[2]==='.'?2*l[1]-1:2*l[1]):4}}
 const s=mv.slice(0,8).map(m=>m.san).join(' '),f=FB.find(([k])=>s.startsWith(k));
 return h.Opening&&h.Opening!=='?'?{name:h.Opening,ply:f?f[0].split(' ').length:4}:f?{name:f[1],ply:f[0].split(' ').length}:{name:'Unknown opening',ply:0}}
function prepare(item){const c=new Chess();if(!c.load_pgn(item.pgn)){setStatus('Could not parse that PGN');return null}
 if(item.G)return item.G;const h=c.header(),mv=c.history({verbose:true}),r=new Chess();if(h.FEN&&h.SetUp==='1')r.load(h.FEN);
 const fens=[r.fen()];mv.forEach(m=>{r.move({from:m.from,to:m.to,promotion:m.promotion});fens.push(r.fen())});
 const op=openingInfo(h,mv);return item.G={h,mv,fens,opening:op.name,bookPly:op.ply,ev:[],cls:[],done:false}}
function open(item){if(busy)return;const g=prepare(item);if(!g)return;G=g;const me=userName();flipped=!!me&&(G.h.Black||'').toLowerCase()===me;
 cur=0;V=null;sel=null;hint=false;closeSheets();setScreen('review');$('#go').disabled=false;
 if(!G.done&&!loadRev(item,G,+$('#depth').value-2)){renderLib();refresh();startReview();return}
 renderLib();refresh()}

/* ---------- Analysis ---------- */
async function analyze(g,d,onp){g.ev=new Array(g.fens.length);let done=0;const skip=Math.max(0,Math.min(g.bookPly-2,g.fens.length-3)),q=g.fens.map((_,i)=>i).filter(i=>i>=skip),total=q.length;
 await Promise.all(pool.map(async o=>{await o.ready;
  for(let i;(i=q.shift())!==undefined;){const f=g.fens[i],stm=f.split(' ')[1]==='w'?1:-1,c=new Chess(f);
   if(c.game_over()){const mt=c.in_checkmate();g.ev[i]={cp:mt?-stm*10000:0,mate:mt?0:null,pv:[],alt:null}}
   else{const k=f+d;let r=cache.get(k);if(!r){r=await ask(o,f,d);cache.set(k,r)}
    g.ev[i]={cp:stm*cpOf(r.t?r:{t:'cp',v:0}),mate:r.t==='mate'?stm*r.v:null,best:r.best,pv:r.pv||[r.best],alt:r.alt?stm*cpOf(r.alt):null}}
   onp(++done/total)}}));
 for(let i=0;i<skip;i++)g.ev[i]={cp:g.ev[skip].cp,mate:null,pv:[],alt:null};
 classify(g);g.done=true}
const sanOf=(fen,u)=>{try{const m=new Chess(fen).move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});return m?m.san:u}catch{return u}};
const mat=f=>{let s=0;for(const ch of f.split(' ')[0])if(PV[ch.toUpperCase()])s+=(ch===ch.toUpperCase()?1:-1)*PV[ch.toUpperCase()];return s};
const nonPawn=f=>[...f.split(' ')[0]].reduce((t,ch)=>t+(/[NBRQnbrq]/.test(ch)?PV[ch.toUpperCase()]:0),0);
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
  if(sac<=-2&&wa>=45&&wb<92&&PV[(m.piece||'p').toUpperCase()]>=3&&!m.captured)k='brilliant';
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

/* ---------- Sound (synthesized, no files) ---------- */
let AC=null,soundOn=true;try{soundOn=localStorage.getItem('snd')!=='off'}catch{}
function ac(){if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(C)AC=new C()}if(AC&&AC.state==='suspended')AC.resume();return AC}
function tone(f,t0,d,type,vol,fe){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t0);if(fe)o.frequency.exponentialRampToValueAtTime(fe,t0+d);g.gain.setValueAtTime(vol,t0);g.gain.exponentialRampToValueAtTime(.0001,t0+d);o.connect(g);g.connect(AC.destination);o.start(t0);o.stop(t0+d)}
function noise(t0,d,vol,freq){const n=Math.floor(AC.sampleRate*d),b=AC.createBuffer(1,n,AC.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=Math.random()*2-1;
 const s=AC.createBufferSource();s.buffer=b;const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=1;const g=AC.createGain();g.gain.setValueAtTime(vol,t0);g.gain.exponentialRampToValueAtTime(.0001,t0+d);s.connect(f);f.connect(g);g.connect(AC.destination);s.start(t0)}
function sfx(m){if(!soundOn||!m)return;const a=ac();if(!a)return;const t=a.currentTime;
 if(/#/.test(m.san)){tone(300,t,.5,'sine',.3,120);tone(200,t+.12,.6,'triangle',.25,90)}
 else if(m.flags&&/[kq]/.test(m.flags)){noise(t,.05,.6,900);tone(170,t,.07,'sine',.5,90);noise(t+.12,.06,.7,1000);tone(160,t+.12,.08,'sine',.5,85)}
 else if(m.captured){noise(t,.08,.9,1400);tone(210,t,.1,'sine',.6,80)}
 else{noise(t,.05,.5,800);tone(180,t,.08,'sine',.5,90)}
 if(/\+/.test(m.san))tone(880,t+.1,.25,'sine',.2)}
const sndBtn=()=>{$('#snd').textContent=soundOn?'🔊':'🔇';$('#snd2').textContent=(soundOn?'🔊':'🔇')+' Sound '+(soundOn?'on':'off')};sndBtn();
const sndTog=()=>{soundOn=!soundOn;try{localStorage.setItem('snd',soundOn?'on':'off')}catch{}sndBtn();if(soundOn)sfx({san:'e4'})};$('#snd').onclick=sndTog;$('#snd2').onclick=sndTog;
addEventListener('pointerdown',ac,{once:true});

/* ---------- Live engine (3 lines, any position) ---------- */
const lw={w:mkEngine(),ready:false,running:false,stopping:false,queued:null,fen:'',lines:{}};
let lt=null;const schedLive=()=>{if(lt)return;lt=setTimeout(()=>{lt=null;drawBar();drawArrows();drawLines();drawCoach();drawDetail()},150)};
lw.w.onmessage=e=>{const l=String(e.data);
 if(l==='uciok'){lw.w.postMessage('setoption name Hash value 32');lw.w.postMessage('setoption name MultiPV value 3');lw.w.postMessage('isready')}
 else if(l==='readyok'){lw.ready=true;runLive()}
 else if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const m=l.match(/score (cp|mate) (-?\d+)/);if(!m)return;
  const n=+((l.match(/multipv (\d)/)||[])[1]||1),d=+((l.match(/depth (\d+)/)||[])[1]||0),stm=lw.fen.split(' ')[1]==='w'?1:-1,v=+m[2];
  lw.lines[n]={cp:stm*(m[1]==='mate'?Math.sign(v)*(10000-Math.abs(v)*10):v),mate:m[1]==='mate'?stm*v:null,pv:l.split(' pv ')[1].trim().split(' '),depth:d};schedLive()}
 else if(l.startsWith('bestmove')){lw.running=false;lw.stopping=false;liveDone();if(lw.queued){const f=lw.queued;lw.queued=null;startSearch(f)}}};
lw.w.postMessage('uci');
function startSearch(f){lw.fen=f;lw.lines={};lw.running=true;lw.w.postMessage('position fen '+f);lw.w.postMessage('go depth 18')}
function runLive(){if(!G||!liveOn||!lw.ready||busy)return;const f=curFen();
 if(new Chess(f).game_over()){lw.fen=f;lw.lines={};drawLines();return}
 if(lw.running){if(lw.fen===f&&!lw.stopping)return;lw.queued=f;if(!lw.stopping){lw.stopping=true;lw.w.postMessage('stop')}}else startSearch(f)}
function liveDone(){if(V&&lw.fen===curFen()&&lw.lines[1]&&!V.ev[V.vi]){const l=lw.lines[1];V.ev[V.vi]={cp:l.cp,mate:l.mate,best:l.pv[0]}}schedLive()}

/* ---------- Position helpers ---------- */
const curFen=()=>V?V.fens[V.vi]:G.fens[cur];
const lastMv=()=>V?(V.vi?V.moves[V.vi-1]:null):(cur?G.mv[cur-1]:null);
function curEval(){const f=curFen(),l=lw.fen===f&&lw.lines[1]?{cp:lw.lines[1].cp,mate:lw.lines[1].mate,best:lw.lines[1].pv[0]}:null;
 if(V)return l||V.ev[V.vi]||null;return G.ev[cur]||l}
function rateK(diff,isBest){return isBest?'best':diff<2?'excellent':diff<5?'good':diff<10?'inacc':diff<20?'mist':'blun'}
function vClass(){if(!V||!V.vi)return null;const b=V.ev[V.vi-1],a=curEval(),m=V.moves[V.vi-1];if(!b||!a)return null;
 const s=m.color==='w'?1:-1,diff=Math.max(0,wp(s*b.cp)-wp(s*a.cp));return rateK(diff,m.from+m.to+(m.promotion||'')===b.best)}
function addMove(m,fenAfter){const e=curEval();if(!V)V={base:cur,ret:cur,moves:[],fens:[G.fens[cur]],vi:0,ev:[]};
 if(e&&!V.ev[V.vi])V.ev[V.vi]=e;V.moves=V.moves.slice(0,V.vi);V.fens=V.fens.slice(0,V.vi+1);V.ev=V.ev.slice(0,V.vi+1);V.moves.push(m);V.fens.push(fenAfter);V.vi++}
function userMove(from,to){const c=new Chess(curFen()),m=c.move({from,to,promotion:'q'});if(!m)return;sel=null;sfx(m);
 if(!V&&cur<G.mv.length){const n=G.mv[cur];if(n.from===m.from&&n.to===m.to&&(n.promotion||'')===(m.promotion||'')){cur++;refresh();return}}
 addMove(m,c.fen());refresh()}

/* ---------- Rendering ---------- */
const moveLbl=i=>`${Math.floor(i/2)+1}${i%2?'...':'.'} ${G.mv[i].san}`;
function render(){if(!G)return;drawBoard();drawPlayers();drawCoach();drawDetail();drawLines();drawMoves();drawStrip();drawGraph();drawSummary()}
function refresh(){render();runLive()}
const piece=p=>`<img src="pieces/${p===p.toUpperCase()?'w':'b'}${p.toUpperCase()}.svg" alt="" draggable="false">`;
function drawBoard(){const fen=curFen(),rows=fen.split(' ')[0].split('/').map(r=>[...r].flatMap(c=>/\d/.test(c)?Array(+c).fill(''):[c])),lm=lastMv();
 const k=V?vClass():(G.cls[cur-1]&&G.cls[cur-1].k);let dests=new Set();if(sel)dests=new Set(new Chess(fen).moves({square:sel,verbose:true}).map(m=>m.to));let h='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const ry=flipped?7-y:y,rx=flipped?7-x:x,p=rows[ry][rx],sq='abcdefgh'[rx]+(8-ry);
  h+=`<div class="sq ${(rx+ry)%2?'d':'l'}${lm&&(lm.from===sq||lm.to===sq)?' h':''}${sel===sq?' sel':''}${dests.has(sq)?' dst'+(p?' cap':''):''}" data-sq="${sq}">${x===0?`<span class="co r">${8-ry}</span>`:''}${y===7?`<span class="co f">${'abcdefgh'[rx]}</span>`:''}${p?piece(p):''}${k&&lm&&lm.to===sq?mk(k):''}</div>`}
 $('#board').innerHTML=h;drawBar();drawArrows();{const rb=$('#acts [data-a=resume]');rb.textContent=V?'Resume':'Next';rb.disabled=!V&&cur>=G.mv.length}}
function drawBar(){const e=curEval(),f=e?wp(e.cp):50;$('#barw').style.cssText=`height:${f}%;${flipped?'top:0':'bottom:0'}`;const lb=$('#barl');
 if(e){const wl=e.cp>=0;lb.textContent=e.mate!=null?(e.mate===0?'#':'M'+Math.abs(e.mate)):Math.abs(e.cp/100).toFixed(1);lb.style.cssText=`${wl!==flipped?'bottom:0':'top:0'};color:${wl?'#222':'#fff'}`}else lb.textContent=''}
function drawArrows(){let a='';if(!V&&cur>0&&G.cls[cur-1]&&['brilliant','great'].includes(G.cls[cur-1].k)&&G.ev[cur]&&G.ev[cur].best)a+=arrow(G.ev[cur].best,'#f6a623');if(!V&&cur>0&&G.cls[cur-1]&&BAD.includes(G.cls[cur-1].k)&&G.ev[cur-1].best)a+=arrow(G.ev[cur-1].best,'#81b64c');
 if(hint){const e=curEval();if(e&&e.best)a+=arrow(e.best,'#4aa3df')}$('#arr').innerHTML=a}
function arrow(u,col,fl=flipped){const p=s=>{let f='abcdefgh'.indexOf(s[0]),r=8-+s[1];if(fl){f=7-f;r=7-r}return[f+.5,r+.5]},[x1,y1]=p(u.slice(0,2)),[x2,y2]=p(u.slice(2,4)),a=Math.atan2(y2-y1,x2-x1),ex=x2-Math.cos(a)*.3,ey=y2-Math.sin(a)*.3;
 return`<g opacity=".85"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width=".17" stroke-linecap="round"/><polygon fill="${col}" points="${x2},${y2} ${ex+Math.sin(a)*.22},${ey-Math.cos(a)*.22} ${ex-Math.sin(a)*.22},${ey+Math.cos(a)*.22}"/></g>`}
function drawPlayers(){const pl=(n,elo,k,a)=>`<div class="av ${k?'k':''}">${esc((n||'?')[0].toUpperCase())}</div><span>${esc(n)}<small>(${esc(elo||'?')})</small></span>${G.done?`<span class="ac">${a.toFixed(1)}%</span>`:''}`;
 const w=pl(G.h.White,G.h.WhiteElo,0,G.done&&G.acc.w),b=pl(G.h.Black,G.h.BlackElo,1,G.done&&G.acc.b);$('#top').innerHTML=flipped?w:b;$('#bot').innerHTML=flipped?b:w}
function coachText(i){const c=G.cls[i],m=G.mv[i],bs=sanOf(G.fens[i],G.ev[i].best||'');
 const sub={brilliant:'A clever sacrifice that holds the position together.',great:'A critical move - the alternatives are clearly worse.',best:"It's the engine's top choice.",excellent:'Almost as strong as the best move.',good:'A decent move, but there was a slightly better one.',book:G.opening}[c.k];
 return{title:`<b>${esc(m.san)}</b> ${PHR[c.k]}`,sub:sub||`Best was <b>${esc(bs)}</b>. ${esc(c.text)}`}}
const bubble=(inner,chip)=>`<div class="cb"><img class="cav" src="logo.svg" alt=""><div class="bub">${inner}${chip?`<span class="echip">${chip}</span>`:''}</div></div>`;
function drawCoach(){const el=$('#coach');if(!G){el.innerHTML=bubble('<span class="bt">Import a game to begin</span>');return}
 if(reviewing===G){el.innerHTML=bubble(`<span class="bt">Reviewing your game… ${Math.round(revPct*100)}%</span>`,'');return}
 const e=curEval(),chip=e?fmtE(e):'';
 if(V){if(!V.vi){el.innerHTML=bubble('<span class="bt">Your turn - try a different move</span>',chip);return}
  const k=vClass(),m=V.moves[V.vi-1];el.innerHTML=bubble(k?`${mk(k,'s2')}<span class="bt"><b>${esc(m.san)}</b> ${PHR[k]}</span>`:`<span class="bt"><b>${esc(m.san)}</b> <span class="dots">analyzing…</span></span>`,chip);return}
 if(!G.done){el.innerHTML=bubble('<span class="bt">Ready to review this game?</span><button id="cgo" class="cgo">Start Review</button>',chip);return}
 if(!cur){el.innerHTML=bubble(`<span class="bt">${esc(G.opening)}</span>`,chip);return}
 const c=G.cls[cur-1];el.innerHTML=bubble(`${mk(c.k,'s2')}<span class="bt">${coachText(cur-1).title}</span>`,chip)}
$('#coach').onclick=e=>{if(e.target.id==='cgo')$('#go').click()};
function drawDetail(){const el=$('#detail');el.hidden=!G;if(!G)return;const e=curEval();let h='';
 const chips=e=>e?`<div class="evl"><span class="chip">Eval ${fmtE(e)}${e.mate==null?' ('+Math.round(e.cp)+' cp)':''}</span><span class="chip">White ${wp(e.cp).toFixed(0)}% · Black ${(100-wp(e.cp)).toFixed(0)}%</span></div>`:'';
 if(V){const f0=V.fens[0].split(' ');let n=+f0[5];h=`<h3>Your variation</h3><div class="vl">`+(V.moves.length?V.moves.map((m,j)=>{const pre=m.color==='w'?n+'. ':(j===0?n+'... ':'');if(m.color==='b')n++;return`${pre}<span data-v="${j+1}" class="${V.vi===j+1?'on':''}">${esc(m.san)}</span>`}).join(' '):'<span class="mut">Tap a piece, then a square, to play a move.</span>')+`</div>`+chips(e)+`<p class="mut">Press Resume to return to the game.</p>`}
 else if(!G.done)h=`<span class="mut">Press Start Review to rate every move. You can already tap pieces to try your own moves.</span>`;
 else if(!cur)h=`<h3>${esc(G.opening)}</h3><span class="mut">${esc(G.h.Event||'')} · ${esc(G.h.Date||'')} · ${esc(G.h.Termination||'')}</span>`+chips(e);
 else{const c=G.cls[cur-1];h=`<p>${coachText(cur-1).sub}</p>`+chips(e)+`<div class="evl"><span class="chip">${c.phase}</span><span class="chip">Win chance lost ${c.diff.toFixed(1)}%</span>${c.tags.map(x=>`<span class="chip t">${x}</span>`).join('')}</div>`}
 el.innerHTML=h}
$('#detail').onclick=e=>{const t=e.target.closest('[data-v]');if(t&&V){V.vi=+t.dataset.v;sel=null;refresh()}};
function drawLines(){const el=$('#lines');if(!G){return}if(!liveOn){el.innerHTML='<span class="mut">Engine lines are off.</span>';return}
 const f=curFen();if(new Chess(f).game_over()){el.innerHTML='<span class="mut">Game over.</span>';return}
 const L=lw.fen===f?lw.lines:{},ks=[1,2,3].filter(n=>L[n]);if(!ks.length){el.innerHTML='<span class="mut">Thinking…</span>';return}
 el.innerHTML=ks.map(n=>{const l=L[n],c=new Chess(f),p=f.split(' ');let num=+p[5],w=p[1]==='w';const out=[];
  l.pv.slice(0,10).forEach((u,k)=>{const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)return;
   out.push(`${w?num+'. ':(k===0?num+'... ':'')}<span data-l="${n}" data-n="${k}">${m.san}</span>`);if(!w)num++;w=!w});
  return`<div class="ln"><span class="ev ${l.cp>=0?'pos':'neg'}">${fmtE(l)}</span><span class="pvs">${out.join(' ')}</span></div>`}).join('')+`<div class="mut">Depth ${L[1].depth} · tap a move to play the line</div>`}
$('#lines').onclick=e=>{const t=e.target.closest('[data-l]');if(!t||!G)return;const f=curFen(),L=lw.fen===f&&lw.lines[+t.dataset.l];if(!L)return;
 let lm;const c=new Chess(f);for(let k=0;k<=+t.dataset.n;k++){const u=L.pv[k],m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;addMove(m,c.fen());lm=m}sfx(lm);sel=null;refresh()};
$('#live').onchange=e=>{liveOn=e.target.checked;if(liveOn)runLive();else{lw.queued=null;if(lw.running)lw.w.postMessage('stop')}drawLines()};
$('#board').onclick=e=>{if(!G)return;const q=e.target.closest('.sq');if(!q)return;const sq=q.dataset.sq,c=new Chess(curFen());
 if(sel&&sel!==sq&&c.moves({square:sel,verbose:true}).some(m=>m.to===sq)){userMove(sel,sq);return}
 const p=c.get(sq);sel=p&&p.color===c.turn()&&sel!==sq?sq:null;drawBoard()};
function drawStrip(){const el=$('#strip');if(!G){el.innerHTML='';return}let h='';G.mv.forEach((m,i)=>{if(!(i%2))h+=`<span class="sn">${i/2+1}.</span>`;const c=G.cls[i];h+=`<span class="sm${!V&&cur===i+1?' on':''}" data-i="${i+1}">${c?mk(c.k,'s'):''}${esc(m.san)}</span>`});
 el.innerHTML=h||'<span class="mut">No moves</span>';const on=el.querySelector('.on');if(on)el.scrollLeft=on.offsetLeft-el.clientWidth/2+on.clientWidth/2}
$('#strip').onclick=e=>{const c=e.target.closest('.sm');if(c){cur=+c.dataset.i;V=null;sel=null;refresh()}};
function drawMoves(){$('#mvp').hidden=!G.mv.length;let h='';for(let i=0;i<G.mv.length;i+=2){h+=`<div class="mr"><span class="mn">${i/2+1}</span>`;for(let j=i;j<i+2;j++){const m=G.mv[j];h+=m?`<span class="mc${!V&&cur===j+1?' on':''}" data-i="${j+1}">${G.cls[j]?mk(G.cls[j].k,'s'):''}${m.san}</span>`:'<span></span>'}h+='</div>'}
 const box=$('#moves');box.innerHTML=h;const on=box.querySelector('.on');if(on)box.scrollTop=on.offsetTop-box.clientHeight/2}
$('#moves').onclick=e=>{const c=e.target.closest('.mc');if(c){cur=+c.dataset.i;V=null;sel=null;refresh()}};
function drawGraph(){$('#gr').hidden=!G.done;if(!G.done)return;const c=$('#graph'),x=c.getContext('2d'),W=c.width,H=c.height;x.clearRect(0,0,W,H);x.fillStyle='#403d39';x.fillRect(0,0,W,H);
 const X=i=>i/(G.fens.length-1||1)*W,Y=i=>H-wp(G.ev[i].cp)/100*H;x.fillStyle='#fff';x.beginPath();x.moveTo(0,H);G.ev.forEach((_,i)=>x.lineTo(X(i),Y(i)));x.lineTo(W,H);x.fill();
 x.fillStyle='#fa412d';G.cls.forEach((c,i)=>{if(c.k==='blun'){x.beginPath();x.arc(X(i+1),Y(i+1),4,0,7);x.fill()}});x.fillStyle='#81b64c';x.fillRect(X(V?V.ret:cur)-1,0,2.5,H)}
$('#graph').onclick=e=>{if(!G||!G.done)return;const r=e.target.getBoundingClientRect();cur=Math.round((e.clientX-r.left)/r.width*(G.fens.length-1));V=null;sel=null;refresh()};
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
$('#key').onclick=e=>{const k=e.target.closest('.k');if(k){cur=+k.dataset.i;V=null;sel=null;refresh();scrollTo({top:0,behavior:'smooth'})}};

/* ---------- Controls ---------- */
const go=n=>{if(!G)return;V=null;sel=null;cur=Math.max(0,Math.min(G.mv.length,n));refresh()};
$('#prev').onclick=()=>{if(!G)return;if(V){if(V.vi>0){sfx(V.moves[V.vi-1]);V.vi--}else{cur=V.ret;V=null}sel=null;refresh()}else{if(cur>0)sfx(G.mv[cur-1]);go(cur-1)}};
$('#next').onclick=()=>{if(!G)return;if(V){if(V.vi<V.moves.length){V.vi++;sfx(V.moves[V.vi-1])}sel=null;refresh()}else{if(G.mv[cur])sfx(G.mv[cur]);go(cur+1)}};
$('#first').onclick=()=>go(0);$('#last').onclick=()=>go(G?G.mv.length:0);$('#flip').onclick=()=>{flipped=!flipped;if(G)render()};
onkeydown=e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==='ArrowLeft')$('#prev').click();if(e.key==='ArrowRight')$('#next').click();if(e.key==='ArrowUp')go(0);if(e.key==='ArrowDown')go(G?G.mv.length:0)};
function playBest(){if(!G)return;const goodK=['best','brilliant','great','book'];let base=null,uci=null;
 if(!V&&cur>0&&G.done&&!goodK.includes(G.cls[cur-1].k)&&G.ev[cur-1].best){base=cur-1;uci=G.ev[cur-1].best}
 else{const e=curEval();uci=e&&e.best;if(!uci){setStatus('Engine is still thinking…');return}}
 if(base!==null)V={base,ret:cur,moves:[],fens:[G.fens[base]],vi:0,ev:[G.ev[base]]};
 const c=new Chess(curFen()),m=c.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});if(!m)return;addMove(m,c.fen());sfx(m);sel=null;refresh()}
function retry(){if(!G)return;const b=V?V.base:cur-1;if(b<0)return;V={base:b,ret:V?V.ret:cur,moves:[],fens:[G.fens[b]],vi:0,ev:G.ev[b]?[G.ev[b]]:[]};sel=null;refresh()}
$('#acts').onclick=e=>{const b=e.target.closest('button');if(!b||!G||b.disabled)return;const a=b.dataset.a;
 if(a==='show'){hint=!hint;drawBoard()}else if(a==='best')playBest();else if(a==='retry')retry();else if(a==='resume'){if(V){cur=V.ret;V=null;sel=null;refresh()}else{if(G.mv[cur])sfx(G.mv[cur]);go(cur+1)}}};
async function run(g,label){setStatus('Reviewing'+label+'…');$('#pb').style.width='0%';await analyze(g,+$('#depth').value,p=>{$('#pb').style.width=p*100+'%';revPct=p;if(g===G&&Math.round(p*100)%4===0)drawCoach();$('#status').textContent=`Reviewing${label} ${Math.round(p*100)}%`})}
const lock=v=>{busy=v;$('#go').disabled=$('#all').disabled=v;$('#prog').classList.toggle('on',v);if(v&&lw.running){lw.queued=null;lw.w.postMessage('stop')}};
async function startReview(){if(!G||busy)return;const g=G,it=lib.find(l=>l.G===g),d=+$('#depth').value;g.done=false;g.cls=[];g.ev=[];lock(true);reviewing=g;revPct=0;refresh();
 await run(g,'');lock(false);reviewing=null;if(it)saveRev(it,g,d);setStatus('Review complete');renderLib();if(G===g){cur=0;V=null;refresh();showSum()}else runLive()}
$('#go').onclick=()=>{closeSheets();startReview()};
$('#all').onclick=async()=>{if(busy)return;const d=+$('#depth').value,todo=[];for(const it of lib){const g=prepare(it);if(g&&!g.done&&!loadRev(it,g,d-2))todo.push(it)}
 if(!todo.length){setStatus('All games are already reviewed');renderLib();return}
 let n=0;for(const it of todo){lock(true);await run(it.G,` ${++n}/${todo.length}`);lock(false);saveRev(it,it.G,d);renderLib()}setStatus('All games reviewed');runLive()};
$('#depth').onchange=e=>LS.set('cl_depth',e.target.value);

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

drawCoach();

/* ---------- Startup: restore username + saved games, refresh in background ---------- */
{const sd=LS.get('cl_depth');if(sd&&[...$('#depth').options].some(o=>o.value===sd))$('#depth').value=sd;
 const u=LS.get('cl_user');if(u){$('#user').value=u;const c=LS.get('cl_games:'+u);if(c){try{addGames(JSON.parse(c))}catch{}}updInfo();loadGames({quiet:true})}else renderLib()}
