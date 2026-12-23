import {day,now,shiftDay,decimal,ensure,guardDate} from './domain.js'

export const itemUnits=['gal','L','kg','un','m','par']
export const itemGroups=['Combustible','Repuestos','Protección personal','Herramientas','Otros']
export const equipmentKinds=['Cargador frontal','Volquete','Excavadora','Compresora','Generador','Perforadora','Otros']
export const expenseKinds=['Transporte externo','Servicios','Mano de obra','Energía','Otros']
export const adminOps=['item','stockIn','machine','serviceEquipment','expense']
export const fieldOps=['stockOut','meter']
export const operations=[...adminOps,...fieldOps]
export const opsLabels={item:'Alta de artículo',stockIn:'Entrada de almacén',stockOut:'Consumo de almacén',machine:'Alta de equipo',meter:'Lectura de horómetro',serviceEquipment:'Mantenimiento registrado',expense:'Costo directo'}
const clean=(s,label,len=80)=>{s=String(s??'').trim().replace(/\s+/g,' ');ensure(s&&s.length<=len,'Completa '+label+' (máx. '+len+' caracteres).');return s}
const code=s=>{s=clean(s,'el código',20).toUpperCase();ensure(/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(s),'Usa letras, números y guiones en el código.');return s}
const choice=(collection,value,msg)=>{ensure(collection.includes(value),msg);return value}
const value=(s,allowZero=false)=>{const n=decimal(s,allowZero);ensure(n<=100000000,'El valor individual supera el límite de la beta.');return n}
const roundedRatio=(a,b,d)=>Number((BigInt(a)*BigInt(b)+BigInt(d)/2n)/BigInt(d))
const ref=s=>clean(s,'la referencia',60).toUpperCase()
const uniqueRef=(rows,r)=>ensure(!rows.some(v=>v.ref===r),'Esta referencia ya fue registrada.')
const lotRef=(u,s)=>{const r=String(s||'').trim().toUpperCase();ensure(!r||u.lots.some(l=>l.code===r),'El lote no pertenece a esta unidad.');return r}
const date=(s,today=day())=>{ensure(/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s<=today,'Revisa la fecha. No puede ser futura.');return s}

function base(unit){
 // Catálogos y movimientos sintéticos para las instalaciones de demostración existentes.
 const stamp=(unit.lots[0]?.at?.slice(0,10)||day())+'T06:00:00',north=unit.name.includes('Norte')
 const items=[
  {code:'INS-001',name:'Diésel B5',group:'Combustible',measure:'gal',minimum:5000},
  {code:'INS-002',name:'Aceite hidráulico ISO 46',group:'Repuestos',measure:'L',minimum:2000},
  {code:'INS-003',name:'Filtro de combustible',group:'Repuestos',measure:'un',minimum:400},
  {code:'INS-004',name:'Casco de seguridad',group:'Protección personal',measure:'un',minimum:800},
  {code:'INS-005',name:'Guantes de protección',group:'Protección personal',measure:'par',minimum:1000}
 ]
 const stock=items.flatMap((i,k)=>{
  const qty=[north?22000:38000,6000,800,2400,3000][k]
  const unitPrice=[1590,2450,8500,4200,1250][k],used=[north?5000:9000,1500,500,400,800][k]
  return [{item:i.code,kind:'in',qty,unitPrice,amount:Math.round(qty*unitPrice/100),ref:'INI-'+i.code,at:stamp,detail:'Saldo inicial de ejemplo',lot:''},
  {item:i.code,kind:'out',qty:used,amount:Math.round(used*unitPrice/100),ref:'CON-'+i.code,at:stamp.slice(0,11)+'07:30:00',detail:'Consumo de ejemplo',lot:''}]
 })
 const equipment=[
  {code:'EQ-001',name:'Cargador frontal 01',kind:'Cargador frontal',start:186000,interval:25000},
  {code:'EQ-002',name:'Volquete 02',kind:'Volquete',start:92000,interval:20000},
  {code:'EQ-003',name:'Compresora 01',kind:'Compresora',start:48000,interval:10000}]
 const meters=equipment.map((e,k)=>({machine:e.code,hours:e.start+[16300,19200,3800][k],ref:'H-'+e.code,at:stamp.slice(0,11)+'08:00:00',detail:'Lectura de ejemplo'}))
 return {items,stock,equipment,meters,services:[],expenses:[{category:'Transporte externo',amount:north?78000:125000,ref:'G-001',detail:'Flete de ejemplo',lot:'',date:stamp.slice(0,10),at:stamp}]}
}
export function ensureOperations(data){
 for(const unit of data.units)if(!unit.restricted&&!unit.ops)unit.ops=base(unit)
 return data
}
export function stockBalance(ops,id){
 let qty=0,amount=0
 for(const m of ops.stock)if(m.item===id){const sign=m.kind==='in'?1:-1;qty+=sign*m.qty;amount+=sign*(m.amount||0)}
 return {qty,amount}
}
export function stockList(unit){
 return unit.ops.items.map(item=>{const {qty,amount}=stockBalance(unit.ops,item.code);return {...item,qty,amount,low:qty<=item.minimum}})
}
export function equipmentState(ops,e){
 const meters=ops.meters.filter(m=>m.machine===e.code)
 const services=ops.services.filter(m=>m.machine===e.code)
 const hours=meters.at(-1)?.hours??e.start
 const last=services.filter(m=>m.kind==='Preventivo').at(-1)?.hours??e.start
 const next=last+e.interval
 return {...e,hours,next,left:next-hours,status:hours>=next?'Servicio vencido':next-hours<=Math.max(100,Math.min(2500,e.interval*.1))?'Próximo':'Al día'}
}
export function fleet(unit){return unit.ops.equipment.map(e=>equipmentState(unit.ops,e))}
export function costRows(unit){
 const {stock,items,services,expenses}=unit.ops
 return [...stock.filter(m=>m.kind==='out').map(m=>({category:items.find(i=>i.code===m.item).group==='Combustible'?'Combustible':'Consumo de almacén',source:'Almacén',amount:m.amount,ref:m.ref,date:m.at.slice(0,10),detail:m.detail,lot:m.lot})),
 ...services.map(m=>({category:'Mantenimiento',source:'Maquinaria',amount:m.amount,ref:m.ref,detail:m.machine+' · '+m.detail,date:m.at.slice(0,10),lot:''})),
 ...expenses.map(m=>({...m,source:'Costo directo'}))].sort((a,b)=>b.date.localeCompare(a.date))
}
export function operationalSummary(unit,days=7,today=day()){
 const from=shiftDay(today,1-days),within=s=>s>=from&&s<=today
 const stock=stockList(unit),machines=fleet(unit),expenses=costRows(unit).filter(e=>within(e.date))
 const produced=unit.lots.filter(l=>within(l.guardDay||l.at.slice(0,10))).reduce((a,l)=>a+l.qty,0)
 const total=expenses.reduce((a,e)=>a+(e.amount||0),0)
 const byGroup=Object.entries(expenses.reduce((a,e)=>{a[e.category]=(a[e.category]||0)+(e.amount||0);return a},Object.create(null))).sort((a,b)=>b[1]-a[1])
 return {stock,machines,expenses,produced,total,perTon:produced?roundedRatio(total,100,produced):null,byGroup}
}
export function applyOperation(unit,op,id,input,stamp=now()){
 const o=unit.ops
 switch(op){
 case 'item':{
  const c=code(input.code)
  ensure(!o.items.some(i=>i.code===c),'Ya existe ese código de artículo.')
  const measure=choice(itemUnits,input.measure,'Unidad incorrecta.'),minimum=value(input.minimum,true)
  ensure(!['un','par'].includes(measure)||minimum%100===0,'El mínimo debe ser entero para unidades y pares.')
  o.items.push({code:c,name:clean(input.name,'el nombre'),group:choice(itemGroups,input.group,'Categoría incorrecta.'),measure,minimum})
  return c
 }
 case 'stockIn':case 'stockOut':{
  const item=o.items.find(i=>i.code===id)
  ensure(item,'Elige un artículo de esta unidad.')
  const qty=value(input.qty),r=ref(input.ref),detail=clean(input.detail,'el motivo'),lot=lotRef(unit,input.lot)
  if(item.measure==='un'||item.measure==='par')ensure(qty%100===0,'Registra unidades o pares enteros.')
  uniqueRef(o.stock,r)
  const b=stockBalance(o,id),incoming=op==='stockIn'
  ensure(incoming||qty<=b.qty,'Stock insuficiente. Revisa el saldo disponible.')
  const unitPrice=incoming?value(input.unitPrice):null
  const amount=incoming?roundedRatio(qty,unitPrice,100):roundedRatio(b.amount,qty,b.qty)
  ensure(!incoming||amount>0,'El importe de la entrada debe ser mayor que cero.')
  ensure(Number.isSafeInteger(amount)&&amount<=10000000000&&Number.isSafeInteger(b.amount+amount),'Importe fuera de rango para la beta.')
  o.stock.push({item:id,kind:incoming?'in':'out',qty,amount,...(incoming?{unitPrice}:{}),ref:r,detail,lot,at:stamp})
  return r
 }
 case 'machine':{
  const c=code(input.code)
  ensure(!o.equipment.some(i=>i.code===c),'Ya existe ese código de equipo.')
  o.equipment.push({code:c,name:clean(input.name,'el nombre'),kind:choice(equipmentKinds,input.kind,'Tipo de equipo incorrecto.'),start:value(input.hours,true),interval:value(input.interval)})
  return c
 }
 case 'meter':{
  const e=o.equipment.find(e=>e.code===id)
  ensure(e,'Equipo desconocido.')
  const s=equipmentState(o,e),hours=value(input.hours),r=ref(input.ref),detail=clean(input.detail,'la observación')
  ensure(hours>s.hours,'La nueva lectura debe superar la anterior.')
  uniqueRef(o.meters,r)
  o.meters.push({machine:id,hours,ref:r,detail,at:stamp})
  return r
 }
 case 'serviceEquipment':{
  const e=o.equipment.find(e=>e.code===id)
  ensure(e,'Equipo desconocido.')
  const kind=choice(['Preventivo','Correctivo'],input.kind,'Tipo de mantenimiento incorrecto.'),s=equipmentState(o,e),r=ref(input.ref)
  const amount=value(input.amount,true),detail=clean(input.detail,'el trabajo realizado')
  uniqueRef(o.services,r)
  o.services.push({machine:id,kind,hours:s.hours,amount,detail,ref:r,at:stamp})
  return r
 }
 case 'expense':{
  const r=ref(input.ref)
  uniqueRef(o.expenses,r)
  o.expenses.push({category:choice(expenseKinds,input.category,'Categoría no admitida.'),amount:value(input.amount),date:date(input.date,stamp.slice(0,10)),detail:clean(input.detail,'el concepto'),lot:lotRef(unit,input.lot),ref:r,at:stamp})
  return r
 }
 }
 throw Error('Operación desconocida.')
}
export function hideOperationalMoney(unit){
 if(!unit.ops)return
 unit.ops.expenses=[]
 for(const m of unit.ops.stock){delete m.amount;delete m.unitPrice}
 for(const m of unit.ops.services)delete m.amount
}
export function durationMinutes(m){
 if(!m?.end)return null
 return Math.max(0,Math.round((Date.parse(m.end+'Z')-Date.parse(m.start+'Z'))/60000))
}

