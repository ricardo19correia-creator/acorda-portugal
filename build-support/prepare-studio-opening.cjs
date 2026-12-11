// Original studio ident: vector-rendered frames, encoded as a real VP8 WebM.
// Uses the existing sharp dependency; no network, external binaries or stock assets.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
const size=640, fps=24, frames=96
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>1-Math.pow(1-clamp(x),3)
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
function frame(i){
  const t=i/fps, arrive=ease((t-.05)/.8), collide=smooth((t-.65)/.55), mark=ease((t-1.0)/.65), word=ease((t-1.65)/.6), end=1-smooth((t-3.68)/.32)
  const pulse=Math.exp(-Math.pow((t-1.15)/.13,2)), spin=t*26
  const stars=Array.from({length:34},(_,n)=>{
    const a=n*2.39996, r=35+((n*83)%210)+t*16, x=320+Math.cos(a+spin*.003)*r,y=275+Math.sin(a+spin*.003)*r
    return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(n%4===0?2:1)+'" fill="'+(n%2?'#62ffd3':'#ffb37c')+'" opacity="'+(.18+(.4*(1+Math.sin(t*5+n))/2)).toFixed(2)+'"/>'
  }).join('')
  const card=(x,y,a,l,c)=>'<g transform="translate('+x+' '+y+') rotate('+a+')"><rect x="-45" y="-62" width="90" height="124" rx="12" fill="#000" opacity=".55" transform="translate(0 8)"/><rect x="-45" y="-62" width="90" height="124" rx="12" fill="url(#tile)" stroke="'+c+'" stroke-width="2.5"/><path d="M-33 -48H33V-39H-33Z" fill="'+c+'" opacity=".65"/><text x="0" y="21" font-family="DejaVu Sans,sans-serif" font-size="54" font-weight="bold" text-anchor="middle" fill="'+c+'">'+l+'</text><path d="M-23 42H23" stroke="'+c+'" opacity=".65" stroke-width="2"/></g>'
  const cx=arrive*120, fade=(1-collide)*arrive
  const lettering=(y,txt,sz,opacity)=>'<g opacity="'+opacity+'"><text x="320" y="'+(y+5)+'" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-weight="900" font-size="'+sz+'" letter-spacing="2" fill="#251a0e" stroke="#120e08" stroke-width="2">'+txt+'</text><text x="320" y="'+y+'" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-weight="900" font-size="'+sz+'" letter-spacing="2" fill="url(#metal)">'+txt+'</text></g>'
  return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><defs><radialGradient id="bg"><stop stop-color="#172522"/><stop offset="1" stop-color="#020806"/></radialGradient><linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff5db"/><stop offset=".45" stop-color="#e4ca93"/><stop offset=".52" stop-color="#a97a3a"/><stop offset=".78" stop-color="#f8dfa2"/><stop offset="1" stop-color="#95703d"/></linearGradient><linearGradient id="tile" x2=".8" y2="1"><stop stop-color="#263d39"/><stop offset="1" stop-color="#091311"/></linearGradient><linearGradient id="vs"><stop stop-color="#28ee99"/><stop offset=".5" stop-color="#ffe2aa"/><stop offset="1" stop-color="#ff5547"/></linearGradient><radialGradient id="green"><stop stop-color="#16c77c" stop-opacity=".5"/><stop offset="1" stop-color="#16c77c" stop-opacity="0"/></radialGradient><radialGradient id="red"><stop stop-color="#e93a37" stop-opacity=".5"/><stop offset="1" stop-color="#e93a37" stop-opacity="0"/></radialGradient></defs><rect width="640" height="640" fill="#020806"/><g opacity="'+end+'"><rect width="640" height="640" fill="url(#bg)"/><ellipse cx="92" cy="285" rx="260" ry="250" fill="url(#green)"/><ellipse cx="548" cy="285" rx="260" ry="250" fill="url(#red)"/><g opacity=".17" stroke="#b5a16d" stroke-width="1">'+Array.from({length:9},(_,n)=>'<path d="M'+(n*100-80)+' 640L320 350L'+(n*100-80)+' 0" fill="none"/>').join('')+'</g><g transform="translate(320 270) rotate('+spin+')"><circle r="157" fill="none" stroke="#8f8251" stroke-width="1" opacity=".5"/><circle r="149" fill="none" stroke="url(#vs)" stroke-width="3" stroke-dasharray="105 65 34 100" opacity="'+(mark*.75)+'"/><circle r="135" fill="none" stroke="#c6a567" stroke-width="1" stroke-dasharray="3 13" opacity=".65"/></g>'+stars+'<g opacity="'+fade+'">'+card(35+cx,238,-18,'A','#46ffc1')+card(70+cx,322,-8,'B','#46ffc1')+card(605-cx,238,18,'C','#ff7765')+card(570-cx,322,8,'D','#ff7765')+'</g><g opacity="'+collide+'"><path d="M75 270H565" stroke="url(#vs)" stroke-width="'+(2+8*pulse)+'" opacity="'+(.35+.5*pulse)+'"/><circle cx="320" cy="270" r="'+(30+150*pulse)+'" fill="none" stroke="#ffedbf" stroke-width="3" opacity="'+pulse+'"/></g><g transform="translate(320 269) scale('+(.58+.42*mark)+')" opacity="'+mark+'"><path d="M0 -112L97 -56V56L0 112L-97 56V-56Z" fill="#030b09" stroke="#5d4a2d" stroke-width="8" transform="translate(0 7)"/><path d="M0 -112L97 -56V56L0 112L-97 56V-56Z" fill="url(#tile)" stroke="url(#metal)" stroke-width="4"/><path d="M0 -100L86 -50V50L0 100L-86 50V-50Z" fill="none" stroke="url(#vs)" stroke-width="1.5"/><text x="0" y="68" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-size="174" font-weight="900" fill="#39250f" transform="translate(0 6)">?</text><text x="0" y="68" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-size="174" font-weight="900" fill="url(#metal)">?</text></g><g transform="translate(0 '+(12*(1-word))+')">'+lettering(443,'ACORDA PORTUGAL',41,word)+lettering(499,'S T U D I O',32,word)+'<path d="M132 519H508" stroke="url(#vs)" stroke-width="2" opacity="'+word+'"/><text x="320" y="550" text-anchor="middle" fill="#a2b5ae" font-family="DejaVu Sans,sans-serif" font-size="10" letter-spacing="3" opacity="'+word+'">CONHECIMENTO  •  COMPETIÇÃO</text></g></g></svg>'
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
