import {deriveKey,encryptVault,decryptVault,openVault,readVault,saveVault,deleteVault} from './vault.js'
import {newDraft,commandFor,minimalAccess,checkAccess,canCapture,classifyFailure,VAULT_MAX} from './offline-domain.js'
import {decimal} from './domain.js'
const $=s=>document.querySelector(s),root=$('#fieldRoot'),origin=location.origin
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const peso=n=>(n/100).toFixed(2).replace('.',',')+' t'
const stamp=s=>new Date(s).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})
let db,record,key,value,busy=false,ready=false,mode='newlot',selected=0,message='',toastTimer,idleTimer,installEvent,dirty=false
const labels={queued:'Guardado en este equipo',review:'En revisión',sent:'Confirmado'}
const pending=()=>value?.drafts.filter(d=>d.status!=='sent').length||0
function notice(text){message=text;const box=$('#fieldMessage');if(box)box.textContent=text}
function toast(text){const t=$('#fieldToast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),4500)}
function network(status){const el=$('#network');el.textContent={online:'Servidor disponible',offline:'Sin conexión',unknown:'Sin verificar'}[status];el.className='network '+status}
const link='<a class="btn" href="/">Abrir ERP</a>'
const button=(text,act,cls='btn')=>'<button '+(act.startsWith('mode:')?'aria-pressed="'+(cls==='active')+'" ':'')+'class="'+cls+'" type="button" data-act="'+act+'">'+esc(text)+'</button>'
const field=(label,name,extra='',type='text',placeholder='')=>'<label class="field"><span>'+esc(label)+'</span><input type="'+type+'" name="'+name+'" '+extra+' placeholder="'+esc(placeholder)+'" required></label>'
const explanation='<p class="note">Activa esta libreta con conexión y tu cuenta de empresa. Los registros quedan cifrados en este dispositivo y se envían únicamente cuando el servidor confirma tu acceso. No guarda contraseñas del ERP ni expedientes privados.</p>'
function locked(){
 root.innerHTML='<section class="surface narrow"><div class="eyebrow">Captura móvil</div><h1>'+(record?'Desbloquear libreta':'Preparar este dispositivo')+'</h1><p>'+(record?'Introduce la frase local. Puedes desbloquear la libreta aun sin red.':'Configura una libreta cifrada para capturar producción y despachos, incluso sin señal.')+'</p>'+explanation+
 '<form id="accessForm">'+field('Frase de acceso local','pass','minlength="12" maxlength="120" autocomplete="'+(record?'current-password':'new-password')+'"','password','12 caracteres como mínimo')+(record?'':field('Repite la frase','repeat','minlength="12" maxlength="120" autocomplete="new-password"','password'))+
 '<p class="subtle">Usa una frase exclusiva y fácil de recordar. No se puede recuperar si la olvidas.</p><p id="fieldMessage" class="error" role="alert">'+esc(message)+'</p><button class="btn primary wide" type="submit" '+(busy?'disabled':'')+'>'+(record?'Desbloquear':'Verificar cuenta y activar')+'</button></form>'+
 '<div class="actions" style="margin-top:14px">'+link+(installEvent?button('Instalar aplicación','install'):'')+'</div><p class="footnote">'+(ready?'El programa de captura está disponible en este equipo.':'Preparando recursos sin conexión. Si no se completa, vuelve a abrir con internet.')+'</p></section>'
}
function resetIdle(){clearTimeout(idleTimer);if(value)idleTimer=setTimeout(()=>{if(!busy)lock('La libreta se bloqueó por inactividad. Los formularios no guardados se descartan.');else resetIdle()},5*60*1000)}
function lock(reason='Libreta bloqueada.'){value=null;key=null;dirty=false;message=reason;clearTimeout(idleTimer);locked()}
function updateSelected(){if(!value.access.units.some(u=>u.id===selected))selected=value.access.units[0].id}
function unitName(id){return value.access.units.find(u=>u.id===id)?.name||'Unidad '+(id+1)+' (sin acceso actual)'}
function formContent(){
 const u=value.access.units.find(u=>u.id===selected)
 const labs=(u.labors||[]).map(x=>'<option value="'+esc(x)+'"></option>').join('')
 const listed=[...(u.available||[]),...value.drafts.filter(d=>d.unit===selected&&d.op==='newlot'&&d.status!=='sent').map(d=>({code:d.input.code,qty:decimal(d.input.qty)}))]
 const ls=listed.map(l=>'<option value="'+esc(l.code)+'">'+esc(peso(l.qty))+'</option>').join('')
 const extra='maxlength="80" autocomplete="off"'
 const prod=field('Código de lote','code','maxlength="20" autocomplete="off"','text','Ej. NA-QA-001')+
 field('Labor de origen','origin',extra+' list="labors"','text','Ej. Nivel 1250')+'<datalist id="labors">'+labs+'</datalist>'+
 '<div class="pair"><label class="field"><span>Guardia</span><select name="shift"><option>Día</option><option>Noche</option></select></label>'+field('Peso húmedo (t)','qty','inputmode="decimal" maxlength="14"','text','0,00')+'</div>'
 const disp=field('Código del lote','lot','maxlength="20" autocomplete="off" list="available"','text','Ej. NA-051')+'<datalist id="available">'+ls+'</datalist>'+
 field('Peso completo registrado (t)','qty','inputmode="decimal" maxlength="14"','text','0,00')+
 field('Planta de destino','dest',extra,'text','Ej. Planta Nazca')+
 '<div class="pair">'+field('Placa','plate','maxlength="12"','text','V8P-241')+field('Guía de remisión','guide',extra,'text','T001-0001')+'</div>'+
 field('Ticket de salida','ticket',extra,'text','S-1234')+
 '<details><summary>Bruto y tara (opcional)</summary><div class="pair"><label class="field"><span>Bruto (t)</span><input name="grossWeight" inputmode="decimal" maxlength="14" placeholder="32,40"></label><label class="field"><span>Tara (t)</span><input name="tare" inputmode="decimal" maxlength="14" placeholder="12,40"></label></div></details>'+
 '<p class="subtle">El saldo se verificará al sincronizar. No confirma un despacho ni emite una guía.</p>'
 return '<form id="captureForm"><fieldset '+(busy?'disabled':'')+'><label class="field"><span>Unidad minera</span><select name="unit">'+value.access.units.map(u=>'<option value="'+u.id+'" '+(u.id===selected?'selected':'')+'>'+esc(u.name)+'</option>').join('')+'</select></label>'+ (mode==='newlot'?prod:disp)+
 '<p id="fieldMessage" class="error" role="alert">'+esc(message)+'</p><button type="submit" class="btn primary wide" '+(busy||!canCapture(value.access)||value.drafts.length>=VAULT_MAX?'disabled':'')+'>Guardar en este equipo</button><p class="dim">Hora de captura según el dispositivo, convertida a la hora de Lima. Verifica el reloj.</p></fieldset></form>'
}
function draftCard(d){
 const name=d.op==='newlot'?'Producción':'Despacho',code=d.input.code||d.input.lot,qty=d.op==='newlot'?peso(decimal(d.input.qty)):peso(Number(d.input.expectedQty))
 const ref=d.op==='newlot'?d.input.origin:d.input.dest+' · '+d.input.plate+' · '+d.input.guide
 return '<article class="queue"><div class="line"><div><h3>'+esc(name+' · '+code)+'</h3><div class="detail">'+esc(unitName(d.unit))+' · '+esc(stamp(d.capturedAt))+'</div></div><span class="status '+d.status+'">'+labels[d.status]+'</span></div><p>'+esc(qty)+' · '+esc(ref)+'</p>'+
 (d.message?'<p class="note '+(d.status==='review'?'bad':'')+'">'+esc(d.message)+'</p>':'')+
 (d.receipt?'<div class="detail">Recibo · '+esc(d.receipt.result)+' · versión '+d.receipt.revision+' · '+esc(stamp(d.receipt.acceptedAt))+'</div>':'')+
 '<div class="detail">ID '+esc(d.key.slice(0,8))+' · Base v'+d.baseRevision+'</div>'+
 '<div class="actions" style="margin-top:10px">'+(d.status==='review'&&!busy?button('Reintentar','retry:'+d.key,'btn small'):'')+(!busy?button(d.status==='sent'?'Quitar recibo local':'Descartar borrador','remove:'+d.key,'btn small '+(d.status==='sent'?'':'danger')):'')+'</div></article>'
}
function board(){
 updateSelected()
 const n=value.drafts.filter(d=>d.status==='queued').length,r=value.drafts.filter(d=>d.status==='review').length,s=value.drafts.filter(d=>d.status==='sent').length,valid=canCapture(value.access)
 const sort=[...value.drafts].sort((a,b)=>Number(a.status==='sent')-Number(b.status==='sent')||b.capturedAt.localeCompare(a.capturedAt))
 root.innerHTML='<div class="intro"><div><div class="eyebrow">'+esc(value.access.company)+'</div><h1>Libreta de campo</h1><p>Captura en la mina y sincroniza cuando tengas señal.</p></div><div class="actions">'+link+button('Bloquear','lock')+(installEvent?button('Instalar','install'):'')+'</div></div>'+
 (valid?'':'<div class="note warn">La autorización local venció o el reloj cambió. Conservamos tus borradores, pero necesitas verificar tu cuenta por internet antes de seguir capturando.</div>')+
 (!ready?'<div class="note warn">La aplicación aún no confirmó la preparación sin conexión. No cierres la pestaña hasta que esté lista.</div>':'')+
 '<div class="stats"><div class="metric"><span>Por enviar</span><strong>'+n+'</strong><small>En este dispositivo</small></div><div class="metric"><span>En revisión</span><strong>'+r+'</strong><small>Requieren atención</small></div><div class="metric"><span>Confirmados</span><strong>'+s+'</strong><small>Recibos del servidor</small></div></div>'+
 '<div class="grid"><section class="surface"><h2>Nueva captura</h2><div class="tabs" aria-label="Tipo de captura">'+button('Producción','mode:newlot',mode==='newlot'?'active':'')+button('Despacho','mode:dispatch',mode==='dispatch'?'active':'')+'</div>'+formContent()+'</section>'+
 '<section class="surface"><div class="queueTop"><h2>Registros de este equipo</h2><button class="btn primary small" type="button" data-act="sync" '+(busy?'disabled':'')+'>'+(busy?'Sincronizando…':'Sincronizar')+'</button></div><div class="queueList">'+(sort.length?sort.map(draftCard).join(''):'<div class="empty">Aún no tienes capturas. Guarda un registro para empezar.</div>')+'</div><p class="footnote">Los borradores no reducen el saldo ni aparecen en el ERP hasta recibir confirmación. No cierres sesión ni borres los datos del navegador con registros pendientes.</p></section></div>'+
 '<div class="device"><div><b>'+ (ready?'Dispositivo preparado':'Preparación sin confirmar')+'</b><p>Última verificación: '+esc(stamp(value.access.checkedAt))+' · '+value.drafts.length+'/'+VAULT_MAX+' registros locales</p></div><div class="actions">'+button('Verificar conexión','sync','btn small')+(!pending()&&!busy?button('Quitar libreta','erase','btn small danger'):'')+'</div></div>'
}
function render(){if(value)board();else locked()}
async function persist(next){
 if(!value||!key)throw Error('Desbloquea la libreta primero.')
 const fresh=await encryptVault(next,key,record.salt,record.version+1,origin)
 await saveVault(db,fresh,record.version);record=fresh;value=next
}
async function fetchApi(path,body){
 let res
 try{res=await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:{'X-Wilo':'3','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000),redirect:'manual'})}catch{network('offline');throw Error('No se pudo contactar con el servidor. El borrador permanece en este equipo.')}
 if(res.type==='opaqueredirect'||res.status>=300&&res.status<400){const err=Error('Verifica tu cuenta en el ERP antes de sincronizar.');err.status=401;network('unknown');throw err}
 const packet=await res.json().catch(()=>null)
 if(!res.ok||!packet||packet.login){
  const err=Error(packet?.error||'Verifica tu cuenta en el ERP antes de sincronizar.')
  err.status=packet?.login||res.ok&&!packet?401:res.status||503
  if([401,403].includes(err.status)||err.status>=500)network('unknown')
  throw err
 }
 network('online');return packet
}
async function activate(pass,repeat){
 if(!ready)throw Error('Aún no se completó la preparación sin conexión. Reabre esta página con internet.')
 if(pass!==repeat)throw Error('Las frases no coinciden.')
 const packet=await fetchApi('state'),access=minimalAccess(packet)
 const salt=crypto.getRandomValues(new Uint8Array(16)),newKey=await deriveKey(pass,salt),next={schema:1,access,drafts:[]}
 const fresh=await encryptVault(next,newKey,salt,1,origin)
 await saveVault(db,fresh,0);record=fresh;key=newKey;value=next;selected=access.units[0].id
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{})
 toast('Libreta preparada y cifrada.')
}
async function unlock(pass){
 record=await readVault(db);if(!record)throw Error('La libreta ya no está disponible en este navegador.')
 const unlocked=await decryptVault(record,pass,origin)
 key=unlocked.key;value=unlocked.value;selected=value.access.units[0].id;resetIdle()
}
async function storeDraft(form){
 if(!canCapture(value.access))throw Error('Verifica tu acceso por internet antes de continuar.')
 if(value.drafts.length>=VAULT_MAX)throw Error('La libreta está llena. Quita recibos confirmados para guardar más.')
 const input=Object.fromEntries(new FormData(form)),unit=Number(input.unit)
 if(!value.access.units.some(u=>u.id===unit))throw Error('Unidad no autorizada.')
 if(mode==='dispatch')input.expectedQty=String(decimal(input.qty))
 const draft=newDraft(mode,input,unit,value.access.revision),code=draft.input.code||draft.input.lot
 if(value.drafts.some(d=>d.unit===unit&&d.op===mode&&d.status!=='sent'&&(d.input.code||d.input.lot)===code))throw Error('Ya hay una captura pendiente para este lote.')
 if(mode==='dispatch'){
  const prod=value.drafts.find(d=>d.unit===unit&&d.op==='newlot'&&d.input.code===code)
  if(prod)draft.dependsOn=prod.key
 }
 await persist({...value,drafts:[...value.drafts,draft]});toast('Guardado y cifrado en este equipo.')
}
async function saveDraftState(id,patch){await persist({...value,drafts:value.drafts.map(d=>d.key===id?{...d,...patch}:d)})}
async function synchronize(retryKey='',quiet=false){
 if(!value||busy)return
 if(dirty){if(!quiet)toast('Guarda la captura actual antes de sincronizar.');return}
 busy=true;render()
 try{
  let packet
  try{packet=await fetchApi('state')}catch(err){
   if(classifyFailure(err)==='auth'){lock('La sesión en el servidor no está autorizada. Abre el ERP y vuelve con la cuenta correcta.');return}
   if(!quiet)toast(err.message);return
  }
  let access
  try{access=checkAccess(value.access,packet)}catch(err){lock(err.message+' No se enviaron borradores.');return}
  await persist({...value,access})
  const queue=value.drafts.filter(d=>d.status==='queued'||(d.status==='review'&&d.key===retryKey)).sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt))
  let sent=0
  for(const d of queue){
   if(!access.units.some(u=>u.id===d.unit)){await saveDraftState(d.key,{status:'review',message:'La unidad dejó de estar autorizada. Consulta con administración.'});continue}
   if(d.dependsOn&&!value.drafts.some(p=>p.key===d.dependsOn&&p.status==='sent')){await saveDraftState(d.key,{status:'review',message:'Confirma primero la producción de este lote.'});continue}
   try{
    packet=await fetchApi('change',commandFor(d,access.userId,packet.revision))
    if(packet.receipt?.key!==d.key)throw Error('No se recibió un comprobante de sincronización válido.')
    await saveDraftState(d.key,{status:'sent',receipt:packet.receipt,message:''});sent++
   }catch(err){
    const kind=classifyFailure(err)
    if(kind==='auth'){lock('El acceso cambió. Conservamos las capturas sin enviar.');return}
    if(kind==='review'){await saveDraftState(d.key,{status:'review',message:err.message});break}
    if(!quiet)toast('No se confirmó el envío. Se conservará la misma clave para reintentar.');break
   }
  }
  if(value){
   const latest=checkAccess(value.access,packet)
   await persist({...value,access:latest})
   if(sent)toast(sent+' registro'+(sent===1?' confirmado':'s confirmados')+' en el servidor.')
   else if(!queue.length&&!quiet)toast('Cuenta y unidad verificadas.')
  }
 }catch(err){toast(err.message||'No se pudo sincronizar. Los datos guardados se conservan.')}
 finally{busy=false;render();resetIdle()}
}
async function remove(id){
 const d=value.drafts.find(d=>d.key===id);if(!d)return
 if(value.drafts.some(a=>a.dependsOn===id&&a.status!=='sent'))throw Error('Hay un despacho vinculado. Resuelve ese borrador primero.')
 if(!confirm(d.status==='sent'?'¿Quitar este recibo del equipo? El registro confirmado sigue en el servidor.':'¿Descartar esta captura? Si hubo un intento sin respuesta, verifica el ERP antes de volver a registrar.'))return
 await persist({...value,drafts:value.drafts.filter(x=>x.key!==id)})
}
async function action(act){
 const [a,id]=act.split(':')
 if(a==='install'&&installEvent){await installEvent.prompt();installEvent=null;if(!dirty)render();return}
 if(busy||!value)return
 if(a==='lock'){if(dirty&&!confirm('¿Bloquear y descartar el formulario sin guardar?'))return;lock();return}
 if(a==='mode'){if(dirty&&!confirm('¿Cambiar de tipo y descartar el formulario sin guardar?'))return;dirty=false;mode=id;message='';render();return}
 if(a==='sync'||a==='retry'){await synchronize(a==='retry'?id:'');return}
 if(dirty){toast('Guarda la captura actual antes de modificar la cola.');return}
 busy=true
 try{
  if(a==='remove')await remove(id)
  if(a==='erase'){
   if(pending())throw Error('Resuelve primero los registros pendientes.')
   if(confirm('¿Quitar la libreta cifrada y sus recibos de este equipo? Los registros confirmados siguen en el ERP.')){await deleteVault(db,record.version);record=null;lock('Libreta retirada del dispositivo.')}
  }
 }catch(err){toast(err.message)}finally{busy=false;render()}
}
root.addEventListener('click',event=>{const target=event.target.closest('[data-act]');if(target)action(target.dataset.act).catch(err=>toast(err.message))})
root.addEventListener('change',e=>{
 if(!value||busy||e.target.form?.id!=='captureForm')return
 if(e.target.name==='unit'){if(dirty&&!confirm('¿Cambiar unidad y descartar el formulario sin guardar?')){e.target.value=String(selected);return}dirty=false;selected=Number(e.target.value);message='';render()}
 if(e.target.name==='lot'){
  const code=e.target.value.trim().toUpperCase(),u=value.access.units.find(u=>u.id===selected),d=value.drafts.find(d=>d.unit===selected&&d.op==='newlot'&&d.input.code===code)
  const qty=d?decimal(d.input.qty):u.available?.find(l=>l.code===code)?.qty
  if(qty)e.target.form.elements.qty.value=(qty/100).toFixed(2).replace('.',',')
 }
})
root.addEventListener('input',e=>{if(e.target.form?.id==='captureForm'&&e.target.name!=='unit')dirty=true})
root.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return
 const form=e.target,fields=Object.fromEntries(new FormData(form));busy=true
 const submit=form.querySelector('[type="submit"]');submit.disabled=true;notice('')
 try{
  if(form.id==='accessForm'){
   if(record)await unlock(fields.pass);else await activate(fields.pass,fields.repeat)
   message='';busy=false;render();resetIdle();if(navigator.onLine)await synchronize()
  }else if(form.id==='captureForm'){
   await storeDraft(form);dirty=false;message='';busy=false;render();if(navigator.onLine)await synchronize()
  }
 }catch(err){notice(err.message||'No se pudo completar el registro.');submit.disabled=false}
 finally{busy=false;resetIdle()}
})
window.addEventListener('online',()=>{network('unknown');if(value)synchronize()})
window.addEventListener('offline',()=>network('offline'))
window.addEventListener('focus',()=>{if(value&&!busy&&navigator.onLine)synchronize('',true)})
setInterval(()=>{if(value&&!busy&&!dirty&&!document.hidden&&navigator.onLine&&value.drafts.some(d=>d.status==='queued'))synchronize('',true)},30000)
window.addEventListener('pageshow',e=>{if(e.persisted&&value)lock('Desbloquea de nuevo para proteger los borradores.')})
for(const type of ['pointerdown','keydown'])window.addEventListener(type,resetIdle,{passive:true})
window.addEventListener('beforeunload',e=>{if(value&&(pending()||dirty)){e.preventDefault();e.returnValue=''}})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if(!busy&&!dirty&&!document.activeElement?.matches('input'))render()})
async function start(){
 network(navigator.onLine?'unknown':'offline')
 if(!isSecureContext||!crypto.subtle||!navigator.serviceWorker)throw Error('La captura cifrada requiere HTTPS y un navegador compatible.')
 db=await openVault();record=await readVault(db);render()
 try{
  await navigator.serviceWorker.register('/sw.js',{scope:'/'})
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Preparación incompleta')),12000))])
  ready=true
 }catch{message='No se completó la preparación sin conexión. Revisa la red y vuelve a abrir.'}
 if(!busy&&!dirty&&!document.activeElement?.matches('input'))render()
 else if(!value&&ready){const foot=root.querySelector('.footnote');if(foot)foot.textContent='El programa de captura está disponible en este equipo.'}
}
start().catch(err=>{root.innerHTML='<section class="surface narrow"><h1>Libreta no disponible</h1><p>'+esc(err.message)+'</p>'+link+'</section>'})

