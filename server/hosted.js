import {backupApi} from './backup.js'
import {evidenceDownload} from './evidence.js'
import {service,serialize,json,failure,parseRequest,ApiError} from './service.js'
export function hostedStore(db,bucket){
 return {
  engine:'D1',
  ...(bucket?{
   async putFile(id,bytes){await bucket.put('evidence/'+id,bytes)},
   async getFile(id){const o=await bucket.get('evidence/'+id);return o&&await o.arrayBuffer()},
   async removeFile(id){await bucket.delete('evidence/'+id)}
  }:{}),
  async read(){
   const row=await db.prepare('SELECT revision,payload FROM workspace WHERE id=1').first()
   return row&&{revision:row.revision,state:JSON.parse(row.payload)}
  },
  async insert(state){
   await db.prepare('INSERT INTO workspace (id,revision,payload) VALUES (1,1,?) ON CONFLICT(id) DO NOTHING').bind(serialize(state)).run()
  },
  async save({state,revision}){
   const update=await db.prepare('UPDATE workspace SET revision=revision+1,payload=? WHERE id=1 AND revision=?').bind(serialize(state),revision).run()
   return update.meta.changes===1
  }
 }
}
export async function hosted(req,env){
 try{
  const subject=req.headers.get('oai-authenticated-user-id')
  if(!subject)throw new ApiError(401,'Abre el sitio con tu sesión de ChatGPT.')
  const identity={subject,email:req.headers.get('oai-authenticated-user-email'),bootstrap:true}
  const store=hostedStore(env.DB,env.BUCKET)
  if(['/api/backup','/api/integrity'].includes(new URL(req.url).pathname))return await backupApi(req,store,identity)
  if(new URL(req.url).pathname.startsWith('/api/evidence/'))return await evidenceDownload(req,store,identity)
  const cmd=await parseRequest(req)
  if(cmd&&new URL(req.url).pathname!=='/api/change')throw new ApiError(404,'Ruta desconocida.')
  return json(await service(store,identity,cmd))
 }catch(e){return failure(e)}
}
