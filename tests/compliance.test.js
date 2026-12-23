import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../public/domain.js'
import {ensureCompliance,applyCase,currentVersion,docStatus,reviewStatus,taskStatus,suggestDue,reportSnapshot,reportStatus,findFile} from '../public/compliance.js'
const stamp='2026-12-21T14:00:00',actor='Administración QA'
const fresh=()=>ensureCompliance(seed('2026-12-21'))
const doc={category:'Declaraciones y cargos',title:'Cargo de prueba',issued:'2026-12-01',expires:'2027-01-10',ref:'QA-01',issuer:'Entidad de prueba',notes:'Prueba'}
const meta={id:'file-qa',name:'cargo.pdf',size:12}
const change=(u,action,id,input,file)=>applyCase(u,action,id,input,actor,stamp,file)
test('Migración agrega expediente por unidad y conserva datos previos y nuevas versiones',()=>{
 const data=seed('2026-12-21'),lots=structuredClone(data.units[0].lots)
 ensureCompliance(data);const u=data.units[0]
 const id=change(u,'docNew','',doc,meta)
 assert.deepEqual(u.lots,lots)
 ensureCompliance(data);assert.equal(currentVersion(u.casebook.docs.find(d=>d.code===id)).file.id,meta.id)
 assert.ok(!data.units[1].casebook.docs.some(d=>d.code===id))
})
test('Fechas e historial de situación se validan antes de registrar',()=>{
 const u=fresh().units[0],b=u.casebook
 assert.throws(()=>change(u,'unitProfile','',{status:'Formalizado',date:'2026-02-30',reference:'QA'}),/fecha/)
 change(u,'unitProfile','',{status:'Por verificar',date:'2026-12-21',reference:'Consulta QA',evidence:'DOC-001'})
 change(u,'unitProfile','',{status:'En formalización o adecuación',date:'2026-12-21',reference:'Prueba manual'})
 assert.equal(b.profile.history.length,2)
 assert.equal(b.profile.history[0].evidence.version,1)
 assert.equal(b.profile.reviewer,actor)
})
test('Documentos conservan revisiones, adjuntos, vencimientos y archivo',()=>{
 const u=fresh().units[0],id=change(u,'docNew','',doc,meta),d=u.casebook.docs.at(-1)
 assert.equal(docStatus(d,'2026-12-21'),'Por vencer')
 assert.equal(docStatus(d,'2027-01-11'),'Fecha vencida')
 change(u,'docReview',id,{version:'1',status:'Revisado',notes:'Revisión interna'})
 change(u,'docRevision',id,{...doc,ref:'QA-02',expires:'2027-12-01'}, {...meta,id:'file-qa-2'})
 assert.equal(reviewStatus(d),'Por revisar')
 assert.equal(d.versions[0].reviews[0].actor,actor)
 assert.equal(d.versions[0].file.id,'file-qa')
 assert.throws(()=>change(u,'docReview',id,{version:'1',status:'Revisado',notes:'Obsoleta'}),/versión/)
 change(u,'docArchive',id,{action:'Archivar',notes:'Reemplazado'})
 assert.equal(docStatus(d),'Archivado')
 assert.throws(()=>change(u,'docRevision',id,doc),/activo/)
 change(u,'docArchive',id,{action:'Restaurar',notes:'QA'})
 assert.equal(d.versions.length,2);assert.equal(d.archiveHistory.length,2)
})
test('Se rechazan documentos y revisiones incompletas sin alterar el expediente',()=>{
 const u=fresh().units[0],n=u.casebook.docs.length
 for(const input of [{...doc,expires:'2026-11-30'},{...doc,issued:'2026-12-22'},{...doc,title:''},{...doc,category:'No válido'}])assert.throws(()=>change(u,'docNew','',input))
 assert.equal(u.casebook.docs.length,n)
 const id=change(u,'docNew','',doc)
 assert.throws(()=>change(u,'docRevision',id,{...doc,notes:''}))
 assert.equal(u.casebook.docs.at(-1).versions.length,1)
})
test('El cálculo orientativo empieza al día siguiente y admite exclusiones explícitas',()=>{
 assert.equal(suggestDue('2026-12-18','2','Calendario'),'2026-12-20')
 assert.equal(suggestDue('2026-12-18','2','Hábiles','2026-12-21'),'2026-12-23')
 assert.throws(()=>suggestDue('2026-12-18','366','Hábiles'))
 assert.throws(()=>suggestDue('2026-12-18','2','Hábiles','2026-02-30'))
})
test('La agenda registra fechas anteriores y exige sustento al cerrar notificaciones',()=>{
 const u=fresh().units[0]
 const id=change(u,'taskNew','',{kind:'Notificación recibida',title:'QA',start:'2026-12-01',due:'2026-12-20',source:'Notificación de prueba',responsible:'QA'})
 const t=u.casebook.tasks.at(-1)
 assert.equal(taskStatus(t,'2026-12-21'),'Vencida')
 assert.throws(()=>change(u,'taskUpdate',id,{status:'Cerrada',notes:'QA',due:'2026-12-22'}),/Vincula/)
 change(u,'taskUpdate',id,{status:'Cerrada',notes:'QA',due:'2026-12-22',evidence:'DOC-001'})
 assert.equal(taskStatus(t,'2026-12-21'),'Cerrada')
 assert.equal(t.updates[0].previousDue,'2026-12-20')
})
test('Los reportes separan cortes de producción, despacho, recepción y conservan su fotografía',()=>{
 const u=fresh().units[0]
 u.lots=[{code:'QA',origin:'Sur',qty:2000,at:'2026-11-30T23:00',guardDay:'2026-11-30',out:{at:'2026-12-01T08:00',guide:'G-1'},inTicket:{at:'2026-12-02T08:00',qty:1955,ticket:'B-1'}}]
 const id=change(u,'reportNew','',{kind:'ESTAMIN · preparación',month:'2026-12'})
 const r=u.casebook.reports.at(-1)
 assert.equal(r.code,id);assert.equal(r.period.to,'2026-12-31')
 assert.deepEqual([r.snapshot.produced,r.snapshot.dispatched,r.snapshot.received],[0,2000,1955])
 u.lots[0].inTicket.qty=2000
 assert.equal(r.snapshot.received,1955)
 assert.equal(reportSnapshot(u,r.period).received,2000)
 assert.throws(()=>change(u,'reportNew','',{kind:'Producción mensual',month:'2026-13'}))
})
test('La constancia requiere revisión, versión adjunta y fecha no futura',()=>{
 const u=fresh().units[0],id=change(u,'reportNew','',{kind:'DAC · preparación',year:'2026'})
 const r=u.casebook.reports.at(-1),docId=change(u,'docNew','',doc,meta)
 const cargo={evidence:docId,date:'2026-12-20',ref:'CARGO-QA',notes:'Registro manual'}
 assert.throws(()=>change(u,'reportReceipt',id,cargo),/Revisa/)
 change(u,'reportReview',id,{status:'Revisado',notes:'QA'})
 assert.throws(()=>change(u,'reportReceipt',id,{...cargo,evidence:'DOC-001'}),/adjunto/)
 assert.throws(()=>change(u,'reportReceipt',id,{...cargo,date:'2026-12-22'}),/futura/)
 change(u,'reportReceipt',id,cargo)
 assert.equal(reportStatus(r),'Constancia registrada')
 assert.equal(r.receipts[0].evidence.version,1)
 assert.throws(()=>change(u,'reportReview',id,{status:'Borrador',notes:'QA'}))
})
test('Los adjuntos se consultan por unidad y perfil incluso en versiones anteriores',()=>{
 const data=fresh(),u=data.units[0],id=change(u,'docNew','',doc,meta)
 change(u,'docRevision',id,doc,{...meta,id:'next-file'})
 assert.equal(findFile(data,{role:'manager',scope:'0'},meta.id).id,meta.id)
 assert.equal(findFile(data,{role:'manager',scope:'1'},meta.id),null)
 assert.equal(findFile(data,{role:'field',scope:'all'},meta.id),null)
 assert.equal(findFile(data,{role:'admin',scope:'all'},'missing'),null)
})

