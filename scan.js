'use strict';
/*PURE*/
const PT=['P','N','B','R','Q','K'];
const corner=i=>{const x=i%32,y=i>>5;return x<8&&y<9};
const ring=i=>{const x=i%32,y=i>>5;return x<3||x>28||y<3||y>28};
function topColors(d,w,h,bx,by,bs){const cnt=new Map(),st=Math.max(1,Math.floor(bs/200));
 for(let y=Math.max(0,Math.floor(by));y<Math.min(h,by+bs);y+=st)for(let x=Math.max(0,Math.floor(bx));x<Math.min(w,bx+bs);x+=st){const i=(y*w+x)*4,k=(d[i]>>4)<<8|(d[i+1]>>4)<<4|(d[i+2]>>4);let e=cnt.get(k);if(!e){e={n:0,r:0,g:0,b:0};cnt.set(k,e)}e.n++;e.r+=d[i];e.g+=d[i+1];e.b+=d[i+2]}
 const a=[...cnt.values()].sort((p,q)=>q.n-p.n).map(e=>[e.r/e.n,e.g/e.n,e.b/e.n]),out=[];
 for(const c of a){if(out.every(o=>(o[0]-c[0])**2+(o[1]-c[1])**2+(o[2]-c[2])**2>1500))out.push(c);if(out.length===2)break}return out}
function iou(m,t){let best=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let a=0,u=0;for(let y=0;y<32;y++){const yy=y+dy,w=2-y/32;for(let x=0;x<32;x++){const xx=x+dx,tv=(yy>=0&&yy<32&&xx>=0&&xx<32)?t[yy*32+xx]:0,mv=m[y*32+x];a+=w*(mv&tv);u+=w*(mv|tv)}}const s=u?a/u:0;if(s>best)best=s}return best}
function classifyCell(d,T,alts,ws){alts=alts||[];const cnt=new Map();for(let i=0;i<1024;i++){const k=(d[i*4]>>4)<<8|(d[i*4+1]>>4)<<4|(d[i*4+2]>>4);cnt.set(k,(cnt.get(k)||0)+1)}
 let bk=0,bc=0;for(const[k,c]of cnt)if(c>bc){bc=c;bk=k}const br=((bk>>8)&15)*16+8,bg=((bk>>4)&15)*16+8,bb=(bk&15)*16+8,m=new Uint8Array(1024);let n=0;
 for(let i=0;i<1024;i++){if(corner(i)||ring(i))continue;const dr=d[i*4]-br,dg=d[i*4+1]-bg,db=d[i*4+2]-bb;if(dr*dr+dg*dg+db*db>900){
  let lab=0;if(i%32>=21&&(i>>5)>=21)for(const c of alts){const a=d[i*4]-c[0],b=d[i*4+1]-c[1],e=d[i*4+2]-c[2];if(a*a+b*b+e*e<1500){lab=1;break}}if(!lab){m[i]=1;n++}}}
 if(n<45)return ws?{p:'',s:0}:'';let bt='P',bs=-1;for(const t of PT){const s=iou(m,T[t]);if(s>bs){bs=s;bt=t}}
 const L=i=>.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];let br2=0,k=0;
 for(const rad of [3,2,1,0]){br2=0;k=0;for(let y=rad;y<32-rad;y++)for(let x=rad;x<32-rad;x++){let all=1;for(let yy=-rad;yy<=rad&&all;yy++)for(let xx=-rad;xx<=rad;xx++)if(!m[(y+yy)*32+x+xx]){all=0;break}
   if(all){k++;if(L(y*32+x)>150)br2++}}if(k>=8)break}
 const p=k&&br2/k>.5?bt:bt.toLowerCase();return ws?{p,s:bs}:p}
const THEMES=[[[238,238,210],[118,150,86]],[[235,236,208],[115,149,82]],[[240,217,181],[181,136,99]],[[222,227,230],[140,162,173]],[[236,236,215],[119,149,86]],[[233,237,204],[119,153,84]],[[240,240,240],[195,198,190]],[[232,235,249],[183,192,216]],[[239,239,239],[140,140,140]],[[238,238,210],[75,115,153]]];
const near=(d,i,c)=>Math.abs(d[i]-c[0])<15&&Math.abs(d[i+1]-c[1])<15&&Math.abs(d[i+2]-c[2])<15;
function cell32(b,W,H,x0,y0,sz){const o=new Uint8Array(4096),k=sz/32,ss=Math.max(1,Math.min(4,Math.floor(k)));
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){let r=0,g=0,bl=0;for(let j=0;j<ss;j++)for(let i=0;i<ss;i++){const sx=Math.min(W-1,Math.max(0,Math.floor(x0+(x+(i+.5)/ss)*k))),sy=Math.min(H-1,Math.max(0,Math.floor(y0+(y+(j+.5)/ss)*k))),p=(sy*W+sx)*4;r+=b[p];g+=b[p+1];bl+=b[p+2]}
  const q=(y*32+x)*4,n=ss*ss;o[q]=r/n;o[q+1]=g/n;o[q+2]=bl/n;o[q+3]=255}return o}
function recognize(buf,W,H,box,T){const bx0=box.x*W,by0=box.y*H,cs0=box.s*W/8,alts=topColors(buf,W,H,bx0,by0,box.s*W);let best=null;
 for(const sc of[1,.985])for(const oy of[-.04,0,.04])for(const ox of[-.04,0,.04]){const cs=cs0*sc,bx=bx0+ox*cs0,by=by0+oy*cs0;let conf=0;const out=[];
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const res=classifyCell(cell32(buf,W,H,bx+f*cs,by+r*cs,cs),T,alts,true);out.push(res.p);conf+=res.s}
  if(!best||conf>best.conf)best={conf,out}}return best}
function detectBoard(d,w,h){let best=null;for(const th of THEMES){const rc=new Int32Array(h),cc=new Int32Array(w);let tot=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(near(d,i,th[0])||near(d,i,th[1])){rc[y]++;cc[x]++;tot++}}if(!best||tot>best.tot)best={tot,rc,cc}}
 if(!best||best.tot<w*h*.02)return null;const mr=Math.max(...best.rc),mc=Math.max(...best.cc);let r0=-1,r1=-1,c0=-1,c1=-1;
 best.rc.forEach((v,i)=>{if(v>.4*mr){if(r0<0)r0=i;r1=i}});best.cc.forEach((v,i)=>{if(v>.4*mc){if(c0<0)c0=i;c1=i}});
 const bw=c1-c0+1,bh=r1-r0+1,s=Math.max(bw,bh);let x=c0,y=r0;
 if(bw>bh&&r0===0&&r1<h-1)y=r1+1-s;if(bh>bw&&c0===0&&c1<w-1)x=c1+1-s;
 return s>w*.15?{x:x/w,y:y/h,s:s/w}:null}
const fenToSB=fen=>{const sb=[];for(const ch of fen.split(' ')[0]){if(ch==='/')continue;if(/\d/.test(ch))for(let i=0;i<+ch;i++)sb.push('');else sb.push(ch)}return sb.length===64?sb:null};
function sbToFen(SB,stm){let f='';for(let r=0;r<8;r++){let e=0;for(let c=0;c<8;c++){const p=SB[r*8+c];if(!p)e++;else{if(e){f+=e;e=0}f+=p}}if(e)f+=e;if(r<7)f+='/'}
 let ca='';if(SB[60]==='K'){if(SB[63]==='R')ca+='K';if(SB[56]==='R')ca+='Q'}if(SB[4]==='k'){if(SB[7]==='r')ca+='k';if(SB[0]==='r')ca+='q'}return`${f} ${stm} ${ca||'-'} - 0 1`}
/*ENDPURE*/
if(typeof document!=='undefined'&&document.getElementById('simg')){
let SIMG=null,SB=Array(64).fill(''),SSEL=-1;const box={x:.05,y:.2,s:.9};let TPL=null;
async function tpl(){if(TPL)return TPL;TPL={};for(const t of PT){const img=new Image(64,64);img.src=`pieces/w${t}.svg`;await img.decode();const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.drawImage(img,0,0,32,32);
  const d=x.getImageData(0,0,32,32).data,m=new Uint8Array(1024);for(let i=0;i<1024;i++)m[i]=d[i*4+3]>60&&!corner(i)&&!ring(i)?1:0;TPL[t]=m}return TPL}
const copyTxt=async t=>{try{await navigator.clipboard.writeText(t);setStatus('Copied')}catch{prompt('Copy this FEN:',t)}};
$('#cfen').onclick=()=>{if(G)copyTxt(curFen())};
function drawScan(){if(!SIMG)return;const c=$('#scv'),sc=Math.min(1,720/SIMG.width);c.width=SIMG.width*sc;c.height=SIMG.height*sc;const x=c.getContext('2d');x.drawImage(SIMG,0,0,c.width,c.height);
 const bx=box.x*c.width,by=box.y*c.height,bs=box.s*c.width;x.strokeStyle='#fa412d';x.lineWidth=2;x.strokeRect(bx,by,bs,bs);x.strokeStyle='#fa412d88';x.lineWidth=1;for(let i=1;i<8;i++){x.beginPath();x.moveTo(bx+bs*i/8,by);x.lineTo(bx+bs*i/8,by+bs);x.moveTo(bx,by+bs*i/8);x.lineTo(bx+bs,by+bs*i/8);x.stroke()}
 $('#sx').value=box.x;$('#sy').value=box.y;$('#ss').value=box.s}
['sx','sy','ss'].forEach(id=>$('#'+id).oninput=e=>{box[{sx:'x',sy:'y',ss:'s'}[id]]=+e.target.value;drawScan()});
$('#simg').onchange=async e=>{const f=e.target.files[0];if(!f)return;const img=new Image();img.src=URL.createObjectURL(f);await img.decode();SIMG=img;$('#swrap').hidden=false;
 const sc=Math.min(1,1600/img.width),w=Math.round(img.width*sc),h=Math.round(img.height*sc),t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d');x.drawImage(img,0,0,w,h);
 const b=detectBoard(x.getImageData(0,0,w,h).data,w,h);if(b){Object.assign(box,b);$('#sstat').textContent='Board found - check the red grid, then press Recognize.'}else{Object.assign(box,{x:.02,y:.2,s:.96});$('#sstat').textContent='Board not found automatically - line up the red grid with the sliders.'}
 drawScan();e.target.value=''};
$('#srec').onclick=async()=>{if(!SIMG)return;setStatus('Recognizing…');await new Promise(r=>setTimeout(r,30));const T=await tpl();
 const sc=Math.min(1,1600/SIMG.width),W=Math.round(SIMG.width*sc),H=Math.round(SIMG.height*sc),c=document.createElement('canvas');c.width=W;c.height=H;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(SIMG,0,0,W,H);
 const out=recognize(cx.getImageData(0,0,W,H).data,W,H,box,T).out;
 SB=$('#sflip').checked?out.reverse():out;SSEL=-1;drawEd();setStatus('Done - verify the pieces');$('#sstat').textContent='Tap a square to fix it with the palette below.'};
const idx=sq=>(8-+sq[1])*8+'abcdefgh'.indexOf(sq[0]);
function drawEd(){const fen=sbToFen(SB,$('#sstm').value),sel=SSEL>=0?'abcdefgh'[SSEL%8]+(8-(SSEL>>3)):null;$('#sboard').innerHTML=boardHTML(fen,false,{sel});$('#sfenout').value=fen;
 $('#spal').innerHTML=[...'PNBRQK','',...'pnbrqk'].map(p=>p?`<button data-p="${p}"><img src="pieces/${p===p.toUpperCase()?'w':'b'}${p.toUpperCase()}.svg" alt=""></button>`:'<button data-p="">✕</button>').join('');
 const v=new Chess().validate_fen(fen);$('#sstat').textContent=v.valid?'':'Position looks illegal: '+v.error}
$('#sboard').onclick=e=>{const q=e.target.closest('.sq');if(q){SSEL=idx(q.dataset.sq);drawEd()}};
$('#spal').onclick=e=>{const b=e.target.closest('button');if(!b||SSEL<0)return;SB[SSEL]=b.dataset.p;drawEd()};
$('#sstm').onchange=drawEd;
function loadFen(fen){const sb=fenToSB(fen.trim());if(!sb){setStatus('That FEN is not valid');return}SB=sb;SSEL=-1;$('#swrap').hidden=false;$('#sleft').hidden=!SIMG;$('#sstm').value=fen.split(' ')[1]==='b'?'b':'w';drawEd()}
$('#sfenb').onclick=()=>loadFen($('#sfen').value);
$('#scopy').onclick=()=>copyTxt($('#sfenout').value);
$('#sana').onclick=()=>{const fen=$('#sfenout').value,pgn=`[Event "Imported position"]\n[SetUp "1"]\n[FEN "${fen}"]\n[White "White"]\n[Black "Black"]\n[Result "*"]\n\n*`;addGames([{pgn,date:'FEN'}]);showView('rev');const it=lib.find(l=>l.pgn===pgn);if(it)open(it)};
$('#splay').onclick=()=>{showView('play');P.started=true;startPlay($('#sfenout').value)};
}

/* ---- Android (DroidFish) integration + hash routing ---- */
if(window.AndroidBridge){
 $('#nplay').hidden=true;$('#nboard').hidden=false;$('#tob').hidden=false;
 const send=t=>{if(t)AndroidBridge.openInBoard(t)};
 $('#tob1').onclick=()=>{if(!G)return;const it=lib.find(l=>l.G===G);send(G.mv.length&&it?it.pgn:curFen())};
 $('#tob2').onclick=()=>{if(G)send(curFen())};
 $('#splay').textContent='Open in DroidFish board';$('#splay').onclick=()=>send($('#sfenout').value);
}
{const v=(location.hash||'').slice(1);if(v==='scan'||v==='play'||v==='rev')showView(v)}
