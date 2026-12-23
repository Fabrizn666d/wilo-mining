import {pilotLabels} from './pilot.js'
import {setupLabels} from './onboarding.js'
import {caseLabels} from './compliance.js'
import {opsLabels} from './operations.js'
export async function request(path,body){
 const res=await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{'X-Wilo':'3','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 const payload=await res.json().catch(()=>null)
 if([401,403].includes(res.status)&&payload?.login&&path==='state')return payload
 if(!res.ok||!payload){
  const err=new Error(payload?.error||'No se pudo abrir el servicio. Vuelve a iniciar sesión.')
  err.status=res.status
  throw err
 }
 return payload
}
const labels={ownerRecovery:'Recuperación de acceso',...pilotLabels,...setupLabels,...caseLabels,...opsLabels,newlot:'Nueva producción',dispatch:'Despacho',receive:'Pesaje',accept:'Diferencia aceptada',liquidate:'Liquidación',pay:'Abono',worker:'Nuevo trabajador',mark:'Asistencia',settings:'Configuración',member:'Alta de usuario',editMember:'Cambio de permisos'}
export function accountPanel(ctx){
 const {server,esc,icon,btn,primary,profiles,dateTime}=ctx
 const {users,events,me,engine}=server
 const people=users.map(p=>`<div class="member">
  <div class="memberIcon">${icon(profiles[p.role].icon,20)}</div>
  <div class="memberText"><b>${esc(p.name)}</b><small>${esc(p.email||'Identidad de ChatGPT')}</small>
   <span>${profiles[p.role].label} · ${p.scope==='all'?'Ambas unidades':esc(server.data.units[p.scope].name)}</span>
   <small class="memberStatus ${!p.enabled?'off':''}">${!p.enabled?'Suspendido':p.owner?'Titular':p.linked?'Activo':'Pendiente de acceso'}</small>
  </div>
  ${p.id!==me.id&&!p.owner?btn('Editar','editAccount:'+p.id,'Pencil','link'):''}
 </div>`).join('')
 const history=events.map(e=>`<div class="changeRow"><b>${labels[e.op]} ${e.ref?'· '+esc(e.ref):''}</b><small>${esc(e.actor)} · ${esc(e.unit)} · ${dateTime(e.at)}</small></div>`).join('')
 const count=users.filter(u=>u.enabled).length
 return `<div class="peopleTop"><span>${count===1?"1 habilitado":count+" habilitados"}</span>${primary('Nuevo usuario','addAccount','UserPlus')}</div>
 <div class="people">${people}</div>
 ${engine==='D1'?'<p class="notice">El enlace sigue siendo privado. Registrar un correo aquí no comparte el sitio. El primer acceso vincula la cuenta autorizada de ChatGPT.</p>':''}
 <h3>Actividad reciente</h3>${history||'<p class="muted">Las próximas operaciones aparecerán aquí.</p>'}`
}
export function accountForm(ctx,p){
 const {field,form,profiles,server,esc}=ctx
 const adding=!p
 const select=(label,name,choices,current)=>`<label class="field"><span>${label}</span><select name="${name}">${choices.map(([value,title])=>`<option value="${value}" ${value===current?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`
 let body=adding?field('Nombre','name','Nombre y apellido')+field('Correo de acceso','email','persona@empresa.pe','email'):'<p class="notice">'+esc(p.name)+' · '+esc(p.email)+'</p>'
 body+=select('Perfil','role',['field','manager','admin'].map(k=>[k,profiles[k].label]),p?.role||'field')
 body+=select('Unidad autorizada','scope',[['0',server.data.units[0].name],['1',server.data.units[1].name],['all','Ambas unidades']],p?.scope||'0')
 body+='<small>Administración tiene acceso a ambas unidades y puede gestionar usuarios.</small>'
 if(!adding)body+=select('Estado de la cuenta','active',[['yes','Habilitada'],['no','Suspendida']],p.enabled?'yes':'no')
 if(server.engine==='PostgreSQL'){
  body+=`<label class="field"><span>${adding?'Contraseña inicial':'Nueva contraseña (opcional)'}</span><input name="password" type="password" autocomplete="new-password" minlength="14" maxlength="100" placeholder="Mínimo 14 caracteres" ${adding?'required':''}></label>`
 }else body+='<small>Se necesita acceso independiente al sitio. No se enviarán correos.</small>'
 return form(adding?'member':'editMember',body,adding?'Crear usuario':'Guardar permisos',p?.id||'','accounts')
}
export function cloudAccess(html,ctx){
 const {esc,icon,server,issue,waiting}=ctx
 const password=server?.login
 let content
 if(waiting)content='<p class="notice" role="status">Conectando con la empresa…</p>'
 else if(issue)content=`<p class="notice" role="alert">${esc(issue)}</p><button type="button" class="btn" data-do="retry">Reintentar conexión</button>`
 else if(password)content=`<label class="field"><span>Correo de acceso</span><input name="email" type="email" autocomplete="username" required></label><label class="field"><span>Contraseña</span><input name="password" type="password" autocomplete="current-password" required></label>`
 else content=`<div class="identityBox">${icon('ShieldCheck',25)}<div><b>${esc(server.me.name)}</b><small>${esc(server.me.email||'Cuenta verificada')} · ${ctx.profiles[server.me.role].label}</small></div></div>
 <label class="field"><span>Unidad minera</span><select name="loginUnit">${server.data.units.map((u,i)=>u.restricted?'':`<option value="${i}" ${i===ctx.loginUnit?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>`
 return html.replace(/<form class="accessForm"[\s\S]*?<\/form>/,()=>`<form class="accessForm" data-form="connect">
 <div class="welcome"><h1>Iniciar sesión</h1><p>${password?'Accede con tu cuenta de la empresa.':'Acceso a la operación minera.'}</p></div>
 ${content}
 <p class="formError" id="loginError" role="alert"></p>
 ${waiting||issue?'':'<button type="submit" class="btn primary loginSubmit">Ingresar</button>'}
 <div class="accessDivider"></div>
 <a class="btn wide" href="/offline.html">${icon('ClipboardList',18)} Libreta de campo</a>
 ${server?.engine==='D1'?'<button type="button" data-do="demoLocal" class="btn wide">'+icon('Monitor',18)+' Abrir demo local</button><p class="demoText">La demo usa los datos guardados en este navegador.</p>':''}
 ${server?.engine==='D1'?'<a class="exitSite" target="_top" href="/signout-with-chatgpt?return_to=%2F">Cerrar sesión del sitio</a>':''}</form>`)
}

