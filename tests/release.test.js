import test from 'node:test'
import assert from 'node:assert/strict'
import {releaseSummary,supportReport,RELEASE,STATE_LIMIT} from '../public/release.js'
import {seed,emptySeed,stage} from '../public/domain.js'
import {ensureOperations} from '../public/operations.js'
import {ensureCompliance} from '../public/compliance.js'
import {applyPilot,controls} from '../public/pilot.js'
import {localDB,localBucket} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
import {allows,isVisible} from '../public/navigation.js'
import {releasePage} from '../public/release-ui.js'
import {secretLine} from '../server/maintenance.js'
const at='2026-12-21T12:00:00.000Z'
const own={id:'one',name:'NOMBRE-PRIVADO-QA',email:'secret-owner@example.test',subject:'subject-hidden',secret:'clave-hash-privado',role:'admin',scope:'all',enabled:true,owner:true}
const field={id:'two',name:'Campo QA',email:'secret-field@example.test',subject:'field-hidden',role:'field',scope:'all',enabled:true}
const make=(data,revision=12)=>({revision,state:{data:ensureCompliance(ensureOperations(data)),users:[structuredClone(own),structuredClone(field)],events:[]}})
function ready(){
 const record=make(emptySeed()),d=record.state.data
 d.company='EMPRESA-PRIVADA-QA'
 d.companyInfo={configured:true}
 applyPilot(d,'pilotStart','',0,{responsible:'NOMBRE-PRIVADO-QA',method:'QA'},'QA',at)
 for(let i=0;i<10;i++){
  const unit=i%2,code='PRIVADO-'+i
  d.units[unit].lots.push({code,qty:100,out:{guide:'G-'+i},inTicket:{ticket:'T-'+i,qty:100},events:[],payments:[]})
  applyPilot(d,'pilotSample','',unit,{lot:code,before:'12',after:'6',sync:'0',support:'0',match:'yes',note:'PRIVADO-QA'},'QA',at)
 }
 for(const [id] of controls)applyPilot(d,'pilotCheck',id,0,{status:'yes',note:'PRIVADO-QA'},'QA',at)
 applyPilot(d,'pilotReview','',0,{note:'PRIVADO-QA'},'QA',at,{users:record.state.users,engine:'PostgreSQL',revision:11,integrity:{ok:true,files:0,message:'QA'}})
 return record
}
const receipt=(revision=12,finishedAt='2026-12-21T11:59:00.000Z',status='verified')=>({status,finishedAt,revision,bytes:45000,issueCount:0})
test('Centro de operación diferencia modo de demostración y empresa; cuotas exactas',()=>{
 const r=make(seed()),s=releaseSummary(r,'D1',null,at)
 assert.equal(s.version,RELEASE);assert.equal(s.status,'demo');assert.equal(s.storage.used,new TextEncoder().encode(JSON.stringify(r.state)).length)
 assert.equal(s.storage.limit,STATE_LIMIT);assert.equal(s.checks.length,6);assert.equal(s.maintenance.available,false)
 const empty=releaseSummary(make(emptySeed()),'PostgreSQL',{available:true},at)
 assert.equal(empty.status,'pending')
 assert.equal(empty.counts.lots,0)
 assert.equal(empty.checks.find(c=>c.key==='identity').ok,false)
})
test('Aprobación solamente para revisión humana, con copia completa de la revisión vigente',()=>{
 const r=ready(),backup=receipt(),maintenance={available:true,latest:backup,lastGood:backup}
 const s=releaseSummary(r,'PostgreSQL',maintenance,at)
 assert.equal(s.status,'review');assert.ok(s.checks.every(c=>c.ok))
 assert.equal(releaseSummary(r,'D1',maintenance,at).status,'demo')
 assert.equal(releaseSummary(r,'PostgreSQL',{available:true,latest:receipt(11),lastGood:receipt(11)},at).status,'pending')
 assert.equal(releaseSummary(r,'PostgreSQL',{available:true,latest:receipt(12,at,'failed'),lastGood:backup},at).status,'pending')
 assert.equal(releaseSummary(r,'PostgreSQL',{available:true,latest:receipt(12,'2026-12-19T12:00:00Z'),lastGood:receipt(12,'2026-12-19T12:00:00Z')},at).status,'pending')
 assert.equal(releaseSummary({...r,revision:13},'PostgreSQL',maintenance,at).status,'pending')
})
test('Umbral preventivo real y detección de metadatos documentales inválidos',()=>{
 const r=ready();r.state.data.logo='x'.repeat(Math.ceil(STATE_LIMIT*.82))
 const s=releaseSummary(r,'PostgreSQL',null,at)
 assert.ok(s.storage.warning);assert.equal(s.checks.find(c=>c.key==='capacity').ok,false)
 r.state.data.units[0].casebook.docs.push({versions:[{file:{id:'inválido',size:20,digest:'x'}}]})
 const b=releaseSummary(r,'PostgreSQL',null,at);assert.equal(b.web,null);assert.equal(b.checks.find(c=>c.key==='capacity').ok,false)
})
test('Diagnóstico de soporte no incluye nombres, RUC, datos de lotes, contraseñas o rutas',()=>{
 const record=ready();record.state.data.companyInfo.ruc='RUC-PRUEBA'
 const backup={...receipt(),path:'/secreto/privado.wmbak',phrase:'clave-ficticia'}
 const r=releaseSummary(record,'PostgreSQL',{available:true,latest:backup,lastGood:backup},at)
 const text=JSON.stringify(supportReport(r))
 for(const hidden of ['PRIVADO','secret-owner','secret-field','subject-hidden','field-hidden','clave-hash','RUC-PRUEBA','/secreto/','clave-ficticia'])assert.ok(!text.includes(hidden),hidden)
 assert.equal(JSON.parse(text).counts.lots,10)
})
test('API D1: solamente Administración recibe diagnóstico; conserva versión de registros',async()=>{
 const env={DB:localDB(),BUCKET:localBucket()}
 const send=async(who,cmd=null,expected=200)=>{
  const req=new Request('https://test.local/api/'+(cmd?'change':'state'),{method:cmd?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3','oai-authenticated-user-id':who,'oai-authenticated-user-email':who+'@example.test'},body:cmd?JSON.stringify(cmd):undefined})
  const response=await hosted(req,env),body=await response.json();assert.equal(response.status,expected,body.error);return body
 }
 let a=await send('owner')
 assert.equal(a.release.version,'1.0.0');assert.equal(a.release.revision,a.revision);assert.equal(a.release.status,'demo')
 for(const role of ['field','manager']){
  a=await send('owner',{op:'member',unit:0,revision:a.revision,input:{name:'Cuenta '+role,email:role+'@example.test',role,scope:'all'}})
  const b=await send(role);assert.equal(b.release,undefined);assert.equal(isVisible(role,'release'),false);assert.equal(allows(role,'releaseReport'),false)
  a=await send('owner')
 }
 assert.equal(isVisible('admin','release'),true);assert.equal(allows('admin','releaseReport'),true)
 const b=await send('owner');assert.equal(b.revision,a.revision)
})
test('Interfaz 1.0: diagnóstico de la demo sin certificación, y ausencia de estado local',()=>{
 const record=make(seed()),summary=releaseSummary(record,'D1',null,at)
 const ctx={remote:true,server:{release:summary},data:record.state.data,heading:t=>t,btn:t=>t,primary:t=>t,icon:()=>'',esc:x=>String(x)}
 const html=releasePage(ctx);assert.match(html,/Demostración privada/);assert.match(html,/Informe técnico/);assert.match(html,/no envía declaraciones/)
 ctx.remote=false;assert.match(releasePage(ctx),/Diagnóstico del servidor requerido/)
})
test('Frases de mantenimiento por una sola línea; rechaza entradas vacías y de longitud inválida',()=>{
 assert.equal(secretLine('1234567890123456\n'),'1234567890123456')
 for(const value of ['123','q'.repeat(129),'1234567890\nabcdefgh','0123456789012345\0'])assert.throws(()=>secretLine(value))
})

