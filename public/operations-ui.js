import {itemUnits,itemGroups,equipmentKinds,expenseKinds,operationalSummary,stockList,fleet,durationMinutes} from './operations.js'
import {day} from './domain.js'

export const opPages=['warehouse','fleet','costs']
const textMatch=(a,b)=>String(a).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(String(b||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim())
const statusClass=s=>s==='Servicio vencido'||s==='Stock bajo'?'danger':s==='Próximo'?'watch':'fine'
const status=(s)=>`<span class="opStatus ${statusClass(s)}"><i></i>${s}</span>`
const measure=(c,v,unit)=>c.num(v)+' '+unit
const count=(c,label,value,detail,i,action='')=>`<${action?'button':'div'} class="card opKpi" ${action?'data-do="'+action+'"':''}><div class="opKpiTop"><span class="opKpiIcon">${c.icon(i,20)}</span><span>${c.esc(label)}</span></div><div class="opValue">${c.esc(value)}</div><small>${c.esc(detail)}</small></${action?'button':'div'}>`
const mkpi=(c,items)=>'<div class="opKpis">'+items.map(a=>count(c,...a)).join('')+'</div>'
function table(c,heads,rows){
 if(!rows.length)return c.empty('No hay registros para esta selección.')
 return `<div class="tablewrap opTable"><table><thead><tr>${heads.map(h=>'<th>'+c.esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(cells=>'<tr>'+cells.map((cell,i)=>'<td data-label="'+c.esc(heads[i])+'">'+(typeof cell==='object'?cell.html:c.esc(cell))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
}
const html=s=>({html:s})
const title=(c,h,content,extra='')=>c.panel('<div class="sectiontitle"><h2>'+c.esc(h)+'</h2>'+extra+'</div>'+content,'opPanel')
function inputSearch(c,placeholder,page){
 const states=page==='warehouse'?['Disponible','Stock bajo']:page==='fleet'?['Pendientes','Al día','Próximo','Servicio vencido']:['Combustible','Consumo de almacén','Mantenimiento',...expenseKinds]
 const filter=`<div class="picker">${c.icon('ListFilter',18)}<select id="ops-state" aria-label="${page==='costs'?'Categoría':'Estado'}"><option value="">${page==='costs'?'Todas las categorías':'Todos los estados'}</option>${states.map(s=>`<option value="${c.esc(s)}" ${c.filter===s?'selected':''}>${c.esc(s)}</option>`).join('')}</select>${c.icon('ChevronDown',16)}</div>`
 return `<div class="listcontrols opSearch"><label class="inputsearch">${c.icon('Search',18)}<input id="ops-filter" type="search" aria-label="Buscar en esta sección" placeholder="${c.esc(placeholder)}" value="${c.esc(c.query)}"></label>${filter}</div>`
}
function select(c,label,name,values,selected=''){
 const choices=values.map(v=>Array.isArray(v)?v:[v,v])
 return `<label class="field"><span>${c.esc(label)}</span><select name="${name}">${choices.map(([v,t])=>`<option value="${c.esc(v)}" ${v===selected?'selected':''}>${c.esc(t)}</option>`).join('')}</select></label>`
}
const lotsChoice=c=>select(c,'Lote asociado (opcional)','lot',[['','Costo general de la unidad'],...c.unit.lots.slice(0,100).map(l=>[l.code,l.code+' · '+l.origin])])
const amount=(c,label,name,defaultValue='')=>c.field(label,name,'0,00','text',defaultValue,'inputmode="decimal" autocomplete="off"')
const actionButtons=(c,id,kind)=>{
 if(c.role==='manager')return ''
 if(kind==='stock')return '<div class="opBtns">'+(c.role==='admin'?c.btn('Entrada','stockIn:'+id,'Plus'):'')+c.primary('Salida','stockOut:'+id,'ArrowUpRight')+'</div>'
 return '<div class="opBtns">'+(c.role==='admin'?c.btn('Mantenimiento','serviceEquipment:'+id,'Settings'):'')+c.primary('Registrar horas','meter:'+id,'Clock3')+'</div>'
}
function stockRows(c){
 return stockList(c.unit).filter(x=>(!c.filter||(x.low?'Stock bajo':'Disponible')===c.filter)&&textMatch(x.code+' '+x.name+' '+x.group,c.query))
}
function machineRows(c){return fleet(c.unit).filter(x=>(!c.filter||(c.filter==='Pendientes'?x.status!=='Al día':x.status===c.filter))&&textMatch(x.code+' '+x.name+' '+x.kind,c.query))}
function expenseRows(c){return operationalSummary(c.unit,c.range).expenses.filter(x=>(!c.filter||x.category===c.filter)&&textMatch(x.category+' '+x.ref+' '+x.detail+' '+x.lot,c.query))}
export function catalogContent(page,c){
 if(page==='warehouse'){
  const heads=['Artículo','Categoría','Disponible','Mínimo','Estado',...(c.money?['Valor de stock']:[])]
  return table(c,heads,stockRows(c).map(x=>[html(c.btn(x.name,'itemDetail:'+x.code,'Layers','tlink')+'<small>'+c.esc(x.code)+'</small>'),x.group,html('<b>'+measure(c,x.qty,x.measure)+'</b>'),measure(c,x.minimum,x.measure),html(status(x.low?'Stock bajo':'Disponible')),...(c.money?[c.moneyFmt(x.amount)]:[])]))
 }
 if(page==='fleet')return table(c,['Equipo','Tipo','Horómetro','Próximo servicio','Estado'],machineRows(c).map(e=>[html(c.btn(e.name,'machineDetail:'+e.code,'Factory','tlink')+'<small>'+c.esc(e.code)+'</small>'),e.kind,measure(c,e.hours,'h'),measure(c,e.next,'h'),html(status(e.status))]))
 if(page==='costs')return table(c,['Fecha','Concepto','Origen','Referencia','Lote','Importe'],expenseRows(c).map(e=>[c.dateLabel(e.date),html('<b>'+c.esc(e.category)+'</b><small>'+c.esc(e.detail)+'</small>'),e.source,e.ref,e.lot||'—',html('<b>'+c.moneyFmt(e.amount)+'</b>')]))
 return ''
}
function stockMovements(c,id){
 const ops=c.unit.ops,items=ops.items,movements=ops.stock.filter(m=>!id||m.item===id).slice().sort((a,b)=>b.at.localeCompare(a.at))
 return (id&&movements.length>200?'<p class="muted">Mostrando los últimos 200 movimientos. El CSV conserva el historial completo.</p>':'')+table(c,['Fecha',...(!id?['Artículo']:[]),'Movimiento','Cantidad','Referencia',...(c.money?['Importe']:[])],movements.slice(0,id?200:8).map(m=>{
  const i=items.find(x=>x.code===m.item)
  return [c.dateTime(m.at),...(!id?[html(c.btn(i.name,'itemDetail:'+i.code,'','tlink'))]:[]),html('<span class="movement '+m.kind+'">'+(m.kind==='in'?'Entrada':'Salida')+'</span>'),(m.kind==='in'?'+':'−')+measure(c,m.qty,i.measure),html(c.esc(m.ref)+'<small>'+c.esc(m.detail)+(m.lot?' · '+c.esc(m.lot):'')+'</small>'),...(c.money?[c.moneyFmt(m.amount)]:[])]
 }))
}
function machineLogs(c,id){
 const o=c.unit.ops,logs=[...o.meters.map(m=>({...m,kind:'Horómetro'})),...o.services].filter(m=>!id||m.machine===id).sort((a,b)=>b.at.localeCompare(a.at))
 return table(c,['Fecha',...(!id?['Equipo']:[]),'Registro','Lectura','Referencia',...(c.money?['Costo']:[])],logs.slice(0,id?200:8).map(m=>[c.dateTime(m.at),...(!id?[html(c.btn(m.machine,'machineDetail:'+m.machine,'','tlink'))]:[]),m.kind,measure(c,m.hours,'h'),html(c.esc(m.ref)+'<small>'+c.esc(m.detail)+'</small>'),...(c.money?[m.amount==null?'—':c.moneyFmt(m.amount)]:[])]))
}
export function modulePage(page,c){
 const s=operationalSummary(c.unit,c.range),o=c.unit.ops,admin=c.role==='admin'
 if(page==='warehouse'){
  const value=s.stock.reduce((a,x)=>a+x.amount,0),low=s.stock.filter(x=>x.low).length
  const k=[['Artículos',String(s.stock.length),'Catálogo de la unidad','Layers'],['Stock bajo',String(low),'En o bajo el mínimo','TriangleAlert'],['Salidas registradas',String(o.stock.filter(m=>m.kind==='out').length),'Movimientos acumulados','PackageCheck']]
  if(c.money)k.push(['Valor de existencias',c.moneyFmt(value),'Costo promedio ponderado','Wallet'])
  return c.heading('Almacén',c.btn('Exportar CSV','exportOps','Download')+(admin?c.primary('Nuevo artículo','addItem','Plus'):''),'Control de insumos, existencias y consumos por unidad.')+mkpi(c,k)+c.panel(inputSearch(c,'Buscar artículo, código o categoría…',page)+'<div id="ops-results">'+catalogContent(page,c)+'</div>','opPanel')+title(c,'Últimos movimientos',stockMovements(c))
 }
 if(page==='fleet'){
  const due=s.machines.filter(e=>e.status==='Servicio vencido').length,soon=s.machines.filter(e=>e.status==='Próximo').length
  const k=[['Equipos',String(s.machines.length),'Flota registrada','Factory'],['Servicio próximo',String(soon),'Umbral de horas','CalendarClock'],['Servicio vencido',String(due),'Requiere revisión','TriangleAlert'],['Horas acumuladas',c.num(s.machines.reduce((a,e)=>a+e.hours-e.start,0))+' h','Desde alta en el ERP','Clock3']]
  return c.heading('Maquinaria',c.btn('Exportar CSV','exportOps','Download')+(admin?c.primary('Nuevo equipo','addMachine','Plus'):''),'Horómetros, planificación y registro de mantenimiento.')+mkpi(c,k)+c.panel(inputSearch(c,'Buscar equipo, código o tipo…',page)+'<div id="ops-results">'+catalogContent(page,c)+'</div>','opPanel')+title(c,'Actividad de equipos',machineLogs(c))
 }
 if(!c.money)return c.empty('Acceso restringido.')
 const k=[['Costo registrado',c.moneyFmt(s.total),'En el periodo seleccionado','Wallet'],['Producción registrada',c.tons(s.produced),'Peso húmedo por fecha de guardia','Pickaxe'],['Costo por tonelada',s.perTon===null?'—':c.moneyFmt(s.perTon)+'/t','Costos registrados ÷ producción','ChartColumn']]
 const bars=s.byGroup.map(([g,v])=>`<div class="costBar"><div><span>${c.esc(g)}</span><b>${c.moneyFmt(v)}</b></div><div class="costTrack"><i style="width:${s.total?100*v/s.total:0}%"></i></div></div>`).join('')
 return c.heading('Costos operativos',c.period()+c.btn('Exportar CSV','exportOps','Download')+(admin?c.primary('Registrar costo','addExpense','Plus'):''),'Consumos de almacén, mantenimiento y costos directos registrados.')+mkpi(c,k)+title(c,'Distribución de costos',bars||c.empty('Sin costos en este periodo.'))+c.panel(inputSearch(c,'Buscar concepto, referencia o lote…',page)+'<div id="ops-results">'+catalogContent(page,c)+'</div><p class="footnote">Indicador operativo referencial. Solo incluye los costos registrados. No es un estado contable ni un cálculo de costo contable de inventario.</p>','opPanel')
}
export function opsDashboard(c){
 const s=operationalSummary(c.unit,c.range),low=s.stock.filter(x=>x.low).length,due=s.machines.filter(e=>e.status!=='Al día').length
 const k=[['Insumos por reponer',String(low),'Revisar existencias','Layers','opAlert:warehouse'],['Servicios pendientes',String(due),'Próximos o vencidos','Factory','opAlert:fleet']]
 if(c.money)k.push(['Costo operativo',c.moneyFmt(s.total),s.perTon===null?'Sin producción registrada':c.moneyFmt(s.perTon)+' por tonelada','Wallet','nav:costs'])
 return '<div class="opOverview"><div class="opOverviewHead"><h2>Recursos y costos</h2><small>'+(c.money?'Costos del periodo · Recursos al día de hoy':'Estado de recursos de la unidad')+'</small></div>'+mkpi(c,k)+'</div>'
}
export function opsDialog(c,action,id){
 const item=stockList(c.unit).find(i=>i.code===id),machine=fleet(c.unit).find(e=>e.code===id)
 const f=c.field,form=c.form,ref=f('Referencia','ref','Ej. REG-005'),note=f('Detalle o motivo','detail','Breve descripción')
 let h
 switch(action){
 case 'itemDetail':
  if(!item)throw Error('Artículo desconocido.')
  return ['Artículo · '+item.code,`<div class="opDetailHero"><h2>${c.esc(item.name)}</h2>${status(item.low?'Stock bajo':'Disponible')}<strong>${measure(c,item.qty,item.measure)}</strong><small>Mínimo · ${measure(c,item.minimum,item.measure)}</small></div>`+actionButtons(c,item.code,'stock')+(c.money?c.row('Valor de existencias',c.moneyFmt(item.amount)):'')+'<h3>Historial de movimientos</h3>'+stockMovements(c,id)]
 case 'machineDetail':
  if(!machine)throw Error('Equipo desconocido.')
  return ['Equipo · '+machine.code,`<div class="opDetailHero"><h2>${c.esc(machine.name)}</h2>${status(machine.status)}<strong>${measure(c,machine.hours,'h')}</strong><small>Próximo servicio · ${measure(c,machine.next,'h')}</small></div>`+actionButtons(c,machine.code,'machine')+c.row('Tipo',machine.kind)+c.row('Intervalo preventivo',measure(c,machine.interval,'h'))+c.row('Horas hasta servicio',c.num(machine.left)+' h')+'<h3>Historial de equipo</h3>'+machineLogs(c,id)]
 case 'addItem':return ['Nuevo artículo',form('item',f('Código','code','INS-006')+f('Nombre','name','Ej. Filtro de aire')+select(c,'Categoría','group',itemGroups)+select(c,'Unidad de medida','measure',itemUnits)+amount(c,'Existencia mínima','minimum','0'),'Crear artículo')]
 case 'stockIn':case 'stockOut':
  if(!item)throw Error('Artículo desconocido.')
  h=c.row('Artículo',item.name)+c.row('Disponible',measure(c,item.qty,item.measure))+amount(c,'Cantidad ('+item.measure+')','qty')+(action==='stockIn'?amount(c,'Costo unitario (S/)','unitPrice'):'')+ref+note+(action==='stockOut'?lotsChoice(c):'')
  return [action==='stockIn'?'Entrada de almacén':'Salida de almacén',form(action,h,action==='stockIn'?'Registrar entrada':'Registrar salida',id)]
 case 'addMachine':return ['Nuevo equipo',form('machine',f('Código','code','EQ-004')+f('Nombre','name','Ej. Generador 01')+select(c,'Tipo','kind',equipmentKinds)+amount(c,'Horómetro inicial (h)','hours','0')+amount(c,'Intervalo preventivo (h)','interval','250')+'<p class="muted">La lectura inicial será la referencia para el primer recordatorio de mantenimiento.</p>','Crear equipo')]
 case 'meter':
  if(!machine)throw Error('Equipo desconocido.')
  return ['Registrar horómetro',form('meter',c.row('Equipo',machine.name)+c.row('Lectura anterior',measure(c,machine.hours,'h'))+amount(c,'Nueva lectura acumulada (h)','hours')+ref+note,'Guardar lectura',id)]
 case 'serviceEquipment':
  if(!machine)throw Error('Equipo desconocido.')
  return ['Registrar mantenimiento',form(action,c.row('Equipo',machine.name)+c.row('Horómetro',measure(c,machine.hours,'h'))+select(c,'Tipo de servicio','kind',['Preventivo','Correctivo'])+amount(c,'Costo (S/)','amount','0')+ref+note+'<p class="muted">El servicio preventivo reinicia el intervalo de recordatorio. Registrarlo no certifica la operatividad del equipo.</p>','Guardar servicio',id)]
 case 'addExpense':
  return ['Registrar costo directo',form('expense',select(c,'Categoría','category',expenseKinds)+amount(c,'Importe (S/)','amount')+f('Fecha','date','','date',day(),'max="'+day()+'"')+ref+note+lotsChoice(c)+'<p class="notice">Los consumos y servicios de mantenimiento ya se agregan desde sus módulos. Evita ingresarlos dos veces.</p>','Guardar costo')]
 }
}
export function exportOps(page,c){
 if(page==='warehouse')return c.csv('Almacen',[['Código','Artículo','Categoría','Unidad','Tipo','Cantidad','Fecha','Referencia','Detalle','Lote',...(c.money?['Importe PEN']:[])],...c.unit.ops.stock.filter(m=>stockRows(c).some(i=>i.code===m.item)).map(m=>{const i=c.unit.ops.items.find(i=>i.code===m.item);return [i.code,i.name,i.group,i.measure,m.kind==='in'?'Entrada':'Salida',c.num(m.qty),m.at,m.ref,m.detail,m.lot,...(c.money?[c.num(m.amount)]:[])]})])
 if(page==='fleet')return c.csv('Maquinaria',[['Código','Equipo','Tipo','Horómetro h','Siguiente servicio h','Estado'],...machineRows(c).map(m=>[m.code,m.name,m.kind,c.num(m.hours),c.num(m.next),m.status])])
 if(page==='costs'&&c.money)return c.csv('Costos',[['Fecha','Categoría','Origen','Referencia','Detalle','Lote','Importe PEN'],...expenseRows(c).map(e=>[e.date,e.category,e.source,e.ref,e.detail,e.lot,c.num(e.amount)])])
}
export function workerHistory(c,p){
 const marks=c.unit.marks.filter(m=>m.token===p.token).slice().sort((a,b)=>b.start.localeCompare(a.start))
 const total=marks.reduce((v,m)=>v+(durationMinutes(m)||0),0)
 const fmt=n=>n===null?'En guardia':Math.floor(n/60)+' h '+String(n%60).padStart(2,'0')+' min'
 return c.row('Trabajador',p.name)+c.row('Código',p.id)+c.row('Guardias registradas',String(marks.length))+c.row('Tiempo de guardias cerradas',fmt(total))+c.btn('Exportar historial','workerCsv:'+p.token,'Download')+table(c,['Guardia','Entrada','Salida','Duración'],marks.map(m=>[m.shift+' · '+c.dateLabel(m.day),c.dateTime(m.start),m.end?c.dateTime(m.end):'—',fmt(durationMinutes(m))]))
}

