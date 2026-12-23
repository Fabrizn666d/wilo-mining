import {stage} from './domain.js'
export const pilotOps=['pilotStart','pilotSample','pilotCheck','pilotIssue','pilotResolve','pilotFeedback','pilotReview']
export const pilotLabels={pilotStart:'Inicio de piloto',pilotSample:'Medición de lote',pilotCheck:'Control de piloto',pilotIssue:'Incidencia de piloto',pilotResolve:'Resolución de incidencia',pilotFeedback:'Evaluación comercial',pilotReview:'Revisión de piloto'}
export const controls=[
 ['isolation','Instalación y aislamiento','VPS, base de datos y almacenamiento independientes; dominio HTTPS comprobado.'],
 ['permissions','Accesos y permisos','Pruebas con los perfiles asignados, incluido acceso limitado por unidad.'],
 ['restore','Recuperación comprobada','Respaldo externo y restauración verificada en un entorno aislado.'],
 ['parallel','Conciliación paralela','Contrastar lotes y documentos con el registro habitual del operador.'],
 ['training','Capacitación','Responsables entrenados en los flujos de producción, recepción y revisión.'],
 ['support','Soporte y privacidad','Canal de soporte, responsable, condiciones y tratamiento de datos acordados.']
]
export const issueTypes=[['isolation','Cruce de datos entre empresas'],['lost','Pérdida de registro confirmado'],['restore','Restauración fallida'],['payment','Cobro duplicado'],['sync','Sincronización'],['support','Soporte'],['other','Otro']]
const critical=new Set(['isolation','lost','restore','payment'])
const require=(valid,message)=>{if(!valid)throw Error(message)}
const note=v=>{const x=String(v||'').trim();require(x.length>0&&x.length<=100,'Escribe una referencia o detalle de hasta 100 caracteres.');return x}
const count=(v,min,max)=>{require(typeof v==='string'&&/^\d+$/.test(v),'Ingresa números enteros.');const n=Number(v);require(Number.isSafeInteger(n)&&n>=min&&n<=max,'Cantidad fuera del rango permitido.');return n}
const list=()=>({startedAt:'',responsible:'',method:'',samples:[],checks:{},issues:[],reviews:[],feedback:null})
export const getPilot=data=>data.pilot||list()
const received=l=>!!l&&stage(l)==='Recibido'&&!!l.out?.guide?.trim()&&!!l.inTicket?.ticket?.trim()
const evidence=l=>JSON.stringify([l.qty,l.out?.guide,l.out?.ticket,l.inTicket?.ticket,l.inTicket?.qty,l.inTicket?.at,!!l.accepted,l.events?.length||0])
export const isPilotSampleComplete=(data,s)=>{const l=data.units[s.unit]?.lots?.find(l=>l.code===s.lot);return s.match==='yes'&&received(l)&&s.evidence===evidence(l)}
export function pilotSummary(data,users=[],engine=''){
 const p=getPilot(data),finished=p.samples.filter(s=>isPilotSampleComplete(data,s)),open=p.issues.filter(i=>i.status==='open')
 const demo=engine!=='PostgreSQL'||data.dataMode!=='empty'
 const verified=controls.filter(([id])=>p.checks[id]?.status==='yes').length
 const mean=(rows,key)=>rows.length?rows.reduce((total,s)=>total+s[key],0)/rows.length:0
 const before=mean(finished,'before'),after=mean(finished,'after')
 const blockers=[]
 if(!p.startedAt)blockers.push('Iniciar el piloto.')
 if(finished.length<10)blockers.push('Completar al menos 10 lotes distintos y conciliados.')
 if(p.samples.length!==finished.length)blockers.push('Resolver todas las mediciones pendientes o discrepantes.')
 if(verified!==controls.length)blockers.push('Documentar todos los controles de implementación.')
 if(open.length)blockers.push('Resolver las incidencias abiertas ('+open.length+').')
 if(!demo&&!data.companyInfo?.configured)blockers.push('Configurar la identidad de la empresa.')
 if(!demo&&!users.some(u=>u.role==='field'&&u.enabled&&u.linked!==false))blockers.push('Habilitar una cuenta de Campo para el piloto.')
 return {demo,complete:finished.length,total:p.samples.length,verified,open:open.length,critical:open.filter(i=>i.severity==='critical').length,before,after,savings:before?100*(before-after)/before:null,sync:p.samples.reduce((n,s)=>n+s.sync,0),support:p.samples.reduce((n,s)=>n+s.support,0),blockers}
}
export function applyPilot(data,op,id,unit,input,actor,at,{users=[],engine='',revision=0,integrity=null}={}){
 const p=data.pilot||=list(),meta={actor,at}
 if(op==='pilotStart'){
  require(!p.startedAt,'El piloto ya está en curso.')
  Object.assign(p,{startedAt:at,responsible:note(input.responsible),method:note(input.method),startedBy:actor})
  return 'Piloto iniciado'
 }
 require(p.startedAt,'Inicia el piloto antes de registrar evidencias.')
 if(op==='pilotSample'){
  const lot=data.units[unit]?.lots.find(l=>l.code===input.lot)
  require(lot,'El lote no pertenece a la unidad activa.')
  require(['yes','no'].includes(input.match),'Indica si la comparación coincide.')
  require(input.match!=='yes'||received(lot),'Completa la recepción, las guías y cualquier diferencia del lote antes de marcarlo conciliado.')
  const entry={unit,lot:lot.code,evidence:evidence(lot),before:count(input.before,1,1440),after:count(input.after,1,1440),sync:count(input.sync,0,1000),support:count(input.support,0,1000),match:input.match,note:note(input.note),...meta,history:[]}
  const idx=p.samples.findIndex(s=>s.unit===unit&&s.lot===lot.code)
  if(idx!==-1){
   require(id===lot.code,'Este lote ya tiene una medición. Usa Editar medición.')
   const reason=note(input.reason),old=p.samples[idx],{history,...previous}=old
   require(history.length<20,'Se alcanzó el límite de correcciones para esta medición.')
   entry.history=[...history,{...previous,reason,correctedBy:actor,correctedAt:at}]
   p.samples[idx]=entry
  }else{require(!id,'Medición desconocida.');require(p.samples.length<200,'Se alcanzó el límite de mediciones.');p.samples.push(entry)}
  return lot.code
 }
 if(op==='pilotCheck'){
  require(controls.some(([code])=>code===id)&&['yes','no'].includes(input.status),'Control inválido.')
  const old=p.checks[id],history=old?.history||[]
  require(history.length<30,'Se alcanzó el límite de revisiones del control.')
  p.checks[id]={status:input.status,note:note(input.note),...meta,history:old?[...history,{status:old.status,note:old.note,actor:old.actor,at:old.at}]:[]}
  return controls.find(([code])=>code===id)[1]
 }
 if(op==='pilotIssue'){
  require(issueTypes.some(([code])=>code===input.category),'Categoría inválida.')
  require(p.issues.length<200,'Se alcanzó el límite de incidencias.')
  const issue={id:crypto.randomUUID(),category:input.category,title:note(input.title),note:note(input.note),severity:critical.has(input.category)?'critical':'normal',status:'open',...meta}
  p.issues.unshift(issue);return issue.title
 }
 if(op==='pilotResolve'){
  const issue=p.issues.find(i=>i.id===id)
  require(issue?.status==='open','Incidencia no disponible.')
  Object.assign(issue,{status:'resolved',resolution:note(input.note),resolvedBy:actor,resolvedAt:at})
  return issue.title
 }
 if(op==='pilotFeedback'){
  require(['pending','interested','declined'].includes(input.status),'Estado inválido.')
  const old=p.feedback,history=old?.history||[]
  require(history.length<30,'Se alcanzó el límite de revisiones.')
  p.feedback={status:input.status,note:note(input.note),...meta,history:old?[...history,{status:old.status,note:old.note,actor:old.actor,at:old.at}]:[]}
  return 'Evaluación comercial'
 }
 if(op==='pilotReview'){
  require(integrity,'No se comprobó la integridad en el servidor.')
  const info=pilotSummary(data,users,engine),blockers=[...info.blockers]
  if(!integrity.ok)blockers.push('Integridad no superada: '+integrity.message)
  require(p.reviews.length<200,'Se alcanzó el límite de revisiones.')
  p.reviews.unshift({revision:revision+1,status:blockers.length?'blocked':info.demo?'demo':'reviewable',blockers,integrity,note:note(input.note),...meta,metrics:{...info,blockers:undefined}})
  return 'Revisión #'+(revision+1)
 }
 throw Error('Operación de piloto no reconocida.')
}

