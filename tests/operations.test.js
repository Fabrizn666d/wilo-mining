import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed,addLot,day} from '../public/domain.js'
import {applyOperation,ensureOperations,stockBalance,stockList,fleet,operationalSummary,hideOperationalMoney,costRows,durationMinutes} from '../public/operations.js'
import {allows,isVisible} from '../public/navigation.js'
const make=()=>ensureOperations(seed())
const newItem=(u)=>applyOperation(u,'item','',{code:'QA-1',name:'Repuesto QA',group:'Repuestos',measure:'un',minimum:'1'})
const move=(u,op,ref,qty,extra={})=>applyOperation(u,op,'QA-1',{ref,qty,detail:'Registro QA',...extra})
test('Las instalaciones 0.3 conservan sus lotes y se amplían una sola vez',()=>{
 const old=seed()
 const lots=structuredClone(old.units[0].lots)
 ensureOperations(old)
 assert.deepEqual(old.units[0].lots,lots)
 assert.equal(old.units[0].ops.items.length,5)
 newItem(old.units[0])
 ensureOperations(old)
 assert.equal(old.units[0].ops.items.length,6)
 assert.equal(old.units[1].ops.items.length,5)
})
test('Costo medio móvil, salida parcial y agotamiento exacto del saldo',()=>{
 const u=make().units[0]
 newItem(u)
 move(u,'stockIn','QA-I1','10',{unitPrice:'10'})
 move(u,'stockIn','QA-I2','20',{unitPrice:'20'})
 assert.deepEqual(stockBalance(u.ops,'QA-1'),{qty:3000,amount:50000})
 move(u,'stockOut','QA-O1','3')
 assert.deepEqual(stockBalance(u.ops,'QA-1'),{qty:2700,amount:45000})
 move(u,'stockOut','QA-O2','27')
 assert.deepEqual(stockBalance(u.ops,'QA-1'),{qty:0,amount:0})
 assert.equal(stockList(u).find(i=>i.code==='QA-1').low,true)
 const rows=costRows(u).filter(e=>e.ref.startsWith('QA-'))
 assert.equal(rows.reduce((a,e)=>a+e.amount,0),50000)
 assert.ok(rows.every(e=>e.source==='Almacén'))
})
test('Saldo insuficiente, referencias duplicadas, unidades fraccionarias y lotes ajenos se rechazan',()=>{
 const u=make().units[0]
 newItem(u)
 move(u,'stockIn','QA-I1','2',{unitPrice:'25'})
 const snapshot=structuredClone(u)
 assert.throws(()=>move(u,'stockOut','QA-O1','3'),/insuficiente/)
 assert.throws(()=>move(u,'stockOut','QA-I1','1'),/referencia/)
 assert.throws(()=>move(u,'stockOut','QA-O2','0.5'),/enteros/)
 assert.throws(()=>move(u,'stockOut','QA-O3','1',{lot:'VN-051'}),/no pertenece/)
 assert.throws(()=>newItem(u),/código/)
 assert.deepEqual(u,snapshot)
})
test('Horómetros ascendentes, avisos por horas y reinicio preventivo',()=>{
 const u=make().units[0]
 applyOperation(u,'machine','',{code:'EQ-QA',name:'Equipo QA',kind:'Generador',hours:'100',interval:'100'})
 const read=()=>fleet(u).find(e=>e.code==='EQ-QA')
 assert.equal(read().next,20000)
 const meter=(hours,ref)=>applyOperation(u,'meter','EQ-QA',{hours,ref,detail:'Lectura de prueba'})
 meter('195','H-QA1')
 assert.equal(read().status,'Próximo')
 assert.throws(()=>meter('190','H-QA2'),/superar/)
 meter('201','H-QA3')
 assert.equal(read().status,'Servicio vencido')
 applyOperation(u,'serviceEquipment','EQ-QA',{kind:'Correctivo',amount:'20',ref:'S-QA1',detail:'Prueba'})
 assert.equal(read().next,20000)
 applyOperation(u,'serviceEquipment','EQ-QA',{kind:'Preventivo',amount:'125',ref:'S-QA2',detail:'Prueba'})
 assert.equal(read().next,30100)
 assert.equal(read().status,'Al día')
})
test('Costos por periodo y tonelada incorporan consumo, mantenimiento y conceptos directos una vez',()=>{
 const u=make().units[0]
 const initial=operationalSummary(u,7)
 newItem(u)
 move(u,'stockIn','QA-I1','10',{unitPrice:'10'})
 assert.equal(operationalSummary(u,7).total,initial.total)
 move(u,'stockOut','QA-O1','5')
 applyOperation(u,'expense','',{category:'Transporte externo',amount:'200',ref:'QA-EXT',detail:'Flete QA',date:day(),lot:'NA-051'})
 applyOperation(u,'serviceEquipment','EQ-001',{kind:'Preventivo',amount:'100',ref:'QA-MANT',detail:'Servicio QA'})
 const end=operationalSummary(u,7)
 assert.equal(end.total-initial.total,35000)
 assert.equal(end.perTon,Math.round(end.total*100/end.produced))
 assert.throws(()=>applyOperation(u,'expense','',{category:'Combustible',amount:'10',date:day(),ref:'QA-X',detail:'No duplicar'}),/Categoría/)
 assert.throws(()=>applyOperation(u,'expense','',{category:'Servicios',amount:'10',date:'2099-01-01',ref:'QA-X',detail:'Fecha futura'}),/futura/)
})
test('Los perfiles de campo no reciben precios ni costos y las rutas respetan roles',()=>{
 const unit=make().units[0]
 const antes=stockBalance(unit.ops,'INS-001').qty
 hideOperationalMoney(unit)
 assert.equal(stockBalance(unit.ops,'INS-001').qty,antes)
 assert.ok(unit.ops.stock.every(m=>!('amount' in m)&&!('unitPrice' in m)))
 assert.equal(unit.ops.expenses.length,0)
 assert.equal(isVisible('field','costs'),false)
 assert.equal(allows('field','stockIn'),false)
 assert.equal(allows('field','stockOut'),true)
 assert.equal(allows('manager','meter'),false)
})
test('Registro de guardia, duración nocturna e históricos anteriores',()=>{
 const u=make().units[0]
 const lot=addLot(u,{code:'QA-LOT',origin:'Labor',qty:'5',shift:'Noche'})
 assert.equal(lot.shift,'Noche')
 assert.match(lot.guardDay,/^\d{4}-\d{2}-\d{2}$/)
 assert.throws(()=>addLot(u,{code:'QA-MAL',origin:'Labor',qty:'5',shift:'Tarde'}),/Guardia/)
 assert.equal(durationMinutes({start:'2026-12-20T19:00:00',end:'2026-12-21T07:15:00'}),735)
 assert.equal(durationMinutes({start:'2026-12-20T19:00:00',end:null}),null)
})

