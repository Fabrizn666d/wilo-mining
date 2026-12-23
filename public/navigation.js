import {pilotOps} from './pilot.js'
// Los nombres y PIN solo se usan en la demo local. El servidor autoriza cada operación de empresa.
import {caseOps} from './compliance.js'
export const profiles = {
 admin: {label:'Administración',name:'Daniel García',position:'Administrador',icon:'UserRound',pin:'041026'},
 field: {label:'Campo',name:'Elena Paredes',position:'Supervisora',icon:'HardHat',pin:'062026'},
 manager: {label:'Gerencia',name:'Lucía Medina',position:'Gerente',icon:'ChartColumn',pin:'083026'}
}
export const sections = [
 ['OPERACIÓN',[
  ['home','Resumen','LayoutDashboard','resumen'],
  ['production','Producción','Pickaxe','produccion'],
  ['lots','Lotes','Boxes','lotes'],
  ['dispatches','Despachos','Truck','despachos'],
  ['receipts','Recepciones','PackageCheck','recepciones'],
  ['warehouse','Almacén','Layers','almacen'],
  ['fleet','Maquinaria','Factory','maquinaria']
 ]],
 ['GESTIÓN',[
  ['bills','Liquidaciones','FileText','liquidaciones'],
  ['payments','Cobranza','Coins','cobranza'],
  ['costs','Costos','Wallet','costos'],
  ['docs','Documentos','FolderOpen','documentos'],
  ['attendance','Asistencia','QrCode','asistencia'],
  ['reports','Reportes','ChartColumn','reportes']
 ]],
 ['ADMINISTRACIÓN',[
  ['onboarding','Implementación','Building2','implementacion'],
  ['backup','Respaldos','ShieldCheck','respaldo'],
  ['pilot','Piloto','ClipboardList','piloto'],
  ['release','Estado técnico','Monitor','operacion']
 ]],
 ['EXPEDIENTE',[
  ['dossier','Expediente','FolderClosed','expediente'],
  ['agenda','Agenda y plazos','CalendarClock','agenda'],
  ['declarations','Declaraciones','FileSpreadsheet','declaraciones']
 ]]
]
export const pages=sections.flatMap(g=>g[1])
export const roleExists=role=>Object.hasOwn(profiles,role)
export function modulesFor(role){
 if(!roleExists(role))return []
 return sections.map(([label,rows])=>[label,rows.filter(([id])=>{
  if(['onboarding','backup','pilot','release'].includes(id))return role==='admin'
  if(role==='field')return !['bills','payments','costs','dossier','agenda','declarations'].includes(id)
  if(role==='manager')return id!=='attendance'
  return true
 }).map(row=>row[0]==='home'&&role==='field'?['home','Mi guardia','HardHat','resumen']:row)]).filter(([,rows])=>rows.length)
}
export const isVisible=(role,id)=>modulesFor(role).some(g=>g[1].some(row=>row[0]===id))
export const canOperate=role=>role==='admin'||role==='field'
export const seesMoney=role=>role==='admin'||role==='manager'
export function allows(role,action){
 if(!roleExists(role))return false
 if([...pilotOps,'pilotExport','releaseReport'].includes(action))return role==='admin'
 if(['backupCreate','backupVerify','backupAudit'].includes(action))return role==='admin'
 if(['setupCompany','importBatch','undoImport','importPreview','setupIdentity','startImport','undoBatch','setupTemplate'].includes(action))return role==='admin'
 if([...caseOps,'editProfile','addDoc','revDoc','reviewDoc','archiveDoc','addTask','editTask','calcDue','addReport','reviewReport','addReceipt'].includes(action))return role==='admin'
 if(['profileDetail','docDetail','taskDetail','reportDetail','caseExport','reportDetailCsv'].includes(action))return role!=='field'
 if(['settings','reset','accept','liquidate','pay','bills','payments','logo','clearlogo','addItem','item','stockIn','addMachine','machine','serviceEquipment','addExpense','expense'].includes(action))return role==='admin'
 if(['newworker','worker','newlot','newdispatch','dispatch','receive','scan','camera','check','card','downloadqr','mark','attendancecsv','staff','stockOut','meter','workerHistory','workerCsv'].includes(action))return canOperate(role)
 return true
}
export function sessionLogin(role,pin,unit,units){
 if(!roleExists(role)||!Number.isInteger(unit)||!units[unit])throw Error('Elige un perfil y una unidad.')
 if(profiles[role].pin!==pin)throw Error('El PIN de prueba no coincide. Usa el botón de rellenar para recuperarlo.')
 return {role,unit}
}
export function route(page,unit){
 const path=pages.find(p=>p[0]===page)?.[3]||'resumen'
 return '#/'+(unit===1?'veta-norte':'veta-sur')+'/'+path
}
export function parseRoute(hash,role,defaultUnit=0){
 const parts=hash.split('/')
 const unit=parts[1]==='veta-norte'?1:parts[1]==='veta-sur'?0:defaultUnit
 const page=pages.find(p=>p[3]===parts[2])?.[0]
 return {page:isVisible(role,page)?page:'home',unit}
}
export const pageSize=10
export function pageSlice(rows,index){
 const last=Math.max(0,Math.ceil(rows.length/pageSize)-1)
 const current=Math.max(0,Math.min(index,last))
 const start=current*pageSize
 return {items:rows.slice(start,start+pageSize),current,last,start,end:Math.min(start+pageSize,rows.length)}
}
export function defaultFilters(){
 return {query:'',filter:'',scope:false,index:0,range:7,shift:'Día'}
}
export function readFilters(raw){
 const f=defaultFilters()
 if(raw&&typeof raw==='object'){
  for(const k of ['filter','query'])if(typeof raw[k]==='string')f[k]=raw[k].slice(0,100)
  f.scope=raw.scope===true
  f.index=Number.isInteger(raw.index)&&raw.index>=0?raw.index:0
  if([1,7,14,30].includes(raw.range))f.range=raw.range
  if(raw.shift==='Noche')f.shift='Noche'
 }
 return f
}
