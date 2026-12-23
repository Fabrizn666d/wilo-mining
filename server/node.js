import pg from 'pg'
import {createServer} from 'node:http'
import {initialize,pgApi} from './postgres.js'
import assets from '../dist/server/index.js'
if(!process.env.DATABASE_URL||!process.env.WILO_ORIGIN?.startsWith('https://'))throw Error('Configura DATABASE_URL y WILO_ORIGIN con HTTPS.')
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:8})
const configUrl=new URL(process.env.WILO_ORIGIN)
if(configUrl.protocol!=='https:'||configUrl.username||configUrl.password||configUrl.pathname!=='/'||configUrl.search||configUrl.hash)throw Error('WILO_ORIGIN debe ser un origen HTTPS sin ruta ni credenciales.')
const origin=configUrl.origin
await initialize(pool,process.env.WILO_ADMIN_EMAIL,process.env.WILO_ADMIN_PASSWORD,process.env.WILO_SEED_MODE||'empty')
delete process.env.WILO_ADMIN_PASSWORD
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin)
  if(url.origin!==origin){res.writeHead(400);res.end();return}
   if(url.pathname==='/healthz'&&req.method==='GET'){
   let ok=false
   try{ok=!!(await pool.query({text:'SELECT 1 FROM workspace WHERE id=1',query_timeout:3000})).rowCount}catch{}
   res.writeHead(ok?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify({ok}));return
  }
  const chunks=[]
  let length=0
  for await(const chunk of req){
   length+=chunk.length
   if(length>900000){res.writeHead(413);res.end();return}
   chunks.push(chunk)
  }
  const request=new Request(url,{method:req.method,headers:req.headers,body:length?Buffer.concat(chunks):undefined})
  const reply=url.pathname.startsWith('/api/')?await pgApi(request,pool):await assets.fetch(request,{})
  res.writeHead(reply.status,{...Object.fromEntries(reply.headers),'X-Frame-Options':'DENY'})
  res.end(Buffer.from(await reply.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(Number(process.env.PORT||3000),'0.0.0.0')

