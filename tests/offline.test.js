import test from 'node:test'
import assert from 'node:assert/strict'
import {newDraft,commandFor,minimalAccess,checkAccess,canCapture,captureStamp,classifyFailure,ACCESS_MS} from '../public/offline-domain.js'
import {deriveKey,encryptVault,decryptVault} from '../public/vault.js'
import {seed} from '../public/domain.js'
import {localDB,localBucket} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
const owner={id:'a',email:'owner@example.test'},f={id:'f',email:'field@example.test'},m={id:'m',email:'manager@example.test'}
const payload={code:'QA-OFF-01',origin:'Labor de prueba',shift:'Noche',qty:'20,00'}
const sendInput=(lot,qty='2000',guide='G-OFF-1')=>({lot,expectedQty:qty,dest:'Planta QA',plate:'V8P-241',guide,ticket:'T-QA-1',grossWeight:'32,40',tare:'12,40'})
function scenario(){
 const env={DB:localDB(),BUCKET:localBucket()}
 return async (user,body,status=200)=>{
  const headers={'content-type':'application/json','x-wilo':'3',origin:'https://test.local'}
  if(user){headers['oai-authenticated-user-id']=user.id;headers['oai-authenticated-user-email']=user.email}
  const r=await hosted(new Request('https://test.local/api/'+(body?'change':'state'),{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env)
  const packet=await r.json();assert.equal(r.status,status,packet.error);return packet
 }
}
test('La captura requiere datos válidos y conserva hora, identidad y revisión original',()=>{
 const d=newDraft('newlot',payload,0,1)
 assert.equal(d.status,'queued');assert.equal(d.input.code,'QA-OFF-01')
 const c=commandFor(d,'user-1',3)
 assert.equal(c.revision,3);assert.equal(d.baseRevision,1);assert.equal(c.offline.key,d.key)
 assert.throws(()=>newDraft('newlot',{...payload,qty:'0'},0,1))
 assert.throws(()=>newDraft('dispatch',sendInput('QA-OFF-01','1900'),0,1),/neto/)
 assert.throws(()=>newDraft('receive',{},0,1))
 assert.throws(()=>captureStamp(new Date(Date.now()-8*ACCESS_MS).toISOString()))
 assert.throws(()=>captureStamp(new Date(Date.now()+6*60000).toISOString()))
 assert.equal(captureStamp('2026-12-21T08:20:00.000Z',Date.parse('2026-12-21T08:20:00.000Z')),'2026-12-21T03:20:00')
})
test('Catálogo mínimo excluye precios, personal, QR y documentos; caduca acceso local',()=>{
 const data=seed(),packet={me:{id:'a',role:'admin'},data,revision:1,serverTime:new Date().toISOString()}
 const a=minimalAccess(packet)
 for(const key of ['payments','team','casebook','marks','bill','email','password'])assert.ok(!JSON.stringify(a).includes('"'+key+'"'))
 assert.equal(a.units.length,2);assert.equal(canCapture(a,a.checkedAt+ACCESS_MS+1),false);assert.equal(canCapture(a,a.checkedAt-600000),false)
 assert.throws(()=>checkAccess(a,{...packet,me:{id:'b',role:'admin'}}),/no coincide/)
 assert.throws(()=>minimalAccess({...packet,me:{id:'a',role:'manager'}}))
 assert.throws(()=>minimalAccess({...packet,serverTime:new Date(Date.now()-600000).toISOString()}),/reloj/)
})
test('Libreta cifrada: autenticación de contenido, frase, origen y versión',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16)),pass='Frase local de prueba exclusiva'
 const key=await deriveKey(pass,salt),value={schema:1,access:{userId:'u'},drafts:[{key:'QA-01',secret:'Labor privada QA'}]}
 const enc=await encryptVault(value,key,salt,1,'https://minera.test')
 assert.ok(!Buffer.from(enc.body).includes(Buffer.from('Labor privada QA')))
 assert.deepEqual((await decryptVault(enc,pass,'https://minera.test')).value,value)
 await assert.rejects(decryptVault(enc,'Frase de acceso incorrecta','https://minera.test'))
 await assert.rejects(decryptVault(enc,pass,'https://otra-minera.test'))
 await assert.rejects(decryptVault({...enc,version:2},pass,'https://minera.test'))
 const bytes=new Uint8Array(enc.body.slice(0));bytes[0]^=1
 await assert.rejects(decryptVault({...enc,body:bytes.buffer},pass,'https://minera.test'))
})
test('Repetir una captura confirmada devuelve el recibo original y no duplica producción',async()=>{
 const call=scenario(),a=await call(owner),draft=newDraft('newlot',payload,0,a.revision),cmd=commandFor(draft,a.me.id,a.revision)
 const first=await call(owner,cmd),retry=await call(owner,cmd)
 assert.equal(first.receipt.key,draft.key);assert.deepEqual(retry.receipt,first.receipt);assert.equal(retry.revision,first.revision)
 const lot=retry.data.units[0].lots.filter(l=>l.code===payload.code)
 assert.equal(lot.length,1);assert.equal(lot[0].capture.at,draft.capturedAt);assert.equal(lot[0].capture.key,draft.key)
 assert.equal(retry.events.filter(e=>e.op==='newlot'&&e.ref===payload.code).length,1)
 await call(owner,{...cmd,input:{...cmd.input,qty:'21'}},409);await call(owner,{...cmd,unit:1},409)
 await call(owner,{...cmd,offline:{...cmd.offline,user:'otro'}},403)
})
test('Dos despachos del mismo lote: un solo movimiento; el perdedor no sobrescribe',async()=>{
 const call=scenario(),a=await call(owner),made=await call(owner,commandFor(newDraft('newlot',payload,0,a.revision,new Date(Date.now()-60000).toISOString()),a.me.id,a.revision))
 const d1=newDraft('dispatch',sendInput(payload.code),0,made.revision),d2=newDraft('dispatch',sendInput(payload.code,'2000','G-OFF-2'),0,made.revision)
 const cmd1=commandFor(d1,a.me.id,made.revision),cmd2=commandFor(d2,a.me.id,made.revision),result=await call(owner,cmd1)
 await call(owner,cmd2,409);await call(owner,{...cmd2,revision:result.revision},422)
 const dup=await call(owner,cmd1);assert.deepEqual(dup.receipt,result.receipt);assert.equal(dup.data.units[0].lots.find(l=>l.code===payload.code).out.guide,'G-OFF-1')
})
test('Peso, orden temporal y revisión se revalidan antes de despachar',async()=>{
 const call=scenario(),a=await call(owner),d=newDraft('newlot',payload,0,a.revision),p=await call(owner,commandFor(d,a.me.id,a.revision))
 const incorrect=newDraft('dispatch',{...sendInput(payload.code,'1900'),grossWeight:'',tare:''},0,p.revision)
 await call(owner,commandFor(incorrect,a.me.id,p.revision),422)
 const old=newDraft('dispatch',sendInput(payload.code),0,p.revision,new Date(Date.now()-60000).toISOString())
 await call(owner,commandFor(old,a.me.id,p.revision),422)
 assert.equal((await call(owner)).data.units[0].lots.find(l=>l.code===payload.code).out,null)
})
test('Cuenta suspendida, gerencia, unidad ajena y otra identidad no sincronizan',async()=>{
 const call=scenario(),a=await call(owner)
 const f1=await call(owner,{op:'member',unit:0,revision:a.revision,input:{name:'Campo',email:f.email,scope:'0',role:'field'}})
 await call(owner,{op:'member',unit:0,revision:f1.revision,input:{name:'Gerencia',email:m.email,scope:'all',role:'manager'}})
 const fp=await call(f),mp=await call(m),d=newDraft('newlot',payload,0,fp.revision)
 await call(m,commandFor(d,mp.me.id,mp.revision),403);await call(f,commandFor({...d,unit:1},fp.me.id,mp.revision),403);await call(f,commandFor(d,a.me.id,mp.revision),403)
 const accepted=await call(f,commandFor(d,fp.me.id,mp.revision))
 await call(owner,{op:'editMember',id:fp.me.id,unit:0,revision:accepted.revision,input:{active:'no',scope:'0',role:'field'}})
 await call(f,commandFor(d,fp.me.id,accepted.revision),403);await call(null,commandFor(d,fp.me.id,accepted.revision),401)
 assert.equal(classifyFailure({status:403}),'auth');assert.equal(classifyFailure({status:409}),'review');assert.equal(classifyFailure({}),'queued')
})
test('Dos solicitudes simultáneas con la misma clave devuelven el mismo recibo confirmado',async()=>{
 const call=scenario(),a=await call(owner),d=newDraft('newlot',{...payload,code:'QA-MISMA-CLAVE'},0,a.revision),cmd=commandFor(d,a.me.id,a.revision)
 const [one,two]=await Promise.all([call(owner,cmd),call(owner,cmd)])
 assert.deepEqual(one.receipt,two.receipt)
 const state=await call(owner);assert.equal(state.data.units[0].lots.filter(l=>l.code===d.input.code).length,1);assert.equal(state.revision,a.revision+1)
})

