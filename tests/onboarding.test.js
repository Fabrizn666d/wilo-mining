import test from 'node:test'
import assert from 'node:assert/strict'
import {emptySeed,seed} from '../public/domain.js'
import {ensureOperations,stockBalance} from '../public/operations.js'
import {ensureCompliance} from '../public/compliance.js'
import {inspectImport,applyImport,undoImport,setupCompany,csvTemplate} from '../public/onboarding.js'
import {isVisible,allows} from '../public/navigation.js'
import {bootstrap,service} from '../server/service.js'
import {localDB} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
const inventory='codigo;nombre;categoria;unidad;minimo;cantidad;costo_unitario\n'
const row='INS-101;Filtro;Repuestos;un;2;10;32,50'
const staff='nombre;cargo\n'
const identity={company:'Minera Ejemplo',legalName:'Minera Ejemplo SAC',ruc:'12345678901',unit0:'Lavadero 1',unit1:'Tajo 2',location0:'Ica',location1:'Arequipa'}
test('Instalación limpia no hereda ni genera datos ficticios al normalizar',()=>{
 const d=ensureCompliance(ensureOperations(emptySeed()))
 for(const u of d.units){
  assert.deepEqual([u.lots,u.team,u.marks],[[],[],[]])
  assert.ok(Object.values(u.ops).every(a=>!a.length))
  assert.equal(u.casebook.docs.length+u.casebook.tasks.length+u.casebook.reports.length,0)
 }
 const previous=structuredClone(d.units)
 setupCompany(d,identity);assert.equal(d.companyInfo.ruc,identity.ruc)
 assert.equal(d.units[0].name,'Lavadero 1')
 assert.deepEqual(d.units[0].ops,previous[0].ops)
 assert.throws(()=>setupCompany(d,{...identity,unit1:'lavadero 1'}),/distintos/)
 assert.throws(()=>setupCompany(d,{...identity,ruc:'12'}),/11 dígitos/)
})
test('Validación de CSV UTF-8, comillas, decimales, 100 filas y encabezados',()=>{
 const d=emptySeed()
 const good=inspectImport(d,0,'inventory',csvTemplate('inventory'));assert.ok(good.valid)
 assert.equal(good.draft.units[0].ops.stock[0].amount,32500)
 assert.equal(d.units[0].ops.items.length,0)
 const csv=inventory+'INS-101;"Filtro; 10 mm";Repuestos;un;2;10;32,50'
 assert.equal(inspectImport(d,0,'inventory',csv).draft.units[0].ops.items[0].name,'Filtro; 10 mm')
 const comma='codigo,nombre,categoria,unidad,minimo,cantidad,costo_unitario\nI01,"Filtro, A",Otros,un,0,3,5.00'
 assert.ok(inspectImport(d,0,'inventory',comma).valid)
 assert.throws(()=>inspectImport(d,0,'inventory','otros;campos\n1;2'),/Columnas/)
 assert.throws(()=>inspectImport(d,0,'inventory',inventory+row+'\n'+Array(100).fill(row).join('\n')),/100 filas/)
 assert.throws(()=>inspectImport(d,0,'inventory',inventory+'"sin cierre'),/comillas/)
})
test('Importación atómica: error o duplicado impide cualquier alta',()=>{
 const d=emptySeed(),before=structuredClone(d)
 const raw=inventory+row+'\n'+row+'\nINS-102;Otro;Otros;un;2;1,5;10'
 const review=inspectImport(d,0,'inventory',raw)
 assert.deepEqual(review.rows.map(r=>!!r.error),[false,true,true])
 assert.throws(()=>applyImport(d,0,{type:'inventory',csv:raw},1,'Ana'),/fila 3/)
 assert.deepEqual(d,before)
 assert.throws(()=>applyImport(d,0,{type:'staff',csv:staff+'Ana Ejemplo;Operadora\nÁna ejemplo;Operador'},1,'Ana'),/duplicado|Ya existe/)
})
test('Saldo inicial por unidad, idempotencia por código y reversión auditada',()=>{
 const d=emptySeed();const id=applyImport(d,1,{type:'inventory',csv:inventory+row},1,'Ana')
 assert.equal(d.units[0].ops.items.length,0)
 assert.deepEqual(stockBalance(d.units[1].ops,'INS-101'),{qty:1000,amount:32500})
 assert.throws(()=>applyImport(d,1,{type:'inventory',csv:inventory+row},2,'Ana'),/Ya existe/)
 assert.throws(()=>undoImport(d,0,id,2,'Ana'),/no disponible/)
 assert.throws(()=>undoImport(d,1,id,3,'Ana'),/posteriores/)
 undoImport(d,1,id,2,'Ana')
 assert.equal(d.units[1].ops.items.length+d.units[1].ops.stock.length,0)
 assert.equal(d.imports[0].status,'undone')
 assert.throws(()=>undoImport(d,1,id,3,'Ana'),/no disponible/)
})
test('Personal importado recibe códigos y credenciales únicas; reversión no afecta plantilla previa',()=>{
 const d=ensureOperations(ensureCompliance(seed())),before=structuredClone(d.units[0].team)
 const id=applyImport(d,0,{type:'staff',csv:staff+'Ana Ejemplo;Operadora\nJuan Ejemplo;Ingeniero'},1,'Ana')
 const people=d.units.flatMap(u=>u.team)
 assert.equal(new Set(people.map(p=>p.token)).size,people.length)
 assert.equal(new Set(people.map(p=>p.id)).size,people.length)
 undoImport(d,0,id,2,'Ana')
 assert.deepEqual(d.units[0].team,before)
})
test('Implementación exclusiva de administración',()=>{
 for(const role of ['field','manager']){
  assert.equal(isVisible(role,'onboarding'),false)
  for(const op of ['setupCompany','importBatch','undoImport'])assert.equal(allows(role,op),false)
 }
 assert.equal(isVisible('admin','onboarding'),true)
})
test('Bootstrap limpio es no destructivo y las operaciones persisten por revisión',async()=>{
 let record
 const store={engine:'PostgreSQL',async insert(state){record??={state,revision:1}},async read(){return structuredClone(record)},async save(r){if(r.revision!==record.revision)return false;record={revision:r.revision+1,state:structuredClone(r.state)};return true}}
 const owner={subject:'owner',email:'owner@example.test',name:'Ana'}
 await bootstrap(store,owner,'empty')
 let p=await service(store,owner,{op:'setupCompany',revision:1,unit:0,input:identity})
 assert.equal(p.data.company,'Minera Ejemplo')
 p=await service(store,owner,{op:'importBatch',revision:2,unit:0,input:{type:'inventory',csv:inventory+row}})
 assert.equal(p.data.units[0].ops.items.length,1)
 await bootstrap(store,owner,'demo')
 assert.equal((await store.read()).state.data.company,'Minera Ejemplo')
 assert.equal((await store.read()).state.data.units[0].ops.items.length,1)
})
test('API: importación inválida no cambia revisión, roles denegados, conflicto y reversión',async()=>{
 const env={DB:localDB()}
 const call=async (who,cmd,status=200)=>{
  const headers={'content-type':'application/json','x-wilo':'3','origin':'https://test.local','oai-authenticated-user-id':who,'oai-authenticated-user-email':who+'@example.test'}
  const response=await hosted(new Request('https://test.local/api/'+(cmd?'change':'state'),{headers,method:cmd?'POST':'GET',body:cmd?JSON.stringify(cmd):undefined}),env)
  const body=await response.json()
  assert.equal(response.status,status,body.error);return body
 }
 const command=(revision,op,input,extra={})=>({revision,op,input,unit:0,...extra})
 const a=await call('owner')
 await call('owner',command(a.revision,'member',{name:'Campo',email:'field@example.test',role:'field',scope:'0'}))
 const f=await call('field');assert.equal(f.data.imports,undefined)
 const before=await call('owner')
 await call('field',command(f.revision,'importBatch',{type:'inventory',csv:inventory+row}),403)
 await call('owner',command(before.revision,'importBatch',{type:'inventory',csv:inventory+row+'\n'+row}),422)
 assert.equal((await call('owner')).revision,before.revision)
 const cmd=command(before.revision,'importBatch',{type:'inventory',csv:inventory+row})
 const applied=await call('owner',cmd)
 await call('owner',cmd,409)
 assert.equal((await call('field')).data.imports,undefined)
 const undone=await call('owner',command(applied.revision,'undoImport',{}, {id:applied.result}))
 assert.equal(undone.data.imports[0].status,'undone')
 assert.equal(undone.data.units[0].ops.items.length,before.data.units[0].ops.items.length)
})

