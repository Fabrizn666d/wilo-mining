import {MAX_FILE,findFile} from '../public/compliance.js'
import {ApiError,authorize} from './service.js'
const error=(status,msg)=>{throw new ApiError(status,msg)}
const allowed={'application/pdf':'.pdf','image/png':'.png','image/jpeg':'.jpg'}
export async function prepareEvidence(input){
 if(!input.fileData){
  if(input.fileName||input.fileType)error(422,'El archivo no está completo.')
  return null
 }
 const type=input.fileType,name=input.fileName?.trim()
 if(!Object.hasOwn(allowed,type)||!name||!(type==='application/pdf'?/\.pdf$/i:type==='image/png'?/\.png$/i:/\.jpe?g$/i).test(name)||name.length>100||/[\x00-\x1f\x7f/\\]/.test(name))error(422,'Adjunta un archivo PDF, PNG o JPG con un nombre válido.')
 if(!/^[\w+/]+={0,2}$/.test(input.fileData)||input.fileData.length>800000)error(422,'El archivo supera el límite de 600 KB o tiene un formato incorrecto.')
 let bytes
 try{bytes=Uint8Array.from(atob(input.fileData),c=>c.charCodeAt(0))}catch{error(422,'No se pudo decodificar el archivo.')}
 if(bytes.length>MAX_FILE||bytes.length<8)error(422,'El archivo debe tener entre 8 bytes y 600 KB.')
 const is=(a)=>a.every((b,i)=>bytes[i]===b)
 if(!(type==='application/pdf'&&is([37,80,68,70,45])||type==='image/png'&&is([137,80,78,71,13,10,26,10])||type==='image/jpeg'&&is([255,216,255])))error(422,'El contenido no coincide con el formato del archivo.')
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('')
 const id=crypto.randomUUID()
 return {meta:{id,name,type,size:bytes.length,digest},bytes}
}
export async function evidenceDownload(req,store,identity){
 const id=new URL(req.url).pathname.split('/').at(-1)
 if(req.method!=='GET'||!/^[-a-f0-9]{36}$/.test(id))error(404,'Archivo no encontrado.')
 const {record,user}=await authorize(store,identity)
 const meta=findFile(record.state.data,user,id)
 if(!meta)error(404,'Archivo no disponible para esta cuenta.')
 const bytes=await store.getFile(id)
 if(!bytes||bytes.byteLength!==meta.size)error(404,'No se encontró el archivo de esta versión.')
 // Solo descarga autenticada. No se sirve HTML, enlaces públicos ni vista previa ejecutable.
 const filename=meta.name.replace(/[^a-zA-Z0-9. _-]/g,'_')||'documento'+allowed[meta.type]
 return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
}

