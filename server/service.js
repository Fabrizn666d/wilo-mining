import {releaseSummary,STATE_LIMIT} from '../public/release.js'
import {pilotOps,applyPilot} from '../public/pilot.js'
import {collectSnapshot} from './backup.js'
import {setupOps,setupCompany,applyImport,undoImport,maxCSV} from '../public/onboarding.js'
import {offlineContext,addOfflineReceipt,publicReceipt} from './offline.js'
import {applyCaptured} from '../public/offline-domain.js'
import {ensureCompliance,applyCase,caseOps} from '../public/compliance.js'
import {prepareEvidence} from './evidence.js'
import {ensureOperations,applyOperation,hideOperationalMoney,adminOps,fieldOps,operations} from '../public/operations.js'
import {seed,emptySeed,addLot,dispatch,receive,accept,liquidate,pay,mark,newWorker,now} from '../public/domain.js'

export class ApiError extends Error{
 constructor(status,message){super(message);this.status=status}
}
function check(ok,msg='Datos no válidos.',status=422){if(!ok)throw new ApiError(status,msg)}
const forbidden='Tu cuenta no tiene permiso para esta acción.'
const conflict='Hay cambios más recientes. Se actualizaron los datos. Revisa el registro antes de volver a guardar.'
const rules={admin:['newlot','dispatch','receive','worker','mark','accept','liquidate','pay','settings','member','editMember',...adminOps,...fieldOps,...caseOps,...setupOps,...pilotOps],field:['newlot','dispatch','receive','worker','mark',...fieldOps],manager:[]}
const emailOf=s=>String(s||'').trim().toLowerCase()
const safePerson=({id,name,email,role,enabled,scope})=>({id,name,email,role,enabled,scope})
function init(owner,mode){
 const data=mode==='empty'?emptySeed():seed()
 return {data,users:[{...owner,role:'admin',enabled:true,scope:'all',id:crypto.randomUUID(),owner:true}],events:[]}
}
export async function bootstrap(store,owner,mode='demo'){
 await store.insert(init(owner,mode))
 return store.read()
}
async function project(record,user,store){
 const engine=store.engine
 const {data,events,users}=record.state
 const snapshot=structuredClone(data)
 if(user.role!=='admin'){delete snapshot.imports;delete snapshot.companyInfo;delete snapshot.pilot}
 for(const [i,u] of snapshot.units.entries()){
  if(user.scope!=='all'&&user.scope!==String(i)){
   snapshot.units[i]={restricted:true,name:'Sin acceso',lots:[],marks:[],team:[]}
   continue
  }
  if(user.role==='field'){hideOperationalMoney(u);delete u.casebook}
  if(user.role==='field')for(const l of u.lots){
   l.locked=!!l.bill
   delete l.bill
   l.payments=[]
  }
  if(user.role==='manager'){u.team=[];u.marks=[]}
 }
 snapshot.unit=user.scope==='all'?0:Number(user.scope)
 const dto={serverTime:new Date().toISOString(),revision:record.revision,me:safePerson(user),engine,data:snapshot}
 if(user.role==='admin'){
  dto.users=users.map(a=>({...safePerson(a),owner:!!a.owner,linked:!!a.subject}))
  dto.events=events.slice(0,100)
  if(user.scope==='all'){
   let maintenance=null
   if(typeof store.readMaintenance==='function')try{maintenance=await store.readMaintenance()}catch{maintenance={available:false}}
   dto.release=releaseSummary(record,engine,maintenance,dto.serverTime)
  }
 }
 return dto
}
function validateInput(input){
 check(input&&typeof input==='object'&&!Array.isArray(input))
 for(const [key,value] of Object.entries(input)){
  check(typeof value==='string'&&value.length<=(['logo','fileData'].includes(key)?800100:key==='csv'?maxCSV:100))
  check(!['__proto__','constructor','prototype'].includes(key))
 }
}
async function apply(record,user,cmd,engine,makePassword,attachment=null,capture=null,integrity=null){
 const {state}=record
 const {data,users}=state
 const {op,input,id,unit,shift}=cmd
 check(rules[user.role].includes(op),forbidden,403)
 check(Number.isInteger(unit)&&data.units[unit]&&(user.scope==='all'||user.scope===String(unit)),forbidden,403)
 check(cmd.revision===record.revision,conflict,409)
 validateInput(input)
 const u=data.units[unit]
 const lot=u.lots.find(l=>l.code===(op==='dispatch'?input.lot:id))
 let ref=lot?.code||'',result=''
 try{
  if(capture)ref=result=applyCaptured(u,cmd,capture.stamp)
  else if(pilotOps.includes(op)){check(user.scope==='all',forbidden,403);ref=applyPilot(data,op,id,unit,input,user.name,now(),{users:users.map(a=>({...a,linked:!!a.subject})),engine,revision:record.revision,integrity})}
  else if(caseOps.includes(op))ref=applyCase(u,op,id,input,user.name,now(),attachment?.meta||null)
  else if(operations.includes(op))ref=applyOperation(u,op,id,input)
  else switch(op){
   case 'newlot':ref=result=addLot(u,input).code;break
   case 'dispatch':check(lot,'Lote desconocido.');dispatch(u,lot,input);break
   case 'accept':case 'liquidate':case 'receive':case 'pay':
    check(lot,'Lote desconocido.')
    if(op==='liquidate')check(/^\d{4}-\d{2}-\d{2}$/.test(input.due)&&Number.isFinite(Date.parse(input.due))&&new Date(input.due).toISOString().slice(0,10)===input.due,'Vencimiento incorrecto.')
    ;({accept,liquidate,receive,pay})[op](lot,input)
    result=ref;break
   case 'mark':
    check(['Día','Noche'].includes(shift),'Guardia desconocida.')
    mark(u,id,shift,input.direction)
    ref=u.team.find(p=>p.token===id).id+' · '+input.direction;break
   case 'worker':{
    const p=newWorker({...data,unit},input);ref=p.id;result=p.token;break
   }
   case 'setupCompany':ref=setupCompany(data,input);break
   case 'importBatch':ref=result=applyImport(data,unit,input,record.revision,user.name);break
   case 'undoImport':ref=result=undoImport(data,unit,id,record.revision,user.name);break
   case 'settings':
    check(input.company?.trim()&&input.company.trim().length<=26,'Revisa el nombre de la empresa.')
    check(['corporativo','claro','noche'].includes(input.theme)&&['turquesa','indigo','bosque'].includes(input.accent))
    check(!input.logo||/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(input.logo),'Formato de logo no admitido.')
    Object.assign(data,{company:input.company.trim(),accent:input.accent,theme:input.theme,logo:input.logo||''})
    if(data.theme!=='noche')data.previous=data.theme
    break
   case 'member':case 'editMember':{
    check(['field','manager','admin'].includes(input.role)&&['0','1','all'].includes(input.scope))
    const scope=input.role==='admin'?'all':input.scope
    if(op==='member'){
     const email=emailOf(input.email)
     check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&input.name?.trim().length>=2&&input.name.trim().length<=48,'Revisa el nombre y el correo.')
     check(!users.some(a=>a.email===email),'Ya existe una cuenta con ese correo.')
     const next={id:crypto.randomUUID(),email,name:input.name.trim(),role:input.role,scope,enabled:true}
     if(engine==='PostgreSQL'){next.secret=await makePassword(input.password);next.subject=next.id}
     users.push(next);ref=next.name
    }else{
     const target=users.find(a=>a.id===id)
     check(target&&!target.owner&&target.id!==user.id,'Esta cuenta está protegida.',403)
     check(['yes','no'].includes(input.active))
     Object.assign(target,{role:input.role,scope,enabled:input.active==='yes',epoch:(target.epoch||0)+1})
     if(engine==='PostgreSQL'&&input.password)target.secret=await makePassword(input.password)
     ref=target.name
    }
    break
   }
  }
 }catch(err){
  if(err instanceof ApiError)throw err
  throw new ApiError(422,err instanceof TypeError?'Completa los campos obligatorios.':err.message)
 }
 state.events.unshift({at:now(),actor:user.name,op,ref,unit:['settings','setupCompany','member','editMember',...pilotOps.filter(x=>x!=='pilotSample')].includes(op)?'Empresa':u.name})
 state.events.length=Math.min(state.events.length,200)
 return result
}
export async function authorize(store,identity){
 check(identity?.subject,'Inicia sesión para continuar.',401)
 const email=emailOf(identity.email)
 let record=await store.read()
 if(!record&&identity.bootstrap)record=await bootstrap(store,{email,subject:identity.subject,name:'Administrador principal'})
 check(record,'La instalación todavía no está configurada.',503)
 let user=record.state.users.find(a=>a.subject===identity.subject)
 if(!user&&identity.bootstrap&&email){
  user=record.state.users.find(a=>!a.subject&&a.enabled&&a.email===email)
  if(user){
   user.subject=identity.subject
   check(await store.save(record),conflict,409)
   record.revision++
  }
 }
 check(user?.enabled&&(!('epoch' in identity)||identity.epoch===(user.epoch||0)),forbidden,403)
 return {record,user}
}
export async function service(store,identity,cmd=null,makePassword){
 const {record,user}=await authorize(store,identity)
 ensureOperations(record.state.data)
 ensureCompliance(record.state.data)
 let result='',receipt
 if(cmd){
  check(rules[user.role].includes(cmd.op),forbidden,403)
  check(Number.isInteger(cmd.unit)&&record.state.data.units[cmd.unit]&&(user.scope==='all'||user.scope===String(cmd.unit)),forbidden,403)
  validateInput(cmd.input)
  const capture=await offlineContext(record,user,cmd)
  if(capture?.prior)return {...await project(record,user,store),result:capture.prior.result,receipt:publicReceipt(capture.prior)}
  check(cmd.revision===record.revision,conflict,409)
  const document=['docNew','docRevision'].includes(cmd.op)
  check(cmd.op==='importBatch'||!cmd.input.csv,'No se admite CSV para esta operación.')
  check(document||!cmd.input.fileData,'No se admite archivo para esta operación.')
  const attachment=document?await prepareEvidence(cmd.input):null
  let integrity=null
  if(cmd.op==='pilotReview'){
   check(user.scope==='all',forbidden,403)
   check(record.state.data.pilot?.startedAt,'Inicia el piloto antes de revisarlo.')
   try{
    const {report}=await collectSnapshot(store,record)
    integrity={ok:report.issues.length===0,files:report.files,findings:report.issues.length,message:report.issues.length?report.issues.length+' hallazgo(s). Consulta Respaldos.':'Registros y huellas digitales comprobados.'}
   }catch(e){
    integrity={ok:false,files:0,findings:null,message:e instanceof ApiError?e.message:'No fue posible comprobar el estado de los registros. Consulta soporte.'}
    if(!(e instanceof ApiError))console.error('Piloto: integridad no comprobada',e.name)
   }
  }
  result=await apply(record,user,cmd,store.engine,makePassword,attachment,capture,integrity)
  if(capture)receipt=publicReceipt(addOfflineReceipt(capture,record,result))
  // Comprueba el tamaño antes de almacenar un adjunto. Si el CAS pierde, se limpia su objeto.
  serialize(record.state)
  if(attachment){
   check(typeof store.putFile==='function','Almacenamiento de archivos no disponible.',503)
   await store.putFile(attachment.meta.id,attachment.bytes)
  }
  const saved=await store.save(record)
  if(!saved&&attachment)await store.removeFile(attachment.meta.id).catch(()=>{})
  if(!saved&&capture){
   const latest=await authorize(store,identity)
   check(rules[latest.user.role].includes(cmd.op)&&(latest.user.scope==='all'||latest.user.scope===String(cmd.unit)),forbidden,403)
   ensureOperations(latest.record.state.data);ensureCompliance(latest.record.state.data)
   const retry=await offlineContext(latest.record,latest.user,cmd)
   if(retry.prior)return {...await project(latest.record,latest.user,store),result:retry.prior.result,receipt:publicReceipt(retry.prior)}
  }
  check(saved,conflict,409)
  record.revision++
 }
 return {...await project(record,user,store),result,...(receipt?{receipt}:{})}
}
export function serialize(state){
 const encoded=JSON.stringify(state)
 check(new TextEncoder().encode(encoded).length<STATE_LIMIT,'Se alcanzó el límite de datos de esta instalación. Contacta a soporte; no se guardó el cambio.',413)
 return encoded
}
export const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}})
export function failure(e){
 if(!(e instanceof ApiError))console.error('Error de servicio',e.name,e.code||'')
 return json({error:e instanceof ApiError?e.message:'No se pudo completar la operación en el servidor.'},e.status||500)
}
export async function parseRequest(req){
 const url=new URL(req.url)
 if(req.method==='GET'&&url.pathname==='/api/state')return null
 check(req.method==='POST'&&['/api/change','/api/login','/api/logout'].includes(url.pathname),'Ruta desconocida.',404)
 check(req.headers.get('x-wilo')==='3'&&req.headers.get('content-type')?.split(';')[0]==='application/json','Solicitud inválida.',403)
 if(req.headers.has('origin'))check(req.headers.get('origin')===url.origin,'Origen no permitido.',403)
 check(Number(req.headers.get('content-length')||0)<900000,'Solicitud demasiado grande.',413)
 const body=await req.text()
 check(body.length<900000,'Solicitud demasiado grande.',413)
 let cmd
 try{cmd=JSON.parse(body)}catch{throw new ApiError(400,'Formato inválido.')}
 check(cmd&&typeof cmd==='object'&&!Array.isArray(cmd))
 return cmd
}
