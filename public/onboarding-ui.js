import {importTypes,inspectImport,maxCSV} from './onboarding.js'
import {itemGroups,itemUnits} from './operations.js'

export function onboardingPage({data,remote,server,unit,esc,icon,heading,btn,primary,dateTime}){
 if(!remote)return heading('Implementación','','Configuración de la instalación')+'<section class="card setupHero"><h2>Asistente de implementación</h2><p>Conéctate a una empresa para importar registros y configurar su identidad. La demo local no modifica la base de datos de la empresa.</p>'+primary('Cerrar demo local','logout','Building2')+'</section>'
 const configured=!!data.companyInfo?.configured,clean=data.dataMode==='empty',u=unit
 const steps=[
  ['Building2','Identidad de empresa',configured?'Configurada':'Pendiente',configured,'Razón social, RUC, nombre y ubicación de ambas unidades.','setupIdentity','Editar identidad'],
  ['Palette','Marca y apariencia',data.logo?'Logo personalizado':'Personalizable',!!data.logo,'Logo, tema visual y colores corporativos.','settings','Personalizar'],
  ['Users','Accesos y perfiles',server.users.length+' cuenta(s)',server.users.length>1,'Invita o crea cuentas y asigna permisos por unidad.','accounts','Gestionar usuarios']
 ]
 const imports=(data.imports||[]).filter(b=>b.unit===data.unit)
 return heading('Implementación',btn('Editar identidad','setupIdentity','Pencil'),'Prepara tu empresa y sus unidades para empezar a operar.')+
 '<section class="card setupHero"><div class="setupHeroText"><span class="setupFlag">'+icon('ShieldCheck',17)+(clean?'Instalación independiente':'Base de demostración')+'</span><h2>'+esc(data.company)+'</h2><p>'+ (clean?'Los datos iniciales se crean desde esta instalación, sin registros ficticios.':'Estás trabajando en la base de prueba existente. No cargues información personal ni empresarial real.')+'</p><div class="setupMeta">'+icon('MapPin',18)+esc(u.name)+' <span>·</span> '+esc(u.location||(clean?'Sin configurar':'Nasca, Ica · Perú'))+'</div></div><div class="setupProgress"><span>IDENTIDAD</span><strong>'+ (configured?'Lista':'Pendiente')+'</strong><small>'+esc(server.engine)+' · revisión '+server.revision+'</small></div></section>'+
 '<div class="setupSteps">'+steps.map(([i,t,state,done,description,action,label])=>'<section class="card setupStep"><div class="setupStepTop"><span class="setupIcon">'+icon(i,22)+'</span><span class="badge '+(done?'green':'neutral')+'">'+esc(state)+'</span></div><h2>'+t+'</h2><p>'+description+'</p>'+btn(label,action,'ChevronRight','btn outline')+'</section>').join('')+'</div>'+
 '<section class="card setupImports"><div class="sectiontitle"><div><h2>Datos iniciales</h2><p class="muted">Importaciones por unidad · '+esc(u.name)+'</p></div><span class="badge neutral">CSV · Excel</span></div><div class="setupData">'+
 [['inventory','Layers',u.ops.items.length,'Artículo(s) registrados','Catálogo, stock mínimo y saldo de apertura valorizado.'],['staff','Users',u.team.length,'Trabajador(es) registrados','Nombre, cargo y credencial QR individual.']].map(([id,i,count,label,desc])=>'<div class="setupImport"><span class="setupIcon">'+icon(i,23)+'</span><div><h3>'+importTypes[id].label+'</h3><p>'+desc+'</p><small><b>'+count+'</b> '+label+'</small></div>'+btn('Plantilla','setupTemplate:'+id,'Download','btn')+primary('Importar','startImport:'+id,'Upload')+'</div>').join('')+
 '</div><p class="setupNote">'+icon('Info',17)+' Se validan hasta 100 filas por archivo. No se reemplazan registros existentes ni se crean movimientos de producción.</p></section>'+
 '<section class="card setupImports"><div class="sectiontitle"><div><h2>Historial de importaciones</h2><p class="muted">Trazabilidad de cargas de la unidad activa</p></div>'+icon('History',21)+'</div>'+
 (imports.length?'<div class="tablewrap"><table><thead><tr><th>Importación</th><th>Registros</th><th>Responsable</th><th>Estado</th><th></th></tr></thead><tbody>'+imports.map(b=>'<tr><td><b>'+esc(importTypes[b.type]?.label)+'</b><small>'+dateTime(b.at)+'</small></td><td>'+b.count+'</td><td>'+esc(b.actor)+'</td><td><span class="badge '+(b.status==='applied'?'green':'neutral')+'">'+(b.status==='applied'?'Aplicada':'Revertida')+'</span></td><td>'+ (b.status==='applied'&&b.revision===server.revision?btn('Revertir','undoBatch:'+b.id,'History','btn'):'—')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="setupEmpty">'+icon('FileSpreadsheet',28)+'<b>Todavía no hay importaciones</b><span>Las cargas confirmadas aparecerán aquí.</span></div>')+
 '<p class="setupNote">Por seguridad, solo se puede revertir una importación inmediatamente después de guardarla, antes de cualquier cambio posterior.</p></section>'+
 '<section class="card setupChecks"><div><h2>Antes de iniciar operaciones reales</h2><p>Validaciones pendientes de la instalación.</p></div><ul><li>Configurar HTTPS, dominio y credenciales de la empresa.</li><li>Verificar una copia de seguridad y su restauración en el VPS.</li><li>Revisar el expediente y la configuración de permisos con el responsable.</li></ul></section>'
}
const field=(esc,label,name,value,max,optional=false)=>'<label class="field"><span>'+label+'</span><input name="'+name+'" maxlength="'+max+'" value="'+esc(value||'')+'" '+(optional?'':'required')+'></label>'
export function identityForm({data,esc,form}){
 const f=(label,name,value,max,optional)=>field(esc,label,name,value,max,optional)
 return form('setupCompany','<p class="notice">Se actualizan los nombres, no se cambia la identidad interna de las unidades ni sus registros.</p>'+f('Nombre comercial','company',data.company,26)+f('Razón social','legalName',data.companyInfo?.legalName||data.company,100)+f('RUC (opcional)','ruc',data.companyInfo?.ruc,11,true)+
 data.units.map((u,i)=>'<h3>Unidad '+(i+1)+'</h3>'+f('Nombre','unit'+i,u.name,40)+f('Ubicación','location'+i,u.location||(data.dataMode==='empty'?'':'Nasca, Ica · Perú'),60)).join('')+'<p class="muted">El RUC se almacena como dato informativo, sin consulta a SUNAT.</p>','Guardar identidad')
}
export function importForm(type,{unit,esc,form,btn}){
 const t=importTypes[type]
 return form('importPreview','<p class="notice">Unidad de destino: <b>'+esc(unit.name)+'</b>. Se agregan registros nuevos sin reemplazar los existentes.</p>'+btn('Descargar plantilla CSV','setupTemplate:'+type,'Download','btn wide')+
 '<label class="field"><span>Archivo CSV (UTF-8)</span><input id="setupFile" type="file" accept=".csv,text/csv,text/plain"></label>'+
 '<label class="field"><span>O pega el contenido CSV</span><textarea id="setupCSV" name="csv" rows="7" maxlength="'+maxCSV+'" placeholder="'+esc(t.headers.join(';'))+'" required></textarea></label>'+
 '<p class="muted">Encabezados exactos de la plantilla, separador punto y coma o coma. Máximo 100 filas.</p>'+
 (type==='inventory'?'<p class="muted">Categorías: '+itemGroups.join(', ')+'. Unidades: '+itemUnits.join(', ')+'. Para un artículo sin stock, usa cantidad y costo 0.</p>':'<p class="muted">Cada persona recibe una credencial QR única. Usa nombres ficticios en la demo.</p>'),'Validar y revisar',type)
}
export function importReview(type,raw,ctx){
 const {data,unit,esc,form,btn}=ctx,review=inspectImport(data,data.unit,type,raw),t=importTypes[type]
 const valid=review.rows.filter(r=>!r.error).length,invalid=review.rows.length-valid
 const contents='<p class="notice">Unidad: <b>'+esc(unit.name)+'</b>. '+valid+' fila(s) válidas · '+invalid+' con errores. '+(review.valid?'No se guardó nada todavía.':'Corrige el CSV antes de continuar; no se aplicarán filas parcialmente.')+'</p><div class="setupReview tablewrap"><table><thead><tr><th>Fila</th><th>Validación</th>'+t.headers.map(h=>'<th>'+esc(h.replaceAll('_',' '))+'</th>').join('')+'</tr></thead><tbody>'+review.rows.map(r=>'<tr><td>'+r.line+'</td><td class="'+(r.error?'badRow':'goodRow')+'">'+esc(r.error||'Correcta')+'</td>'+t.headers.map((_,i)=>'<td>'+esc(r.cells[i]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 const hidden='<input type="hidden" name="type" value="'+type+'"><textarea hidden name="csv">'+esc(raw)+'</textarea>'
 return contents+(review.valid?form('importBatch',hidden+'<p>Confirma la carga de '+valid+' registro(s). El servidor volverá a validar los datos.</p>','Confirmar importación',type,'startImport:'+type):'<div class="btnrow end">'+btn('Volver a cargar','startImport:'+type,'Upload','btn primary')+'</div>')
}
export function undoForm(id,ctx){
 const b=ctx.data.imports?.find(x=>x.id===id)
 if(!b||b.unit!==ctx.data.unit||b.revision!==ctx.server.revision||b.status!=='applied')throw Error('Esta importación ya no puede revertirse.')
 return ctx.form('undoImport','<p class="notice">Se eliminarán únicamente los '+b.count+' registros de esta importación en '+ctx.esc(ctx.unit.name)+'. El historial conserva la reversión. '+(b.type==='staff'?'Las credenciales QR de estas personas dejarán de funcionar.':'Se retirarán los saldos iniciales asociados.')+'</p>','Confirmar reversión',id)
}

