// Adapt all source compositions to efficient, uncropped game-ready WebP art.
// Source artwork is preserved; no generated images are used.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
async function main() {
  const root = path.join(__dirname, '..', 'public')
  const source = path.join(root, 'arenas'), target = path.join(root, 'arena-stage')
  await fs.mkdir(target, {recursive:true})
  const files=(await fs.readdir(source)).filter(f=>/\.(jpe?g|jfif|png|webp)$/i.test(f))
  const results=[]
  for(const name of files) {
    const input=path.join(source,name), output=path.join(target,name.replace(/\.[^.]+$/,'.webp'))
    const info=await sharp(input).metadata()
    await sharp(input).rotate().resize({width:1920,height:1920,fit:'inside',withoutEnlargement:true})
      .webp({quality:87,effort:4,smartSubsample:true}).toFile(output)
    const result=await sharp(output).metadata()
    if (Math.abs(info.width/info.height-result.width/result.height)>0.004) throw new Error('Aspect ratio changed: '+name)
    results.push({name,width:result.width,height:result.height,bytes:(await fs.stat(output)).size})
  }
  console.log('Arena art:',results.length,'uncropped compositions,',Math.round(results.reduce((n,r)=>n+r.bytes,0)/1024/1024*10)/10,'MB total')
  if(files.length<50)throw new Error('Missing arena artwork')
}
main().catch(e=>{console.error(e);process.exit(1)})
