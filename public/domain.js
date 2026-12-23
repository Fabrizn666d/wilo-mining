// Todas las cantidades e importes se manejan en centésimas enteras.
// Las fechas de la guardia usan hora de Lima, independientemente del equipo.
const limaClock = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
export function now(){return limaClock.format(new Date()).replace(' ','T')}
export function day(){return now().slice(0,10)}
export function shiftDay(iso,offset){let d=new Date(iso.slice(0,10)+'T12:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
export function guardDate(stamp=now(),shift='Día'){
 return shift==='Noche'&&stamp.slice(11,16)<'06:00'?shiftDay(stamp,-1):stamp.slice(0,10)
}
export function ensure(x,msg){if(!x)throw new Error(msg)}
export function decimal(s,allowZero=false){
 s=String(s).trim().replace(',','.')
 ensure(/^\d{1,9}(\.\d{1,2})?$/.test(s),'Escribe un número sin separador de miles y con hasta dos decimales.')
 const val=Math.round(Number(s)*100)
 ensure(allowZero||val>0,'La cantidad debe ser mayor que cero.')
 return val
}
export const invoiceTotal=l=>l.bill?l.bill.gross-l.bill.discount:0
export const balance=l=>invoiceTotal(l)-(l.payments||[]).reduce((n,a)=>n+a.value,0)
export function stage(l){
 if(!l.out)return 'Disponible'
 if(!l.inTicket)return 'En tránsito'
 if(l.inTicket.qty!==l.qty&&!l.accepted)return 'En revisión'
 return 'Recibido'
}
export const payState=l=>!l.bill?'Por liquidar':!balance(l)?'Cobrado':l.payments.length?'Pago parcial':'Por cobrar'
export function addLot(unit,input){
 const code=input.code.trim().toUpperCase()
 ensure(/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code),'El código debe tener entre 2 y 20 letras, números o guiones.')
 ensure(!unit.lots.some(l=>l.code===code),'Ya existe un lote con este código en la unidad.')
 const at=now()
 ensure(!input.shift||['Día','Noche'].includes(input.shift),'Guardia desconocida.')
 const lot={code,at,origin:input.origin.trim(),qty:decimal(input.qty),out:null,inTicket:null,events:[],payments:[],...(input.shift?{shift:input.shift,guardDay:guardDate(at,input.shift)}:{})}
 ensure(lot.origin,'Indica la labor de origen.')
 unit.lots.unshift(lot)
 return lot
}
export function dispatch(unit,l,input){
 ensure(stage(l)==='Disponible','Este lote ya salió del almacén.')
 const guide=input.guide.trim().toUpperCase(),plate=input.plate.toUpperCase().replace(/[ -]/g,'')
 ensure(/^[A-Z0-9]{3}[0-9]{3}$/.test(plate),'Revisa la placa. Usa un formato como V8P-241.')
 ensure(guide&&input.dest.trim(),'Indica la planta y la guía de remisión.')
 ensure(!unit.lots.some(a=>a.out?.guide===guide),'Esta guía ya se utilizó en otro despacho de la demo.')
 let weighing=null
 if(input.grossWeight?.trim()||input.tare?.trim()){
  ensure(input.grossWeight?.trim()&&input.tare?.trim(),'Completa bruto y tara para verificar el pesaje.')
  const gross=decimal(input.grossWeight),tare=decimal(input.tare,true)
  ensure(gross>tare,'El peso bruto debe ser mayor que la tara.')
  ensure(gross-tare===l.qty,'El neto debe coincidir con el lote completo. Revisa bruto y tara.')
  weighing={gross,tare}
 }
 l.out={weighing,plate:plate.slice(0,3)+'-'+plate.slice(3),guide,dest:input.dest.trim(),at:now(),ticket:input.ticket.trim()||'S-'+l.code}
}
export function receive(l,input){
 ensure(l.out&&!l.bill,'La recepción ya no se puede editar.')
 const ticket=input.ticket.trim().toUpperCase(),qty=decimal(input.qty)
 ensure(ticket,'Falta el número de ticket.')
 if(l.inTicket){
  ensure(input.reason?.trim(),'Indica el motivo de la rectificación.')
  ensure(ticket!==l.inTicket.ticket&&!l.events.some(v=>v.old?.ticket===ticket),'Usa una referencia nueva para conservar el ticket anterior.')
  l.events.push({at:now(),what:'Rectificación',old:{...l.inTicket},reason:input.reason.trim()})
 }
 l.inTicket={ticket,qty,at:now()};l.accepted=false
}
export function accept(l,input){
 ensure(stage(l)==='En revisión'&&input.reason.trim(),'Escribe el sustento antes de aceptar la diferencia.')
 l.events.push({at:now(),what:'Diferencia aceptada',reason:input.reason.trim()});l.accepted=true
}
export function liquidate(l,input){
 ensure(stage(l)==='Recibido'&&!l.bill,'Revisa la recepción antes de liquidar.')
 const gross=decimal(input.gross),discount=decimal(input.discount||'0',true)
 ensure(discount<gross,'Las deducciones deben ser menores que el importe bruto.')
 ensure(input.detail.trim(),'Indica el criterio de valorización.')
 let assay=null
 if(input.moisture?.trim()||input.labRef?.trim()){
  ensure(input.moisture?.trim()&&input.labRef?.trim(),'Completa humedad y referencia del ensayo o deja ambos campos vacíos.')
  const moisture=decimal(input.moisture,true)
  ensure(moisture<10000,'La humedad debe ser menor que 100 %.')
  assay={moisture,ref:input.labRef.trim(),dry:Math.round(l.inTicket.qty*(10000-moisture)/10000)}
 }
 l.bill={at:now(),gross,discount,detail:input.detail.trim(),due:input.due,assay}
}
export function pay(l,input){
 const value=decimal(input.amount),ref=input.ref.trim().toUpperCase()
 ensure(ref,'Falta la referencia del pago.')
 ensure(!l.payments.some(p=>p.ref===ref),'Este abono ya se registró.')
 ensure(l.bill&&balance(l)>=value,'El abono supera el saldo por cobrar.')
 l.payments.push({at:now(),value,ref})
}
export function newWorker(data,input){
 const clean=v=>v.trim().replace(/\s+/g,' ')
 const name=clean(input.name),role=clean(input.role)
 ensure(name.length>=2&&name.length<=45,'Indica un nombre de prueba de 2 a 45 caracteres.')
 ensure(role.length>=2&&role.length<=34,'Indica un cargo de 2 a 34 caracteres.')
 const team=data.units[data.unit].team
 ensure(!team.some(p=>p.name.localeCompare(name,'es',{sensitivity:'base'})===0),'Ya existe ese nombre en la demo. Añade otro apellido para distinguirlo.')
 const people=data.units.flatMap(u=>u.team)
 const next=1+Math.max(0,...people.map(p=>Number(p.id.split('-')[1])))
 let token
 do{
  token='WM-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7,'0')
 }while(people.some(p=>p.token===token))
 const p={id:(data.dataMode==='empty'?'WM-':'CA-')+String(next).padStart(3,'0'),name,role,token}
 team.unshift(p)
 return p
}
export function currentMark(unit,token,shift,stamp=now()){
 const date=guardDate(stamp,shift)
 const sameGuard=m=>m.token===token&&m.shift===shift
 // Se puede cerrar una guardia incluso si ya cambió la fecha operativa.
 return unit.marks.find(m=>sameGuard(m)&&!m.end) || unit.marks.find(m=>sameGuard(m)&&m.day===date)
}
export function mark(unit,token,shift,direction,stamp=now()){
 ensure(unit.team.some(p=>p.token===token),'La credencial no pertenece a esta unidad.')
 const existing=currentMark(unit,token,shift,stamp)
 if(direction==='entrada'){
  ensure(!existing,'Ya existe una entrada para esta guardia.')
  ensure(!unit.marks.some(m=>m.token===token&&!m.end),'Esta persona tiene una guardia abierta. Registra su salida primero.')
  unit.marks.unshift({token,shift,day:guardDate(stamp,shift),start:stamp,end:null})
 }else{
  ensure(direction==='salida'&&existing&&!existing.end,'No hay una entrada activa en esa guardia.')
  ensure(stamp>=existing.start,'Revisa la hora de entrada antes de cerrar la guardia.')
  existing.end=stamp
 }
}
export function summary(lots,count=7,today=day()){
 const since=shiftDay(today,1-count)
 const sent=lots.filter(l=>l.out&&l.out.at.slice(0,10)>=since&&l.out.at.slice(0,10)<=today).sort((a,b)=>b.out.at.localeCompare(a.out.at))
 const days=Array.from({length:count},(_,i)=>{
  let d=shiftDay(since,i)
  return {date:d,out:sent.reduce((v,l)=>v+(l.out.at.startsWith(d)?l.qty:0),0),received:lots.reduce((v,l)=>v+(l.inTicket?.at.startsWith(d)?l.inTicket.qty:0),0)}
 })
 return {sent,days,total:sent.reduce((n,l)=>n+l.qty,0),transit:sent.filter(l=>stage(l)==='En tránsito').reduce((n,l)=>n+l.qty,0),review:sent.filter(l=>stage(l)==='En revisión'),due:sent.reduce((n,l)=>n+balance(l),0)}
}
const staff=[
 ['Elena Paredes','Supervisora','H8Q4SJ'],['Diego Vargas','Operador','N5VK28'],['Luis Ramos','Conductor','4BJM92'],['Paola Torres','Ingeniera','R3ZD72'],['Rubén Flores','Operador','QM9P72'],['Sara Muñoz','Almacenera','LM5XC9'],
 ['Bruno Chávez','Supervisor','ZP6B84'],['Rosa Quispe','Ingeniera','KLQ482'],['Andrés Velarde','Operador','KCA276'],['Julia Rojas','Operadora','CQ891H']
]
function makeUnit(index,today){
 const team=staff.slice(index?6:0,index?10:6).map(([name,role,token],i)=>({name,role,token:'WM-'+token,id:'CA-0'+(11+i+index*6)}))
 const lots=[],prefix=index?'VN':'NA'
 const quantities=[[2000,2200,1860],[2000,1100],[1850,1250,2000],[1200,1600,1400],[1400,1600],[1980,1300,1100],[1550,1250],[1900],[2000,2150],[1200],[1640,1360],[2130],[1960],[1000,1800],[2130],[2150],[1200],[1700,1800],[1390],[1000],[1930],[1240],[1280],[1520]]
 const times=['07:42','07:15','06:50']
 let id=48
 quantities.forEach((arr,ago)=>arr.forEach((v,j)=>{
  const d=shiftDay(today,-ago),qty=index?Math.round(v*.68):v
  const at=d+'T'+times[j]+':00',k=id--
  const a={code:prefix+'-'+String(k).padStart(3,'0'),at:d+'T06:15:00',origin:(index?'Galería Norte':'Veta Sur')+' · Nivel '+[1250,1120,1080][k%3],qty,out:{at,dest:['Planta Nazca','Planta Acarí','Planta Marcona'][k%3],guide:'T001-00'+(1200+k),plate:['V8P-241','A3R-175','C4B-613'][k%3],ticket:'S-'+(409+k)},inTicket:null,payments:[],events:[]}
  if(k===48)a.out.weighing={gross:qty+1240,tare:1240}
  if(![47,45].includes(k))a.inTicket={at:d+'T'+['08:05','07:58','07:32'][j]+':00',ticket:'B-'+(763+k),qty:qty-({48:45,42:28,37:19}[k]||0)}
  if (a.inTicket && [6,5,3,2].includes(ago) && j===arr.length-1) a.inTicket.at=shiftDay(d,1)+'T07:20:00'
  if(stage(a)==='Recibido'&&k!==46){
   const total=qty*1700
   a.bill={gross:total+180000,discount:180000,due:shiftDay(d,15),at:d+'T13:00:00',detail:'Valor pactado por tonelada según ensayo de planta. Incluye flete.'}
   const rem=({44:1870000,43:2695000,41:2130000,40:1950000}[k]||0)*(index ? .65 : 1)
   if(total>rem)a.payments.push({ref:'OP-23'+k,at:d+'T15:30:00',value:total-rem})
  }
  lots.push(a)
 }))
 for(const k of [49,50,51])lots.unshift({code:prefix+'-0'+k,origin:'Nivel '+[1250,1120,1080][k%3],qty:(k-30)*100,at:today+'T07:00:00',out:null,inTicket:null,payments:[],events:[]})
 return {name:index?'Veta Norte':'Veta Sur',lots,team,marks:[]}
}
export function seed(today=day()){
 return {unit:0,company:'Cerro Ámbar',theme:'corporativo',accent:'turquesa',units:[makeUnit(0,today),makeUnit(1,today)]}
}

// Solo se utiliza al crear una instalación independiente sin registros previos.
export function emptySeed(){
 return {unit:0,company:'Mi empresa',dataMode:'empty',theme:'corporativo',accent:'turquesa',units:[0,1].map(i=>({name:'Unidad '+(i+1),location:'Sin configurar',lots:[],team:[],marks:[],ops:{items:[],stock:[],equipment:[],meters:[],services:[],expenses:[]},casebook:{profile:{status:'Por verificar',date:'',reference:'',evidence:'',reviewer:'',history:[]},docs:[],tasks:[],reports:[]}}))}
}
