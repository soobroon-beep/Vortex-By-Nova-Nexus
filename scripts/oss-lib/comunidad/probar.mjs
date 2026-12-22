import fs from 'node:fs'; import {createRequire} from 'node:module'; import {candles,count,fuera,bad,SETS} from '../check.mjs';
const P=createRequire(import.meta.url)('../../../pine.js');
const [,,part,of]=process.argv.map(Number), all=JSON.parse(fs.readFileSync('cands.json')), now=Date.UTC(2026,10,20,12);
const MS={m:6e4,h:36e5,d:864e5,w:6048e5,M:2592e6,x:6e4}, ims=s=>s[0]==='x'?+s.slice(1)*6e4:parseInt(s)*MS[s.slice(-1)];
const agg=(cs,ms)=>{const o=[];const off=ms===6048e5?3456e5:0;for(const c of cs){const t=Math.floor((c.t-off)/ms)*ms+off,l=o[o.length-1];if(l&&l.t===t){l.h=Math.max(l.h,c.h);l.l=Math.min(l.l,c.l);l.c=c.c;l.v+=c.v}else o.push({...c,t})}return o};
const cache={};const secd=(si,sym,iv)=>{const k=si+sym+iv;if(cache[k])return cache[k];const [tf,cs]=SETS[si],ms=ims(iv),base=ims(tf);let src=cs;if(sym!=='BTCUSDT')src=candles(cs.length,base,1500,sym.length*17+3);
 let r;if(ms>=base){ // historia larga antes del gráfico
   const extra=Math.min(400,Math.ceil(300)),p0=src[0].o,pre=candles(extra,ms,p0,11).map((c,i)=>({...c,t:Math.floor(src[0].t/ms)*ms-(extra-i)*ms}));r=pre.concat(agg(src,ms))}
 else {const n=Math.min(1000,Math.round((base/ms)*200));r=candles(n,ms,src[src.length-1].c,5)} return cache[k]=r};
const res={};
for(let i=part;i<all.length;i+=of){const x=all[i];let why='',best=0,keep=null,tfs=[],ms=0,nf=0,fu=0,needs=new Set();
 for(let si=0;si<SETS.length;si++){const [tf,cs]=SETS[si],o={interval:tf,symbol:'BTCUSDT',now,timeLimitMs:6000};let r;
  try{r=P.run(x.code,cs,o);for(let k=0;k<4&&r.ok&&r.needs.length;k++){o.sec=o.sec||{};const n0=Object.keys(o.sec).length;for(const n of r.needs){const sy=n.symbol;if(!/^[A-Z0-9]+USDT(@\w+)?$/.test(sy)){why='símbolo '+sy;break}needs.add(n.interval);o.sec[sy+'|'+n.interval]=secd(si,sy.split('@')[0],n.interval)}if(why||Object.keys(o.sec).length===n0)break;r=P.run(x.code,cs,o)}}catch(e){why='excepción '+e.message}
  if(why)break; if(!r.ok){why='err '+tf+': '+r.error.msg;break}
  const u=r.warnings.filter(w=>w.level==='unsupported'&&!(x.kind==='strategy'&&/strategy/.test(w.msg||'')));if(u.length){why='sin soporte: '+(u[0].msg||JSON.stringify(u[0])).slice(0,140);break} if(r.needs.length){why='pide velas '+JSON.stringify(r.needs[0]);break}
  const b=bad(r);if(b.length){why='mal '+b;break} const k=count(r,cs.length-250);if(tf!=='15m'){nf++;if(fuera(r,cs))fu++} ms=Math.max(ms,r.stats.ms);if(k)tfs.push(tf);if(k>best){best=k;keep=r}}
 if(!why&&!best)why='no dibuja'; if(!why&&!tfs.includes('1h')&&!tfs.includes('4h'))why='solo '+tfs; if(!why&&ms>2500)why='lento '+ms; if(!why&&nf&&fu===nf)why='escala';
 const m=keep&&keep.meta; res[x.h]=why?{why}:{ok:1,ms,title:m.title||m.name,short:m.shortTitle||m.shorttitle,overlay:!!m.overlay,meta:i<3?m:undefined,tfs,best,pl:keep.plots.filter(p=>!p.hidden&&p.cc!==-1).length,sh:keep.shapes.some(s=>s.pts.length),fi:keep.fills.length>0,bc:keep.barcolors.length>0,la:keep.labels.length>0,li:keep.lines.length>0,bx:keep.boxes.length+keep.polylines.length>0,tb:keep.tables.length>0,cd:keep.candles.length>0};
 if(((i-part)/of)%25===0)fs.writeFileSync(`res${part}.json`,JSON.stringify(res));}
fs.writeFileSync(`res${part}.json`,JSON.stringify(res));fs.writeFileSync(`done${part}`,'');
