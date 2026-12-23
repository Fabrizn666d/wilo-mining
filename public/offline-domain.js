import {addLot,dispatch,decimal,guardDate,now,ensure} from './domain.js'
export const offlineOps=['newlot','dispatch']
export const VAULT_MAX=150, RECEIPT_MAX=1200, ACCESS_MS=24*60*60*1000, CAPTURE_MAX_MS=7*ACCESS_MS
const pattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export const validKey=s=>typeof s==='string'&&pattern.test(s)
export const timeValid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s
const lima=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
export function captureStamp(value,serverMs=Date.now()){
 ensure(timeValid(value),'La hora de captura es inválida.')
 const delta=serverMs-Date.parse(value)
 ensure(delta>=-5*60*1000&&delta<=CAPTURE_MAX_MS,'La hora de captura está fuera del intervalo permitido. Revisa el reloj y registra el caso con administración.')
 return lima.format(new Date(value)).replace(' ','T')
}
const fields={newlot:['code','origin','shift','qty'],dispatch:['lot','dest','plate','guide','ticket','grossWeight','tare','expectedQty']}
export function normalizeDraft(op,raw){
 ensure(offlineOps.includes(op),'Operación no disponible sin conexión.')
 const input={}
 for(const k of fields[op]){
  const value=raw[k]??''
  ensure(typeof value==='string'&&value.length<=80,'Revisa los datos de captura.')
  input[k]=value.trim()
 }
 if(op==='newlot'){
  input.code=input.code.toUpperCase()
  ensure(['Día','Noche'].includes(input.shift),'Elige una guardia.')
  addLot({lots:[]},input)
 }else{
  input.lot=input.lot.toUpperCase()
  ensure(/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(input.lot),'Indica el código de lote.')
  const qty=Number(input.expectedQty)
  ensure(/^\d{1,11}$/.test(input.expectedQty)&&Number.isSafeInteger(qty)&&qty>0,'Indica el peso completo registrado del lote.')
  ensure(input.ticket,'Indica el ticket de salida.')
  const l={code:input.lot,qty,at:now(),out:null}
  dispatch({lots:[l]},l,input)
 }
 return input
}
export function newDraft(op,input,unit,revision,at=new Date().toISOString(),key=crypto.randomUUID()){
 ensure(validKey(key)&&Number.isInteger(unit)&&unit>=0&&Number.isInteger(revision)&&revision>=1,'Datos de borrador inválidos.')
 captureStamp(at)
 return {key,op,input:normalizeDraft(op,input),unit,baseRevision:revision,capturedAt:at,status:'queued',message:''}
}
export function commandFor(d,userId,revision){
 return {op:d.op,id:'',unit:d.unit,shift:d.input.shift||'Día',input:d.input,revision,offline:{key:d.key,user:userId,capturedAt:d.capturedAt}}
}
export function minimalAccess(packet,at=Date.now()){
 ensure(packet?.me&&['admin','field'].includes(packet.me.role),'Esta cuenta no tiene permisos de captura de campo.')
 ensure(!packet.serverTime||timeValid(packet.serverTime)&&Math.abs(Date.parse(packet.serverTime)-at)<=5*60*1000,'El reloj del dispositivo difiere del servidor. Ajusta la fecha y hora antes de usar la libreta.')
 const units=packet.data.units.flatMap((u,id)=>u.restricted?[]:[{id,name:u.name,labors:[...new Set(u.lots.map(l=>l.origin))].slice(0,40),available:u.lots.filter(l=>!l.out).slice(0,100).map(l=>({code:l.code,qty:l.qty}))}])
 ensure(units.length,'No hay unidades autorizadas.')
 return {userId:packet.me.id,company:packet.data.company,units,role:packet.me.role,revision:packet.revision,checkedAt:at}
}
export function canCapture(access,at=Date.now()){
 return Number.isFinite(access?.checkedAt)&&at>=access.checkedAt-300000&&at-access.checkedAt<=ACCESS_MS
}
export function checkAccess(saved,packet,at=Date.now()){
 const next=minimalAccess(packet,at)
 ensure(saved.userId===next.userId,'La cuenta autenticada no coincide con la cuenta de esta libreta.')
 return next
}
export function applyCaptured(u,cmd,stamp){
 const input=normalizeDraft(cmd.op,cmd.input)
 let lot
 if(cmd.op==='newlot'){
  lot=addLot(u,input);lot.at=stamp;lot.guardDay=guardDate(stamp,input.shift)
  lot.capture={at:cmd.offline.capturedAt,confirmedAt:now(),key:cmd.offline.key}
 }else{
  lot=u.lots.find(l=>l.code===input.lot)
  ensure(lot,'El lote no existe en la unidad. Revisa su origen.')
  ensure(lot.qty===Number(input.expectedQty),'El peso actual ya no coincide con el borrador. Revisa el lote.')
  ensure(lot.at<=stamp,'El despacho no puede ser anterior a la producción registrada.')
  dispatch(u,lot,input);lot.out.at=stamp
  lot.out.capture={at:cmd.offline.capturedAt,confirmedAt:now(),key:cmd.offline.key}
 }
 return lot.code
}
export function classifyFailure(err){
 if([401,403].includes(err.status))return 'auth'
 if([400,409,413,422].includes(err.status))return 'review'
 return 'queued'
}

