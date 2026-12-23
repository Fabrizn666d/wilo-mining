import {build} from 'esbuild'
import {readFile,mkdir,copyFile,readdir} from 'node:fs/promises'
const files={}
for(const file of await readdir('public',{recursive:true})){
 const type={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',woff2:'font/woff2',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json',txt:'text/plain'}[file.split('.').at(-1)]
 if(type)files['/'+file.replaceAll('\\','/')]=[type,(await readFile('public/'+file)).toString('base64')]
}
await mkdir('dist/.openai',{recursive:true})
await copyFile('.openai/hosting.json','dist/.openai/hosting.json')
await build({stdin:{contents:`
 import {hosted} from './server/hosted.js'
 const files=${JSON.stringify(files)}
 export default {async fetch(request,env){
  const path=new URL(request.url).pathname
  if(path.startsWith('/api/'))return hosted(request,env)
  const file=files[path==='/'?'/index.html':path]
  if(!file||!['HEAD','GET'].includes(request.method))return new Response('No encontrado',{status:404})
  return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(file[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':file[0],'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}})
 }}
 `,resolveDir:process.cwd()},format:'esm',bundle:true,platform:'browser',target:'es2022',outfile:'dist/server/index.js'})

