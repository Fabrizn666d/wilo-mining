const encoder=new TextEncoder(),decoder=new TextDecoder()
const AAD=origin=>encoder.encode('wilo-field-v1|'+origin)
export async function deriveKey(passphrase,salt){
 if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>120)throw Error('Usa una frase de acceso independiente de 12 a 120 caracteres.')
 const base=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function encryptVault(value,key,salt,version,origin){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:AAD(origin+'|'+version)},key,encoder.encode(JSON.stringify(value)))
 return {id:'local',version,salt,iv,body}
}
export async function decryptVault(record,passphrase,origin){
 try{
  const key=await deriveKey(passphrase,record.salt)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:AAD(origin+'|'+record.version)},key,record.body)
  const value=JSON.parse(decoder.decode(plain))
  if(value.schema!==1||!Array.isArray(value.drafts)||!value.access?.userId)throw Error('Formato desconocido')
  return {value,key}
 }catch{throw Error('No se pudo desbloquear la libreta. Revisa la frase de acceso y el dispositivo.')}
}
export function openVault(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('Este navegador no admite almacenamiento local seguro.'));return}
  const req=indexedDB.open('wilo-field-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('vault',{keyPath:'id'})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(Error('No se pudo abrir el almacenamiento del dispositivo.'))
  req.onblocked=()=>reject(Error('Cierra las otras pestañas de Wilo Mining e inténtalo de nuevo.'))
 })
}
export function readVault(db){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readonly'),r=tx.objectStore('vault').get('local')
  r.onsuccess=()=>resolve(r.result||null)
  r.onerror=()=>reject(Error('No se pudo leer la libreta local.'))
 })
}
export function saveVault(db,value,expected){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault'),get=store.get('local')
  let conflict=false
  get.onsuccess=()=>{
   if((get.result?.version??0)!==expected){conflict=true;tx.abort();return}
   store.put(value)
  }
  tx.oncomplete=()=>resolve()
  tx.onabort=tx.onerror=()=>reject(Error(conflict?'La libreta cambió en otra pestaña. Bloquéala y vuelve a abrirla.':'No se pudo guardar. Revisa el espacio disponible.'))
 })
}
export function deleteVault(db,expected){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault'),get=store.get('local')
  get.onsuccess=()=>{if(get.result?.version!==expected){tx.abort();return}store.delete('local')}
  tx.oncomplete=()=>resolve()
  tx.onabort=tx.onerror=()=>reject(Error('No se eliminó la libreta. Reabre la página y revisa su estado.'))
 })
}

