import test from 'node:test'
import assert from 'node:assert/strict'
import {localDB,localBucket} from '../server/fixture.js'
import {hosted} from '../server/hosted.js'
import {day} from '../public/domain.js'
const owner={id:'o',email:'owner@example.test'},field={id:'f',email:'campo@example.test'},other={id:'m',email:'otra@example.test'},manager={id:'n',email:'gerencia@example.test'}
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X0uoAAAAASUVORK5CYII=','base64')
const doc={category:'Declaraciones y cargos',title:'Cargo QA',issued:day(),expires:'',ref:'QA-1',issuer:'Entidad de prueba',notes:'QA',fileName:'cargo.png',fileType:'image/png',fileData:bytes.toString('base64')}
const cmd=(revision,op,input,id='')=>({revision,unit:0,op,input,id})
test('D1 y bucket privado: adjuntos, permisos, versiones y conflictos',async()=>{
 const env={DB:localDB(),BUCKET:localBucket()}
 async function call(user,path,body,status=200){
  const headers={'content-type':'application/json','x-wilo':'3',origin:'https://test.local'}
  if(user){headers['oai-authenticated-user-id']=user.id;headers['oai-authenticated-user-email']=user.email}
  const r=await hosted(new Request('https://test.local/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),env)
  assert.equal(r.status,status,r.status!==status?await r.text():undefined)
  return r
 }
 const send=async(user,body,status=200)=>(await call(user,body?'change':'state',body,status)).json()
 await send(owner)
 for(const [i,user,role,scope] of [[1,field,'field','0'],[2,other,'manager','1'],[3,manager,'manager','0']])await send(owner,cmd(i,'member',{name:'QA '+role,email:user.email,role,scope}))
 await send(owner,cmd(4,'docNew',{...doc,fileData:Buffer.from('incorrect content').toString('base64')}),422)
 await send(owner,cmd(4,'docNew',{...doc,fileName:'../cargo.png'}),422)
 await send(owner,cmd(4,'docNew',{...doc,fileData:'A'.repeat(800004)}),422)
 const good=await send(owner,cmd(4,'docNew',doc))
 const saved=good.data.units[0].casebook.docs.at(-1),id=saved.versions[0].file.id
 assert.equal(saved.versions[0].file.size,bytes.length)
 assert.equal(saved.versions[0].file.digest.length,64)
 assert.ok(!JSON.stringify(good).includes(doc.fileData))
 await send(owner,cmd(4,'docNew',doc),409)
 const next=await send(owner,cmd(5,'docRevision',{...doc,ref:'QA-2'},saved.code))
 const id2=next.data.units[0].casebook.docs.at(-1).versions[1].file.id
 assert.notEqual(id,id2)
 for(const uid of [owner,manager])for(const f of [id,id2]){
  const file=await call(uid,'evidence/'+f,null)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes)
  assert.match(file.headers.get('content-disposition'),/^attachment/)
  assert.match(file.headers.get('cache-control'),/no-store/)
 }
 await call(null,'evidence/'+id,null,401)
 await call(field,'evidence/'+id,null,404)
 await call(other,'evidence/'+id,null,404)
 assert.equal((await send(field)).data.units[0].casebook,undefined)
 await send(field,cmd(6,'docNew',doc),403)
 await send(manager,cmd(6,'docNew',doc),403)
 const final=await send(owner)
 assert.equal(final.revision,9)
 assert.equal(final.data.units[0].casebook.docs.at(-1).versions.length,2)
 assert.equal(final.events[0].ref,saved.code)
})

