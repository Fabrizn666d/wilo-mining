import {releasePage} from './release-ui.js'
import {supportReport} from './release.js'
import {pilotPage,pilotDialog,pilotExport} from './pilot-ui.js'
import {pilotOps} from './pilot.js'
import {backupPage,backupForm,backupReport} from './backup-ui.js'
import {sealBackup,openBackup,verifySnapshot,maxArchive} from './backup.js'
import {setupOps,csvTemplate,importTypes,maxCSV} from './onboarding.js'
import {onboardingPage,identityForm,importForm,importReview,undoForm} from './onboarding-ui.js'
import {ensureCompliance,caseOps,applyCase,suggestDue,MAX_FILE,currentVersion} from './compliance.js'
import {casePages,casePage,caseCatalog,caseDialog,caseAlerts,complianceDashboard,caseExport,reportCsv} from './compliance-ui.js'
import {ensureOperations,operations,applyOperation,stockList,fleet,costRows,durationMinutes} from './operations.js'
import {opPages,modulePage,catalogContent,opsDashboard,opsDialog,exportOps,workerHistory} from './operations-ui.js'
import {request,accountPanel,accountForm,cloudAccess} from './cloud.js'
import {accessView} from './access.js'
import {profiles,pages,roleExists,modulesFor,isVisible,canOperate,seesMoney,allows,sessionLogin,route,parseRoute,pageSlice,readFilters} from './navigation.js'
import icons from './assets/icons.js'
import {matrix} from './assets/qr.js'
import {seed,emptySeed,now,decimal,day,shiftDay,guardDate,summary,stage,balance,invoiceTotal,payState,ensure,addLot,dispatch,receive,liquidate,accept,pay,mark,currentMark,newWorker} from './domain.js'

const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const key='wilo-cerro-ambar-01'
let data=ensureCompliance(ensureOperations(seed())),privateMode=false
const unit=()=>data.units[data.unit]
const lots=()=>unit().lots
const findLot=id=>lots().find(l=>l.code===id)
const person=t=>unit().team.find(p=>p.token===t)
const modal=$('#modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const sortOut=(a,b)=>b.out.at.localeCompare(a.out.at)
const money=v=>'S/ '+(v/100).toLocaleString('en-US',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2}).replaceAll(',',' ').replace('.',',')
const num=v=>(v/100).toFixed(2).replace('.',',')
const tons=v=>num(v)+' t'
const signed=v=>(v<0?'−':v>0?'+':'')+num(Math.abs(v))
const dateLabel=s=>new Date(s.slice(0,10)+'T12:00Z').toLocaleDateString('es-PE',{day:'2-digit',month:'short',timeZone:'America/Lima'}).replace(/\./g,'')
const dateTime=s=>dateLabel(s)+' · '+s.slice(11,16)
const icon=(name,size=20)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
const ico=(name,action,title,extra='')=>'<button type="button" class="iconbtn '+extra+'" data-do="'+esc(action)+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+icon(name)+'</button>'
const btn=(label,action,name='',type='btn')=>'<button type="button" class="'+type+'" data-do="'+esc(action)+'">'+(name?icon(name,18):'')+esc(label)+'</button>'
const primary=(label,action,name='Plus')=>btn(label,action,name,'btn primary')
const badge=s=>'<span class="badge '+({'En revisión':'red','En tránsito':'blue','Por cobrar':'blue','Pago parcial':'blue','Por liquidar':'neutral','Disponible':'neutral','Sin marcar':'neutral','Salida registrada':'blue'}[s]||'green')+'">'+esc(s)+'</span>'
const panel=(content,cls='')=>'<section class="card '+cls+'">'+content+'</section>'
const empty=(text='Sin resultados')=>'<div class="empty">'+icon('Inbox',28)+esc(text)+'</div>'
const sessionKey='wilo-02-session'
const readSession=(name,fallback)=>{try{return JSON.parse(sessionStorage.getItem(name))??fallback}catch{return fallback}}
const setSession=(name,value)=>{try{if(value==null)sessionStorage.removeItem(name);else sessionStorage.setItem(name,JSON.stringify(value))}catch{}}
let role=null
if(!roleExists(role))role=null
let choice=role||'admin',loginUnit=data.unit||0,page='home',range=7,collapsed=readSession('wilo-02-compact',false),drawer=false,filter='',query='',scope=false,shift='Día',index=0,toastTimer,camera,scanner,pendingLogo,searchCursor=0
const employee=()=>remote?{...profiles[role],name:server.me.name,position:profiles[role].label}:profiles[role]
const logo=()=>'<img class="companyImage" src="'+esc(data.logo||(data.dataMode==='empty'?'assets/field-192.png':'assets/cerro.svg'))+'" alt="">'
const titles=Object.fromEntries(pages.map(([k,v])=>[k,v]))
const periods={1:'Hoy',7:'Últimos 7 días',14:'Últimos 14 días',30:'Últimos 30 días'}
const stateKey=()=>['wilo-03',remote?server.me.id:'local',role,data.unit,page].join('-')
const uiState=()=>({range,filter,query,scope,shift,index})
function saveView(){
 if(!role)return
 setSession(stateKey(),uiState())
 setSession('wilo-02-range-'+role+'-'+data.unit,range)
 setSession('wilo-02-shift-'+role+'-'+data.unit,shift)
 history.replaceState({role,...uiState()},'',route(page,data.unit))
}
function restoreView(overrides){
 const saved=readFilters(readSession(stateKey(),{}))
 saved.range=readSession('wilo-02-range-'+role+'-'+data.unit,7)
 saved.shift=readSession('wilo-02-shift-'+role+'-'+data.unit,'Día')
 ;({range,filter,query,scope,shift,index}=readFilters({...saved,...overrides}))
}
function loadLocation(){
 if(!role){
  history.replaceState(null,'','#/acceso')
  render();return
 }
 const state=history.state
 ;({page,unit:data.unit}=parseRoute(location.hash,role,data.unit))
 if(data.units[data.unit]?.restricted)data.unit=Number(server.me.scope)
 restoreView(state?.role===role?state:{})
 saveView();render()
}
function login(input){
 const pass=sessionLogin(choice,input.pin,Number(input.loginUnit),data.units)
 role=pass.role
 data.unit=pass.unit
 setSession(sessionKey,role)
 page='home';restoreView()
 saveView();render();window.scrollTo(0,0)
}
function logout(){
 closeBox();drawer=false
 choice=role;loginUnit=data.unit
 role=null;page='home'
 setSession(sessionKey,null)
 clearTimeout(toastTimer);$('#toast').classList.remove('shown');$('#toast').textContent=''
 history.replaceState(null,'','#/acceso')
 render();window.scrollTo(0,0)
}
function togglePin(reload=false){
 const el=$('#demoPin')
 if(reload){el.value=profiles[choice].pin;$('#loginError').textContent='';el.focus();return}
 const show=el.type==='password'
 el.type=show?'text':'password'
 const button=$('[data-do="reveal"]')
 button.setAttribute('aria-label',show?'Ocultar PIN':'Mostrar PIN')
 button.title=button.getAttribute('aria-label')
 button.innerHTML=icon(show?'Lock':'Eye')
}
function routeTo(id,overrides={},targetUnit=data.unit){
 if(!isVisible(role,id)||!data.units[targetUnit]||data.units[targetUnit].restricted)return
 const changed=page!==id||targetUnit!==data.unit||Object.keys(overrides).length>0
 saveView()
 closeBox();drawer=false
 page=id;data.unit=targetUnit
 restoreView(overrides)
 if(changed)history.pushState({role,...uiState()},'',route(id,targetUnit))
 saveView();render();window.scrollTo(0,0)
}

function goto(id,f='',sc=false){
 routeTo(id,{query:'',filter:f,scope:sc,index:0,range})
}
function backToRoute(){
 closeBox();drawer=false;loadLocation();window.scrollTo(0,0)
}
window.addEventListener('popstate',backToRoute)
window.addEventListener('hashchange',()=>{if(location.hash!==(role?route(page,data.unit):'#/acceso'))backToRoute()})
setInterval(()=>{$$('.localTime').forEach(el=>el.textContent=now().slice(11,16))},15000)

function toast(msg){
 const t=$('#toast');t.innerText=msg;t.classList.add('shown');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('shown'),3200)
}
function save(message){
 if(remote){render();return}
 try{localStorage.setItem(key,JSON.stringify(data));privateMode=false}catch{privateMode=true}
 render();if(message)toast(message+(privateMode?' · Solo en memoria':''))
}
function topo(){
 let p=''
 for(let i=0;i<16;i++){
  const d=i*8
  p+='<path d="M-18 '+(132+d)+' C41 '+(54+d)+' 73 '+(149+d)+' '+(117+i*3)+' '+(72+d)+' S204 '+(2+d)+' 294 '+(10+d)+'" />'
 }
 return '<svg aria-hidden="true" class="contours" viewBox="0 0 280 231" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".85">'+p+'</svg>'
}
function sidebar(){
 const links=modulesFor(role).map(([label,items])=>`<div class="navlabel">${label}</div>`+
 items.map(([id,title,i])=>`<button data-do="nav:${id}" title="${title}" aria-label="${title}" class="navlink ${page===id?'active':''}" ${page===id?'aria-current="page"':''}>${icon(i,21)}<span>${title}</span></button>`).join('')).join('')
 return `<aside aria-label="Menú principal">
  ${topo()}<div class="brand">${logo()}<b>${esc(data.company)}</b>${ico('X','hide','Cerrar menú','mobileX')}</div>
  <button class="unit" data-do="units" aria-label="Cambiar unidad minera">${icon('MapPin')}<b>${esc(unit().name)}</b>${icon('ChevronsUpDown',17)}</button>
  <nav aria-label="Secciones">${links}${remote&&role==='admin'?'<button class="navlink" data-do="accounts" aria-label="Usuarios y permisos" title="Usuarios y permisos">'+icon('Users',21)+'<span>Usuarios y permisos</span></button>':''}</nav>
  <div class="asidefoot">
   ${role==='admin'?'<button class="navlink" data-do="settings" aria-label="Configuración" title="Configuración">'+icon('Settings',21)+'<span>Configuración</span></button>':''}
   <button data-do="about" class="wilo" aria-label="Acerca de Wilo Mining">Wilo Mining <b>1.0</b></button>
  </div>
 </aside>`
}
function alertItems(){
 const items=lots().filter(l=>stage(l)==='En revisión').map(l=>({l,type:'Pesaje',i:'Scale',detail:'Diferencia de '+signed(l.inTicket.qty-l.qty)+' t',when:l.inTicket.at}))
 if(seesMoney(role))items.push(...lots().filter(l=>balance(l)>0).map(l=>({l,type:'Cobranza',i:'Coins',detail:money(balance(l))+' · Vence '+dateLabel(l.bill.due),when:l.bill.due})))
 return items.sort((a,b)=>a.when.localeCompare(b.when))
}
function toolbar(){
 const p=employee(),count=alertItems().length+stockList(unit()).filter(i=>i.low).length+fleet(unit()).filter(e=>e.status!=='Al día').length+(role!=='field'?caseAlerts(caseContext()).length:0)
 const avatar=!remote&&role==='admin'?'<img src="assets/daniel.jpg" alt="" class="avatar">':'<b class="initials">'+esc(p.name.split(' ').slice(0,2).map(n=>n[0]).join(''))+'</b>'
 return `<header>
  ${ico(collapsed?'PanelLeftClose':'PanelLeft','collapse','Mostrar u ocultar menú','sidebutton')}<span class="divider"></span>
  <button class="headerUnit" data-do="units">${esc(unit().name)}${icon('ChevronDown',15)}</button>
  <button class="search" data-do="search" title="Buscar">${icon('Search',19)}<span>Buscar lote, recurso o sección…</span><kbd>Ctrl&nbsp; K</kbd></button>
  <div class="right">
   ${remote&&canOperate(role)?'<button class="serverMode fieldBookButton" data-do="fieldbook" title="Libreta de campo" aria-label="Libreta de campo">'+icon('ClipboardList',17)+'<span>Libreta</span></button>':''}
   ${remote?'<button class="serverMode" data-do="sync" title="Actualizar desde el servidor" aria-label="Sincronizar">'+icon('RefreshCw',15)+'<span>Servidor</span></button>':''}
   ${ico(data.theme==='noche'?'Sun':'Moon','theme','Cambiar tema')}
   <button type="button" class="iconbtn alarm" aria-label="Notificaciones" data-do="alerts" title="${count} pendientes">${icon('Bell',21)}${count?'<b>'+count+'</b>':''}</button>
   <span class="divider"></span>
   <button class="profile" data-do="profile" aria-label="Perfil de usuario">${avatar}<span><b>${esc(p.name)}</b><small>${p.position}</small></span>${icon('ChevronDown',17)}</button>
  </div>
 </header>`
}
function mobileNav(){
 const items=[
  ['nav:home',role==='field'?'HardHat':'LayoutDashboard',role==='field'?'Guardia':'Inicio'],
  ['nav:lots','Boxes','Lotes'],
  role==='manager'?['search','Search','Buscar']:['quick','Plus','Registrar'],
  role==='manager'?['nav:payments','Coins','Cobranza']:['nav:attendance','QrCode','Asistencia'],
  ['collapse','Menu','Menú']]
 return '<nav class="bottomNav" aria-label="Accesos móviles">'+items.map(([action,i,t])=>`<button data-do="${action}" ${action==='nav:'+page?'aria-current="page"':''}>${icon(i,21)}${t}</button>`).join('')+'</nav>'
}
function profileBox(){
 const p=employee()
 const info=role==='admin'?'Operación, gestión y configuración':role==='field'?'Producción, despachos y asistencia':'Consulta de indicadores y finanzas'
 if(remote)return optionsBox(p.name,[
  [p.icon,p.position,info,'about'],
  ['MapPin','Cambiar unidad',unit().name,'units'],
  ['RefreshCw','Sincronizar',server.engine+' · Versión '+server.revision,'sync'],
  ...(canOperate(role)?[['ClipboardList','Libreta de campo','Captura cifrada sin conexión','fieldbook']]:[]),
  ...(role==='admin'?[['Users','Usuarios y permisos','Cuentas y actividad reciente','accounts'],['Settings','Configuración','Nombre, logotipo y colores','settings']]:[]),
  ['LogOut',server.engine==='D1'?'Volver al acceso':'Cerrar sesión',server.engine==='D1'?'Conservar sesión de ChatGPT':'Salir de esta cuenta','signout']
 ])
 optionsBox(p.name,[
  [p.icon,p.position,info,'about'],
  ['MapPin','Cambiar unidad',unit().name,'units'],
  ...(role==='admin'?[['Settings','Configuración','Nombre, logotipo y colores','settings']]:[]),
  ['Users','Cambiar perfil','Volver a la selección de perfiles','switchrole'],
  ['LogOut','Cerrar sesión','Salir de la demostración','logout']
 ])
}
function about(){
 if(remote)return openBox('Wilo Mining · 1.0','<div class="demoInfo"><p>El servidor verifica tu cuenta, perfil y unidad. El enlace privado requiere acceso con ChatGPT. En el VPS se utiliza la cuenta de empresa.</p><p>Los registros de la demo local se conservan por separado en tu navegador. Usa datos ficticios en la demostración.</p>'+primary('Entendido','close','Check')+'</div>')
 openBox('Wilo Mining · 1.0',`<div class="demoInfo">
  <p>Los tres perfiles usan datos de demostración. El PIN de cada perfil se completa automáticamente.</p>
  ${row('Administración','Operación y finanzas')}
  ${row('Campo','Despachos y asistencia')}
  ${row('Gerencia','Consulta y reportes')}
  <p class="notice">Solo para pruebas. Los cambios quedan en este navegador. Cerrar la sesión de la demo mantiene tu sesión de ChatGPT.</p>
  <p>Los perfiles simulan la navegación. Esta versión todavía no incluye usuarios empresariales, sincronización entre equipos ni envío de declaraciones.</p>
  ${primary('Entendido','close','Check')}</div>`)
}
function period(){
 return '<div class="picker">'+icon('CalendarDays',18)+'<select aria-label="Periodo de análisis" id="period">'+Object.entries(periods).map(([n,v])=>'<option value="'+n+'" '+(+n===range?'selected':'')+'>'+v+'</option>').join('')+'</select>'+icon('ChevronDown',17)+'</div>'
}
function heading(title,actions,sub=''){
 return '<div class="heading"><div><h1>'+esc(title)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div><div class="actions">'+actions+'</div></div>'
}
function curve(points){
 let a='M'+points[0].join(' ')
 for(let i=1;i<points.length;i++){
  let [x,y]=points[i-1],[xx,yy]=points[i],h=(xx-x)*.38
  a+=' C'+(x+h)+' '+y+' '+(xx-h)+' '+yy+' '+xx+' '+yy
 }
 return a
}
function spark(values,id,color){
 const max=Math.max(...values),min=Math.min(...values),p=curve(values.map((v,i)=>[i*80/(values.length-1),29-(v-min)/(max-min||1)*24]))
 return '<svg class="spark" viewBox="-2 0 84 39" aria-hidden="true"><defs><linearGradient id="sp'+id+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".27"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></linearGradient></defs><path d="'+p+' V38 H0Z" fill="url(#sp'+id+')"/><path d="'+p+'" fill="none" stroke="'+color+'" stroke-width="2.15" stroke-linecap="round"/></svg>'
}
function tiles(s){
 let flow=s.days.length>1?s.days:summary(lots(),7).days
 let cumulative=0
 const chart=(rule)=>flow.map(d=>lots().filter(l=>l.out?.at.startsWith(d.date)).reduce((v,l)=>v+rule(l),0))
 return '<div class="metrics '+(role==='field'?'fieldReport':'')+'">'+[
  ['Truck','Mineral despachado',tons(s.total),'all',flow.map(d=>d.out)],
  ['PackageCheck','En tránsito',tons(s.transit),'transit',chart(l=>stage(l)==='En tránsito'?l.qty:0)],
  ['ListChecks','Lotes por revisar',String(s.review.length).padStart(2,'0'),'review',chart(l=>stage(l)==='En revisión'?1:0)],
  ['Coins','Por cobrar',money(s.due),'due',chart(l=>balance(l)).map(v=>cumulative+=v)]
 ].filter(item=>item[3]!=='due'||seesMoney(role)).map(([i,name,value,kind,values],j)=>'<button class="card metric" data-do="metric:'+kind+'"><span class="label">'+icon(i,21)+name+'</span><span class="mrow"><strong class="'+(value.length>10?'long':'')+'">'+esc(value)+'</strong>'+spark(values,j,j%2?'var(--blue)':'var(--teal)')+'</span></button>').join('')+'</div>'
}
let chartDays=[]
function chart(s){
 chartDays=s.days
 const days=s.days,n=days.length,peak=Math.max(10,...days.flatMap(d=>[d.out,d.received]))/100
 const step=peak<10?Math.max(1,Math.ceil(peak/5)):Math.max(5,Math.ceil(peak/30)*5)
 const max=step*6
 const graph=(id,key,color)=>{
 const coords=days.map((d,i)=>[n>1?i*600/(n-1):300,200-(d[key]/100)/max*200]),path=curve(coords)
 return '<defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".31"/><stop offset="1" stop-color="'+color+'" stop-opacity=".01"/></linearGradient></defs>'+(n===1?'<rect x="'+(key==='out'?221:315)+'" y="'+coords[0][1]+'" width="64" height="'+(200-coords[0][1])+'" fill="'+color+'" rx="4"/>':'<path d="'+path+' V200H0Z" fill="url(#'+id+')"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.6" vector-effect="non-scaling-stroke"/>')
 }
 const grid=Array.from({length:7},(_,i)=>'<div class="tick" style="bottom:'+100*i/6+'%"><span>'+step*i+' t</span></div>').join('')
 const labels=days.map((d,i)=>{
  if(n>7&&i%(n===14?2:5)!==0&&i!==n-1)return ''
  if(n>7&&i!==n-1&&i>n-3)return ''
  const txt=n===7?['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][new Date(d.date+'T12:00Z').getUTCDay()]:dateLabel(d.date)
  return '<span class="xlabel" style="left:'+(n>1?100*i/(n-1):50)+'%">'+txt+'</span>'
 }).join('')
 return panel('<div class="chartTitle"><h2>Movimiento de mineral</h2><div class="keys"><span>Despachado</span><span>Recibido</span></div></div><div class="plot" tabindex="0" role="group" aria-label="Toneladas diarias. Usa las flechas para recorrer las fechas.">'+grid+labels+'<svg preserveAspectRatio="none" viewBox="0 0 600 200" class="graph">'+graph('chartA','out','var(--teal)')+graph('chartB','received','var(--blue)')+'</svg><div class="chartLine"></div><div class="tooltip"></div></div>','chart')
}
function difference(l){
 let diff=l.inTicket.qty-l.qty
 return '<div class="delta '+(stage(l)==='En revisión'?'':'accepted')+'"><span>Diferencia</span><b>'+signed(diff)+' t</b><b>'+signed(Math.round(diff/l.qty*10000))+' %</b></div>'
}
function reviewBox(l){
 if(!l)return panel('<h2>'+icon('CircleCheck')+' Revisión de pesaje</h2>'+empty('Sin diferencias pendientes en este periodo.')+btn('Ver recepciones','nav:receipts','PackageCheck'),'review')
 return panel('<h2>'+icon('TriangleAlert',23)+' Revisión de pesaje</h2><div class="reviewHead"><strong>Lote '+esc(l.code)+'</strong>'+badge(stage(l))+'</div><div class="weigh"><div>Salida<b>'+num(l.qty)+' <small>t</small></b></div><div>Recepción<b>'+num(l.inTicket.qty)+' <small>t</small></b></div></div>'+difference(l)+btn('Comparar tickets','view:'+l.code,'Copy','btn outline wide'),'review')
}
function dashboard(){
 const s=summary(lots(),range)
 if(role==='field')return fieldHome()
 const manager=role==='manager'
 const title=manager?'Resumen ejecutivo':'Resumen operativo'
 const sub=manager?'Vista de consulta · '+unit().name:''
 const controls=period()+(manager?btn('Ver reportes','nav:reports','ChartColumn'):primary('Registrar despacho','newdispatch'))
 const last=panel('<div class="sectiontitle"><h2>Últimos despachos</h2>'+btn('Ver todos','metric:all','','link')+'</div>'+table(s.sent.slice(0,5),'home'),'recent')
 return heading(title,controls,sub)+tiles(s)+'<div class="middle">'+chart(s)+reviewBox(s.review[0])+'</div>'+opsDashboard(opsContext())+complianceDashboard(caseContext())+(manager?compareUnits():last)
}
function compareUnits(){
 return panel(`<div class="sectiontitle"><h2>Comparación de unidades</h2><span class="count">${periods[range]}</span></div>
 <div class="tablewrap"><table><thead><tr><th>Unidad</th><th>Despachado</th><th>En tránsito</th><th>En revisión</th><th>Por cobrar</th></tr></thead><tbody>
 ${data.units.map((u,i)=>{
  if(u.restricted)return ''
  const s=summary(u.lots,range)
  return `<tr data-do="compare:${i}"><td>${btn(u.name,'compare:'+i,'MapPin','tlink')}${i===data.unit?'<span class="here">Actual</span>':''}</td><td data-label="Despachado">${tons(s.total)}</td><td data-label="En tránsito">${tons(s.transit)}</td><td data-label="En revisión">${s.review.length} lotes</td><td data-label="Por cobrar"><b>${money(s.due)}</b></td></tr>`
 }).join('')}</tbody></table></div>`,'compareUnits')
}
function shiftSelector(){
 return `<div class="picker">${icon('Clock3',17)}<select id="shift" aria-label="Guardia"><option value="Día">Día</option><option value="Noche" ${shift==='Noche'?'selected':''}>Noche</option></select>${icon('ChevronDown',17)}</div>`
}
function fieldHome(){
 const active=unit().team.filter(p=>{
  const m=currentMark(unit(),p.token,shift)
  return m&&!m.end
 })
 const remaining=lots().filter(l=>stage(l)==='Disponible')
 const coming=lots().filter(l=>stage(l)==='En tránsito').sort(sortOut)
 const review=lots().filter(l=>stage(l)==='En revisión').sort(sortOut)
 const tiles=[
  ['nav:attendance','UserRoundCheck','Personal en guardia',active.length+' de '+unit().team.length],
  ['available','Boxes','Mineral disponible',tons(remaining.reduce((t,l)=>t+l.qty,0))],
  ['transit','Truck','Viajes en tránsito',String(coming.length).padStart(2,'0')],
  ['pending','Scale','Pesajes por revisar',String(review.length).padStart(2,'0')]]
 const buttons=[...(remote?[['fieldbook','ClipboardList','Libreta sin conexión']]:[]),['newlot','Pickaxe','Registrar producción'],['newdispatch','Truck','Registrar despacho'],['transit','PackageCheck','Registrar recepción']]
 const newest=[...lots()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,5)
 return heading('Mi guardia',shiftSelector()+primary('Escanear QR','scan','ScanLine'),unit().name+' · '+dateLabel(guardDate(now(),shift))+' · Hora de Perú')
 +`<div class="metrics fieldTiles">${tiles.map(([action,i,label,value])=>`<button class="card metric" data-do="${action}"><span class="label">${icon(i,19)}${label}</span><span class="mrow"><strong>${value}</strong></span></button>`).join('')}</div>
 <div class="fieldActions">${buttons.map(([a,i,t])=>btn(t,a,i,'card fieldAction')).join('')}</div>
 <div class="middle">${panel(`<div class="sectiontitle"><h2>Recepciones pendientes</h2>${btn('Ver todas','transit','','link')}</div>
 <div class="optionlist incoming">${coming.map(l=>`<button data-do="view:${l.code}">${icon('Truck',22)}<span><b>${l.code} · ${esc(l.out.dest)}</b><small>${esc(l.out.plate)} · ${dateTime(l.out.at)}</small></span><strong>${tons(l.qty)}</strong>${icon('ChevronRight',16)}</button>`).join('')||empty('No quedan entregas en tránsito.')}</div>`)}
 ${reviewBox(review[0])}</div>`
 +opsDashboard(opsContext())+panel('<div class="sectiontitle"><h2>Últimos lotes registrados</h2>'+btn('Ver todos','nav:production','','link')+'</div>'+table(newest,'production'))
}
function quickBox(){
 optionsBox('Registrar en '+unit().name,[
  ['ScanLine','Escanear QR','Registrar entrada o salida de personal','scan'],
  ['Pickaxe','Producción','Crear un lote de mineral','newlot'],
  ['Truck','Despacho','Enviar un lote a planta','newdispatch'],
  ['PackageCheck','Recepción','Elegir un viaje en tránsito','transit'],
  ['Layers','Almacén','Registrar salida de insumos','nav:warehouse'],
  ['Factory','Maquinaria','Registrar horómetro','nav:fleet'],
  ...(role==='admin'?[['FileText','Liquidación','Ver lotes por liquidar','unbilled'],['Coins','Abono','Ver saldos pendientes','unpaid'],['Wallet','Costo directo','Registrar gasto de operación','addExpense']]:[])
 ])
}
function table(rows,mode){
 if(!rows.length)return empty('Sin registros para esta selección.')
 let finance=['bills','payments'].includes(mode),prod=mode==='production',doc=mode==='docs',recv=mode==='receipts'
 const heads=finance?['Lote','Planta','Neto','Saldo','Estado','Vencimiento']:prod?['Lote','Labor','Guardia','Peso húmedo','Estado','Registro']:doc?['Lote','Destino','Guía','Ticket de salida','Ticket de planta']:recv?['Lote','Planta','Salida','Recepción','Diferencia','Estado']:['Lote','Destino','Placa','Peso de salida','Estado',mode==='home'?'Hora':'Fecha y hora']
 let html=rows.map(l=>{
  const out=l.out||{},r=l.inTicket,columns=finance?[l.code,out.dest,l.bill?money(invoiceTotal(l)):'—',l.bill?money(balance(l)):'—',{tag:payState(l)},l.bill?dateLabel(l.bill.due):'—']:prod?[l.code,l.origin,l.shift?l.shift:'Sin asignar',tons(l.qty),{tag:stage(l)},dateTime(l.at)]:doc?[l.code,out.dest,out.guide,out.ticket,r?.ticket||'Pendiente']:recv?[l.code,out.dest,tons(l.qty),r?tons(r.qty):'—',r?signed(r.qty-l.qty)+' t':'—',{tag:stage(l)}]:[l.code,out.dest||'Sin despacho',out.plate||'—',l.out?tons(l.qty):'—',{tag:stage(l)},mode==='home'&&out.at?.startsWith(day())?out.at.slice(11,16):dateTime(out.at||l.at)]
  return '<tr data-do="view:'+esc(l.code)+'">'+columns.map((v,i)=>'<td data-label="'+heads[i]+'">'+(v?.tag?badge(v.tag):!i?btn(v,'view:'+l.code,'','tlink'):esc(v))+'</td>').join('')+'</tr>'
 }).join('')
 return '<div class="tablewrap"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+html+'</tbody></table></div>'
}
function matches(l,q){
 return norm([l.code,l.origin,l.shift,l.guardDay,l.out?.dest,l.out?.plate,l.out?.guide,l.out?.ticket,l.inTicket?.ticket,...(seesMoney(role)?l.payments.map(p=>p.ref):[])].join(' ')).includes(norm(q.trim()))
}
function visible(){
 const source=scope?summary(lots(),range).sent:lots()
 return source.filter(l=>{
  if(['dispatches','docs','receipts','reports'].includes(page)&&!l.out)return false
  if(page==='bills'&&stage(l)!=='Recibido')return false
  if(page==='payments'&&!l.bill)return false
  if(filter&&filter!=='all'){
   if(filter==='due'){if(!balance(l))return false}
   else if(filter!==stage(l)&&filter!==payState(l))return false
  }
  return matches(l,query)
 }).slice().sort((a,b)=>page==='production'||page==='lots'?b.at.localeCompare(a.at):sortOut(a,b))
}
function listView(){
 const states=['bills','payments'].includes(page)?[...(page==='bills'?['Por liquidar']:[]),'Por cobrar','Pago parcial','Cobrado','due']:[...(['lots','production'].includes(page)?['Disponible']:[]),'En tránsito','En revisión','Recibido']
 const create=!canOperate(role)?'':page==='production'||page==='lots'?primary('Registrar producción','newlot'):page==='dispatches'?primary('Registrar despacho','newdispatch'):''
 const hints={docs:'Referencias de guías y tickets vinculadas a cada lote.',bills:'Elige un lote recibido para registrar su valorización.',payments:'Selecciona una liquidación para revisar o registrar abonos.',receipts:'Abre un lote en tránsito para ingresar el ticket de planta.',production:'Producción registrada en toneladas húmedas.',lots:'Consulta el recorrido de cada lote desde su origen hasta el cobro.',dispatches:'Salidas de mineral por vehículo y destino.'}
 const controls='<div class="listcontrols"><label class="inputsearch">'+icon('Search',18)+'<input id="filter" type="search" placeholder="'+(page==='production'?'Buscar lote, labor o guardia…':'Buscar lote, guía o placa…')+'" aria-label="Buscar registros" value="'+esc(query)+'"></label><div class="picker">'+icon('ListFilter',18)+'<select id="statefilter" aria-label="Estado"><option value="">Todos los estados</option>'+states.map(s=>'<option value="'+s+'" '+(filter===s?'selected':'')+'>'+(s==='due'?'Con saldo pendiente':s)+'</option>').join('')+'</select>'+icon('ChevronDown',16)+'</div>'+(scope?btn(periods[range],'clearscope','X'):'')+'</div>'
 return heading(titles[page],btn('Exportar CSV','export','Download')+create,role==='manager'?unit().name+' · Solo consulta':hints[page])+panel(controls+'<div id="filtered">'+pagedList()+'</div>')
}
function reports(){
 const s=summary(lots(),range)
 return heading('Reportes',period()+btn('Imprimir','print','Printer')+primary('Exportar CSV','reportcsv','Download'),unit().name+' · '+dateLabel(s.days[0].date)+' a '+dateLabel(day()))+tiles(s)+panel('<div class="sectiontitle"><h2>Movimiento diario</h2></div><div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Despachado</th><th>Recibido en planta</th></tr></thead><tbody>'+s.days.slice().reverse().map(d=>'<tr><td data-label="Fecha">'+dateLabel(d.date)+'</td><td data-label="Despachado">'+tons(d.out)+'</td><td data-label="Recibido">'+tons(d.received)+'</td></tr>').join('')+'</tbody></table></div><p class="footnote">Las recepciones se agrupan por fecha de pesaje en planta. Los indicadores superiores usan la fecha de despacho.</p>')
}
function render(){
 document.documentElement.dataset.theme=data.theme
 document.documentElement.dataset.accent=data.accent
 const root=$('#app'),navScroll=$('aside nav')?.scrollTop||0
 if(!role){
  document.title=data.company+' · Iniciar sesión | Wilo Mining'
  root.className='loggedOut'
  const view=accessView({data,choice,unit:loginUnit,icon,ico,esc,now,logo})
  root.innerHTML=remote?cloudAccess(view,context()):view.replace('Iniciar sesión','Demo local').replace('</form>',btn('Volver a la empresa','retry','Building2','link')+'</form>')
  return
 }
 const title=page!=='home'?titles[page]:role==='field'?'Mi guardia':role==='manager'?'Resumen ejecutivo':'Resumen operativo'
 document.title=data.company+' · '+title+' | Wilo Mining'
 root.className=(collapsed?'collapsed ':'')+(drawer?'drawer':'')
 const content=page==='release'?releasePage(setupContext()):page==='pilot'?pilotPage(setupContext()):page==='backup'?backupPage(setupContext()):page==='onboarding'?onboardingPage(setupContext()):page==='home'?dashboard():page==='reports'?reports():page==='attendance'?attendance():opPages.includes(page)?modulePage(page,opsContext()):casePages.includes(page)?casePage(page,caseContext()):listView()
 root.innerHTML=sidebar()+`<div class="shade" data-do="hide"></div><div class="work" ${drawer?'inert':''}>${toolbar()}<main>
 ${privateMode?'<p class="notice">Almacenamiento desactivado. Los cambios se perderán al recargar.</p>':''}
 ${content}
 <footer><span>Wilo Mining · 1.0 · ${remote?(server.engine==='D1'||data.dataMode!=='empty'?'Demo · '+server.engine:server.engine):'Demo local'}</span><span>${esc(unit().name)} · ${remote?'Versión '+server.revision:privateMode?'Sesión temporal':'Guardado en este navegador'}</span></footer>
 </main>${mobileNav()}</div>`
 const nav=$('aside nav'),active=nav?.querySelector('[aria-current="page"]')
 if(nav){nav.scrollTop=navScroll;if(active){const n=nav.getBoundingClientRect(),a=active.getBoundingClientRect();if(a.bottom>n.bottom)nav.scrollTop+=a.bottom-n.bottom+5;else if(a.top<n.top)nav.scrollTop+=a.top-n.top-5}}
 if(drawer)$('.mobileX')?.focus()
}
function openBox(title,html,cls=''){
 stopScan()
 modal.className=cls
 modal.innerHTML='<div class="modalTitle"><h2 id="dialogTitle">'+esc(title)+'</h2>'+ico('X','close','Cerrar')+'</div><section class="modalBody">'+html+'<p role="alert" id="error"></p></section>'
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 const input=modal.querySelector('input:not([type="hidden"]), select')
 if(input&&(!matchMedia('(max-width:700px)').matches||input.id==='global'))input.focus()
}
function closeBox(){stopScan();modal.close()}

const row=(k,v)=>'<div class="row"><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>'
function lotEvents(l){
 const entries=[['Pickaxe','Producción',l.at,l.origin+' · '+tons(l.qty)]]
 if(l.out)entries.push(['Truck','Despacho a '+l.out.dest,l.out.at,l.out.plate+' · '+l.out.guide+' · '+l.out.ticket])
 const before=l.events.filter(e=>e.old).map(e=>e.old)
 const atPlant=(ticket)=>ticket.ticket+' · '+tons(ticket.qty)+' · '+signed(ticket.qty-l.qty)+' t de diferencia'
 if(l.inTicket)entries.push(['PackageCheck','Recepción en planta',(before[0]||l.inTicket).at,atPlant(before[0]||l.inTicket)])
 let position=0
 for(const event of l.events){
  const correction=event.old?' · '+atPlant(before[++position]||l.inTicket):''
  entries.push([event.old?'Pencil':'CheckCheck',event.what,event.at,event.reason+correction])
 }
 if(l.bill&&seesMoney(role)){
  entries.push(['FileText','Liquidación',l.bill.at,money(invoiceTotal(l))+' · '+l.bill.detail])
  for(const p of l.payments)entries.push(['Coins','Abono registrado',p.at,p.ref+' · '+money(p.value)])
 }
 return '<ol class="timeline">'+entries.map(([i,title,date,info])=>`<li><div>${icon(i,18)}</div><section><b>${esc(title)}</b><small>${dateTime(date)}</small><p>${esc(info)}</p></section></li>`).join('')+'</ol>'
}
function lotDocs(l){
 let docs=[]
 if(l.out)docs.push(['Guía de remisión',l.out.guide,l.out.at],['Ticket de salida',l.out.ticket,l.out.at])
 for(const e of l.events)if(e.old)docs.push(['Ticket anterior',e.old.ticket,e.old.at])
 if(l.inTicket)docs.push(['Ticket de planta',l.inTicket.ticket,l.inTicket.at])
 if(seesMoney(role)){
  if(l.bill?.assay)docs.push(['Ensayo de planta',l.bill.assay.ref,l.bill.at])
  for(const p of l.payments)docs.push(['Referencia del abono',p.ref,p.at])
 }
 return docs.length?'<p class="muted">Referencias registradas para este lote.</p>'+docs.map(([title,ref,at])=>`<div class="docRef">${icon('FileCheck2',21)}<div><small>${title}</small><b>${esc(ref)}</b></div><small>${dateLabel(at)}</small></div>`).join(''):empty('El lote aún no tiene documentos registrados.')
}
function detail(l,tab='summary'){
 ensure(l,'Este lote no está disponible en la unidad activa.')
 const out=l.out,r=l.inTicket,b=l.bill
 const tabs=[['summary','Resumen'],['events','Historial'],['refs','Documentos']]
 const top=`<div class="lotTop"><strong>${esc(unit().name)}</strong>${badge(stage(l))}</div>
 <div class="lotTabs" role="group" aria-label="Vista del lote">${tabs.map(([key,text])=>`<button type="button" data-do="lot${key}:${l.code}" aria-pressed="${key===tab}">${text}</button>`).join('')}</div>`
 if(tab!=='summary')return openBox('Lote '+l.code,top+(tab==='events'?lotEvents(l):lotDocs(l)),'drawerModal')
 let h=row('Labor',l.origin)+row('Producción',tons(l.qty)+' · '+dateLabel(l.guardDay||l.at))+row('Guardia',l.shift||'Sin asignar (registro anterior)')
 if(!out){
  if(canOperate(role))h+=primary('Registrar despacho','newdispatch:'+l.code,'Truck')
 }else{
  h+=row('Planta',out.dest)+row('Placa',out.plate)+row('Guía',out.guide)
  if(out.weighing)h+=row('Bruto − tara',tons(out.weighing.gross)+' − '+tons(out.weighing.tare)+' = '+tons(l.qty))
  if(r)h+='<div class="tickets">'+[['Salida',out,l.qty],['Recepción',r,r.qty]].map(([label,t,q])=>'<div>'+icon('ReceiptText',19)+'<span>'+label+'</span><b>'+tons(q)+'</b><small>'+esc(t.ticket)+'</small><small>'+dateTime(t.at)+'</small></div>').join('')+'</div>'+difference(l)
  else h+=row('Salida',dateTime(out.at))+row('Ticket de salida',out.ticket)
  if(l.events.length){
   const e=l.events.at(-1)
   h+='<div class="history"><div><b>'+esc(e.what)+' · '+dateTime(e.at)+'</b><br>'+(e.old?'Ticket anterior '+esc(e.old.ticket)+' · '+tons(e.old.qty)+'<br>':'')+esc(e.reason)+'</div></div>'
  }
  if(!r&&canOperate(role))h+=primary('Registrar recepción','receive:'+l.code,'PackageCheck')
  if(r&&!b&&!l.locked&&canOperate(role)){
   const review=stage(l)==='En revisión'
   const adminAction=review?primary('Aceptar diferencia','accept:'+l.code,'Check'):primary('Registrar liquidación','liquidate:'+l.code,'FileText')
   h+='<div class="btnrow">'+btn('Rectificar pesaje','receive:'+l.code,'SquarePen')+(role==='admin'?adminAction:'')+'</div>'
  }
  if(b&&seesMoney(role)){
   if(b.assay)h+='<h3>Ensayo de planta</h3>'+row('Referencia',b.assay.ref)+row('Humedad',num(b.assay.moisture)+' %')+row('Peso seco',tons(b.assay.dry))
   h+='<h3>Liquidación</h3>'+row('Valorización',b.detail)+row('Importe bruto',money(b.gross))+row('Deducciones',money(b.discount))+row('Neto',money(invoiceTotal(l)))+row('Vencimiento',dateLabel(b.due))+'<h3>Cobranza</h3>'+l.payments.map(p=>row(p.ref+' · '+dateLabel(p.at),money(p.value))).join('')+row('Saldo por cobrar',money(balance(l)))
   if(!balance(l))h+=badge('Cobrado')
   else if(role==='admin')h+=primary('Registrar abono','pay:'+l.code,'Banknote')
  }
 }
 if(l.capture||out?.capture){
  h+='<h3>Sincronización de campo</h3>'
  for(const [label,event] of [['Producción',l],['Despacho',out]])if(event?.capture){
   h+='<div class="history"><div><b>'+label+' · Libreta de campo</b><br>Capturado: '+dateTime(event.at)+'<br>Confirmado: '+dateTime(event.capture.confirmedAt)+'<br>Recibo: '+esc(event.capture.key.slice(0,8))+'</div></div>'
  }
  h+='<p class="muted">La hora de captura procede del dispositivo. La confirmación corresponde al servidor.</p>'
 }
 const usage=unit().ops.stock.filter(m=>m.kind==='out'&&m.lot===l.code)
 const costs=seesMoney(role)?costRows(unit()).filter(m=>m.lot===l.code):[]
 if(usage.length||costs.length){
  h+='<h3>Recursos asociados</h3>'+usage.map(m=>row(unit().ops.items.find(i=>i.code===m.item).name,num(m.qty)+' '+unit().ops.items.find(i=>i.code===m.item).measure)).join('')
  if(seesMoney(role))h+=row('Costos directos asociados',money(costs.reduce((sum,m)=>sum+m.amount,0)))+'<p class="muted">Incluye los consumos y costos vinculados a este lote.</p>'
 }
 openBox('Lote '+l.code,top+h,'drawerModal')
}

function field(label,name,placeholder='',type='text',value='',extra=''){
 return '<label class="field"><span>'+esc(label)+'</span><input type="'+type+'" name="'+name+'" placeholder="'+esc(placeholder)+'" value="'+esc(value)+'" maxlength="80" '+extra+' required></label>'
}
const amount=(label,name,value='')=>field(label,name,'0,00','text',value,'inputmode="decimal" autocomplete="off"')
const optional=(label,name,placeholder,numeric=false)=>field(label,name,placeholder,'text','',numeric?'inputmode="decimal"':'').replace(' required>','>')
const weighFields='<details class="extras"><summary>Verificar bruto y tara · opcional</summary><div class="pair">'+optional('Bruto (t)','grossWeight','32,40',true)+optional('Tara (t)','tare','12,40',true)+'</div><output id="netWeight">Se comprueba el peso neto del lote completo.</output></details>'
const assayFields='<details class="extras"><summary>Humedad y peso seco · opcional</summary><div class="pair">'+optional('Humedad (%)','moisture','5,00',true)+optional('Ref. del ensayo','labRef','LAB-048')+'</div><output id="dryWeight">Se usa el peso húmedo recibido en planta.</output></details>'
function form(action,items,submit,id='',back='close'){
 return '<form data-form="'+action+'" data-id="'+esc(id)+'">'+items+'<div class="btnrow end">'+btn('Cancelar',back)+'<button class="btn primary" type="submit">'+esc(submit)+'</button></div><p class="formError" role="alert"></p></form>'
}
function newProduction(){
 const prefix=data.unit?'VN':'NA',next=1+Math.max(...lots().map(l=>Number(l.code.match(/^..-(\d{1,6})$/)?.[1]||0)))
 openBox('Registrar producción',form('newlot',field('Código de lote','code','NA-052','text',prefix+'-'+String(next).padStart(3,'0'))+field('Labor de origen','origin','Ej. Nivel 1250')+'<label class="field"><span>Guardia de producción</span><select name="shift"><option>Día</option><option '+(shift==='Noche'?'selected':'')+'>Noche</option></select></label>'+amount('Peso húmedo (t)','qty')+'<p class="muted">El lote quedará disponible para despacho en '+esc(unit().name)+'.</p>','Guardar lote'))
}
function newDispatch(id){
 const available=lots().filter(l=>!l.out)
 if(!available.length)return openBox('Registrar despacho',empty('Crea un lote disponible en esta unidad.')+primary('Registrar producción','newlot'))
 const options=available.map(l=>'<option value="'+l.code+'" '+(id===l.code?'selected':'')+'>'+l.code+' · '+tons(l.qty)+' · '+esc(l.origin)+'</option>').join('')
 openBox('Registrar despacho',form('dispatch','<label class="field"><span>Lote disponible · salida completa</span><select name="lot">'+options+'</select></label>'+field('Planta de destino','dest','Ej. Planta Nazca','text','','list="dests"')+'<datalist id="dests"><option>Planta Nazca</option><option>Planta Marcona</option><option>Planta Acarí</option></datalist>'+field('Placa','plate','V8P-241')+field('Guía de remisión','guide','T001-001249')+field('Ticket de salida','ticket','S-458')+weighFields+'<p class="muted">Se registra la referencia de la guía ya emitida.</p>','Confirmar despacho'))
}
function lotDialog(type,l){
 const info='<div class="row"><span>'+esc(l.code)+'</span><b>'+tons(l.qty)+' · Salida</b></div>'
 let f,title,action
 if(type==='receive'){
  title=l.inTicket?'Rectificar pesaje':'Registrar recepción'
  f=field('Ticket de planta','ticket','Ej. B-811-R')+amount('Peso húmedo recibido (t)','qty')+(l.inTicket?field('Motivo del cambio','reason','Ej. Corrección de balanza')+'<p class="muted">Se conservará el ticket anterior en el historial.</p>':'')
  action='Guardar pesaje'
 }else if(type==='accept'){
  title='Aceptar diferencia';f=difference(l)+field('Sustento de revisión','reason','Escribe el motivo de la aceptación')+'<p class="muted">La diferencia seguirá visible en el expediente del lote.</p>';action='Confirmar revisión'
 }else if(type==='liquidate'){
  title='Registrar liquidación';f=assayFields+amount('Importe bruto (S/)','gross')+amount('Deducciones (S/)','discount','0')+field('Calidad y criterio de valorización','detail','Ej. Ensayo de planta y tarifa pactada')+field('Vencimiento','due','','date',shiftDay(day(),15));action='Guardar liquidación'
 }else{
  title='Registrar abono';f=row('Saldo actual',money(balance(l)))+amount('Importe (S/)','amount')+field('Referencia del pago','ref','Ej. OP-0032');action='Confirmar abono'
 }
 openBox(title,form(type,info+f,action,l.code,'view:'+l.code))
}
function optionsBox(title,items){
 openBox(title,'<div class="optionlist">'+items.map(([i,name,detail,action])=>'<button data-do="'+esc(action)+'">'+icon(i)+'<span><b>'+esc(name)+'</b><small>'+esc(detail)+'</small></span>'+icon('ChevronRight',17)+'</button>').join('')+'</div>')
}
function settings(){
 pendingLogo=data.logo||''
 const company=field('Nombre de la empresa','company','','text',data.company,'style="font-weight:600"')
 const menu=(label,name,options)=>`<label class="field"><span>${label}</span><select name="${name}">${options.map(([v,label])=>'<option value="'+v+'" '+(data[name]===v?'selected':'')+'>'+label+'</option>').join('')}</select></label>`
 const brand=`<div class="brandPreview">${logo()}<b>${esc(data.company)}</b></div>
 <div class="logoPicker"><label class="btn">${icon('Upload',17)} Cargar logo<input type="file" id="brandFile" accept="image/png,image/jpeg,image/webp"></label>${btn(data.dataMode==='empty'?'Quitar logo':'Usar original','clearlogo','RotateCcw','link')}</div>
 <small>PNG, JPG o WebP de hasta 600 KB. No cargues logos reales en la demostración.</small>`
 openBox('Configuración',form('settings',brand+company+
 menu('Apariencia','theme',[['corporativo','Corporativo · Azul y blanco'],['claro','Claro · Menta'],['noche','Medianoche · Oscuro']])+
 menu('Color de marca','accent',[['turquesa','Turquesa'],['indigo','Índigo'],['bosque','Bosque']])+
 '<p class="notice">Los cambios se aplican a ambas unidades.</p>','Guardar cambios')+
 (remote?'':btn('Restablecer datos de prueba','reset','RotateCcw','link secondary')),'drawerModal')
}
async function readBrand(input){
 const file=input.files[0]
 if(!file)return
 const form=input.closest('form'),saveButton=form.querySelector('button[type="submit"]')
 saveButton.disabled=true
 try{
  ensure(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=600000,'Usa una imagen PNG, JPG o WebP de hasta 600 KB.')
  const bitmap=await createImageBitmap(file).catch(()=>null)
  ensure(bitmap,'No se pudo abrir el logo. Revisa el archivo.')
  bitmap.close()
  const src=await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=()=>reject(Error('No se pudo leer el logo.'))
   reader.readAsDataURL(file)
  })
  if(!input.isConnected||!modal.open)return
  pendingLogo=src
  $('.brandPreview img').src=src
  form.querySelector('.formError').textContent=''
 }finally{saveButton.disabled=false;input.value=''}
}
function pagedList(){
 const rows=visible()
 const p=pageSlice(rows,index)
 index=p.current
 if(!rows.length)return empty('No hay registros que coincidan.')+(query||scope||filter?'<div class="centerReset">'+btn('Limpiar filtros','clearfilters','RotateCcw')+'</div>':'')
 return table(p.items,page)+`<div class="paging"><span>${p.start+1}–${p.end} de ${rows.length} registros</span>
 <div><button class="iconbtn" data-do="paginate:prev" aria-label="Página anterior" ${index===0?'disabled':''}>${icon('ChevronLeft',17)}</button><span>${index+1} / ${p.last+1}</span><button aria-label="Página siguiente" class="iconbtn" data-do="paginate:next" ${index===p.last?'disabled':''}>${icon('ChevronRight',17)}</button></div></div>`
}
function clearSavedViews(){
 for(const r of Object.keys(profiles))for(let u=0;u<data.units.length;u++){
  for(const [id] of pages)setSession(['wilo-02',r,u,id].join('-'),null)
  setSession('wilo-02-shift-'+r+'-'+u,null)
  setSession('wilo-02-range-'+r+'-'+u,null)
 }
}
function searchDialog(){
 searchCursor=0
 openBox('Buscar en '+unit().name,`<label class="inputsearch">${icon('Search',18)}<input id="global" type="search" placeholder="Sección, lote, guía, placa o ticket…" aria-label="Buscar en la unidad" autocomplete="off"></label><div class="optionlist results" id="found">${globalResults('')}</div>`,'searchDialog')
}
function globalResults(q){
 const term=norm(q.trim())
 const nav=modulesFor(role).flatMap(g=>g[1])
 const sections=nav.filter(([,name])=>norm(name).includes(term)).map(([id,title,i])=>btn(title,'nav:'+id,i,'resultAction'))
 const commands=[['Registrar producción','newlot','Pickaxe'],['Registrar despacho','newdispatch','Truck'],['Escanear QR','scan','ScanLine'],['Nuevo trabajador','newworker','UserPlus'],['Configuración','settings','Settings'],['Cambiar unidad','units','MapPin']]
 const actions=commands.filter(([title,action])=>allows(role,action)&&norm(title).includes(term)).map(([title,action,i])=>btn(title,action,i,'resultAction'))
 const staff=term&&canOperate(role)?unit().team.filter(p=>norm(p.id+' '+p.name+' '+p.role).includes(term)).map(p=>btn(p.name+' · '+p.id,'staff:'+p.token,'UserRound','resultAction')):[]
 const matching=lots().filter(l=>matches(l,q)).sort((a,b)=>(b.out?.at||b.at).localeCompare(a.out?.at||a.at))
 const rows=matching.slice(0,term?50:5).map(l=>`<button data-do="view:${l.code}">${icon('Boxes')}<span><b>${esc(l.code)} · ${esc(l.out?.dest||l.origin)}</b><small>${esc(l.out?l.out.plate+' · '+l.out.guide:'Sin despacho')}</small></span>${badge(stage(l))}</button>`)
 const group=(title,entries)=>entries.length?'<div class="resultTitle">'+title+'</div>'+entries.join(''):''
 const resources=term?[...stockList(unit()).filter(i=>norm(i.code+' '+i.name).includes(term)).map(i=>btn(i.name,'itemDetail:'+i.code,'Layers','resultAction')),...fleet(unit()).filter(e=>norm(e.code+' '+e.name).includes(term)).map(e=>btn(e.name,'machineDetail:'+e.code,'Factory','resultAction'))]:[]
 const documents=role!=='field'&&term?unit().casebook.docs.filter(d=>norm(d.title+' '+d.code+' '+currentVersion(d).ref).includes(term)).map(d=>btn(d.title,'docDetail:'+d.code,'FileText','resultAction')):[]
 const html=group('Expediente',documents)+group('Recursos',resources)+group('Acciones',actions)+group('Personal',staff)+group('Secciones',term?sections:sections.slice(0,4))+group(term?'Lotes':'Lotes recientes',rows)
 return html||empty('Sin coincidencias en '+unit().name+'.')
}
function notifications(){
 const all=alertItems()
 const stock=stockList(unit()).filter(i=>i.low),machines=fleet(unit()).filter(e=>e.status!=='Al día')
 const resources=[...stock.map(i=>btn(i.name+' · Stock bajo','itemDetail:'+i.code,'Layers','resultAction')),...machines.map(e=>btn(e.name+' · '+e.status,'machineDetail:'+e.code,'Factory','resultAction'))]
 const compliance=role!=='field'?caseAlerts(caseContext()).map(a=>btn(a.title,a.action,a.icon,'resultAction')):[]
 const group=(title,items)=>items.length?`<div class="sectiontitle"><h3>${title}</h3><span class="badge neutral">${items.length}</span></div><div class="optionlist">${items.map(({l,detail,i})=>`<button data-do="view:${l.code}">${icon(i)}<span><b>${esc(l.code)} · ${esc(l.out.dest)}</b><small>${esc(detail)}</small></span>${icon('ChevronRight',16)}</button>`).join('')}</div>`:''
 openBox('Notificaciones',`<p class="muted">${esc(unit().name)} · Pendientes de todos los periodos</p>`+(compliance.length?'<h3>Expediente y seguimiento</h3><div class="optionlist">'+compliance.join('')+'</div>':'')+(resources.length?'<h3>Almacén y maquinaria</h3><div class="optionlist">'+resources.join('')+'</div>':'')+(all.length?
 group('Pesajes por revisar',all.filter(i=>i.type==='Pesaje'))+group('Saldos por cobrar',all.filter(i=>i.type==='Cobranza')):resources.length||compliance.length?'':empty('No hay pendientes en la unidad.')),'drawerModal noticeDrawer')
}

function attendance(){
 const active=unit().team.map(p=>currentMark(unit(),p.token,shift)).filter(Boolean)
 const one=(p)=>{
  const m=currentMark(unit(),p.token,shift)
  return '<tr><td><span class="worker"><span class="initials">'+esc(p.name.split(' ').slice(0,2).map(w=>w[0]).join(''))+'</span><span><b>'+esc(p.name)+'</b><small>'+esc(p.role)+' · '+esc(p.id)+'</small></span></span></td><td data-label="Entrada">'+(m?(m.day!==guardDate(now(),shift)?dateTime(m.start):m.start.slice(11,16)):'—')+'</td><td data-label="Salida">'+(m?.end?.slice(11,16)||'—')+'</td><td data-label="Estado">'+badge(m?.end?'Salida registrada':m?'En guardia':'Sin marcar')+'</td><td><div class="opBtns">'+btn('Credencial','card:'+p.token,'QrCode','link')+btn('Historial','workerHistory:'+p.token,'History','link')+'</div></td><td>'+(m?.end?btn('Ver registro','check:'+p.token,'History','link'):btn(m?'Salida':'Entrada','check:'+p.token,m?'LogOut':'LogIn'))+'</td></tr>'
 }
 return heading('Asistencia',btn('Nuevo trabajador','newworker','UserPlus')+btn('Exportar CSV','attendancecsv','Download')+primary('Escanear QR','scan','ScanLine'),unit().name+' · '+dateLabel(guardDate(now(),shift))+' · Hora de Perú')+panel('<div class="sectiontitle"><div class="actions"><h2>Personal de guardia</h2><div class="picker">'+icon('Clock3',17)+'<select id="shift" aria-label="Guardia"><option>Día</option><option '+(shift==='Noche'?'selected':'')+'>Noche</option></select>'+icon('ChevronDown',17)+'</div></div><b class="count">'+active.filter(m=>!m.end).length+' en guardia · '+unit().team.length+' asignados</b></div><div class="tablewrap"><table class="workers"><thead><tr><th>Trabajador</th><th>Entrada</th><th>Salida</th><th>Estado</th><th>QR individual</th><th>Acción</th></tr></thead><tbody>'+unit().team.map(one).join('')+'</tbody></table></div><p class="footnote">Confirma la identidad antes de marcar. El QR identifica la credencial y se puede copiar. Se registra una entrada y una salida por guardia.</p>')+panel('<div class="sectiontitle"><h2>Historial de marcaciones</h2></div>'+(unit().marks.length?'<div class="log">'+unit().marks.map(m=>row(person(m.token).name+' · '+m.shift,dateTime(m.start)+' / '+(m.end?dateTime(m.end):'En guardia'))).join('')+'</div>':empty('Aún no hay marcaciones en esta unidad.')),'logs')
}
function qrCanvas(token){
 const pixels=matrix(token),canvas=document.createElement('canvas')
 canvas.width=canvas.height=(pixels.length+8)*14
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#091e2f'
 pixels.forEach((r,y)=>r.forEach((v,x)=>{if(v)ctx.fillRect((x+4)*14,(y+4)*14,14,14)}))
 return canvas
}
function card(p){
 openBox('Credencial individual','<div class="credential"><div>'+logo()+' '+esc(data.company)+'</div><h2>'+esc(p.name)+'</h2><span>'+esc(p.role)+' · '+p.id+'</span><img src="'+qrCanvas(p.token).toDataURL()+'" alt="QR individual"><strong>'+p.token+'</strong><small>'+esc(unit().name)+(remote&&server?.engine==='PostgreSQL'&&data.dataMode==='empty'?' · Credencial interna':' · DEMO')+'</small></div><div class="btnrow">'+btn('Descargar QR','downloadqr:'+p.token,'Download')+btn('Imprimir fotocheck','print','Printer')+primary('Marcar asistencia','check:'+p.token,'Clock3')+'</div><p class="muted">El QR contiene solo el identificador de la credencial. Puedes imprimirlo o abrirlo en otra pantalla y leerlo desde el equipo del supervisor.</p>')
}
function check(p){
 const m=currentMark(unit(),p.token,shift)
 const action=m?'salida':'entrada'
 let s=row('Trabajador',p.name)+row('Código laboral',p.id)+row('Guardia',shift+' · '+unit().name)+row('Fecha de guardia',dateLabel(m?.day||guardDate(now(),shift)))+(m?row('Entrada',m.start.slice(11,16)):'')
 if(m?.end)s+=row('Salida',m.end.slice(11,16))+'<p class="notice">Esta guardia ya está cerrada.</p>'
 else s=form('mark',s+row('Hora de Perú',now().slice(11,16))+'<input type="hidden" name="direction" value="'+action+'"><p class="notice">Verifica que la credencial corresponda a la persona presente.</p>','Confirmar '+action,p.token)
 openBox(m?.end?'Registro de asistencia':'Confirmar '+action,s)
}
function scanForm(){
 openBox('Escanear QR','<div id="cameraSlot">'+btn('Activar cámara','camera','Camera','btn outline wide')+'</div><p class="muted">También puedes usar un lector USB o escribir el código que aparece debajo del QR de la credencial.</p>'+form('scan',field('Código de la credencial','token','Ej. '+unit().team[0].token,'text','','autocomplete="off"'),'Verificar código')+'<div class="file"><label class="btn wide">'+icon('FileImage',18)+' Leer imagen de QR<input type="file" accept="image/png,image/jpeg" id="qrfile"></label></div><p class="muted">Usa el PNG descargado desde Credencial. La imagen se procesa en tu dispositivo.</p>')
}
function stopScan(){
 clearTimeout(scanner)
 if(camera)camera.getTracks().forEach(t=>t.stop())
 camera=null
}
function tokenMatch(token){
 const p=person(token.trim().toUpperCase())
 ensure(p,'Credencial desconocida en '+unit().name+'. Revisa el código o la unidad.')
 stopScan();check(p)
}
async function detector(){
 if(!('BarcodeDetector' in window))return null
 try{if((await BarcodeDetector.getSupportedFormats()).includes('qr_code'))return new BarcodeDetector({formats:['qr_code']})}catch{}
 return null
}
async function scanCamera(){
 const slot=$('#cameraSlot')
 if(slot.querySelector('button')?.disabled)return
 slot.querySelector('button').disabled=true
 const decoder=await detector()
 if(!decoder||!navigator.mediaDevices?.getUserMedia){slot.innerHTML='<p class="notice">Este navegador no admite lectura por cámara. Usa el PNG, un lector USB o el código manual.</p>';return}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
  if(!modal.open||!slot.isConnected){stream.getTracks().forEach(t=>t.stop());return}
  camera=stream
  slot.innerHTML='<video playsinline autoplay muted></video>'+btn('Detener cámara','scan','X')
  const v=slot.querySelector('video');v.srcObject=stream;await v.play()
  const run=async()=>{
   if(camera!==stream)return
   try{
    const codes=await decoder.detect(v)
    if(camera!==stream)return
    if(codes.length){tokenMatch(codes[0].rawValue);return}
   }catch(e){if(camera===stream)error(e)}
   if(camera===stream)scanner=setTimeout(run,320)
  };run()
 }catch{stopScan();slot.innerHTML='<p class="notice">No se pudo iniciar la cámara. Comprueba los permisos o usa el ingreso manual.</p>'}
}
// En equipos sin detector nativo solo se cotejan los PNG limpios exportados por la demo.
async function readQR(file){
 if(!file)return
 ensure(file.size<6000000,'La imagen supera los 6 MB.')
 const src=await createImageBitmap(file),decoder=await detector()
 try{
  if(decoder){const codes=await decoder.detect(src);if(codes[0]){tokenMatch(codes[0].rawValue);return}}
  const tmp=document.createElement('canvas')
  const ctx=tmp.getContext('2d',{willReadFrequently:true})
  for(const p of unit().team){
   let pix=matrix(p.token),w=pix.length+8
   tmp.width=tmp.height=w;ctx.imageSmoothingEnabled=false;ctx.drawImage(src,0,0,w,w)
   const d=ctx.getImageData(0,0,w,w).data
   if(pix.every((row,i)=>row.every((b,j)=>b===(d[4*((i+4)*w+j+4)]<128)))){tokenMatch(p.token);return}
  }
  throw Error('No se reconoció el QR. Usa el PNG original de esta unidad o ingresa su código.')
 }finally{src.close()}
}
function download(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
function csv(name,rows){
 const cell=v=>{let s=String(v??''); if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 download(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'-'+unit().name+'-'+day()+'.csv')
}
function exportLots(){
 const moneyAccess=seesMoney(role)
 const headers=['Lote','Labor','Guardia','Fecha de guardia','Peso de origen (t)','Guía','Placa','Destino','Salida','Ticket salida','Ticket planta','Recepción (t)','Estado','Bruto (t)','Tara (t)']
 if(moneyAccess)headers.push('Neto (PEN)','Saldo (PEN)','Humedad (%)','Peso seco (t)','Ensayo')
 const rows=visible().map(l=>{
  const out=l.out,r=l.inTicket,b=l.bill
  const record=[l.code,l.origin,l.shift||'',l.guardDay||'',num(l.qty),out?.guide,out?.plate,out?.dest,out?.at,out?.ticket,r?.ticket,r?num(r.qty):'',stage(l),out?.weighing?num(out.weighing.gross):'',out?.weighing?num(out.weighing.tare):'']
  if(moneyAccess)record.push(b?num(invoiceTotal(l)):'',b?num(balance(l)):'',b?.assay?num(b.assay.moisture):'',b?.assay?num(b.assay.dry):'',b?.assay?.ref)
  return record
 })
 csv(titles[page],[headers,...rows])
}
function action(s){
 const [a,id]=s.split(':')
 if(!role&&a==='demoLocal'&&server?.engine==='D1')return localMode()
 if(!role&&a==='retry')return connect()
 if(a==='fieldbook'){location.assign('/offline.html');return}
 if(remote&&role){
  if(a==='signout'){signOut().catch(error);return}
  if(a==='sync'){closeBox();syncNow().catch(error);return}
  if(role==='admin'){
   if(a==='accounts')return showAccounts()
   if(a==='addAccount'||a==='editAccount'){
    const person=server.users.find(u=>u.id===id)
    return openBox(person?'Editar permisos':'Nuevo usuario',accountForm(context(),person))
   }
  }
 }
 if(!role){
  if(a==='choose'&&roleExists(id)){choice=id;render();$('[data-do="choose:'+choice+'"]')?.focus();return}
  if(a==='prefill'||a==='reveal'){togglePin(a==='prefill');return}
  if(!['theme','about','close'].includes(a))return
 }else ensure(allows(role,a),'Acción no disponible para este perfil.')
 if(role&&['itemDetail','machineDetail','addItem','stockIn','stockOut','addMachine','meter','serviceEquipment','addExpense'].includes(a)){
   const [title,body]=opsDialog(opsContext(),a,id)
   return openBox(title,body,['itemDetail','machineDetail'].includes(a)?'drawerModal':'')
 }
 if(role&&a==='calcDue'){
  const f=modal.querySelector('form')
  f.elements.due.value=suggestDue(f.elements.start.value,$('#due-count').value,$('#due-mode').value,$('#due-excluded').value)
  toast('Fecha orientativa calculada. Confirma el plazo.');return
 }
 if(role&&['profileDetail','editProfile','addDoc','docDetail','revDoc','reviewDoc','archiveDoc','addTask','taskDetail','editTask','addReport','reportDetail','reviewReport','addReceipt'].includes(a)){
  const [title,body]=caseDialog(caseContext(),a,id)
  return openBox(title,body,['profileDetail','docDetail','taskDetail','reportDetail'].includes(a)?'drawerModal caseDrawer':'')
 }
 if(role==='admin'&&remote){
  if(a==='releaseReport'){
   ensure(server.release,'Sincroniza el diagnóstico del servidor.')
   return download(new Blob([JSON.stringify(supportReport(server.release),null,2)],{type:'application/json'}),'Wilo-Mining-diagnostico-'+day()+'.json')
  }
  if(a==='pilotExport')return pilotExport(setupContext())
  if(pilotOps.includes(a)){const [title,body]=pilotDialog(a,id,setupContext());return openBox(title,body,'drawerModal')}
  if(a==='backupCreate'||a==='backupVerify')return openBox(a==='backupCreate'?'Crear respaldo cifrado':'Comprobar respaldo',backupForm(a,setupContext()),'drawerModal')
  if(a==='backupAudit')return auditBackup().catch(error)
  if(a==='setupIdentity')return openBox('Identidad de empresa',identityForm(setupContext()))
  if(a==='setupTemplate'&&Object.hasOwn(importTypes,id))return download(new Blob([csvTemplate(id)],{type:'text/csv;charset=utf-8'}),'Plantilla-'+id+'.csv')
  if(a==='startImport'&&Object.hasOwn(importTypes,id))return openBox('Importar · '+importTypes[id].label,importForm(id,setupContext()),'drawerModal')
  if(a==='undoBatch')return openBox('Revertir importación',undoForm(id,setupContext()))
 }
 if(role&&a==='caseExport')return caseExport(page,caseContext())
 if(role&&a==='reportDetailCsv')return reportCsv(caseContext(),id)
 if(role&&a==='opAlert')return routeTo(id,{filter:id==='warehouse'?'Stock bajo':'Pendientes',query:''})
 if(role&&a==='exportOps')return exportOps(page,opsContext())
 if(role&&a==='workerHistory'){ensure(person(id),'Trabajador desconocido.');return openBox('Historial individual',workerHistory(opsContext(),person(id)),'drawerModal')}
 if(role&&a==='workerCsv'){ensure(person(id),'Trabajador desconocido.');return csv('Historial-'+person(id).id,[['Guardia','Fecha','Entrada','Salida','Minutos'],...unit().marks.filter(m=>m.token===id).map(m=>[m.shift,m.day,m.start,m.end,durationMinutes(m)])])}
 switch(a){
 case 'nav':if(modal.open&&$('#found'))routeTo(id,{query:'',filter:'',scope:false,index:0});else routeTo(id);break
 case 'hide':drawer=false;render();$('.sidebutton')?.focus();break
 case 'collapse':
  if(matchMedia('(max-width:1000px)').matches)drawer=!drawer
  else{collapsed=!collapsed;setSession('wilo-02-compact',collapsed)}
  render();break
 case 'close':closeBox();break
 case 'logout':case 'switchrole':logout();break
 case 'units':optionsBox('Unidad minera',data.units.map((u,i)=>['MapPin',u.name,i===data.unit?'Unidad actual':'Ver operación','unit:'+i]).filter((_,i)=>!data.units[i].restricted));break
 case 'unit':case 'compare':routeTo(a==='compare'?'home':page,a==='compare'?{range}:{},Number(id));toast('Unidad activa · '+unit().name);break
 case 'theme':data.theme=data.theme==='noche'?(data.previous||'corporativo'):'noche';save();break
 case 'profile':profileBox();break
 case 'about':about();break
 case 'settings':if(drawer){drawer=false;render()}settings();break
 case 'clearlogo':pendingLogo='';$('.brandPreview img').src=data.dataMode==='empty'?'assets/field-192.png':'assets/cerro.svg';$('.formError').textContent='';break
 case 'reset':openBox('Restablecer demostración',form('reset','<p>Esto elimina los cambios locales de ambas unidades, incluidas las marcaciones y los abonos, y recupera los datos ficticios iniciales.</p>','Restablecer','', 'settings'));break
 case 'search':searchDialog();break
 case 'alerts':notifications();break
 case 'quick':quickBox();break
 case 'transit':goto('receipts','En tránsito');break
 case 'pending':goto('receipts','En revisión');break
 case 'available':goto('lots','Disponible');break
 case 'unbilled':goto('bills','Por liquidar');break
 case 'unpaid':goto('payments','due');break
 case 'staff':routeTo('attendance');card(person(id));break
 case 'clearfilters':filter=query='';scope=false;index=0;saveView();render();break
 case 'paginate':index+=id==='next'?1:-1;render();saveView();window.scrollTo(0,0);break
 case 'lotsummary':case 'lotevents':case 'lotrefs':detail(findLot(id),a.slice(3));break
 case 'metric':goto(id==='due'?'payments':id==='review'?'receipts':'dispatches',({due:'due',review:'En revisión',transit:'En tránsito'})[id]||'',true);break
 case 'clearscope':scope=false;index=0;saveView();render();break
 case 'view':detail(findLot(id),page==='docs'&&!modal.open?'refs':'summary');break
 case 'newdispatch':newDispatch(id);break
 case 'newlot':newProduction();break
 case 'receive':case 'accept':case 'pay':case 'liquidate':lotDialog(a,findLot(id));break
 case 'export':exportLots();break
 case 'print':window.print();break
 case 'reportcsv':csv('Movimiento',[['Fecha','Despachado (t)','Recibido (t)'],...summary(lots(),range).days.map(d=>[d.date,num(d.out),num(d.received)])]);break
 case 'attendancecsv':csv('Asistencia',[['Trabajador','Nombre','Guardia','Fecha','Entrada','Salida'],...unit().marks.map(m=>[person(m.token).id,person(m.token).name,m.shift,m.day,m.start,m.end])]);break
 case 'newworker':
  if(page!=='attendance')routeTo('attendance')
  openBox('Nuevo trabajador',form('worker',
   '<p class="notice">Usa un nombre ficticio para esta beta.</p>'+
   field('Nombre del trabajador','name','Ej. Iván Cruz','text','','autocomplete="off"')+
   field('Cargo','role','Ej. Operador','text','','autocomplete="off"')+
   '<p class="muted">Se asignará un código individual en '+esc(unit().name)+'. El QR solo contiene el código de la credencial.</p>','Crear credencial'))
  break
 case 'scan':if(page!=='attendance')routeTo('attendance');scanForm();break
 case 'camera':scanCamera();break
 case 'check':check(person(id));break
 case 'card':card(person(id));break
 case 'downloadqr':qrCanvas(id).toBlob(b=>download(b,'QR-'+person(id).id+'.png'));break
 }
}
function error(e){
 let target=modal.open&&($('#modal .formError')||$('#error'))
 if(target)target.textContent=e.message
 else toast(e.message)
}
document.addEventListener('click',e=>{
 if(e.target===modal){
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeBox()
 }
 const el=e.target.closest('[data-do]')
 if(el){try{action(el.dataset.do)}catch(err){error(err)}}
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target,{form:type,id}=form.dataset
 const input=Object.fromEntries(new FormData(form))
 try{
  if(remote&&type==='connect'){
   const b=form.querySelector('button[type="submit"]')
   b.disabled=true
   try{await serverSubmit(type,id,input,b)}catch(err){$('#loginError').textContent=err.message}finally{b.disabled=false}
   return
  }
  if(!remote&&type==='login'&&!role){
   try{login(input)}catch(e){$('#loginError').textContent=e.message;$('#demoPin').focus();$('#demoPin').select()}
   return
  }
  ensure(allows(role,type),'Acción no disponible para este perfil.')
  if(['backupCreate','backupVerify'].includes(type)&&remote){
   const button=form.querySelector('button[type="submit"]')
   await submitBackup(type,input,button);return
  }
  if(type==='importPreview'&&remote){ensure(Object.hasOwn(importTypes,id),'Tipo de importación incorrecto.');return openBox('Revisar · '+importTypes[id].label,importReview(id,input.csv,setupContext()),'drawerModal setupReviewModal')}
  if(type==='scan'){tokenMatch(input.token);return}
  if(remote){
   const button=form.querySelector('button[type="submit"]')
   await serverSubmit(type,id,input,button);return
  }
  if(caseOps.includes(type)){
   applyCase(unit(),type,id,input,employee().name);closeBox();save('Registro guardado');saveView();return
  }
  if(operations.includes(type)){
   applyOperation(unit(),type,id,input);closeBox();save('Registro guardado');saveView();return
  }
  let openLot='',msg=''
  switch(type){
  case 'settings':ensure(input.company.trim()&&input.company.trim().length<=26,'Escribe un nombre de 1 a 26 caracteres.');data.logo=pendingLogo;data.company=input.company.trim();data.theme=input.theme;data.accent=input.accent;if(data.theme!=='noche')data.previous=data.theme;msg='Preferencias guardadas';break
  case 'reset':data=ensureCompliance(ensureOperations(seed()));clearSavedViews();page='home';restoreView();saveView();msg='Datos de prueba restaurados';break
  case 'newlot':openLot=addLot(unit(),input).code;msg='Lote registrado';if(page==='lots'||page==='production'){filter=query='';scope=false;index=0}break
  case 'dispatch':dispatch(unit(),findLot(input.lot),input);msg='Despacho registrado · '+input.lot;range=7;filter='';query='';index=0;break
  case 'accept':case 'receive':case 'pay':case 'liquidate':
   ;({accept,receive,pay,liquidate})[type](findLot(id),input);openLot=id
   msg=({accept:'Diferencia aceptada con sustento',receive:'Ticket guardado',pay:'Abono registrado',liquidate:'Liquidación registrada'})[type];break
  case 'worker':{const p=newWorker(data,input);save();card(p);return}
  case 'mark':mark(unit(),id,shift,input.direction);msg=(input.direction==='entrada'?'Entrada registrada':'Salida registrada')+' · '+person(id).name;break
  }
  closeBox();save(openLot?'':msg);saveView()
  if(openLot)detail(findLot(openLot))
 }catch(err){error(err)}
})
document.addEventListener('input',e=>{
 const el=e.target,fields=el.form?.elements
 if(fields&&['grossWeight','tare'].includes(el.name)){
  const out=$('#netWeight')
  try{
   const net=decimal(fields.grossWeight.value)-decimal(fields.tare.value,true)
   out.textContent='Neto de salida · '+tons(net)+(net===findLot(fields.lot.value).qty?' · Coincide con el lote':' · Revisar peso')
  }catch{out.textContent='Completa ambos pesos para revisar el neto.'}
 }
 if(fields&&el.name==='moisture'){
  const out=$('#dryWeight')
  try{
   const v=decimal(el.value,true)
   out.textContent=v>=10000?'La humedad debe ser menor que 100 %.':'Peso seco · '+tons(Math.round(findLot(el.form.dataset.id).inTicket.qty*(10000-v)/10000))
  }catch{out.textContent='Indica la humedad del ensayo.'}
 }
 if(el.name==='company')$('.brandPreview b').textContent=el.value
 if(el.id==='global'){searchCursor=0;$('#found').innerHTML=globalResults(el.value)}
 if(el.id==='demoPin'){$('#loginError').textContent='';el.value=el.value.replace(/[^0-9]/g,'')}
 if(e.target.id==='case-filter'){query=e.target.value;$('#case-results').innerHTML=caseCatalog(page,caseContext());saveView()}
 if(e.target.id==='ops-filter'){query=e.target.value;$('#ops-results').innerHTML=catalogContent(page,opsContext());saveView()}
 if(e.target.id==='filter'){query=e.target.value;index=0;$('#filtered').innerHTML=pagedList();saveView()}
})
document.addEventListener('change',e=>{
 const t=e.target
 if(t.name==='lot'&&t.form?.elements.grossWeight?.value)t.form.elements.grossWeight.dispatchEvent(new Event('input',{bubbles:true}))
 if(t.name==='loginUnit'){loginUnit=Number(t.value);const u=data.units[loginUnit];$('#unitTitle').textContent=u.name;const location=$('#unitLocation');if(location)location.textContent=u.location||(data.dataMode==='empty'?'Sin configurar':'Nasca, Ica · Perú')}
 if(t.id==='setupFile'&&t.files[0]){
  const file=t.files[0],target=$('#setupCSV')
  if(file.size>maxCSV*4){error(Error('Archivo demasiado grande. Usa hasta 100 filas.'));return}
  file.text().then(value=>{ensure(value.length<=maxCSV,'CSV demasiado grande.');if(target?.isConnected)target.value=value}).catch(error)
 }
 if(t.id==='brandFile')readBrand(t).catch(error)
 if(t.id==='period'){range=Number(t.value);saveView();render()}
 if(t.id==='case-state'){filter=t.value;saveView();render()}
 if(t.id==='ops-state'){filter=t.value;saveView();render()}
 if(t.id==='statefilter'){filter=t.value;index=0;saveView();render()}
 if(t.id==='shift'){shift=t.value;saveView();render()}
 if(t.id==='qrfile'){readQR(t.files[0]).catch(error);t.value=''}
})
modal.addEventListener('close',()=>{if(!modal.open)stopScan()})
window.addEventListener('pagehide',stopScan)
window.addEventListener('storage',e=>{
 if(remote||e.key!==key||!e.newValue)return
 try{
  const packet=JSON.parse(e.newValue)
  if(!packet?.units?.[data.unit])return
  data=ensureCompliance(ensureOperations({...packet,unit:data.unit}))
  closeBox();render();if(role)toast('Se actualizaron los datos de otra pestaña.')
 }catch{}
})
matchMedia('(max-width:1000px)').addEventListener('change',()=>{if(drawer){drawer=false;render()}})
let cursor=0
function tooltip(el,index){
 cursor=Math.max(0,Math.min(chartDays.length-1,index))
 const d=chartDays[cursor],pct=chartDays.length>1?cursor/(chartDays.length-1)*100:50
 el.classList.add('over')
 $('.chartLine').style.left=pct+'%'
 $('.tooltip').style.left='clamp(73px,'+pct+'%,calc(100% - 73px))'
 $('.tooltip').innerHTML='<b>'+dateLabel(d.date)+'</b><br>Salida · '+tons(d.out)+'<br>Recibido · '+tons(d.received)
}
function hideTip(){const el=$('.plot');if(el)el.classList.remove('over')}
document.addEventListener('pointermove',e=>{
 const el=e.target.closest('.plot')
 if(!el){hideTip();return}
 const r=el.getBoundingClientRect();tooltip(el,Math.round((e.clientX-r.left)/r.width*(chartDays.length-1)))
})
document.addEventListener('focusout',hideTip)
document.addEventListener('keydown',e=>{
 if(!role)return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!modal.open){e.preventDefault();action('search')}
 if(e.key==='Escape'&&drawer&&!modal.open){drawer=false;render()}
 if(e.key==='Escape')hideTip()
 if(e.target.id==='global'){
  const options=$$('#found button')
  if(!options.length)return
  if(e.key==='Enter'){e.preventDefault();options[searchCursor]?.click()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   const selected=$('#found .highlight')
   selected?.classList.remove('highlight')
   searchCursor=selected?(searchCursor+(e.key==='ArrowDown'?1:-1)+options.length)%options.length:e.key==='ArrowDown'?0:options.length-1
   options[searchCursor].classList.add('highlight')
   options[searchCursor].scrollIntoView({block:'nearest'})
  }
 }
 if(e.target.matches('.plot')&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();tooltip(e.target,cursor+(e.key==='ArrowRight'?1:-1))}
})
let remote=true,server=null,waiting=false,issue='',busy=false,serial=0
const caseContext=()=>({...opsContext(),remote})
const opsContext=()=>({unit:unit(),role,range,query,filter,money:seesMoney(role),moneyFmt:money,num,tons,period,dateLabel,dateTime,heading,panel,icon,btn,primary,empty,esc,row,form,field,csv})
const setupContext=()=>({...opsContext(),data,server,remote})
const context=()=>({server,esc,icon,btn,primary,profiles,dateTime,form,field,issue,waiting,loginUnit})
function setPacket(packet){
 const previousUnit=data.unit
 server=packet
 if(packet.login){role=null;data=packet.engine==='PostgreSQL'?emptySeed():ensureCompliance(ensureOperations(seed()));loginUnit=0;return}
 data=ensureOperations(packet.data)
 if(packet.me.role!=='field')ensureCompliance(data)
 if(role&&data.units[previousUnit]&&!data.units[previousUnit].restricted)data.unit=previousUnit
 loginUnit=data.unit
 if(role)role=server.me.role
}
function clearAccess(){
 serial++;role=null;server=null;data=ensureCompliance(ensureOperations(seed()));loginUnit=0;page='home';drawer=false
 closeBox();modal.replaceChildren()
 history.replaceState(null,'','#/acceso')
}
async function connect(enter=false){
 remote=true;clearAccess();waiting=true;issue='';render()
 const seq=serial
 try{
  const packet=await request('state')
  if(seq!==serial)return
  setPacket(packet)
  if(enter&&!packet.login){role=packet.me.role;restoreView();saveView()}
 }catch(err){if(seq===serial)issue=err.message}
 finally{if(seq===serial){waiting=false;render()}}
}
function localMode(){
 clearAccess();remote=false;waiting=false;issue=''
 try{data=ensureCompliance(ensureOperations(JSON.parse(localStorage.getItem(key))||seed()))}catch{privateMode=true}
 choice='admin';loginUnit=data.unit;render()
}
function showAccounts(){
 if(!remote||role!=='admin')return
 drawer=false;render()
 openBox('Usuarios y permisos',accountPanel(context()),'drawerModal')
}
async function syncNow(quiet=false){
 if(!remote||!role||busy||modal.open)return
 const seq=serial
 busy=true
 try{
  const packet=await request('state')
  if(seq!==serial)return
  if(packet.login){await connect();return}
  if(packet.me.id!==server.me.id||packet.me.role!==role||packet.me.scope!==server.me.scope){
   await connect();return
  }
  if(packet.revision!==server.revision&&!modal.open){
   setPacket(packet);render();toast('Datos actualizados desde el servidor')
  }else{if(packet.release){server.release=packet.release;if(page==='release'&&!modal.open)render()}if(!quiet)toast('Sincronizado · Versión '+packet.revision)}
 }catch(err){
  if(seq!==serial)return
  if([401,403].includes(err.status)){await connect();return}
  toast('No se pudo actualizar. Revisa la conexión.')
 }finally{busy=false}
}
async function auditBackup(){
 if(busy)throw Error('Espera a que termine la sincronización.')
 const seq=serial;busy=true
 openBox('Verificación de integridad','<p role="status" class="notice">Verificando registros y huellas de los adjuntos…</p><div class="btnrow end">'+btn('Cancelar','close')+'</div>','drawerModal setupReviewModal')
 const token=modal.querySelector('.modalBody')
 try{
  const report=await request('integrity')
  if(seq!==serial||role!=='admin'||!modal.open||!token.isConnected)return
  openBox('Informe de integridad',backupReport(report,setupContext(),'audit'),'drawerModal setupReviewModal')
 }catch(err){if(seq===serial&&modal.open&&token.isConnected)error(err)}
 finally{busy=false}
}
async function submitBackup(type,input,button){
 ensure(role==='admin'&&remote,'Acceso no disponible.')
 if(busy)throw Error('Espera a que termine la sincronización.')
 const seq=serial,phrase=input.phrase
 ensure(typeof phrase==='string'&&phrase.length>=16&&phrase.length<=128,'Usa una frase de al menos 16 caracteres.')
 if(type==='backupCreate')ensure(phrase===input.confirm,'Las frases no coinciden.')
 delete input.phrase;delete input.confirm
 busy=true;button.disabled=true
 const previous=button.textContent
 button.textContent=type==='backupCreate'?'Cifrando…':'Comprobando…'
 const active=()=>seq===serial&&role==='admin'&&modal.open&&button.isConnected
 try{
  const snapshot=type==='backupCreate'?await request('backup'):await (async()=>{
   const file=input.backupFile
   ensure(file?.size>0&&file.size<=maxArchive,'Selecciona un respaldo válido de hasta 32 MB.')
   return openBackup(new Uint8Array(await file.arrayBuffer()),phrase)
  })()
  if(!active())return
  const report=await verifySnapshot(snapshot)
  if(type==='backupCreate'){
   const encrypted=await sealBackup(snapshot,phrase)
   if(!active())return
   download(new Blob([encrypted],{type:'application/octet-stream'}),'Wilo-operativo-r'+snapshot.revision+'-'+day()+'.wmbak')
  }else if(!active())return
  openBox('Resultado del respaldo',backupReport(report,setupContext(),type==='backupCreate'?'create':'verify'),'drawerModal setupReviewModal')
 }finally{busy=false;button.disabled=false;button.textContent=previous}
}
async function serverSubmit(type,id,input,button){
 if(busy)throw Error('Espera a que termine la sincronización.')
 if(type==='connect'){
  if(server.login){
   await request('login',input);await connect(true)
  }else{
   const selected=Number(input.loginUnit)
   ensure(server.data.units[selected]&&!server.data.units[selected].restricted,'Elige una unidad habilitada.')
   const previous=server.me.id
   const refreshed=await request('state')
   if(!remote)return
   if(refreshed.login||refreshed.me.id!==previous||refreshed.data.units[selected].restricted){await connect();return}
   setPacket(refreshed)
   role=server.me.role;data.unit=selected;page='home';restoreView();saveView();render();window.scrollTo(0,0)
  }
  return
 }
 ensure(role&&server,'Acceso no disponible.')
 if(type==='settings')input.logo=pendingLogo
 const seq=serial
 busy=true;button.disabled=true
 try{
  if(['docNew','docRevision'].includes(type)){
   const file=input.attachment;delete input.attachment
   if(file?.size){
    ensure(file.size<=MAX_FILE,'El archivo supera el límite de 600 KB.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    let binary=''
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768))
    input.fileData=btoa(binary);input.fileName=file.name;input.fileType=file.type
   }
   if(seq!==serial||!modal.open||!button.isConnected)return
  }
  const packet=await request('change',{op:type,id,unit:data.unit,shift,input,revision:server.revision})
  if(seq!==serial)return
  setPacket(packet)
  if(['newlot','dispatch'].includes(type)){query=filter='';scope=false;index=0}
  closeBox();render();saveView()
  if(type==='member'||type==='editMember')showAccounts()
  else if(type==='worker')card(person(packet.result))
  else if(pilotOps.includes(type))toast(type==='pilotReview'?'Revisión guardada en el servidor':'Piloto actualizado')
  else if(setupOps.includes(type))toast(type==='importBatch'?'Importación confirmada':type==='undoImport'?'Importación revertida':'Identidad actualizada')
  else if(operations.includes(type)||caseOps.includes(type))toast('Registro guardado en el servidor')
  else if(packet.result)detail(findLot(packet.result))
  else toast(type==='mark'?'Asistencia registrada · '+person(id).name:'Cambios guardados en el servidor')
 }catch(err){
  if([401,403].includes(err.status)){await connect();toast(err.message);return}
  if(err.status===409){
   closeBox();busy=false;await syncNow(true)
   toast('Se detectó otro cambio. Revisa los datos antes de repetir la operación.');return
  }
  throw err
 }finally{busy=false;button.disabled=false}
}
async function signOut(){
 if(server?.engine==='PostgreSQL')await request('logout',{})
 await connect()
}
window.addEventListener('focus',()=>{if(!document.hidden)syncNow(true)})
setInterval(()=>{if(!document.hidden&&!drawer&&!document.activeElement?.matches('input,select'))syncNow(true)},30000)
connect()

if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{})
