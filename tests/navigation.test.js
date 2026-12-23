import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../public/domain.js'
import {profiles,pages,sessionLogin,modulesFor,roleExists,allows,seesMoney,canOperate,route,parseRoute,pageSlice,readFilters} from '../public/navigation.js'
import {accessView} from '../public/access.js'
import icons from '../public/assets/icons.js'

const db=seed('2026-12-21')
test('Acceso de demostración con las tres identidades y las dos unidades',()=>{
 for(const [role,info] of Object.entries(profiles))for(let i=0;i<2;i++){
  assert.deepEqual(sessionLogin(role,info.pin,i,db.units),{role,unit:i})
  assert.ok(icons[info.icon])
  assert.throws(()=>sessionLogin(role,'000000',i,db.units),/PIN de prueba/)
 }
 assert.throws(()=>sessionLogin('admin',profiles.admin.pin,5,db.units))
 assert.equal(roleExists('constructor'),false)
 assert.equal(roleExists(null),false)
 assert.deepEqual(modulesFor(null),[])
})
test('Cada perfil puede abrir sus páginas y las rutas mantienen la unidad',()=>{
 for(const role of Object.keys(profiles)){
  const rows=modulesFor(role).flatMap(g=>g[1])
  for(const [id,,icon] of rows)for(const unit of [0,1]){
   assert.ok(icons[icon])
   assert.deepEqual(parseRoute(route(id,unit),role),{page:id,unit})
  }
 }
 assert.equal(new Set(pages.map(row=>row[3])).size,pages.length)
 assert.deepEqual(parseRoute('#/veta-sur/cobranza','field'),{page:'home',unit:0})
 assert.deepEqual(parseRoute('#/veta-norte/asistencia','manager'),{page:'home',unit:1})
 assert.deepEqual(parseRoute('#/veta-norte/no-existe','manager'),{page:'home',unit:1})
})
test('Gestión financiera reservada en la interfaz y gerencia de consulta',()=>{
 const edits=['newlot','dispatch','worker','mark','receive','newworker','newdispatch','scan']
 for(const edit of edits){
  assert.ok(allows('field',edit))
  assert.ok(!allows('manager',edit))
 }
 for(const admin of ['liquidate','accept','pay','settings','reset']){
  assert.ok(allows('admin',admin))
  assert.ok(!allows('field',admin))
  assert.ok(!allows('manager',admin))
 }
 assert.equal(canOperate('manager'),false)
 assert.equal(seesMoney('field'),false)
 assert.equal(seesMoney('manager'),true)
 assert.equal(allows(null,'view'),false)
})
test('Los filtros restaurados aceptan únicamente periodos y guardias disponibles',()=>{
 const v={scope:true,query:'NA-048',index:1,filter:'Recibido',range:14,shift:'Noche'}
 assert.deepEqual(readFilters(v),v)
 const bad=readFilters({query:22,scope:'yes',range:-3,index:-1,shift:'Tarde'})
 assert.deepEqual(bad,readFilters(null))
})
test('Paginación con filtros, cambio de cantidad y lista vacía',()=>{
 const rows=db.units[0].lots
 assert.equal(pageSlice(rows,1).items[0],rows[10])
 assert.equal(pageSlice(rows,0).items.length,10)
 const last=pageSlice(rows,1000)
 assert.equal(last.end,rows.length)
 assert.equal(last.current,last.last)
 assert.deepEqual(pageSlice([],15),{items:[],current:0,last:0,start:0,end:0})
 const tiny=pageSlice([rows[0]],1)
 assert.equal(tiny.current,0)
 assert.equal(tiny.items[0],rows[0])
})
test('El acceso muestra el usuario correcto y conserva nombre, unidad y marca',()=>{
 for(const [choice,p] of Object.entries(profiles)){
  const html=accessView({data:db,choice,unit:1,icon:()=>'',ico:()=>'',esc:String,now:()=>'2026-12-21T09:15:00',logo:()=>'<img alt="">'} )
  assert.ok(html.includes(p.name))
  assert.ok(html.includes('Veta Norte'))
  assert.ok(html.includes('Cerro Ámbar'))
  assert.ok(html.includes('1.0'))
  assert.ok(html.includes('09:15'))
 }
})
