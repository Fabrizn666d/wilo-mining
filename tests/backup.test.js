import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,emptySeed} from '../public/domain.js'
import {ensureOperations} from '../public/operations.js'
import {ensureCompliance} from '../public/compliance.js'
import {auditState,sealBackup,openBackup,verifySnapshot,decodeBytes} from '../public/backup.js'
import {collectSnapshot,backupApi} from '../server/backup.js'
import {localDB,localBucket} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
import {isVisible,allows} from '../public/navigation.js'
import {newDraft,commandFor} from '../public/offline-domain.js'
const owner={id:'owner',name:'Admin QA',email:'admin@example.test',role:'admin',enabled:true,scope:'all',owner:true,subject:'subject-qa',secret:'not-exported'}
const state=data=>({data:ensureCompliance(ensureOperations(data)),users:[structuredClone(owner)],events:[]})
const password='Frase de respaldo de prueba 2026'
const command=(revision,op,input,extra={})=>({revision,op,input,unit:0,...extra})
const pdf=Buffer.from('%PDF-1.4\nArchivo ficticio QA\n%%EOF')
function scenario(){
 const env={DB:localDB(),BUCKET:localBucket()}
 const send=async(who,path='state',cmd=null,status=200,origin='https://test.local',header='3')=>{
  const headers={'content-type':'application/json','x-wilo':header,origin}
  if(who){headers['oai-authenticated-user-id']=who;headers['oai-authenticated-user-email']=who+'@example.test'}
  const req=new Request('https://test.local/api/'+path,{headers,method:cmd?'POST':'GET',body:cmd?JSON.stringify(cmd):undefined})
  const result=await hosted(req,env),body=await result.json()
  assert.equal(result.status,status,body.error)
  assert.match(result.headers.get('cache-control'),/no-store/)
  return body
 }
 return {send,env}
}
test('Auditoría estructural y contable de empresa ficticia y de instalación limpia',()=>{
 for(const data of [seed('2026-12-21'),emptySeed()]){
  const report=auditState(state(data));assert.equal(report.groups.length,2);assert.deepEqual(report.issues,[])
 }
})
test('Auditoría detecta cobro duplicado, saldo negativo, guía duplicada y trabajador sin referencia',()=>{
 const s=state(seed()),u=s.data.units[0]
 const lot=u.lots.find(l=>l.bill&&l.payments.length)
 lot.payments.push({...lot.payments[0],value:lot.bill.gross})
 const m=u.ops.stock[0]
 u.ops.stock.push({...m,kind:'out',qty:m.qty*10,ref:'PRUEBA-SALDO'})
 const dispatched=u.lots.filter(l=>l.out)
 dispatched[1].out.guide=dispatched[0].out.guide
 u.marks.push({token:'NO-EXISTE',day:'2026-12-21',shift:'Día',start:'2026-12-21T08:00:00',end:null})
 const report=auditState(s)
 assert.ok(report.issues.some(i=>i.area==='Cobranza'))
 assert.ok(report.issues.some(i=>i.area==='Liquidación'))
 assert.ok(report.issues.some(i=>i.area==='Almacén'))
 assert.ok(report.issues.some(i=>i.area==='Despachos'))
 assert.ok(report.issues.some(i=>i.area==='Asistencia'))
})
test('Cifrado autenticado: frase errónea, bytes alterados y magic no válido rechazan acceso',async()=>{
 const {snapshot}=await collectSnapshot({},{revision:1,state:state(emptySeed())})
 const encrypted=await sealBackup(snapshot,password)
 assert.equal(new TextDecoder().decode(encrypted.subarray(0,8)),'WILOBAK1')
 assert.ok(!Buffer.from(encrypted).includes(Buffer.from('Mi empresa')))
 const opened=await openBackup(encrypted,password)
 assert.deepEqual(opened,snapshot)
 assert.equal((await verifySnapshot(opened)).issues.length,0)
 await assert.rejects(openBackup(encrypted,password+'x'),/incorrecta|alterado/)
 const damaged=encrypted.slice();damaged[damaged.length-2]^=1
 await assert.rejects(openBackup(damaged,password),/incorrecta|alterado/)
 const header=encrypted.slice();header[0]^=1
 await assert.rejects(openBackup(header,password),/válido/)
 await assert.rejects(sealBackup(snapshot,'123456'),/16/)
})
test('Respaldo servidor: no incluye hashes, identidades de autenticación ni sesiones',async()=>{
 const {snapshot,report}=await collectSnapshot({},{revision:4,state:state(seed())})
 assert.equal(snapshot.kind,'operativo');assert.equal(report.revision,4)
 assert.equal(snapshot.state.users[0].secret,undefined)
 assert.equal(snapshot.state.users[0].subject,undefined)
 assert.equal(snapshot.state.users[0].id,owner.id)
 assert.equal(snapshot.state.users[0].owner,true)
 assert.equal(snapshot.state.data.units.length,2)
})
test('API: archivo de versión íntegro, recibo offline confirmado y sin cambios de revisión',async()=>{
 const {send,env}=scenario()
 const a=await send('qa')
 const offline=newDraft('newlot',{code:'QA-BK-01',origin:'Prueba',qty:'10',shift:'Día'},0,a.revision)
 const captured=await send('qa','change',commandFor(offline,a.me.id,a.revision))
 const doc=await send('qa','change',command(captured.revision,'docNew',{category:'Declaraciones y cargos',title:'Archivo QA',issued:'2026-01-01',expires:'',ref:'QA-1',issuer:'Prueba',notes:'Prueba',fileName:'archivo.pdf',fileType:'application/pdf',fileData:pdf.toString('base64')}))
 const snapshot=await send('qa','backup')
 assert.equal(snapshot.revision,doc.revision)
 assert.equal(snapshot.files.length,1)
 assert.deepEqual(Buffer.from(decodeBytes(snapshot.files[0].content)),pdf)
 assert.equal(snapshot.state.offlineReceipts[0].key,offline.key)
 const report=await send('qa','integrity')
 assert.equal(report.files,1);assert.equal(report.receipts,1);assert.equal(report.issues.length,0)
 assert.equal((await send('qa')).revision,doc.revision)
 const absent=structuredClone(snapshot);absent.files=[]
 await assert.rejects(verifySnapshot(absent),/Faltan/)
 const bad=structuredClone(snapshot);bad.files[0].content=Buffer.from(pdf.map((x,i)=>i===9?x^1:x)).toString('base64')
 await assert.rejects(verifySnapshot(bad),/huella/)
 await env.BUCKET.delete('evidence/'+snapshot.files[0].id)
 await send('qa','backup',null,409)
 await send('qa','integrity',null,409)
})
test('API: autorización y origen; gerencia y campo no pueden exportar ni auditar',async()=>{
 const {send}=scenario();await send(null,'backup',null,401)
 let a=await send('qa')
 for(const role of ['field','manager']){
  a=await send('qa','change',command(a.revision,'member',{name:'Cuenta QA',email:role+'@example.test',role,scope:'all'}))
  const b=await send(role)
  assert.equal(b.me.role,role)
  await send(role,'backup',null,403);await send(role,'integrity',null,403)
  a=await send('qa')
  assert.equal(isVisible(role,'backup'),false)
  assert.equal(allows(role,'backupCreate'),false)
 }
 await send('qa','backup',null,403,'https://other.test')
 await send('qa','backup',null,403,'https://test.local','2')
 assert.equal(isVisible('admin','backup'),true)
})
test('La copia se rechaza si hay una revisión concurrente',async()=>{
 const record={revision:1,state:state(emptySeed())}
 let reads=0
 const store={engine:'D1',async read(){return {...structuredClone(record),revision:++reads}}}
 const req=new Request('https://test.local/api/backup',{headers:{'x-wilo':'3'}})
 await assert.rejects(backupApi(req,store,{subject:owner.subject}),/cambiaron/)
})

