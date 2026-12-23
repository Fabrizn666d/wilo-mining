import {categories,profileStates,taskKinds,reportKinds,docStatus,reviewStatus,taskStatus,taskState,reportStatus,currentVersion,caseSummary,MAX_FILE} from './compliance.js'
import {day,shiftDay} from './domain.js'

export const casePages=['dossier','agenda','declarations']
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const match=(c,...values)=>!c.query||norm(values.join(' ')).includes(norm(c.query.trim()))
const fullDate=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'—'
const linkCode=v=>typeof v==='string'?v:v?.code||''
const linkLabel=v=>v?(typeof v==='string'?v:v.code+' · v'+v.version):'Sin vínculo'
const stateColor=s=>['Fecha vencida','Vencida','Con observación'].includes(s)?'danger':['Por revisar','Por vencer','Pendiente','Próxima','Borrador','En revisión','Por verificar'].includes(s)?'watch':['Archivado'].includes(s)?'neutral':'fine'
const badge=s=>`<span class="caseState ${stateColor(s)}"><i></i>${s}</span>`
const html=s=>({html:s})
const text=(c,s)=>c.esc(s)
const row=(c,k,v)=>c.row(k,v)
const sub=(c,s)=>'<small>'+c.esc(s)+'</small>'
const section=(c,title,body,action='')=>c.panel('<div class="sectiontitle"><h2>'+c.esc(title)+'</h2>'+action+'</div>'+body,'casePanel')
const dateField=(c,label,name,value='',optional=false)=>c.field(label,name,'','date',value).replace(optional?' required>':'never-match','>')
const field=(c,label,name,placeholder='',value='',optional=false)=>c.field(label,name,placeholder,'text',value).replace(optional?' required>':'never-match','>')
const select=(c,label,name,options,selected='')=>`<label class="field"><span>${c.esc(label)}</span><select name="${name}">${options.map(x=>{const [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${c.esc(v)}" ${selected===v?'selected':''}>${c.esc(t)}</option>`}).join('')}</select></label>`
const docChoices=(c,label,name,selected='',requireFile=false)=>select(c,label,name,[['','Sin documento vinculado'],...c.unit.casebook.docs.filter(d=>!d.archived&&(!requireFile||currentVersion(d).file)).map(d=>[d.code,d.code+' · '+d.title])],linkCode(selected))
const admin=c=>c.role==='admin'
function table(c,heads,rows){
 if(!rows.length)return c.empty('Sin registros para esta selección.')
 return `<div class="tablewrap caseTable"><table><thead><tr>${heads.map(h=>'<th>'+c.esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(cells=>'<tr>'+cells.map((v,i)=>'<td data-label="'+c.esc(heads[i])+'">'+(typeof v==='object'?v.html:c.esc(v))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
}
const kpis=(c,items)=>'<div class="opKpis">'+items.map(([label,value,detail,i,link])=>`<${link?'button':'div'} class="card opKpi" ${link?'data-do="'+link+'"':''}><div class="opKpiTop"><span class="opKpiIcon">${c.icon(i,20)}</span><span>${c.esc(label)}</span></div><div class="opValue">${c.esc(value)}</div><small>${c.esc(detail)}</small></${link?'button':'div'}>`).join('')+'</div>'
const filters=(c,page)=>{
 const choices=page==='dossier'?['Activos','Por vencer','Fecha vencida','Por revisar','Con observación','Revisado','Archivado']:page==='agenda'?['Próxima','Vencida','Pendiente','En revisión','Cerrada']:['Borrador','Revisado','Con observación','Constancia registrada']
 const placeholder=page==='dossier'?'Buscar título, categoría o referencia…':page==='agenda'?'Buscar tarea o responsable…':'Buscar reporte o periodo…'
 return `<div class="listcontrols opSearch"><label class="inputsearch">${c.icon('Search',18)}<input id="case-filter" type="search" aria-label="Buscar en esta sección" placeholder="${c.esc(placeholder)}" value="${c.esc(c.query)}"></label><div class="picker">${c.icon('ListFilter',18)}<select id="case-state" aria-label="Estado"><option value="">${page==='dossier'?'Documentos activos':'Todos los estados'}</option>${choices.map(v=>`<option ${c.filter===v?'selected':''}>${v}</option>`).join('')}</select>${c.icon('ChevronDown',15)}</div></div>`
}
function docs(c){
 return c.unit.casebook.docs.filter(d=>match(c,d.code,d.title,d.category,currentVersion(d).ref)&&(!c.filter||c.filter==='Activos'?!d.archived:c.filter==='Archivado'?d.archived:!d.archived&&(docStatus(d)===c.filter||reviewStatus(d)===c.filter)))
}
function tasks(c){
 return c.unit.casebook.tasks.filter(t=>match(c,t.code,t.kind,t.title,t.responsible,t.source)&&(!c.filter||taskStatus(t)===c.filter||taskState(t)===c.filter)).slice().sort((a,b)=>(taskState(a)==='Cerrada')-(taskState(b)==='Cerrada')||a.due.localeCompare(b.due))
}
function reports(c){return c.unit.casebook.reports.filter(r=>match(c,r.code,r.kind,r.period.label)&&(!c.filter||reportStatus(r)===c.filter)).slice().reverse()}
export function caseCatalog(page,c){
 if(page==='dossier')return table(c,['Documento','Categoría','Referencia','Vence','Revisión / fecha','Versión'],docs(c).map(d=>{
  const v=currentVersion(d),state=docStatus(d)
  return [html(c.btn(d.title,'docDetail:'+d.code,'FileText','tlink')+sub(c,d.code)),d.category,v.ref,fullDate(v.expires),html(badge(state)+(state!==reviewStatus(d)&&!d.archived?sub(c,reviewStatus(d)):'')),'v'+v.number+(v.file?' · Adjunto':' · Sin archivo')]
 }))
 if(page==='agenda')return table(c,['Seguimiento','Tipo','Responsable','Fecha límite','Estado','Referencia'],tasks(c).map(t=>[html(c.btn(t.title,'taskDetail:'+t.code,'CalendarClock','tlink')+sub(c,t.code)),t.kind,t.responsible,fullDate(t.due),html(badge(taskStatus(t))),t.source]))
 return table(c,['Reporte','Periodo','Producción','Despacho','Recepción','Estado'],reports(c).map(r=>[html(c.btn(r.kind,'reportDetail:'+r.code,'FileSpreadsheet','tlink')+sub(c,r.code)),r.period.label,c.tons(r.snapshot.produced),c.tons(r.snapshot.dispatched),c.tons(r.snapshot.received),html(badge(reportStatus(r)))]))
}
function profileCard(c){
 const p=c.unit.casebook.profile
 return c.panel(`<div class="caseProfile"><div class="caseProfileIcon">${c.icon('Landmark',28)}</div><div><h2>Situación registrada de la unidad</h2><div class="caseProfileLine">${badge(p.status)}<small>${p.date?'Consultado el '+fullDate(p.date):'Sin consulta registrada'}</small></div><p>${p.reference?c.esc(p.reference):'Registra la situación y el sustento que haya revisado tu responsable.'}</p></div><div class="caseProfileActions">${c.btn('Ver historial','profileDetail','History')}\n${admin(c)?c.primary('Actualizar','editProfile','Pencil'):''}</div></div><div class="caseNotice">${c.icon('Info',17)}<span>Expediente interno. La situación declarada y las fechas no equivalen a una aprobación del Estado. <a href="https://www.gob.pe/101185-proceso-de-formalizacion-minera" target="_blank" rel="noopener noreferrer">Consultar orientación del MINEM</a>.</span></div>`,'casePanel')
}
export function casePage(page,c){
 const b=c.unit.casebook,s=caseSummary(c.unit)
 if(page==='dossier'){
  return c.heading('Expediente minero',c.btn('Exportar CSV','caseExport','Download')+(admin(c)?c.primary('Nuevo documento','addDoc','Plus'):''),'Documentos de respaldo y control de versiones · '+c.unit.name)+profileCard(c)+kpis(c,[['Documentos activos',String(s.docs.length),'Expediente de esta unidad','FolderOpen'],['Pendientes de revisión',String(s.pending),'Por revisar o con observación','ClipboardList'],['Vencimientos',String(s.docAlerts.length),'Vencidos o próximos 30 días','CalendarClock']])+c.panel(filters(c,page)+'<div id="case-results">'+caseCatalog(page,c)+'</div>','casePanel')
 }
 if(page==='agenda'){
  const closed=b.tasks.filter(t=>taskState(t)==='Cerrada').length,late=b.tasks.filter(t=>taskStatus(t)==='Vencida').length,soon=b.tasks.filter(t=>taskStatus(t)==='Próxima').length
  return c.heading('Agenda y notificaciones',c.btn('Exportar CSV','caseExport','Download')+(admin(c)?c.primary('Nuevo seguimiento','addTask','Plus'):''),'Agenda interna · fechas ingresadas por el responsable')+kpis(c,[['Abiertas',String(s.open),'Seguimientos de la unidad','ListTodo'],['Próximas',String(soon),'Vencen en 7 días','CalendarClock'],['Vencidas',String(late),'Fechas registradas superadas','TriangleAlert'],['Cerradas',String(closed),'Cierre interno','CircleCheck']])+c.panel(filters(c,page)+'<div id="case-results">'+caseCatalog(page,c)+'</div><p class="footnote">El sistema no recibe notificaciones del Estado. Las fechas deben revisarse según el supuesto y el canal oficial aplicable.</p>','casePanel')
 }
 const approved=b.reports.filter(r=>reportStatus(r)==='Constancia registrada').length
 return c.heading('Declaraciones',c.btn('Exportar CSV','caseExport','Download')+(admin(c)?c.primary('Preparar reporte','addReport','Plus'):''),'Borradores internos y constancias de presentación registradas manualmente')+kpis(c,[['Reportes guardados',String(b.reports.length),'Cortes de datos de la unidad','FileSpreadsheet'],['En preparación',String(b.reports.length-approved),'Borradores y revisiones','FileText'],['Constancias',String(approved),'Cargos adjuntos registrados','BadgeCheck']])+c.panel(filters(c,page)+'<div id="case-results">'+caseCatalog(page,c)+'</div><p class="footnote">Estos cortes de datos no son los formularios oficiales de ESTAMIN o DAC. Confirma su aplicación y presenta la declaración por el canal correspondiente.</p>','casePanel')
}
export function complianceDashboard(c){
 const s=caseSummary(c.unit),b=c.unit.casebook
 return '<div class="opOverview"><div class="opOverviewHead"><h2>Expediente y seguimiento</h2><small>Control interno de la unidad</small></div>'+kpis(c,[['Documentos por revisar',String(s.pending),'Revisión documental','ClipboardCheck','nav:dossier'],['Fechas críticas',String(s.docAlerts.length+s.taskAlerts.length),'Documentos y tareas','CalendarClock','nav:agenda'],['Borradores y reportes',String(b.reports.length),'Preparación de declaraciones','FileSpreadsheet','nav:declarations']])+'</div>'
}
export function caseAlerts(c){
 if(!c.unit.casebook)return []
 const s=caseSummary(c.unit)
 return [...s.docAlerts.map(d=>({title:d.title+' · '+docStatus(d),action:'docDetail:'+d.code,icon:'FileText'})),...s.taskAlerts.map(t=>({title:t.title+' · '+taskStatus(t),action:'taskDetail:'+t.code,icon:'CalendarClock'}))]
}
function reviewHistory(c,list){
 return list.length?list.slice().reverse().map(r=>`<div class="caseHistoryEntry"><div>${badge(r.status)}<small>${c.dateTime(r.at)} · ${c.esc(r.actor)}</small></div><p>${c.esc(r.notes)}</p></div>`).join(''):c.empty('Sin revisiones registradas.')
}
const docLink=(c,v)=>v?c.btn(linkLabel(v),'docDetail:'+linkCode(v),'FileText','link'):'Sin vínculo'
function fileView(c,file){
 if(!file)return '<p class="muted">No hay un archivo adjunto en esta versión.</p>'
 return `<div class="caseAttachment"><div class="caseFileIcon">${c.icon('FileText',21)}</div><div><b>${c.esc(file.name)}</b><small>${Math.ceil(file.size/1024)} KB · SHA-256 ${c.esc(file.digest.slice(0,12))}…</small></div><a class="btn" href="/api/evidence/${c.esc(file.id)}" download>${c.icon('Download',18)} Descargar</a></div>`
}
function docInfo(c,d){
 const v=currentVersion(d),rev=reviewStatus(d)
 let actions=admin(c)?d.archived?c.btn('Restaurar','archiveDoc:'+d.code,'RotateCcw'):c.primary('Nueva versión','revDoc:'+d.code,'Plus')+c.btn('Revisar','reviewDoc:'+d.code,'ClipboardCheck')+c.btn('Archivar','archiveDoc:'+d.code,'FolderClosed'):''
 const versions=d.versions.slice().reverse().map(v=>`<details class="caseVersion" ${v===currentVersion(d)?'open':''}><summary><span><b>Versión ${v.number}</b><small>${c.esc(v.ref)} · ${c.dateTime(v.at)}</small></span>${badge(v.reviews.at(-1)?.status||'Por revisar')}</summary><div class="caseVersionBody">${row(c,'Emisor',v.issuer)}${row(c,'Emisión',fullDate(v.issued))}${row(c,'Vencimiento',fullDate(v.expires))}${row(c,'Registrado por',v.actor)}${v.notes?'<p class="notice">'+c.esc(v.notes)+'</p>':''}${fileView(c,v.file)}<h3>Revisiones de esta versión</h3>${reviewHistory(c,v.reviews)}</div></details>`).join('')
 return `<div class="caseDetailHero"><small>${c.esc(d.category)}</small><h2>${c.esc(d.title)}</h2><div class="caseProfileLine">${badge(docStatus(d))}${docStatus(d)!==rev?badge(rev):''}</div></div><div class="btnrow caseActions">${actions}</div><h3>Versiones y evidencias</h3>${versions}${d.archiveHistory?.length?'<h3>Archivo y restauración</h3>'+d.archiveHistory.slice().reverse().map(a=>row(c,(a.archived?'Archivado':'Restaurado')+' · '+c.dateTime(a.at),a.notes+' · '+a.actor)).join(''):''}`
}
function docForm(c,d){
 const v=d?currentVersion(d):null
 let content=d?row(c,'Documento',d.title)+row(c,'Nueva versión','v'+(v.number+1)):field(c,'Título','title','Ej. Acuerdo de uso superficial')+select(c,'Categoría','category',categories)
 content+=field(c,'Número o referencia','ref','Ej. REF-2027-001',v?.ref||'')+field(c,'Emisor / procedencia','issuer','Ej. entidad o parte contratante',v?.issuer||'')+'<div class="pair">'+dateField(c,'Fecha de emisión','issued',v?.issued||day())+dateField(c,'Vencimiento (opcional)','expires',v?.expires||'',true)+'</div>'+field(c,d?'Motivo de la nueva versión':'Notas (opcional)','notes',d?'Ej. Documento actualizado':'Breve descripción','',!d)
 content+=c.remote?`<label class="field caseUpload"><span>Adjuntar respaldo (opcional)</span><input type="file" name="attachment" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"><small>PDF, PNG o JPG · Máximo 600 KB · Solo datos de prueba</small></label>`:'<p class="notice">Para adjuntar un archivo, utiliza el acceso de empresa. La demo local permite registrar fichas y versiones sin archivos.</p>'
 return c.form(d?'docRevision':'docNew',content,d?'Guardar nueva versión':'Registrar documento',d?.code||'')
}
function taskInfo(c,t){
 const updates=t.updates.slice().reverse().map(v=>`<div class="caseHistoryEntry"><div>${badge(v.status)}<small>${c.dateTime(v.at)} · ${c.esc(v.actor)}</small></div><p>${c.esc(v.notes)}</p>${v.previousDue!==v.due?row(c,'Cambio de fecha',fullDate(v.previousDue)+' → '+fullDate(v.due)):''}${v.evidence?'<div class="caseLinked">'+docLink(c,v.evidence)+'</div>':''}</div>`).join('')
 return `<div class="caseDetailHero"><small>${c.esc(t.kind)}</small><h2>${c.esc(t.title)}</h2>${badge(taskStatus(t))}</div>${row(c,'Responsable',t.responsible)}${row(c,'Fecha inicial',fullDate(t.start))}${row(c,'Fecha límite revisada',fullDate(t.due))}${row(c,'Referencia',t.source)}<div class="caseLinked">Documento relacionado · ${docLink(c,t.doc)}</div>${admin(c)?c.primary('Actualizar seguimiento','editTask:'+t.code,'Pencil'):''}<h3>Historial</h3>${updates||c.empty('Sin actualizaciones.')}`
}
function reportInfo(c,r){
 const s=r.snapshot,state=reportStatus(r),receipt=r.receipts?.at(-1)
 return `<div class="caseDetailHero"><small>${c.esc(r.unitName)} · ${c.esc(r.period.label)}</small><h2>${c.esc(r.kind)}</h2>${badge(state)}</div><div class="caseNotice"><span>Corte interno de datos guardado el ${c.dateTime(r.at)}. No corresponde a un formulario oficial.</span></div><div class="caseReportValues"><div><span>Producción húmeda</span><b>${c.tons(s.produced)}</b></div><div><span>Despachado</span><b>${c.tons(s.dispatched)}</b></div><div><span>Recepción</span><b>${c.tons(s.received)}</b></div></div><div class="btnrow caseActions">${c.btn('Descargar detalle CSV','reportDetailCsv:'+r.code,'Download')}${admin(c)&&!receipt?c.btn('Revisar borrador','reviewReport:'+r.code,'ClipboardCheck')+(state==='Revisado'?c.primary('Registrar constancia','addReceipt:'+r.code,'BadgeCheck'):''):''}</div><h3>Registros del corte · ${s.rows.length}</h3>${table(c,['Lote','Producción','Despacho','Recepción'],s.rows.map(l=>[l.code,c.tons(l.produced),c.tons(l.dispatched),c.tons(l.received)]))}<h3>Revisiones</h3>${reviewHistory(c,r.reviews)}${receipt?'<h3>Constancia registrada</h3>'+row(c,'Referencia',receipt.ref)+row(c,'Fecha',fullDate(receipt.date))+row(c,'Registrado por',receipt.actor)+'<div class="caseLinked">'+docLink(c,receipt.evidence)+'</div>':''}`
}
export function caseDialog(c,action,id){
 const b=c.unit.casebook,p=b.profile,d=b.docs.find(d=>d.code===id),t=b.tasks.find(t=>t.code===id),r=b.reports.find(r=>r.code===id)
 const f=(...args)=>field(c,...args),notes=f('Sustento o notas','notes','Indica el motivo')
 switch(action){
 case 'profileDetail':return ['Situación de la unidad',row(c,'Situación actual',p.status)+row(c,'Fecha de consulta',fullDate(p.date))+row(c,'Fuente o referencia',p.reference||'Pendiente')+row(c,'Revisor',p.reviewer||'—')+'<div class="caseLinked">'+docLink(c,p.evidence)+'</div><h3>Historial de consultas</h3>'+(p.history.length?p.history.slice().reverse().map(e=>row(c,fullDate(e.date)+' · '+e.status,e.reference+' · '+e.reviewer)).join(''):c.empty('Sin consultas registradas.'))]
 case 'editProfile':return ['Actualizar situación',c.form('unitProfile',select(c,'Situación registrada','status',profileStates,p.status)+dateField(c,'Fecha de consulta','date',day())+f('Fuente o referencia','reference','Documento o fuente consultada',p.reference)+docChoices(c,'Documento de respaldo','evidence',p.evidence)+'<p class="notice">El registro es una declaración interna. No acredita la situación administrativa.</p>','Guardar situación')]
 case 'addDoc':return ['Nuevo documento',docForm(c)]
 case 'docDetail':if(!d)break;return ['Documento · '+d.code,docInfo(c,d)]
 case 'revDoc':if(!d)break;return ['Nueva versión · '+d.code,docForm(c,d)]
 case 'reviewDoc':if(!d)break;return ['Revisar documento',c.form('docReview',row(c,'Documento',d.title)+row(c,'Versión','v'+currentVersion(d).number)+'<input type="hidden" name="version" value="'+currentVersion(d).number+'">'+select(c,'Resultado de revisión','status',['Revisado','Con observación','Por revisar'],reviewStatus(d))+notes+'<p class="muted">La revisión interna no acredita cumplimiento legal.</p>','Guardar revisión',id)]
 case 'archiveDoc':if(!d)break;return [d.archived?'Restaurar documento':'Archivar documento',c.form('docArchive',row(c,'Documento',d.title)+'<input type="hidden" name="action" value="'+(d.archived?'Restaurar':'Archivar')+'">'+notes+'<p class="muted">Se conservan todas las versiones y los adjuntos.</p>',d.archived?'Restaurar':'Archivar',id)]
 case 'addTask':return ['Nuevo seguimiento',c.form('taskNew',f('Título','title','Ej. Revisar expediente')+select(c,'Tipo','kind',taskKinds)+f('Responsable','responsible','Ej. Administración')+f('Referencia o sustento','source','Notificación, acuerdo, revisión interna')+dateField(c,'Fecha inicial','start',day())+`<details class="extras"><summary>Calcular fecha orientativa</summary><label class="field"><span>Días</span><input id="due-count" type="number" min="1" max="365" value="10"></label><label class="field"><span>Tipo</span><select id="due-mode"><option>Calendario</option><option>Hábiles</option></select></label><label class="field"><span>Días excluidos (AAAA-MM-DD, separados por comas)</span><input id="due-excluded" placeholder="2027-01-01"></label>${c.btn('Calcular fecha','calcDue','CalendarDays')}<small>Inicia el día posterior. En hábiles excluye fines de semana y las fechas ingresadas. Confirma el cómputo que corresponda.</small></details>`+dateField(c,'Fecha límite revisada','due',shiftDay(day(),7))+docChoices(c,'Documento relacionado (opcional)','doc')+'<p class="muted">La fecha de vencimiento siempre es confirmada por la persona responsable.</p>','Crear seguimiento')]
 case 'taskDetail':if(!t)break;return ['Seguimiento · '+t.code,taskInfo(c,t)]
 case 'editTask':if(!t)break;return ['Actualizar seguimiento',c.form('taskUpdate',row(c,'Título',t.title)+select(c,'Estado','status',['Pendiente','En revisión','Cerrada'],taskState(t))+dateField(c,'Fecha límite revisada','due',t.due)+docChoices(c,'Evidencia o respuesta (opcional)','evidence')+notes,'Guardar actualización',id)]
 case 'addReport':return ['Preparar reporte',c.form('reportNew',select(c,'Tipo de preparación','kind',reportKinds)+c.field('Mes (producción / ESTAMIN)','month','','month',day().slice(0,7))+c.field('Año (DAC)','year','2026','number',day().slice(0,4))+'<p class="notice">Se guarda una copia de los datos producidos, despachados y recibidos del periodo elegido. Verifica la obligación y el formato oficial antes de declarar.</p>','Guardar borrador')]
 case 'reportDetail':if(!r)break;return ['Reporte · '+r.code,reportInfo(c,r)]
 case 'reviewReport':if(!r)break;return ['Revisar borrador',c.form('reportReview',row(c,'Reporte',r.kind+' · '+r.period.label)+select(c,'Resultado','status',['Borrador','Revisado','Con observación'],reportStatus(r))+notes,'Guardar revisión',id)]
 case 'addReceipt':if(!r)break;return ['Registrar constancia',c.form('reportReceipt',row(c,'Reporte',r.kind+' · '+r.period.label)+f('Referencia del cargo','ref','Ej. CARGO-001')+dateField(c,'Fecha del cargo','date',day())+docChoices(c,'Documento con cargo adjunto','evidence','',true)+f('Notas (opcional)','notes','Información complementaria','',true)+'<p class="notice">Adjunta el cargo en Expediente antes de registrarlo aquí. Este paso no transmite información ni confirma su aceptación por el Estado.</p>','Registrar constancia',id)]
 }
 throw Error('Registro no disponible.')
}
export function caseExport(page,c){
 if(page==='dossier')return c.csv('Expediente',[['Código','Título','Categoría','Versión','Referencia','Emisor','Emisión','Vencimiento','Revisión','Estado fecha','Adjunto'],...docs(c).map(d=>{const v=currentVersion(d);return [d.code,d.title,d.category,v.number,v.ref,v.issuer,v.issued,v.expires,reviewStatus(d),docStatus(d),v.file?.name||'']})])
 if(page==='agenda')return c.csv('Agenda',[['Código','Título','Tipo','Responsable','Inicio','Fecha límite','Estado','Referencia','Documento'],...tasks(c).map(t=>[t.code,t.title,t.kind,t.responsible,t.start,t.due,taskStatus(t),t.source,linkCode(t.doc)])])
 return c.csv('Declaraciones',[['Código','Preparación','Periodo','Producción t','Despacho t','Recepción t','Estado','Fecha de corte'],...reports(c).map(r=>[r.code,r.kind,r.period.label,c.num(r.snapshot.produced),c.num(r.snapshot.dispatched),c.num(r.snapshot.received),reportStatus(r),r.at])])
}
export function reportCsv(c,id){
 const r=c.unit.casebook.reports.find(r=>r.code===id)
 if(!r)throw Error('Reporte no disponible.')
 return c.csv('Corte-interno-'+r.code,[['Periodo','Lote','Labor','Guardia','Fecha producción','Fecha salida','Fecha recepción','Producción húmeda t','Despacho t','Recepción t','Guía','Ticket'],...r.snapshot.rows.map(l=>[r.period.label,l.code,l.origin,l.guard,l.productionDate,l.dispatchDate,l.receiptDate,c.num(l.produced),c.num(l.dispatched),c.num(l.received),l.guide,l.ticket])])
}

