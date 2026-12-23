import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
const owner={id:'o',email:'owner@example.test'}
const field={id:'f',email:'camp@example.test'}
const manager={id:'m',email:'manager@example.test'}
function scenario(){
 const env={DB:localDB()}
 return async(user,cmd,status=200,origin='https://test.local')=>{
  const headers={'content-type':'application/json','x-wilo':'3',origin}
  if(user){headers['oai-authenticated-user-id']=user.id;headers['oai-authenticated-user-email']=user.email}
  const req=new Request('https://test.local/api/'+(cmd?'change':'state'),{headers,method:cmd?'POST':'GET',body:cmd?JSON.stringify(cmd):undefined})
  const result=await hosted(req,env)
  const body=await result.json()
  assert.equal(result.status,status,body.error)
  return body
 }
}
const command=(revision,op,input,extra={})=>({revision,unit:0,op,input,...extra})
const member=(revision,user,role,scope)=>command(revision,'member',{name:'Cuenta '+role,email:user.email,role,scope})
test('Sesión, identidad vinculada, origen y roles se revisan en servidor',async()=>{
 const call=scenario()
 await call(null,null,401)
 await call(owner)
 await call(field,null,403)
 await call(owner,member(1,field,'field','0'),403,'https://other.test')
 const data=await call(owner,member(1,field,'field','0'))
 assert.equal(data.users.length,2)
 const mine=await call(field)
 assert.equal(mine.data.units[1].restricted,true)
 assert.equal(mine.users,undefined)
 assert.equal(mine.events,undefined)
 assert.ok(mine.data.units[0].lots.every(l=>!l.bill&&!l.payments.length))
 await call({...field,id:'other'},null,403)
 await call(field,command(mine.revision,'pay',{amount:'20',ref:'demo'},{role:'admin',id:'NA-044'}),403)
 await call(field,command(mine.revision,'member',{}),403)
 await call(field,command(mine.revision,'newlot',{code:'AA1',qty:'1',origin:'Sur'},{unit:1}),403)
 const res=await call(field,command(mine.revision,'newlot',{code:'AA1',qty:'1',origin:'Sur'}))
 const admin=await call(owner)
 assert.equal(admin.data.units[0].lots[0].code,'AA1')
 assert.equal(admin.events[0].actor,'Cuenta field')
 await call(owner,command(res.revision,'editMember',{active:'no',role:'field',scope:'0'},{id:mine.me.id}))
 await call(field,null,403)
})
test('Gerencia tiene lectura sin personal, QR ni edición',async()=>{
 const call=scenario()
 await call(owner)
 await call(owner,member(1,manager,'manager','all'))
 const m=await call(manager)
 assert.ok(m.data.units.every(u=>!u.team.length&&!u.marks.length))
 assert.ok(m.data.units[1].lots.some(l=>l.bill))
 for(const op of ['settings','mark','worker','newlot','liquidate','pay','reset','editMember'])await call(manager,command(m.revision,op,{}),403)
})
test('Los cambios en conflicto se rechazan y el saldo no se duplica',async()=>{
 const call=scenario()
 await call(owner)
 const id='NA-048'
 await call(owner,command(1,'receive',{qty:'20',ticket:'B-811R',reason:'Corrección'},{id}))
 await call(owner,command(2,'liquidate',{gross:'38500',discount:'3200',due:'2027-01-10',detail:'Prueba'},{id}))
 const abono=command(3,'pay',{amount:'20000',ref:'OP-32'},{id})
 await call(owner,abono)
 await call(owner,abono,409)
 await call(owner,{...abono,revision:4},422)
 const current=await call(owner)
 assert.equal(current.revision,4)
 assert.equal(current.data.units[0].lots.find(l=>l.code===id).payments.length,1)
})
test('El QR queda vinculado al trabajador generado en servidor',async()=>{
 const call=scenario()
 const a=await call(owner)
 const p=await call(owner,command(a.revision,'worker',{name:'Persona Prueba',role:'Operador'}))
 const cmd=command(p.revision,'mark',{direction:'entrada'},{id:p.result,shift:'Día'})
 await call(owner,cmd)
 await call(owner,{...cmd,revision:3},422)
 const current=await call(owner)
 assert.equal(current.data.units[0].marks[0].token,p.result)
})


test('Almacén, flota y costos persistentes se proyectan según perfil y unidad',async()=>{
 const call=scenario()
 await call(owner)
 await call(owner,member(1,field,'field','0'))
 const m=await call(field)
 const id='INS-001',qty=m.data.units[0].ops.stock.filter(x=>x.item===id).reduce((a,x)=>a+(x.kind==='in'?x.qty:-x.qty),0)
 assert.ok(m.data.units[0].ops.stock.every(x=>!Object.hasOwn(x,'unitPrice')&&!Object.hasOwn(x,'amount')))
 assert.equal(m.data.units[1].ops,undefined)
 assert.equal(m.data.units[0].ops.expenses.length,0)
 const ops=command(m.revision,'stockOut',{qty:'1',ref:'QA-OUT',detail:'QA',lot:'NA-051'},{id})
 await call(field,{...ops,unit:1},403)
 await call(field,{...ops,op:'stockIn'},403)
 await call(field,{...ops,op:'expense'},403)
 const saved=await call(field,ops)
 assert.equal(saved.data.units[0].ops.stock.at(-1).qty,100)
 assert.equal(saved.data.units[0].ops.stock.at(-1).amount,undefined)
 await call(field,ops,409)
 await call(field,{...ops,revision:saved.revision},422)
 const result=await call(owner)
 const mov=result.data.units[0].ops.stock.at(-1)
 assert.equal(mov.amount,1590)
 assert.equal(result.data.units[0].ops.stock.filter(x=>x.item===id).reduce((a,x)=>a+(x.kind==='in'?x.qty:-x.qty),0),qty-100)
 assert.equal(result.events[0].op,'stockOut')
 const a=await call(owner,member(result.revision,manager,'manager','all'))
 const g=await call(manager)
 assert.equal(g.data.units[0].ops.stock.at(-1).amount,1590)
 for(const op of ['item','stockIn','stockOut','machine','meter','serviceEquipment','expense'])await call(manager,command(g.revision,op,{}),403)
 assert.equal(a.users.length,3)
})

