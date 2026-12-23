import {day,now,shiftDay,ensure,guardDate} from './domain.js'

export const categories=['Derechos mineros','Terreno superficial','Contratos','Instrumento ambiental','Permisos y autorizaciones','Seguridad y salud','Declaraciones y cargos','Otros documentos']
export const profileStates=['Por verificar','En formalización o adecuación','Formalizado','Otro']
export const taskKinds=['Control interno','Notificación recibida','Preparación de declaración','Revisión documental']
export const reportKinds=['Producción mensual','ESTAMIN · preparación','DAC · preparación']
export const caseOps=['unitProfile','docNew','docRevision','docReview','docArchive','taskNew','taskUpdate','reportNew','reportReview','reportReceipt']
export const caseLabels={unitProfile:'Situación de la unidad',docNew:'Documento registrado',docRevision:'Nueva versión documental',docReview:'Revisión documental',docArchive:'Cambio de archivo',taskNew:'Tarea de seguimiento',taskUpdate:'Actualización de tarea',reportNew:'Borrador de declaración',reportReview:'Revisión de declaración',reportReceipt:'Constancia registrada'}
export const MAX_FILE=600000
const str=(v,label,required=true,max=100)=>{const x=String(v??'').trim().replace(/\s+/g,' ');ensure((!required||x.length)&&x.length<=max,'Revisa '+label+(required?' (campo obligatorio).':'.'));return x}
const one=(list,v,msg)=>{ensure(list.includes(v),msg);return v}
export function validDate(s,required=true){
 if(!s&&!required)return ''
 ensure(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s,'Revisa la fecha indicada.')
 return s
}
const current=d=>d.versions.at(-1)
export const currentVersion=current
const fmtCode=(n,prefix)=>prefix+'-'+String(n).padStart(3,'0')
const nextCode=(rows,prefix)=>fmtCode(1+Math.max(0,...rows.map(r=>Number(r.code.split('-').at(-1))||0)),prefix)
const byCode=(rows,c)=>rows.find(r=>r.code===c)
const near=(date,today)=>Date.parse(date+'T12:00Z')-Date.parse(today+'T12:00Z')<=30*86400000
function examples(u){
 const base=(u.lots[0]?.at?.slice(0,10)||day())
 const old=shiftDay(base,-90),stamp=old+'T09:00:00'
 const doc=(i,category,title,ref,expires='',review='Por revisar')=>({
  code:fmtCode(i,'DOC'),category,title,archived:false,versions:[{number:1,ref,issuer:'Entidad de ejemplo',issued:old,expires,notes:'Ficha sintética para probar el expediente.',file:null,at:stamp,actor:'Demo',reviews:review==='Por revisar'?[]:[{status:review,notes:'Revisión de ejemplo; no acredita vigencia legal.',actor:'Demo',at:stamp}]}]
 })
 const docs=[
  doc(1,'Derechos mineros','Referencia de derecho minero','DEMO-DM-01','','Revisado'),
  doc(2,'Terreno superficial','Acuerdo de uso superficial','DEMO-SUP-02',shiftDay(base,18)),
  doc(3,'Instrumento ambiental','Ficha de instrumento ambiental','DEMO-AMB-03','','Con observación'),
  doc(4,'Permisos y autorizaciones','Expediente técnico de inicio o reinicio','DEMO-EXP-04')
 ]
 return {profile:{status:'Por verificar',date:'',reference:'',evidence:'',reviewer:'',history:[]},docs,tasks:[
  {code:'TAR-001',title:'Revisar acuerdo de terreno superficial',kind:'Revisión documental',responsible:'Administración',start:base,due:shiftDay(base,10),source:'Seguimiento interno de ejemplo',doc:'DOC-002',at:stamp,actor:'Demo',updates:[]},
  {code:'TAR-002',title:'Revisar sustento ambiental',kind:'Control interno',responsible:'Administración',start:shiftDay(base,-7),due:shiftDay(base,-2),source:'Seguimiento interno de ejemplo',doc:'DOC-003',at:stamp,actor:'Demo',updates:[]}
 ],reports:[]}
}
export function ensureCompliance(data){
 for(const u of data.units)if(!u.restricted&&!u.casebook)u.casebook=examples(u)
 return data
}
export function docStatus(d,today=day()){
 if(d.archived)return 'Archivado'
 const v=current(d)
 if(v.expires&&v.expires<today)return 'Fecha vencida'
 if(v.expires&&near(v.expires,today))return 'Por vencer'
 return v.reviews.at(-1)?.status||'Por revisar'
}
export const reviewStatus=d=>current(d).reviews.at(-1)?.status||'Por revisar'
export const taskState=t=>t.updates.at(-1)?.status||'Pendiente'
export function taskStatus(t,today=day()){
 const state=taskState(t)
 if(state==='Cerrada')return state
 if(t.due<today)return 'Vencida'
 if(t.due<=shiftDay(today,7))return 'Próxima'
 return state
}
export const reportStatus=r=>r.receipts?.length?'Constancia registrada':r.reviews?.at(-1)?.status||'Borrador'
export function caseSummary(u,today=day()){
 const book=u.casebook
 const docs=book.docs.filter(d=>!d.archived)
 const docAlerts=docs.filter(d=>['Por vencer','Fecha vencida'].includes(docStatus(d,today)))
 const taskAlerts=book.tasks.filter(t=>['Vencida','Próxima'].includes(taskStatus(t,today)))
 return {docs,docAlerts,taskAlerts,pending:docs.filter(d=>reviewStatus(d)!=='Revisado').length,open:book.tasks.filter(t=>taskState(t)!=='Cerrada').length}
}
// Recordatorio orientativo. Se empieza a contar el día posterior a la fecha inicial.
// Las fechas excluidas las confirma el usuario; no se presume la normativa ni feriados oficiales.
export function suggestDue(start,count,mode,excluded=''){
 validDate(start)
 ensure(/^\d{1,3}$/.test(String(count))&&Number(count)>=1&&Number(count)<=365,'Indica entre 1 y 365 días.')
 one(['Calendario','Hábiles'],mode,'Tipo de días incorrecto.')
 const list=String(excluded||'').split(',').map(s=>s.trim()).filter(Boolean)
 for(const d of list)validDate(d)
 let remaining=Number(count),d=start
 while(remaining){
  d=shiftDay(d,1)
  const week=new Date(d+'T12:00Z').getUTCDay()
  if(mode==='Calendario'||(week!==0&&week!==6&&!list.includes(d)))remaining--
 }
 return d
}
function linkedDoc(book,code,required=false,withFile=false){
 if(!code&&!required)return ''
 const d=byCode(book.docs,code)
 ensure(d&&!d.archived,'Elige un documento activo de esta unidad.')
 if(withFile)ensure(current(d).file,'La constancia requiere una versión con archivo adjunto.')
 return {code:d.code,version:current(d).number}
}
function metadata(input,actor,stamp,number,file,prior=null){
 const issued=validDate(input.issued),expires=validDate(input.expires,false)
 ensure(!expires||expires>=issued,'El vencimiento no puede ser previo a la emisión.')
 ensure(issued<=stamp.slice(0,10),'La fecha de emisión no puede ser futura.')
 return {number,ref:str(input.ref,'la referencia'),issuer:str(input.issuer,'el emisor'),issued,expires,notes:str(input.notes,'las notas',number>1),file:file||null,at:stamp,actor,reviews:[]}
}
function addReview(rows,status,notes,actor,stamp){
 rows.push({status,notes:str(notes,'el sustento'),actor,at:stamp})
}
function reportPeriod(kind,input,stamp){
 if(kind==='DAC · preparación'){
  ensure(/^\d{4}$/.test(input.year)&&Number(input.year)>=2000&&Number(input.year)<=Number(stamp.slice(0,4)),'Indica un año válido.')
  return {label:input.year,from:input.year+'-01-01',to:input.year+'-12-31'}
 }
 ensure(/^\d{4}-\d{2}$/.test(input.month)&&input.month>='2000-01'&&input.month<=stamp.slice(0,7)&&Number(input.month.slice(5))>=1&&Number(input.month.slice(5))<=12,'Indica un mes válido.')
 const from=input.month+'-01',end=new Date(from+'T12:00Z')
 end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0)
 return {label:input.month,from,to:end.toISOString().slice(0,10)}
}
export function reportSnapshot(u,period){
 const inside=s=>s&&s.slice(0,10)>=period.from&&s.slice(0,10)<=period.to
 const rows=[]
 for(const l of u.lots){
  const produced=inside(l.guardDay||l.at)?l.qty:0,dispatched=inside(l.out?.at)?l.qty:0,received=inside(l.inTicket?.at)?l.inTicket.qty:0
  if(produced||dispatched||received)rows.push({code:l.code,origin:l.origin,guard:l.shift||'',productionDate:l.guardDay||l.at.slice(0,10),dispatchDate:l.out?.at.slice(0,10)||'',receiptDate:l.inTicket?.at.slice(0,10)||'',produced,dispatched,received,guide:l.out?.guide||'',ticket:l.inTicket?.ticket||''})
 }
 return {rows,produced:rows.reduce((v,l)=>v+l.produced,0),dispatched:rows.reduce((v,l)=>v+l.dispatched,0),received:rows.reduce((v,l)=>v+l.received,0)}
}
export function applyCase(u,op,id,input,actor='Perfil de prueba',stamp=now(),file=null){
 const b=u.casebook
 const doc=byCode(b.docs,id),task=byCode(b.tasks,id),report=byCode(b.reports,id)
 const today=stamp.slice(0,10)
 switch(op){
 case 'unitProfile':{
  const status=one(profileStates,input.status,'Situación desconocida.'),date=validDate(input.date)
  ensure(date<=today,'La fecha de consulta no puede ser futura.')
  const next={status,date,reference:str(input.reference,'la fuente o referencia'),evidence:linkedDoc(b,input.evidence),reviewer:actor,at:stamp}
  const history=b.profile.history||[]
  history.push(next)
  b.profile={...next,history};return status
 }
 case 'docNew':{
  const category=one(categories,input.category,'Categoría desconocida.'),title=str(input.title,'el título'),code=nextCode(b.docs,'DOC')
  b.docs.push({code,category,title,archived:false,versions:[metadata(input,actor,stamp,1,file)],archiveHistory:[]})
  return code
 }
 case 'docRevision':
  ensure(doc&&!doc.archived,'Elige un documento activo.')
  doc.versions.push(metadata(input,actor,stamp,current(doc).number+1,file));return doc.code
 case 'docReview':
  ensure(doc&&!doc.archived,'Elige un documento activo.')
  ensure(String(current(doc).number)===input.version,'Revisa la versión actual del documento.')
  addReview(current(doc).reviews,one(['Revisado','Con observación','Por revisar'],input.status,'Estado de revisión inválido.'),input.notes,actor,stamp);return doc.code
 case 'docArchive':
  ensure(doc,'Documento desconocido.')
  const archive=one(['Archivar','Restaurar'],input.action,'Acción desconocida.')==='Archivar'
  ensure(archive!==doc.archived,'El documento ya tiene ese estado.')
  const reason=str(input.notes,'el motivo')
  doc.archived=archive;(doc.archiveHistory??=[]).push({archived:archive,notes:reason,actor,at:stamp});return doc.code
 case 'taskNew':{
  const kind=one(taskKinds,input.kind,'Tipo de seguimiento desconocido.'),title=str(input.title,'el título'),start=validDate(input.start),due=validDate(input.due)
  ensure(due>=start,'El plazo debe ser igual o posterior a la fecha inicial.')
  const source=str(input.source,'el sustento o referencia')
  const responsible=str(input.responsible,'el responsable')
  const code=nextCode(b.tasks,'TAR')
  b.tasks.push({code,title,kind,start,due,source,responsible,doc:linkedDoc(b,input.doc),actor,at:stamp,updates:[]})
  return code
 }
 case 'taskUpdate':{
  ensure(task,'Seguimiento desconocido.')
  const status=one(['Pendiente','En revisión','Cerrada'],input.status,'Estado inválido.'),notes=str(input.notes,'el sustento')
  const due=validDate(input.due);ensure(due>=task.start,'El plazo debe ser posterior a la fecha inicial.')
  const evidence=linkedDoc(b,input.evidence)
  if(status==='Cerrada'&&task.kind==='Notificación recibida')ensure(evidence,'Vincula el documento de respuesta o sustento antes de cerrar.')
  task.updates.push({status,notes,actor,at:stamp,previousDue:task.due,due,evidence});task.due=due
  return task.code
 }
 case 'reportNew':{
  const kind=one(reportKinds,input.kind,'Formato desconocido.'),period=reportPeriod(kind,input,stamp)
  const code=nextCode(b.reports,'DEC')
  b.reports.push({code,kind,period,unitName:u.name,snapshot:reportSnapshot(u,period),actor,at:stamp,reviews:[],receipts:[]})
  return code
 }
 case 'reportReview':
  ensure(report&&!report.receipts.length,'El reporte no admite más revisiones.')
  addReview(report.reviews,one(['Borrador','Revisado','Con observación'],input.status,'Estado inválido.'),input.notes,actor,stamp);return report.code
 case 'reportReceipt':{
  ensure(report&&reportStatus(report)==='Revisado','Revisa el borrador antes de registrar una constancia.')
  const evidence=linkedDoc(b,input.evidence,true,true)
  const date=validDate(input.date);ensure(date<=today,'La fecha de constancia no puede ser futura.')
  report.receipts.push({evidence,date,ref:str(input.ref,'el número de cargo'),notes:str(input.notes,'las notas',false),actor,at:stamp})
  return report.code
 }
 }
 throw Error('Operación documental desconocida.')
}
export function findFile(data,user,id){
 if(user.role==='field')return null
 for(const [i,u] of data.units.entries()){
  if(user.scope!=='all'&&user.scope!==String(i))continue
  for(const d of u.casebook?.docs||[])for(const v of d.versions)if(v.file?.id===id)return v.file
 }
 return null
}

