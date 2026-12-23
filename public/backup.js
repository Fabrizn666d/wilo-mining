// Format: magic (8 bytes), salt (16), nonce (12), AES-GCM ciphertext.
export const backupVersion=1
export const maxWebFiles=6*1024*1024
export const maxRecoveryFiles=20*1024*1024
export const maxArchive=32*1024*1024
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
const magic=enc.encode('WILOBAK1')
const require=(ok,message)=>{if(!ok)throw Error(message)}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
export const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
export const sha256=async b=>hex(await crypto.subtle.digest('SHA-256',b))
export function encodeBytes(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768))
 return btoa(s)
}
export function decodeBytes(s){
 require(typeof s==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(s),'Contenido de archivo inválido.')
 return Uint8Array.from(atob(s),c=>c.charCodeAt(0))
}
async function key(password,salt){
 require(typeof password==='string'&&password.length>=16&&password.length<=128,'Usa una frase de 16 a 128 caracteres.')
 const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function sealBackup(snapshot,password){
 const plain=enc.encode(JSON.stringify(snapshot))
 require(plain.length+52<=maxArchive,'El respaldo excede el tamaño máximo de esta beta.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),nonce=crypto.getRandomValues(new Uint8Array(12))
 const header=new Uint8Array(36);header.set(magic);header.set(salt,8);header.set(nonce,24)
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:header},await key(password,salt),plain))
 const result=new Uint8Array(header.length+ciphertext.length);result.set(header);result.set(ciphertext,header.length)
 return result
}
export async function openBackup(bytes,password){
 require(bytes instanceof Uint8Array&&bytes.length>=53&&bytes.length<=maxArchive&&magic.every((v,i)=>v===bytes[i]),'No es un respaldo Wilo válido o supera el tamaño permitido.')
 const header=bytes.slice(0,36),salt=header.slice(8,24),nonce=header.slice(24)
 const k=await key(password,salt)
 let data
 try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce,additionalData:header},k,bytes.subarray(36))}catch{throw Error('Frase incorrecta o archivo alterado. No se pudo autenticar el respaldo.')}
 try{return JSON.parse(dec.decode(data))}catch{throw Error('El contenido del respaldo no es válido.')}
}
export function fileManifest(state){
 const map=new Map()
 require(object(state?.data)&&Array.isArray(state.data.units),'No se encontraron las unidades.')
 for(const u of state.data.units){
  require(Array.isArray(u.casebook?.docs),'Expediente de unidad inválido.')
  for(const doc of u.casebook.docs){
   require(Array.isArray(doc.versions),'Versiones documentales inválidas.')
   for(const v of doc.versions){
    if(!v.file)continue
    const f=v.file
    require(typeof f.id==='string'&&/^[a-f0-9-]{36}$/.test(f.id)&&Number.isInteger(f.size)&&f.size>=8&&f.size<=600000&&/^[a-f0-9]{64}$/.test(f.digest),'Metadatos de adjunto inválidos.')
    require(!map.has(f.id),'Hay identificadores de archivos duplicados.')
    map.set(f.id,f)
   }
  }
 }
 return map
}
const int=(n,min=0)=>Number.isSafeInteger(n)&&n>=min
const str=s=>typeof s==='string'&&s.length>0
// Structural and accounting consistency checks, not a legal/compliance certification.
export function auditState(state){
 const issues=[],groups=[]
 const add=(unit,area,message)=>issues.push({unit,area,message})
 const data=state?.data
 require(object(data)&&str(data.company)&&Array.isArray(data.units)&&data.units.length===2&&Array.isArray(state.users)&&Array.isArray(state.events),'Estructura de empresa no reconocida.')
 const list=(value,name)=>{require(Array.isArray(value),'Colección inválida: '+name+'.');return value}
 function distinct(rows,field,unit,area){
  const found=new Set()
  for(const row of rows){
   require(object(row),'Registro inválido en '+area+'.')
   const val=row[field]
   if(!str(val)||found.has(val))add(unit,area,'Identificador ausente o duplicado: '+String(val??'sin código'))
   found.add(val)
  }
  return found
 }
 const accounts=distinct(state.users,'id','Empresa','Accesos')
 distinct(state.users,'email','Empresa','Accesos')
 if(state.users.filter(a=>a.owner&&a.enabled&&a.role==='admin'&&a.scope==='all').length!==1)add('Empresa','Accesos','Debe existir un único titular administrador habilitado.')
 for(const a of state.users)if(!['field','manager','admin'].includes(a.role)||!['0','1','all'].includes(a.scope)||a.role==='admin'&&a.scope!=='all')add('Empresa','Accesos','Permisos no válidos: '+String(a.id))
 const allTokens=new Set(),allWorkers=new Set()
 for(const u of data.units){
  require(object(u)&&str(u.name)&&object(u.ops)&&object(u.casebook),'Unidad incompleta.')
  const name=u.name,o=u.ops,b=u.casebook
  const lots=list(u.lots,'lotes'),team=list(u.team,'personal'),marks=list(u.marks,'asistencia')
  const lotIds=distinct(lots,'code',name,'Mineral')
  distinct(lots.filter(l=>l.out).map(l=>l.out),'guide',name,'Despachos')
  let mineral=0,receivable=0,paid=0,dispatched=0
  for(const l of lots){
   const payments=list(l.payments,'abonos');list(l.events,'historial de lote')
   if(!int(l.qty,1))add(name,'Mineral','Cantidad inválida: '+l.code);else mineral+=l.qty
   if(l.out){dispatched+=int(l.qty)?l.qty:0
    if(l.out.weighing&&l.out.weighing.gross-l.out.weighing.tare!==l.qty)add(name,'Despachos','Pesaje bruto y tara no cuadran: '+l.code)
   }
   if(l.inTicket&&(!l.out||!int(l.inTicket.qty,1)))add(name,'Recepciones','Recepción sin despacho o cantidad inválida: '+l.code)
   distinct(payments,'ref',name,'Cobranza')
   if(payments.some(p=>!int(p.value,1)))add(name,'Cobranza','Abono inválido: '+l.code)
   const p=payments.reduce((sum,a)=>sum+(int(a.value)?a.value:0),0)
   if(l.bill){
    if(!l.inTicket||l.inTicket.qty!==l.qty&&!l.accepted||!int(l.bill.gross,1)||!int(l.bill.discount)||l.bill.discount>=l.bill.gross||p>l.bill.gross-l.bill.discount)add(name,'Liquidación','Liquidación o saldo inconsistente: '+l.code)
    else {receivable+=l.bill.gross-l.bill.discount-p;paid+=p}
   }else if(payments.length)add(name,'Cobranza','Abono sin liquidación: '+l.code)
  }
  const items=list(o.items,'artículos'),stock=list(o.stock,'movimientos de almacén')
  const itemIds=distinct(items,'code',name,'Almacén')
  distinct(stock,'ref',name,'Almacén')
  const balances=new Map(items.map(i=>[i.code,{qty:0,amount:0}]))
  for(const m of stock){
   if(!itemIds.has(m.item)||!int(m.qty,1)||!int(m.amount)||!['in','out'].includes(m.kind)||m.lot&&!lotIds.has(m.lot)){add(name,'Almacén','Movimiento inválido: '+m.ref);continue}
   const q=balances.get(m.item),sign=m.kind==='in'?1:-1
   q.qty+=sign*m.qty;q.amount+=sign*m.amount
   if(q.qty<0||q.amount<0||!Number.isSafeInteger(q.qty)||!Number.isSafeInteger(q.amount))add(name,'Almacén','Saldo negativo o fuera de rango: '+m.item)
   if(q.qty===0&&q.amount!==0)add(name,'Almacén','Valor residual sin existencia: '+m.item)
  }
  const machines=distinct(list(o.equipment,'equipos'),'code',name,'Maquinaria')
  for(const collection of ['meters','services','expenses']){
   const rows=list(o[collection],collection)
   distinct(rows,'ref',name,collection==='expenses'?'Costos':'Maquinaria')
   if(collection!=='expenses')for(const m of rows)if(!machines.has(m.machine))add(name,'Maquinaria','Movimiento sin equipo: '+m.ref)
   if(collection==='expenses')for(const m of rows)if(m.lot&&!lotIds.has(m.lot))add(name,'Costos','Costo sin lote: '+m.ref)
  }
  const tokens=distinct(team,'token',name,'Personal')
  distinct(team,'id',name,'Personal')
  for(const p of team){if(allTokens.has(p.token)||allWorkers.has(p.id))add(name,'Personal','Credencial repetida entre unidades: '+p.id);allTokens.add(p.token);allWorkers.add(p.id)}
  const active=new Set(),markKeys=new Set()
  for(const m of marks){
   const k=[m.token,m.shift,m.day].join('|')
   if(!tokens.has(m.token)||!str(m.start)||m.end&&m.end<m.start||markKeys.has(k)||!m.end&&active.has(m.token))add(name,'Asistencia','Marcación inconsistente: '+String(m.day??'sin fecha'))
   markKeys.add(k);if(!m.end)active.add(m.token)
  }
  const docs=list(b.docs,'documentos'),tasks=list(b.tasks,'tareas'),reports=list(b.reports,'declaraciones')
  const docIds=distinct(docs,'code',name,'Expediente')
  distinct(tasks,'code',name,'Agenda');distinct(reports,'code',name,'Declaraciones')
  for(const d of docs){const versions=list(d.versions,'versiones');if(!versions.length||versions.some((v,i)=>v.number!==i+1))add(name,'Expediente','Secuencia de versiones inválida: '+d.code)}
  for(const t of tasks)if(t.doc&&!docIds.has(t.doc))add(name,'Agenda','Documento vinculado no disponible: '+t.code)
  for(const r of reports)for(const receipt of list(r.receipts,'constancias'))if(!docIds.has(receipt.evidence))add(name,'Declaraciones','Constancia sin documento: '+r.code)
  groups.push({name,lots:lots.length,mineral,dispatched,receivable,paid,items:items.length,movements:stock.length,inventoryValue:[...balances.values()].reduce((s,v)=>s+v.amount,0),workers:team.length,marks:marks.length,docs:docs.length,versions:docs.reduce((s,d)=>s+d.versions.length,0),reports:reports.length})
 }
 const receipts=list(state.offlineReceipts||[],'recibos de campo')
 distinct(receipts,'key','Empresa','Sincronización')
 for(const r of receipts)if(!accounts.has(r.user)||!int(r.revision,1)||!str(r.result)||!/^[a-f0-9]{64}$/.test(r.digest))add('Empresa','Sincronización','Recibo offline incompleto.')
 return {groups,issues,accounts:state.users.length,receipts:receipts.length,events:state.events.length,files:fileManifest(state).size}
}
// The encrypted container authenticates all JSON. Attachment hashes also match to document metadata.
export async function verifySnapshot(snapshot){
 require(object(snapshot)&&snapshot.format==='wilo-backup'&&snapshot.version===backupVersion&&['operativo','vps-completo'].includes(snapshot.kind)&&int(snapshot.revision,1)&&str(snapshot.createdAt)&&Number.isFinite(Date.parse(snapshot.createdAt))&&object(snapshot.state)&&Array.isArray(snapshot.files),'Formato o versión del respaldo no compatible.')
 const audit=auditState(snapshot.state),expected=fileManifest(snapshot.state),seen=new Set()
 let bytes=0
 for(const f of snapshot.files){
  require(object(f)&&expected.has(f.id)&&!seen.has(f.id),'El respaldo contiene un archivo desconocido o duplicado.')
  const meta=expected.get(f.id)
  require(typeof f.content==='string'&&f.content.length<=800000,'Adjunto fuera de rango.')
  const bin=decodeBytes(f.content);bytes+=bin.length
  require(bytes<=maxRecoveryFiles&&bin.length===meta.size&&await sha256(bin)===meta.digest,'Un adjunto no coincide con su tamaño o huella digital.')
  seen.add(f.id)
 }
 require(seen.size===expected.size,'Faltan archivos documentales. El respaldo no está completo.')
 return {...audit,bytes,revision:snapshot.revision,company:snapshot.state.data.company,kind:snapshot.kind,createdAt:snapshot.createdAt}
}

