import {offlineOps,validKey,timeValid,captureStamp,normalizeDraft,RECEIPT_MAX} from '../public/offline-domain.js'
import {ApiError} from './service.js'
const fail=(ok,msg,status=422)=>{if(!ok)throw new ApiError(status,msg)}
export async function offlineContext(record,user,cmd){
 if(!Object.hasOwn(cmd,'offline'))return null
 const o=cmd.offline
 fail(o&&typeof o==='object'&&offlineOps.includes(cmd.op)&&validKey(o.key)&&timeValid(o.capturedAt),'Formato de captura inválido.')
 fail(o.user===user.id,'Esta captura pertenece a otra cuenta.',403)
 let input
 try{input=normalizeDraft(cmd.op,cmd.input)}catch(err){throw new ApiError(422,err.message)}
 const stable=JSON.stringify([cmd.op,cmd.unit,o.capturedAt,input])
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable))),b=>b.toString(16).padStart(2,'0')).join('')
 const rows=record.state.offlineReceipts??=[]
 const prior=rows.find(r=>r.key===o.key)
 if(prior){
  fail(prior.user===user.id&&prior.digest===digest,'El identificador ya fue utilizado con otros datos. No se modificó el registro.',409)
  return {prior}
 }
 fail(rows.length<RECEIPT_MAX,'La libreta alcanzó su límite de recibos de esta beta. Consulta con soporte.',413)
 let stamp
 try{stamp=captureStamp(o.capturedAt)}catch(err){throw new ApiError(422,err.message)}
 return {rows,digest,stamp,key:o.key,user:user.id}
}
export function addOfflineReceipt(ctx,record,result){
 const receipt={key:ctx.key,user:ctx.user,digest:ctx.digest,result,revision:record.revision+1,acceptedAt:new Date().toISOString()}
 ctx.rows.push(receipt);return receipt
}
export const publicReceipt=({key,result,revision,acceptedAt})=>({key,result,revision,acceptedAt})

