import {authorize,ApiError,json} from './service.js'
import {ensureOperations} from '../public/operations.js'
import {ensureCompliance} from '../public/compliance.js'
import {backupVersion,fileManifest,maxWebFiles,maxRecoveryFiles,encodeBytes,sha256,verifySnapshot} from '../public/backup.js'

export async function collectSnapshot(store,record,{full=false,limit=full?maxRecoveryFiles:maxWebFiles}={}){
 const state=structuredClone(record.state)
 ensureOperations(state.data);ensureCompliance(state.data)
 // Only the operator running the VPS CLI can ever request full credentials.
 if(!full)state.users=state.users.map(({id,name,email,role,enabled,scope,owner})=>({id,name,email,role,enabled,scope,owner:!!owner}))
 const manifest=fileManifest(state)
 const total=[...manifest.values()].reduce((n,f)=>n+f.size,0)
 if(total>limit)throw new ApiError(413,'Los adjuntos superan el límite de este tipo de respaldo. Usa la recuperación del VPS o consulta soporte.')
 const files=[]
 for(const [id,meta] of manifest){
  const stored=typeof store.getFile==='function'?await store.getFile(id):null
  if(!stored)throw new ApiError(409,'Falta un adjunto del expediente. No se generó una copia incompleta.')
  const bytes=stored instanceof Uint8Array?stored:new Uint8Array(stored)
  if(bytes.byteLength!==meta.size||await sha256(bytes)!==meta.digest)throw new ApiError(409,'Un adjunto no coincide con su huella digital. No se generó una copia incompleta.')
  files.push({id,content:encodeBytes(bytes)})
 }
 const snapshot={format:'wilo-backup',version:backupVersion,kind:full?'vps-completo':'operativo',createdAt:new Date().toISOString(),revision:record.revision,state,files}
 const report=await verifySnapshot(snapshot)
 return {snapshot,report}
}
export async function backupApi(req,store,identity){
 const path=new URL(req.url).pathname
 if(req.method!=='GET'||req.headers.get('x-wilo')!=='3'||req.headers.has('origin')&&req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'Solicitud no permitida.')
 const {record,user}=await authorize(store,identity)
 if(user.role!=='admin'||user.scope!=='all')throw new ApiError(403,'Solo Administración puede respaldar toda la instalación.')
 const {snapshot,report}=await collectSnapshot(store,record)
 // Revalidate authority and revision after reading the external binaries.
 const latest=await authorize(store,identity)
 if(latest.user.role!=='admin'||latest.user.scope!=='all')throw new ApiError(403,'El permiso cambió durante la operación.')
 if(latest.record.revision!==record.revision)throw new ApiError(409,'Los datos cambiaron durante la lectura. Vuelve a intentarlo.')
 return json(path==='/api/integrity'?report:snapshot,200,{'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"})
}

