import {fileManifest,maxWebFiles,maxRecoveryFiles} from './backup.js'
import {pilotSummary,getPilot} from './pilot.js'
export const RELEASE='1.0.0'
export const STATE_LIMIT=1700000
export const BACKUP_FRESH_MS=24*60*60*1000
export const STATE_WARNING=.80
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length
const usage=(used,limit)=>({used,limit,percent:Math.round(100*used/limit),warning:used>=limit*STATE_WARNING})
export function releaseSummary(record,engine,maintenance=null,time=new Date().toISOString()){
 const {state,revision}=record,{data,users}=state
 const demo=engine!=='PostgreSQL'||data.dataMode!=='empty'
 let files=null,attachments=null,manifestOk=true
 try{
  const manifest=fileManifest(state)
  files=manifest.size;attachments=[...manifest.values()].reduce((n,f)=>n+f.size,0)
 }catch{manifestOk=false}
 const storage=usage(bytes(state),STATE_LIMIT),web=attachments===null?null:usage(attachments,maxWebFiles),full=attachments===null?null:usage(attachments,maxRecoveryFiles)
 const p=pilotSummary(data,users.map(u=>({...u,linked:!!u.subject})),engine),review=getPilot(data).reviews[0]
 const pilotCurrent=!!review&&review.revision===revision&&review.status==='reviewable'&&review.integrity?.ok===true&&p.blockers.length===0
 const latest=maintenance?.latest||null,lastGood=maintenance?.lastGood||null
 const age=lastGood?Date.parse(time)-Date.parse(lastGood.finishedAt):NaN
 const backupFresh=!!lastGood&&Number.isFinite(age)&&age>=0&&age<=BACKUP_FRESH_MS
 const backupCurrent=backupFresh&&lastGood.revision===revision
 const backupOk=backupCurrent&&latest?.status==='verified'
 const identityOk=!!data.companyInfo?.configured&&users.some(u=>u.role==='field'&&u.enabled&&u.subject)
 const checks=[
  {key:'environment',label:'Instalación independiente',ok:!demo,detail:demo?'Entorno de demostración; no es una operación productiva.':'PostgreSQL · base inicializada en modo empresa. El VPS y HTTPS requieren comprobación técnica.'},
  {key:'identity',label:'Identidad y accesos',ok:identityOk,detail:identityOk?'Empresa configurada y cuenta de Campo habilitada.':'Configura la empresa y habilita una cuenta de Campo.'},
  {key:'capacity',label:'Capacidad y documentos',ok:manifestOk&&!storage.warning&&!!web&&!web.warning&&!!full&&!full.warning,detail:'Margen preventivo del 20% sobre los límites actuales.'},
  {key:'pilot',label:'Piloto y conciliación',ok:pilotCurrent,detail:pilotCurrent?'Revisión técnica vigente; requiere decisión humana.':review?'Revisión incompleta, de ensayo o desactualizada.':'Sin revisión vigente de piloto.'},
  {key:'backup',label:'Copia completa local',ok:!demo&&backupOk,detail:demo?'La demo no ejecuta copias completas de VPS.':backupOk?'Copia cifrada releída y verificada para esta revisión.':'Se requiere copia verificada de la revisión actual, con antigüedad máxima de 24 horas.'},
  {key:'external',label:'Restauración y soporte',ok:!!(getPilot(data).checks.restore?.status==='yes'&&getPilot(data).checks.support?.status==='yes'),detail:'Evidencias declaradas por el responsable; comprobar de forma independiente.'}
 ]
 const counts={lots:data.units.reduce((n,u)=>n+u.lots.length,0),documents:data.units.reduce((n,u)=>n+(u.casebook?.docs?.length||0),0),attachments:files,accounts:users.length,activeAccounts:users.filter(u=>u.enabled).length,offlineReceipts:(state.offlineReceipts||[]).length}
 return {version:RELEASE,engine,demo,revision,checkedAt:time,storage,web,full,counts,checks,pilot:{complete:p.complete,total:p.total,verified:p.verified,open:p.open,reviewRevision:review?.revision??null,reviewCurrent:pilotCurrent},maintenance:{available:engine==='PostgreSQL'&&maintenance?.available===true,latest,lastGood,backupFresh,backupCurrent},status:demo?'demo':checks.every(c=>c.ok)?'review':'pending'}
}
// Support report deliberately excludes company name, account names, emails, lot codes, records, credentials and paths.
export function supportReport(summary){
 const attempt=x=>x?{status:x.status,finishedAt:x.finishedAt,revision:x.revision,bytes:x.bytes}:null
 return {version:summary.version,engine:summary.engine,mode:summary.demo?'demo':'empresa',revision:summary.revision,checkedAt:summary.checkedAt,status:summary.status,storage:summary.storage,documents:summary.web,completeBackup:summary.full,counts:summary.counts,pilot:summary.pilot,checks:summary.checks.map(c=>({key:c.key,ok:c.ok})),maintenance:{available:summary.maintenance.available,latest:attempt(summary.maintenance.latest),lastGood:attempt(summary.maintenance.lastGood),backupFresh:summary.maintenance.backupFresh,backupCurrent:summary.maintenance.backupCurrent}}
}

