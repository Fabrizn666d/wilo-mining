import {profiles} from './navigation.js'
export function accessView({data,choice,unit,icon,ico,esc,now,logo}){
 const profile=profiles[choice]
 const activeUnit=data.units[unit]
 const names=Object.entries(profiles).map(([id,p])=>`
  <button class="roleChoice" type="button" data-do="choose:${id}" aria-pressed="${choice===id}">
   ${icon(p.icon,20)}<span>${p.label}</span>
  </button>`).join('')
 return `<main class="access">
  <section class="mineArt" aria-label="Empresa y unidad">
   <div class="mineBrand">${logo()}<span>${esc(data.company)}</span></div>
   <div class="mineCaption">
    <div class="smallcaps">Unidad minera</div>
    <h2 id="unitTitle">${esc(activeUnit.name)}</h2>
    <div class="location">${icon('MapPin',18)} <span id="unitLocation">${esc(activeUnit.location||(data.dataMode==='empty'?'Sin configurar':'Nasca, Ica · Perú'))}</span> <span class="pipe"></span>${icon('Clock3',17)}<time class="localTime">${now().slice(11,16)}</time></div>
   </div>
  </section>
  <div class="accessPanel">
   <div class="accessTop">
    <div class="accessMark"><b>Wilo Mining</b> <span>1.0</span></div>
    ${ico(data.theme==='noche'?'Sun':'Moon','theme','Cambiar tema')}
   </div>
   <form class="accessForm" data-form="login" autocomplete="off">
    <div class="welcome"><h1>Iniciar sesión</h1>
     <p>Elige un perfil de prueba para entrar al sistema.</p></div>
    <div class="roles" role="group" aria-label="Perfil de prueba">${names}</div>
    <label class="loginGroup"><span>Usuario de prueba</span>
     <span class="actor">${choice==='admin'?'<img src="assets/daniel.jpg" alt="">':'<b class="actorInitials">'+profile.name.split(' ').map(x=>x[0]).join('')+'</b>'}
     <input tabindex="-1" readonly value="${esc(profile.name)}" aria-label="Usuario de prueba"><small>${esc(profile.position)}</small></span>
    </label>
    <label class="loginGroup"><span>Unidad minera</span>
     <span class="loginControl">${icon('MapPin',19)}
      <select name="loginUnit" aria-label="Unidad minera">${data.units.map((u,i)=>'<option value="'+i+'" '+(i===unit?'selected':'')+'>'+esc(u.name)+'</option>').join('')}</select>
      ${icon('ChevronDown',17)}
     </span>
    </label>
    <div class="loginGroup">
     <div class="pinLine"><label for="demoPin">PIN de prueba</label><button type="button" class="link" data-do="prefill">Rellenar PIN</button></div>
     <div class="loginControl">${icon('Lock',18)}
     <input id="demoPin" name="pin" type="password" maxlength="6" inputmode="numeric" autocomplete="off" value="${profile.pin}" required aria-describedby="loginError">
     ${ico('Eye','reveal','Mostrar PIN')}</div>
    </div>
    <p class="formError" id="loginError" role="alert"></p>
    <button type="submit" class="btn primary loginSubmit">Ingresar</button>
    <div class="demoText">${icon('Info',16)} Usa solo las credenciales de prueba incluidas.</div>
   </form>
   <div class="accessBottom">
    <span>Wilo Studio</span>
    <button type="button" data-do="about">${icon('CircleHelp',16)} Ayuda de acceso</button>
   </div>
  </div>
 </main>`
}
