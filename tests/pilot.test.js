import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB,localBucket} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
import {controls,issueTypes,pilotOps,applyPilot,pilotSummary,getPilot} from '../public/pilot.js'
import {seed,emptySeed,stage} from '../public/domain.js'
import {isVisible,allows} from '../public/navigation.js'
import {pilotPage,pilotDialog} from '../public/pilot-ui.js'
import {verifySnapshot} from '../public/backup.js'
const sample=(lot,extra={})=>({lot,before:'20',after:'8',sync:'0',support:'1',match:'yes',note:'Registro paralelo QA',...extra})
function scenario(){
 const env={DB:localDB(),BUCKET:localBucket()}
 const send=async(who='owner',cmd=null,status=200,path=cmd?'change':'state')=>{
  const req=new Request('https://test.local/api/'+path,{headers:{'content-type':'application/json','x-wilo':'3','oai-authenticated-user-id':who,'oai-authenticated-user-email':who+'@example.test'},method:cmd?'POST':'GET',body:cmd?JSON.stringify(cmd):undefined})
  const res=await hosted(req,env),body=await res.json();assert.equal(res.status,status,body.error)
  return body
 }
 let a
 return {send,env,get state(){return a},async init(){a=await send();return a},async change(op,input,extra={},status=200){const b=await send('owner',{op,input,unit:0,revision:a.revision,...extra},status);if(status===200)a=b;return b}}
}
const start={responsible:'Responsable QA',method:'Comparación paralela'}
test('Piloto vacío en instalación antigua, inicio único y persistencia en ambas unidades',async()=>{
 const t=scenario();const a=await t.init();assert.equal(a.data.pilot,undefined)
 assert.equal(getPilot(a.data).startedAt,'')
 await t.change('pilotSample',sample('NA-046'),{},422)
 await t.change('pilotStart',start)
 await t.change('pilotStart',start,{},422)
 const l=t.state.data.units[1].lots.find(l=>stage(l)==='Recibido').code
 await t.change('pilotSample',sample(l),{unit:1})
 const b=await t.send();assert.equal(b.data.pilot.samples[0].unit,1);assert.equal(b.data.pilot.samples[0].lot,l)
 const backup=await t.send('owner',null,200,'backup')
 assert.equal(backup.state.data.pilot.responsible,start.responsible)
 assert.equal((await verifySnapshot(backup)).issues.length,0)
})
test('No acepta medición de otro ámbito, duplicados, recepción pendiente ni cambios sin motivo',async()=>{
 const t=scenario();await t.init();await t.change('pilotStart',start)
 await t.change('pilotSample',sample('VN-046'),{},422)
 await t.change('pilotSample',sample('NA-048'),{},422)
 await t.change('pilotSample',sample('NA-046',{before:'0'}),{},422)
 await t.change('pilotSample',sample('NA-046'))
 await t.change('pilotSample',sample('NA-046'),{},422)
 await t.change('pilotSample',sample('NA-046',{after:'9'}),{id:'NA-046'},422)
 await t.change('pilotSample',sample('NA-046',{after:'9',reason:'Rectificación QA'}),{id:'NA-046'})
 const rec=t.state.data.pilot.samples[0];assert.equal(rec.after,9);assert.equal(rec.history[0].after,8);assert.equal(rec.history[0].reason,'Rectificación QA')
 assert.equal(pilotSummary(t.state.data).complete,1)
})
test('Revisión real del servidor, 10 lotes únicos, controles y evaluación; D1 nunca aprueba operación real',async()=>{
 const t=scenario();await t.init();await t.change('pilotStart',start)
 let review=await t.change('pilotReview',{note:'Primera revisión QA'})
 assert.equal(review.data.pilot.reviews[0].status,'blocked');assert.equal(review.data.pilot.reviews[0].integrity.ok,true)
 assert.equal(review.data.pilot.reviews[0].revision,review.revision)
 for(let unit=0;unit<2;unit++){
  const lots=t.state.data.units[unit].lots.filter(l=>stage(l)==='Recibido').slice(0,5)
  for(const l of lots)await t.change('pilotSample',sample(l.code),{unit})
 }
 for(const [id] of controls)await t.change('pilotCheck',{status:'yes',note:'Referencia de prueba QA'},{id})
 await t.change('pilotFeedback',{status:'interested',note:'Entrevista de ensayo'})
 await t.change('pilotIssue',{category:'payment',title:'Incidente QA',note:'Se detectó en prueba'})
 const issue=t.state.data.pilot.issues[0];assert.equal(issue.severity,'critical')
 review=await t.change('pilotReview',{note:'Incidencia aún abierta QA',status:'demo',integrity:'yes'})
 assert.equal(review.data.pilot.reviews[0].status,'blocked')
 await t.change('pilotResolve',{note:'Corrección y nueva prueba QA'},{id:issue.id})
 await t.change('pilotResolve',{note:'Otra resolución'},{id:issue.id},422)
 review=await t.change('pilotReview',{note:'Controles de ensayo completos'})
 assert.equal(review.data.pilot.reviews[0].status,'demo')
 assert.deepEqual(review.data.pilot.reviews[0].blockers,[])
 assert.equal(review.data.pilot.reviews[0].metrics.complete,10)
 assert.equal(review.data.pilot.reviews[0].metrics.savings,60)
 const last=review.revision
 await t.change('pilotFeedback',{status:'declined',note:'Actualización de entrevista'})
 assert.notEqual(t.state.revision,last);assert.equal(t.state.data.pilot.reviews[0].revision,last)
 assert.equal(t.state.data.pilot.feedback.history[0].status,'interested')
})
test('Las cuatro incidencias críticas se clasifican en servidor; no se pueden reescribir controles sin referencia',()=>{
 const d=seed();const change=(op,id,input)=>applyPilot(d,op,id,0,input,'QA','2026-12-21')
 change('pilotStart','',start)
 for(const [category] of issueTypes)change('pilotIssue','',{category,title:'QA',note:'Nota QA'})
 assert.equal(d.pilot.issues.filter(i=>i.severity==='critical').length,4)
 assert.throws(()=>change('pilotCheck','permissions',{status:'yes',note:''}),/referencia/)
 change('pilotCheck','permissions',{status:'yes',note:'QA'})
 change('pilotCheck','permissions',{status:'no',note:'Regresión QA'})
 assert.equal(d.pilot.checks.permissions.history[0].status,'yes')
})
test('Piloto administrativo: campo y gerencia no reciben el contenido ni pueden realizar cambios',async()=>{
 const t=scenario();await t.init();await t.change('pilotStart',start)
 for(const role of ['field','manager']){
  await t.change('member',{name:'Cuenta '+role,email:role+'@example.test',role,scope:'all'})
  const b=await t.send(role);assert.equal(b.data.pilot,undefined);assert.equal(isVisible(role,'pilot'),false)
  for(const op of pilotOps){assert.equal(allows(role,op),false);await t.send(role,{revision:b.revision,op,unit:0,input:{}},403)}
  assert.equal(allows(role,'pilotExport'),false)
  await t.init()
 }
})
test('Adjunto alterado o ausente bloquea el resultado de integridad y no se acepta evidencia inventada',async()=>{
 const t=scenario();await t.init();await t.change('pilotStart',start)
 await t.change('docNew',{category:'Declaraciones y cargos',title:'Archivo QA',issued:'2026-01-01',expires:'',ref:'QA-1',issuer:'Prueba',notes:'Prueba',fileName:'archivo.pdf',fileType:'application/pdf',fileData:Buffer.from('%PDF-1.4\nArchivo QA\n%%EOF').toString('base64')})
 const id=t.state.data.units[0].casebook.docs.at(-1).versions[0].file.id
 const r=await t.change('pilotReview',{note:'Comprobación QA'});assert.equal(r.data.pilot.reviews[0].integrity.files,1)
 await t.env.BUCKET.put('evidence/'+id,new Uint8Array([0,1,2]))
 const damaged=await t.change('pilotReview',{note:'Comprobación QA',integrity:'ok'});assert.equal(damaged.data.pilot.reviews[0].integrity.ok,false)
 await t.env.BUCKET.delete('evidence/'+id)
 const missing=await t.change('pilotReview',{note:'Comprobación QA'});assert.equal(missing.data.pilot.reviews[0].status,'blocked');assert.match(missing.data.pilot.reviews[0].integrity.message,/Falta/)
})
test('Instalación limpia: exige identidad y acceso de campo; cualquier integridad fallida bloquea',()=>{
 const d=emptySeed(),at='2026-12-21',users=[{role:'field',enabled:true,linked:true}],opts={engine:'PostgreSQL',users,revision:11,integrity:{ok:true,files:0,message:'QA'}}
 applyPilot(d,'pilotStart','',0,start,'QA',at)
 assert.ok(pilotSummary(d,[],'PostgreSQL').blockers.some(b=>b.includes('Campo')))
 d.companyInfo={configured:true}
 for(let i=0;i<10;i++){
  const lot='QA-'+i;d.units[i%2].lots.push({code:lot,qty:100,out:{guide:'G-'+i},inTicket:{qty:100,ticket:'R-'+i}})
  applyPilot(d,'pilotSample','',i%2,sample(lot),'QA',at)
 }
 for(const [id] of controls)applyPilot(d,'pilotCheck',id,0,{status:'yes',note:'QA'},'QA',at)
 applyPilot(d,'pilotReview','',0,{note:'QA'},'QA',at,opts)
 assert.equal(d.pilot.reviews[0].status,'reviewable');assert.equal(d.pilot.reviews[0].revision,12)
 applyPilot(d,'pilotReview','',0,{note:'QA'},'QA',at,{...opts,revision:12,integrity:{ok:false,message:'QA'}})
 assert.equal(d.pilot.reviews[0].status,'blocked')
})
test('El servidor rechaza revisión obsoleta y no la guarda',async()=>{
 const t=scenario();const a=await t.init();await t.change('pilotStart',start)
 await t.change('pilotReview',{note:'QA'},{revision:a.revision},409)
 assert.equal((await t.send()).data.pilot.reviews.length,0)
})
test('Interfaz piloto sin red local y con servidor disponible; texto externo escapado',()=>{
 const data=seed(),ctx={data,remote:false,server:{users:[],revision:1,engine:'D1'},unit:data.units[0],heading:t=>t,btn:t=>t,primary:t=>t,icon:()=>'',esc:x=>String(x).replaceAll('<','&lt;'),dateTime:x=>x,form:(op,body)=>body}
 assert.match(pilotPage(ctx),/Conexión de empresa requerida/)
 ctx.remote=true
 assert.match(pilotPage(ctx),/Prepara el primer piloto/)
 applyPilot(data,'pilotStart','',0,{responsible:'<script>',method:'Prueba'},'QA','2026-12-21')
 assert.match(pilotPage(ctx),/&lt;script>/)
 assert.equal(pilotPage(ctx).includes('<script>'),false)
 assert.match(pilotDialog('pilotSample','',ctx)[1],/name="lot"/)
})

