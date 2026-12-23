import {ensure,decimal,newWorker,now} from './domain.js'
import {applyOperation,itemGroups,itemUnits} from './operations.js'

export const setupOps=['setupCompany','importBatch','undoImport']
export const setupLabels={setupCompany:'Identidad de empresa',importBatch:'Importación inicial',undoImport:'Importación revertida'}
export const maxCSV=60000
export const importTypes={
 inventory:{label:'Inventario inicial',headers:['codigo','nombre','categoria','unidad','minimo','cantidad','costo_unitario'],example:['INS-101','Filtro de aceite','Repuestos','un','2','10','32,50']},
 staff:{label:'Personal',headers:['nombre','cargo'],example:['Ana Ejemplo','Operadora']}
}
export const csvTemplate=type=>'\uFEFF'+importTypes[type].headers.join(';')+'\r\n'+importTypes[type].example.join(';')+'\r\n'
function parseCSV(raw,type){
 ensure(typeof raw==='string'&&raw.length<=maxCSV,'El CSV debe pesar menos de 60 000 caracteres.')
 const schema=Object.hasOwn(importTypes,type)&&importTypes[type];ensure(schema,'Selecciona un tipo de importación.')
 const source=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim()
 ensure(source,'Adjunta o pega un archivo CSV.')
 const sep=source.split('\n')[0].includes(';')?';':','
 let rows=[],row=[],field='',quoted=false,closed=false
 const finish=()=>{row.push(field.trim());field='';closed=false}
 const next=()=>{finish();if(row.some(Boolean))rows.push(row);row=[]}
 for(let i=0;i<source.length;i++){
  const c=source[i]
  if(quoted){if(c==='"'){if(source[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
  if(c===sep){finish();continue}
  if(c==='\n'){next();continue}
  if(c==='"'&&!field&&!closed){quoted=true;continue}
  ensure(c!=='"'&&!closed,'Hay comillas incorrectas en el CSV.')
  field+=c
 }
 ensure(!quoted,'Hay una celda con comillas sin cerrar.')
 next()
 const header=rows.shift()||[]
 ensure(header.length===schema.headers.length&&header.every((v,i)=>v.toLowerCase()===schema.headers[i]),'Columnas incorrectas. Descarga la plantilla de '+schema.label+'.')
 ensure(rows.length>0&&rows.length<=100,'Incluye entre 1 y 100 filas por importación.')
 return rows
}
const clean=(v,label,max,min=1)=>{const s=String(v??'').trim().replace(/\s+/g,' ');ensure(s.length>=min&&s.length<=max&&!/[\u0000-\u001F\u007F]/.test(s),'Revisa '+label+' ('+min+'–'+max+' caracteres).');return s}
const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export function validateCompany(input){
 const company=clean(input.company,'el nombre comercial',26)
 const legalName=clean(input.legalName,'la razón social',100)
 const ruc=String(input.ruc||'').trim()
 ensure(!ruc||/^\d{11}$/.test(ruc),'El RUC debe contener 11 dígitos o quedar vacío.')
 const units=[0,1].map(i=>({name:clean(input['unit'+i],'el nombre de la unidad',40),location:clean(input['location'+i],'la ubicación de la unidad',60)}))
 ensure(normal(units[0].name)!==normal(units[1].name),'Los nombres de las dos unidades deben ser distintos.')
 return {company,legalName,ruc,units}
}
export function setupCompany(data,input){
 const v=validateCompany(input)
 Object.assign(data,{company:v.company,companyInfo:{legalName:v.legalName,ruc:v.ruc,configured:true}})
 data.units.forEach((u,i)=>Object.assign(u,v.units[i]))
 return v.company
}
// Always stage on a detached copy. No persistence or historical production is generated.
export function inspectImport(data,unitIndex,type,raw){
 const rows=parseCSV(raw,type),schema=importTypes[type],draft=structuredClone(data),u=draft.units[unitIndex]
 ensure(u&&!u.restricted,'Unidad no disponible.')
 const result=[],ids=[],stamp=now()
 for(let i=0;i<rows.length;i++){
  const cells=rows[i],line=i+2
  try{
   ensure(cells.length===schema.headers.length&&cells.every(v=>v.length<=100),'Número de columnas o longitud de celda incorrectos.')
   if(type==='inventory'){
    const [code,name,group,measure,minimum,qty,unitPrice]=cells
    ensure(itemGroups.includes(group),'Categoría no válida. Usa: '+itemGroups.join(', ')+'.')
    ensure(itemUnits.includes(measure),'Unidad no válida. Usa: '+itemUnits.join(', ')+'.')
    const q=decimal(qty,true),cost=decimal(unitPrice,true)
    ensure(cost<=100000000,'Costo unitario fuera de rango.')
    ensure(q===0?cost===0:cost>0,'Con saldo positivo indica un costo mayor que cero. Sin saldo, usa costo 0.')
    const isolated={...u,ops:structuredClone(u.ops)}
    const id=applyOperation(isolated,'item','',{code,name,group,measure,minimum},stamp)
    if(q)applyOperation(isolated,'stockIn',id,{qty,unitPrice,ref:'APERTURA-'+id,detail:'Saldo inicial importado',lot:''},stamp)
    u.ops=isolated.ops;ids.push(id)
   }else{
    const [name,role]=cells
    const p=newWorker({...draft,unit:unitIndex},{name,role});ids.push(p.id)
   }
   result.push({line,cells,error:''})
  }catch(e){result.push({line,cells,error:e.message})}
 }
 return {rows:result,valid:result.every(r=>!r.error),ids,draft}
}
export function applyImport(data,unitIndex,input,revision,actor){
 const {type,csv}=input
 const audit=data.imports||[]
 ensure(audit.length<100,'Se alcanzó el límite de 100 importaciones de esta beta.')
 const review=inspectImport(data,unitIndex,type,csv)
 ensure(review.valid,'Importación rechazada: '+review.rows.filter(r=>r.error).slice(0,3).map(r=>'fila '+r.line+': '+r.error).join(' | '))
 const batch={id:crypto.randomUUID(),type,unit:unitIndex,count:review.ids.length,ids:review.ids,actor,at:now(),revision:revision+1,status:'applied'}
 data.units[unitIndex]=review.draft.units[unitIndex]
 data.imports=[batch,...audit]
 return batch.id
}
export function undoImport(data,unitIndex,id,revision,actor){
 const batch=data.imports?.find(b=>b.id===id)
 ensure(batch&&batch.unit===unitIndex&&batch.status==='applied','Importación no disponible para revertir.')
 ensure(batch.revision===revision,'Hubo cambios posteriores. No se puede revertir automáticamente sin afectar otros registros.')
 const u=data.units[unitIndex],ids=new Set(batch.ids)
 if(batch.type==='inventory'){
  u.ops.items=u.ops.items.filter(i=>!ids.has(i.code))
  u.ops.stock=u.ops.stock.filter(m=>!ids.has(m.item))
 }else{
  const tokens=new Set(u.team.filter(p=>ids.has(p.id)).map(p=>p.token))
  ensure(!u.marks.some(m=>tokens.has(m.token)),'Hay asistencia asociada. No se puede revertir.')
  u.team=u.team.filter(p=>!ids.has(p.id))
 }
 Object.assign(batch,{status:'undone',undoneAt:now(),undoneBy:actor})
 return batch.id
}

