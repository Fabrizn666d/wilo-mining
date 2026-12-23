// Solo para QA local con identidad ficticia. El despliegue usa el Worker directamente.
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {localDB,localBucket} from './fixture.js'
import worker from '../dist/server/index.js'
const env={DB:localDB(),BUCKET:localBucket()}
const app=createServer(async(req,res)=>{
 if(existsSync('.wilo-preview-offline')){req.socket.destroy();return}
 try{
  const url='http://'+req.headers.host+req.url
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  const request=new Request(url,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'preview','oai-authenticated-user-email':'admin@example.test'},body:chunks.length?Buffer.concat(chunks):undefined})
  const r=await worker.fetch(request,env)
  res.writeHead(r.status,Object.fromEntries(r.headers))
  res.end(Buffer.from(await r.arrayBuffer()))
 }catch(err){console.error(err);res.writeHead(500);res.end()}
})
app.listen(Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||4173),'127.0.0.1',()=>console.log('Vista previa en',app.address().port))

