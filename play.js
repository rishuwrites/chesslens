'use strict';
/* ---------- Views ---------- */
function showView(v){['rev','play','scan'].forEach(k=>{$('#'+({rev:'revv',play:'playv',scan:'scanv'})[k]).hidden=k!==v});$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));if(v==='play'&&!P.started){P.started=true;startPlay()}document.body.classList.toggle('rv',v==='rev'&&screen==='review');if(v==='rev')runLive()}
$('#nav').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.v==='board'){if(window.AndroidBridge)AndroidBridge.close();return}showView(b.dataset.v)};

/* ---------- Shared board renderer ---------- */
function boardHTML(fen,flip,o={}){const rows=fen.split(' ')[0].split('/').map(r=>[...r].flatMap(c=>/\d/.test(c)?Array(+c).fill(''):[c])),dests=o.dests||new Set();let h='';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){const ry=flip?7-y:y,rx=flip?7-x:x,p=rows[ry][rx],sq='abcdefgh'[rx]+(8-ry);
  h+=`<div class="sq ${(rx+ry)%2?'d':'l'}${o.last&&(o.last.from===sq||o.last.to===sq)?' h':''}${o.sel===sq?' sel':''}${dests.has(sq)?' dst'+(p?' cap':''):''}${o.check===sq?' chk':''}" data-sq="${sq}">${x===0?`<span class="co r">${8-ry}</span>`:''}${y===7?`<span class="co f">${'abcdefgh'[rx]}</span>`:''}${p?piece(p):''}</div>`}return h}

/* ---------- Play engine (bot + hints) ---------- */
let pe=null;
function peng(){if(pe)return pe;pe={w:mkEngine(),res:null,last:null,q:Promise.resolve()};pe.ready=new Promise(r=>pe.rdy=r);
 pe.w.onmessage=e=>{const l=String(e.data);if(l==='uciok'){pe.w.postMessage('setoption name Hash value 16');pe.w.postMessage('isready')}else if(l==='readyok')pe.rdy();
  else if(l.startsWith('info')&&l.includes(' pv ')&&!l.includes('bound')){const m=l.match(/score (cp|mate) (-?\d+)/);if(m)pe.last={t:m[1],v:+m[2],pv:l.split(' pv ')[1].trim().split(' ')}}
  else if(l.startsWith('bestmove')){const r=pe.res;pe.res=null;r&&r({...pe.last,best:l.split(' ')[1]})}};
 pe.w.postMessage('uci');return pe}
function think(fen,o){const e=peng();e.q=e.q.then(async()=>{await e.ready;return new Promise(r=>{e.last=null;e.res=r;e.w.postMessage('setoption name Skill Level value '+(o.skill??20));e.w.postMessage('position fen '+fen);e.w.postMessage(o.depth?'go depth '+o.depth:'go movetime '+o.mt)})});return e.q}
const stopPe=()=>{if(pe&&pe.res)pe.w.postMessage('stop')};

/* ---------- Play game ---------- */
const LV=[['Beginner',{skill:0,mt:50,rnd:.4}],['Casual',{skill:4,mt:120,rnd:.15}],['Club',{skill:9,mt:300,rnd:.05}],['Advanced',{skill:15,mt:600,rnd:0}],['Master',{skill:20,mt:1000,rnd:0}]];
$('#plvl').innerHTML=LV.map((l,i)=>`<option value="${i}"${i===1?' selected':''}>${l[0]}</option>`).join('');
const P={ch:new Chess(),human:'w',bot:true,flip:false,sel:null,last:null,thinking:false,tok:0,notes:[],hint:null,over:false,result:'*',msg:'',start:null,started:false};
const NM={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
function whyMove(m,ply){const r=[];
 if(/[kq]/.test(m.flags))r.push('castles: the king gets safe and the rook joins the game');
 if(m.captured)r.push(`captures a ${NM[m.captured]}`);if(m.promotion)r.push('promotes to a '+NM[m.promotion]);
 if(/#/.test(m.san))r.push('checkmate!');else if(/\+/.test(m.san))r.push('gives check');
 if(ply<=14&&'nb'.includes(m.piece)&&/[18]/.test(m.from[1]))r.push(`develops the ${NM[m.piece]}`);
 if(m.piece==='p'&&/^[de][45]$/.test(m.to)&&ply<=10)r.push('fights for the center');
 if(m.piece==='q'&&ply<=8)r.push('early queen moves can be chased, so be careful');
 return r.join('; ')||'a quiet move that improves the position'}
function startPlay(fen){P.tok++;stopPe();P.bot=$('#pmode').value==='bot';let c=$('#pcol').value;if(c==='r')c=Math.random()<.5?'w':'b';
 P.human=P.bot?c:'both';P.ch=fen?new Chess(fen):new Chess();P.start=fen||null;P.flip=P.bot&&c==='b';Object.assign(P,{sel:null,last:null,hint:null,notes:[],over:false,thinking:false,result:'*',msg:''});
 pdraw();if(P.bot&&P.ch.turn()!==P.human)botMove()}
$('#pnew').onclick=()=>startPlay();
const myTurn=()=>P.bot?P.ch.turn()===P.human:true;
function applyMove(m,who){sfx(m);P.last=m;P.hint=null;P.notes.unshift(`<b>${who}</b> ${esc(m.san)}: ${whyMove(m,P.ch.history().length)}`);P.notes=P.notes.slice(0,6)}
function afterMove(){const c=P.ch;if(c.game_over()){P.over=true;if(c.in_checkmate()){P.result=c.turn()==='w'?'0-1':'1-0';P.msg=`Checkmate - ${c.turn()==='w'?'Black':'White'} wins`}
  else{P.result='1/2-1/2';P.msg=c.in_stalemate()?'Draw by stalemate':c.in_threefold_repetition()?'Draw by repetition':c.insufficient_material()?'Draw - insufficient material':'Draw'}}
 pdraw();if(P.over)return;if(P.bot&&c.turn()!==P.human)botMove();else if(!P.bot&&$('#pflip').checked){P.flip=c.turn()==='b';pdraw()}}
async function botMove(){if(P.over||P.thinking)return;P.thinking=true;const tok=++P.tok,lv=LV[+$('#plvl').value][1];pdraw();let uci;
 if(Math.random()<lv.rnd){await new Promise(r=>setTimeout(r,450));const ms=P.ch.moves({verbose:true}),m=ms[Math.floor(Math.random()*ms.length)];uci=m.from+m.to+(m.promotion||'')}
 else{const r=await think(P.ch.fen(),{skill:lv.skill,mt:lv.mt});uci=r.best}
 if(tok!==P.tok)return;P.thinking=false;const m=P.ch.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'});if(!m){pdraw();return}applyMove(m,'Bot');afterMove()}
$('#pboard').onclick=e=>{const q=e.target.closest('.sq');if(!q||P.over||P.thinking||!myTurn())return;const sq=q.dataset.sq,c=P.ch;
 if(P.sel&&P.sel!==sq&&c.moves({square:P.sel,verbose:true}).some(m=>m.to===sq)){const m=c.move({from:P.sel,to:sq,promotion:'q'});P.sel=null;applyMove(m,P.bot?'You':m.color==='w'?'White':'Black');afterMove();return}
 const p=c.get(sq);P.sel=p&&p.color===c.turn()&&P.sel!==sq?sq:null;pdraw()};
async function getHint(){if(P.over||P.thinking||!myTurn())return;const fen=P.ch.fen(),tok=P.tok;P.msg='Thinking…';pdraw();const r=await think(fen,{skill:20,depth:14});P.msg='';if(tok!==P.tok||P.ch.fen()!==fen)return;P.hint=r;pdraw()}
function undo(){if(P.thinking){P.tok++;stopPe();P.thinking=false}let n=P.bot?(P.ch.turn()===P.human?2:1):1;while(n--&&P.ch.history().length)P.ch.undo();
 const h=P.ch.history({verbose:true});Object.assign(P,{over:false,sel:null,hint:null,last:h[h.length-1]||null,msg:'',result:'*'});P.notes.shift();pdraw();if(P.bot&&P.ch.turn()!==P.human)botMove()}
$('#pacts').onclick=e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;
 if(a==='hint')getHint();else if(a==='undo')undo();else if(a==='flip'){P.flip=!P.flip;pdraw()}
 else if(a==='resign'&&!P.over){P.over=true;P.tok++;stopPe();P.thinking=false;const w=P.bot?P.human:P.ch.turn();P.result=w==='w'?'0-1':'1-0';P.msg=`${w==='w'?'White':'Black'} resigned`;pdraw()}};
function pdraw(){const c=P.ch;let chk=null;if(c.in_check()){for(const r of c.board())for(const s of r)if(s&&s.type==='k'&&s.color===c.turn())chk=s.square}
 let dests=new Set();if(P.sel)dests=new Set(c.moves({square:P.sel,verbose:true}).map(m=>m.to));
 $('#pboard').innerHTML=boardHTML(c.fen(),P.flip,{last:P.last,sel:P.sel,dests,check:chk});
 $('#parr').innerHTML=P.hint&&P.hint.best?arrow(P.hint.best,'#4aa3df',P.flip):'';
 const nm=P.bot?[LV[+$('#plvl').value][0]+' bot','You']:['Black','White'],top=P.flip?'w':'b',lab=col=>P.bot?(col===P.human?'You':'Stockfish ('+LV[+$('#plvl').value][0]+')'):(col==='w'?'White':'Black');
 $('#ptop').innerHTML=`<div class="av ${top==='b'?'k':''}">${top==='w'?'♔':'♚'}</div><span>${esc(lab(top))}</span>`;const bt=top==='w'?'b':'w';$('#pbot').innerHTML=`<div class="av ${bt==='b'?'k':''}">${bt==='w'?'♔':'♚'}</div><span>${esc(lab(bt))}</span>`;
 const st=P.over?P.msg:P.thinking?'Stockfish is thinking…':P.msg||(P.bot?(myTurn()?'Your move':''):(c.turn()==='w'?'White to move':'Black to move'));
 $('#pcoach').innerHTML=bubble(`<span class="bt">${esc(st)}</span>`,'');
 const hist=c.history({verbose:true}),o=FB.find(([k])=>hist.slice(0,8).map(m=>m.san).join(' ').startsWith(k));let hh='';
 if(P.hint&&P.hint.best){const b=sanOf(c.fen(),P.hint.best),cc=new Chess(c.fen()),m=cc.move({from:P.hint.best.slice(0,2),to:P.hint.best.slice(2,4),promotion:P.hint.best[4]});
  hh=`<p><b>💡 Best move: ${esc(b)}</b> <span class="chip">${fmtE({cp:(c.turn()==='w'?1:-1)*(P.hint.t==='mate'?Math.sign(P.hint.v)*(10000-Math.abs(P.hint.v)*10):P.hint.v),mate:P.hint.t==='mate'?(c.turn()==='w'?1:-1)*P.hint.v:null})}</span><br>${m?whyMove(m,hist.length+1):''}</p>`}
 $('#pinfo').innerHTML=`<h3>${o?esc(o[1]):hist.length?'Opening':'New game'}</h3>${hh}${P.notes.map(n=>`<div class="note">${n}</div>`).join('')||'<span class="mut">Tap a piece, then a square. Use Hint to see the best move and why.</span>'}`;
 let mh='';for(let i=0;i<hist.length;i+=2)mh+=`<span class="mn">${i/2+1}.</span> ${esc(hist[i].san)} ${hist[i+1]?esc(hist[i+1].san):''} &nbsp; `;$('#pmoves').innerHTML=mh||'<span class="mut">No moves yet.</span>'}
$('#panalyze').onclick=()=>{const c=P.ch;if(!c.history().length)return setStatus('Play a few moves first');const n=LV[+$('#plvl').value][0];
 c.header('Event','ChessLens game','Date',new Date().toISOString().slice(0,10).replace(/-/g,'.'),'White',P.bot?(P.human==='w'?'You':'Stockfish '+n):'White','Black',P.bot?(P.human==='b'?'You':'Stockfish '+n):'Black','Result',P.result);
 const pgn=c.pgn();addGames([{pgn,date:'Played'}]);showView('rev');const it=lib.find(l=>l.pgn===pgn);if(it)open(it)};
