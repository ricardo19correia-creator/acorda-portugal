// Original studio ident: vector-rendered frames, encoded as a real VP8 WebM.
// Uses the existing sharp dependency; no network, external binaries or stock assets.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
const size=640, fps=24, frames=96
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>1-Math.pow(1-clamp(x),3)
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
function frame(i) {
  const t=i/fps;
  const intro=ease(t/.48), quizIn=ease((t-.18)/.48), quizOut=1-smooth((t-1.65)/.38);
  const win=smooth((t-1.05)/.23), reveal=ease((t-1.83)/.58), title=ease((t-2.25)/.52);
  const fade=1-smooth((t-3.78)/.22), ring=smooth((t-1.55)/.55);
  const esc=s=>s.replace(/&/g,'&amp;');
  const text=(x,y,s,fs,fill='#fff',weight=800,spacing=0)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-size="'+fs+'" font-weight="'+weight+'" letter-spacing="'+spacing+'" fill="'+fill+'">'+esc(s)+'</text>';
  const metalText=(x,y,s,fs,spacing=0)=>text(x,y+5,s,fs,'#452710',900,spacing)+text(x,y,s,fs,'url(#gold)',900,spacing);
  const defs='<defs><radialGradient id="bg"><stop stop-color="#213632"/><stop offset="1" stop-color="#020806"/></radialGradient><linearGradient id="gold" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#fff5c9"/><stop offset=".37" stop-color="#f8d77f"/><stop offset=".52" stop-color="#ad6b23"/><stop offset=".74" stop-color="#ffe2a0"/><stop offset="1" stop-color="#b0772e"/></linearGradient><linearGradient id="face" x2="0%" y2="100%"><stop stop-color="#264741"/><stop offset="1" stop-color="#071612"/></linearGradient><linearGradient id="green" x2="0%" y2="100%"><stop stop-color="#62f2a4"/><stop offset="1" stop-color="#0b6846"/></linearGradient><linearGradient id="red" x2="0%" y2="100%"><stop stop-color="#ff8573"/><stop offset="1" stop-color="#8f2427"/></linearGradient><radialGradient id="gl"><stop stop-color="#17d98c" stop-opacity=".45"/><stop offset="1" stop-color="#17d98c" stop-opacity="0"/></radialGradient><radialGradient id="rl"><stop stop-color="#f74337" stop-opacity=".42"/><stop offset="1" stop-color="#f74337" stop-opacity="0"/></radialGradient></defs>';
  let particles='';
  for(let n=0;n<48;n++){const a=n*2.39996,r=60+(n*47)%255+t*14;particles+='<circle cx="'+(320+Math.cos(a+t*.12)*r).toFixed(2)+'" cy="'+(300+Math.sin(a+t*.12)*r).toFixed(2)+'" r="'+(n%5===0?2.2:1.1)+'" fill="'+(n%2?'#ffcd79':'#64efba')+'" opacity="'+(.15+.45*(1+Math.sin(n+t*4))/2).toFixed(2)+'"/>';}
  const arena='<ellipse cx="320" cy="480" rx="270" ry="81" fill="#020605" stroke="#1c4939" stroke-width="2"/><ellipse cx="320" cy="480" rx="220" ry="62" fill="none" stroke="#82602f" stroke-width="2"/><ellipse cx="320" cy="480" rx="160" ry="42" fill="none" stroke="#375c50"/><g opacity=".38">'+Array.from({length:11},(_,n)=>'<path d="M'+(n*64)+' 640L320 360" stroke="#396355" stroke-width="1"/>').join('')+'</g>';
  const card=(x,y,label,answer,correct)=> {
    const active=correct?win:0, edge=active>.15?'#92ffb9':'#b8a879';
    return '<g transform="translate('+x+' '+y+')"><rect x="-119" y="-25" width="238" height="57" rx="12" fill="#020705"/><rect x="-119" y="-29" width="238" height="55" rx="12" fill="'+(active>.15?'url(#green)':'url(#face)')+'" stroke="'+edge+'" stroke-width="2"/><rect x="-110" y="-20" width="35" height="36" rx="7" fill="#071510" stroke="'+edge+'"/>'+text(-92,5,label,20,'#f8e3b1')+text(10,5,answer,22,active>.15?'#062619':'#f3f5ed')+(active>.15?text(100,5,'✓',22,'#082b18'):'')+'</g>';
  };
  const quiz='<g opacity="'+quizIn*quizOut+'" transform="translate(0 '+(24*(1-quizIn))+')">'+text(320,130,'DESAFIO NACIONAL',18,'#e6ce93',800,3)+'<rect x="61" y="156" width="518" height="102" rx="20" fill="#050d0b" stroke="#9d824b" stroke-width="2"/>'+text(320,194,'QUAL É A CAPITAL',26)+text(320,228,'DE PORTUGAL?',30,'#f7d58e')+card(185,306,'A','Porto',false)+card(455,306,'B','Lisboa',true)+card(185,381,'C','Braga',false)+card(455,381,'D','Faro',false)+'<g opacity="'+win+'">'+text(320,457,'RESPOSTA CERTA  + XP',23,'#9bffbe',900,1)+'</g></g>';
  const shield='<g transform="translate(320 255) scale('+(.52+.48*reveal)+')" opacity="'+reveal+'"><ellipse cx="0" cy="8" rx="126" ry="125" fill="#d2a351" opacity=".06"/><g transform="rotate('+(t*22)+')"><circle r="124" fill="none" stroke="#a57b43" stroke-width="2" stroke-dasharray="75 16 24 12"/><circle r="113" fill="none" stroke="#d4aa60" stroke-width="1" stroke-dasharray="3 9"/></g><path d="M0 -105 L91 -72 L83 26 Q66 76 0 111 Q-66 76 -83 26 L-91 -72Z" fill="#3c2412" stroke="#090a07" stroke-width="5" transform="translate(0 10)"/><path d="M0 -105 L91 -72 L83 26 Q66 76 0 111 Q-66 76 -83 26 L-91 -72Z" fill="url(#gold)" stroke="#ffe2a1" stroke-width="2"/><path d="M0 -91 L77 -63 L70 23 Q54 65 0 96 Q-54 65 -70 23 L-77 -63Z" fill="#102c24"/><path d="M0 -91 L-77 -63 L-70 23 Q-54 65 0 96Z" fill="url(#green)" opacity=".8"/><path d="M0 -91 L77 -63 L70 23 Q54 65 0 96Z" fill="url(#red)" opacity=".83"/><circle r="63" fill="#111e18" stroke="url(#gold)" stroke-width="3"/>'+metalText(0,42,'?',119)+'</g>';
  const sweep='<g opacity="'+ring*(1-reveal*.65)+'" fill="none"><ellipse cx="320" cy="255" rx="'+(35+ring*255)+'" ry="'+(35+ring*100)+'" stroke="#eec480" stroke-width="2"/><path d="M35 255H605" stroke="#c6a05c" stroke-width="1"/></g>';
  const brand='<g opacity="'+title+'" transform="translate(0 '+(16*(1-title))+')">'+metalText(320,413,'ACORDA PORTUGAL',43,1)+metalText(320,462,'S T U D I O',31,2)+'<path d="M117 482H523" stroke="url(#gold)" stroke-width="1.5"/>'+text(320,517,'RESPONDE. COMPETE. CONQUISTA.',18,'#e9eee4',800,1)+text(320,546,'O DESAFIO NACIONAL',13,'#b3c5b9',700,2)+'</g>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">'+defs+'<rect width="640" height="640" fill="#020806"/><g opacity="'+intro*fade+'"><rect width="640" height="640" fill="url(#bg)"/><ellipse cx="75" cy="290" rx="310" ry="330" fill="url(#gl)"/><ellipse cx="565" cy="290" rx="310" ry="330" fill="url(#rl)"/>'+arena+particles+quiz+sweep+shield+brand+'</g></svg>';
}
// EBML IDs, variable-width sizes, integer and floating point payloads.
const id=s=>Buffer.from(s,'hex')
function vint(n){for(let w=1;w<=6;w++){if(n<2**(7*w)-1){const b=Buffer.alloc(w);let v=BigInt(n)|(1n<<BigInt(7*w));for(let j=w-1;j>=0;j--){b[j]=Number(v&255n);v>>=8n}return b}}throw Error('EBML size overflow')}
function u(n){let w=1;while(n>=2**(8*w))w++;const b=Buffer.alloc(w);b.writeUIntBE(n,0,w);return b}
function f64(n){const b=Buffer.alloc(8);b.writeDoubleBE(n);return b}
const el=(tag,value)=>{const b=Array.isArray(value)?Buffer.concat(value):typeof value==='number'?u(value):typeof value==='string'?Buffer.from(value):value;return Buffer.concat([id(tag),vint(b.length),b])}
function vp8(webp){for(let p=12;p+8<=webp.length;){const n=webp.readUInt32LE(p+4);if(webp.toString('ascii',p,p+4)==='VP8 ')return webp.subarray(p+8,p+8+n);p+=8+n+(n%2)}throw Error('No lossy VP8 frame')}
async function main(){
 const blocks=[]
 for(let i=0;i<frames;i++){const image=await sharp(Buffer.from(frame(i))).flatten({background:'#020806'}).webp({quality:79,effort:2}).toBuffer();const hdr=Buffer.alloc(4);hdr[0]=0x81;hdr.writeInt16BE(Math.round(i*1000/fps),1);hdr[3]=0x80;blocks.push(el('a3',Buffer.concat([hdr,vp8(image)])))}
 const header=el('1a45dfa3',[el('4286',1),el('42f7',1),el('42f2',4),el('42f3',8),el('4282','webm'),el('4287',2),el('4285',2)])
 const info=el('1549a966',[el('2ad7b1',1000000),el('4d80','Acorda Portugal Studio'),el('5741','Acorda Portugal Studio'),el('4489',f64(4000))])
 const track=el('1654ae6b',[el('ae',[el('d7',1),el('73c5',1),el('83',1),el('86','V_VP8'),el('23e383',Math.round(1e9/fps)),el('e0',[el('b0',size),el('ba',size)])])])
 const cluster=el('1f43b675',[el('e7',0),...blocks])
 const output=Buffer.concat([header,el('18538067',[info,track,cluster])])
 const dir=path.join(__dirname,'..','public','videos');await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'studio-opening-v1.webm'),output)
 console.log('Studio opening:',frames,'frames,',output.length,'bytes')
}
main().catch(e=>{console.error(e);process.exit(1)})
