import pg from 'pg'
import {newDraft,commandFor} from '../public/offline-domain.js'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {pgApi,initialize} from '../server/postgres.js'
import test from 'node:test'
test('PostgreSQL real · cuentas, concurrencia, persistencia, restricciones y revocación', async()=>{
 const ns='wilo_test_'+randomBytes(8).toString('hex')
 const root=new pg.Pool()
 await root.query('CREATE SCHEMA '+ns)
 const connect=()=>new pg.Pool({options:'-c search_path='+ns})
 let pool=connect()
 const send=async(path,body,session='',status=200)=>{
  const r=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie:session},body:body?JSON.stringify(body):undefined}),pool)
  const obj=await r.json()
  assert.equal(r.status,status,obj.error)
  assert.ok(!Object.hasOwn(obj.me||{},'secret'))
  return {cookie:r.headers.get('set-cookie')?.split(';')[0],...obj}
 }
 const login={email:'admin@example.test',password:randomBytes(18).toString('hex')}
 const person={email:'field@example.test',password:randomBytes(18).toString('hex')}
 try{
  await initialize(pool,login.email,login.password)
  await send('state',null,'',401)
  await send('login',{...login,password:'invalid'},'',401)
  const admin=(await send('login',login)).cookie
  const account=await send('change',{revision:1,op:'member',unit:0,input:{name:'Campo QA',...person,scope:'0',role:'field'}},admin)
  const staff=(await send('login',person)).cookie
  const state=await send('state',null,staff)
  assert.equal(state.me.role,'field')
  assert.ok(state.data.units[1].restricted)
  await send('change',{revision:2,unit:0,op:'pay',input:{}},staff,403)
  const cmd={revision:2,unit:0,op:'newlot',input:{code:'QA-11',qty:'1.5',origin:'Veta'}}
  const attempts=await Promise.all([cmd,{...cmd,input:{...cmd.input,code:'QA-22'}}].map(b=>pgApi(new Request('https://minera.test/api/change',{method:'POST',headers:{'content-type':'application/json','x-wilo':'3',cookie:staff},body:JSON.stringify(b)}),pool)))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  await pool.end();pool=connect()
  const reopened=await send('state',null,admin)
  assert.equal(reopened.data.units[0].lots.filter(l=>l.code.startsWith('QA-')).length,1)
  const stock=await send('change',{revision:3,unit:0,op:'stockOut',id:'INS-001',input:{qty:'2',ref:'QA-PG-4',detail:'Prueba PG'}},staff)
  assert.equal(stock.data.units[0].ops.stock.at(-1).amount,undefined)
  await pool.end();pool=connect()
  const persisted=await send('state',null,admin)
  assert.equal(persisted.data.units[0].ops.stock.at(-1).amount,3180)
  const file=Buffer.from('%PDF-1.4\nFixture de prueba\n%%EOF')
  const doc=await send('change',{revision:4,unit:0,op:'docNew',input:{category:'Declaraciones y cargos',title:'Cargo QA',issued:'2026-01-01',expires:'',ref:'QA-PG',issuer:'Prueba',notes:'Prueba',fileName:'cargo.pdf',fileType:'application/pdf',fileData:file.toString('base64')}},admin)
  const fileId=doc.data.units[0].casebook.docs.at(-1).versions[0].file.id
  await pool.end();pool=connect()
  const download=async(cookie)=>pgApi(new Request('https://minera.test/api/evidence/'+fileId,{headers:{cookie}}),pool)
  const attachment=await download(admin)
  assert.equal(attachment.status,200)
  assert.deepEqual(Buffer.from(await attachment.arrayBuffer()),file)
  assert.equal((await download(staff)).status,404)
  assert.equal((await download('')).status,401)
  const access=await send('state',null,admin)
  const draft=newDraft('newlot',{code:'PG-OFF-01',origin:'Prueba PG',shift:'Día',qty:'20'},0,access.revision)
  const cmdOff=commandFor(draft,access.me.id,access.revision)
  const accepted=await send('change',cmdOff,admin)
  await pool.end();pool=connect()
  const retried=await send('change',cmdOff,admin)
  assert.deepEqual(retried.receipt,accepted.receipt)
  assert.equal(retried.data.units[0].lots.filter(l=>l.code==='PG-OFF-01').length,1)
  await send('change',{revision:6,unit:0,op:'editMember',id:account.users[1].id,input:{active:'no',scope:'0',role:'field'}},admin)
  assert.equal((await send('state',null,staff,403)).login,true)
  await send('state',null,staff,401)
  await send('logout',{},admin)
  await send('state',null,admin,401)
 }finally{
  await pool.end()
  await root.query('DROP SCHEMA '+ns+' CASCADE')
  await root.end()
 }
})

test('PostgreSQL real · instalación limpia, identidad, importación y persistencia',async()=>{
 const root=new pg.Pool(),ns='wilo_setup_'+randomBytes(8).toString('hex')
 await root.query('CREATE SCHEMA '+ns)
 const connect=()=>new pg.Pool({options:'-c search_path='+ns})
 let pool=connect(),cookie=''
 const send=async(path,body,status=200)=>{
  const r=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie},body:body?JSON.stringify(body):undefined}),pool)
  const data=await r.json();assert.equal(r.status,status,data.error)
  if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
  return data
 }
 const login={email:'qa@example.test',password:randomBytes(18).toString('hex')}
 try{
  await initialize(pool,login.email,login.password,'empty')
  await send('login',login)
  const blank=await send('state')
  assert.equal(blank.data.dataMode,'empty')
  assert.ok(blank.data.units.every(u=>!u.lots.length&&!u.team.length&&!u.ops.items.length&&!u.casebook.docs.length))
  const setup=await send('change',{op:'setupCompany',revision:blank.revision,unit:0,input:{company:'Minera QA',legalName:'Minera QA SAC',ruc:'',unit0:'Unidad QA 1',unit1:'Unidad QA 2',location0:'Ica',location1:'Arequipa'}})
  const csv='codigo;nombre;categoria;unidad;minimo;cantidad;costo_unitario\nQA-7;Filtro;Otros;un;1;6;10'
  const cmd={op:'importBatch',revision:setup.revision,unit:0,input:{type:'inventory',csv}}
  const applied=await send('change',cmd)
  await send('change',cmd,409)
  await pool.end();pool=connect()
  await initialize(pool,undefined,undefined,'demo')
  const persisted=await send('state')
  assert.equal(persisted.data.company,'Minera QA')
  assert.equal(persisted.data.units[0].ops.stock[0].amount,6000)
  assert.equal(persisted.data.units[1].ops.items.length,0)
  const done=await send('change',{op:'undoImport',revision:persisted.revision,unit:0,id:applied.result,input:{}})
  assert.equal(done.data.imports[0].status,'undone')
  assert.equal(done.data.units[0].ops.items.length,0)
 }finally{
  await pool.end()
  await root.query('DROP SCHEMA '+ns+' CASCADE');await root.end()
 }
})

test('PostgreSQL real · respaldo cifrado y recuperación aislada de documentos, saldos, accesos y recibos',async()=>{
 const {createFullBackup,restoreFullBackup}=await import('../server/recovery.js')
 const {sealBackup,openBackup,verifySnapshot}=await import('../public/backup.js')
 const root=new pg.Pool()
 const source='wilo_source_'+randomBytes(6).toString('hex'),target='wilo_restore_'+randomBytes(6).toString('hex')
 await root.query('CREATE DATABASE '+source);await root.query('CREATE DATABASE '+target)
 const a=new pg.Pool({database:source}),b=new pg.Pool({database:target})
 const login={email:'admin@example.test',password:randomBytes(18).toString('hex')},phrase=randomBytes(18).toString('hex')
 const send=async(pool,path,body,cookie='',status=200)=>{
  const r=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie},body:body?JSON.stringify(body):undefined}),pool)
  const data=await r.json();assert.equal(r.status,status,data.error);return {...data,cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 try{
  await initialize(a,login.email,login.password,'demo')
  const cookie=(await send(a,'login',login)).cookie
  const start=await send(a,'state',null,cookie)
  const stock=await send(a,'change',{op:'stockOut',unit:0,id:'INS-001',revision:start.revision,input:{qty:'2',ref:'BK-1',detail:'Prueba QA'}},cookie)
  const pdf=Buffer.from('%PDF-1.4\nEvidencia recuperación QA\n%%EOF')
  const document=await send(a,'change',{op:'docNew',unit:0,revision:stock.revision,input:{category:'Declaraciones y cargos',title:'Cargo respaldo QA',issued:'2026-01-01',expires:'',ref:'BK-2',issuer:'Prueba',notes:'Prueba',fileName:'qa.pdf',fileType:'application/pdf',fileData:pdf.toString('base64')}},cookie)
  const attachment=document.data.units[0].casebook.docs.at(-1).versions[0].file.id
  const draft=newDraft('newlot',{code:'BK-OFF-01',origin:'QA',shift:'Día',qty:'4'},0,document.revision)
  const cmd=commandFor(draft,document.me.id,document.revision)
  const confirmed=await send(a,'change',cmd,cookie)
  const started=Date.now()
  const {snapshot,report}=await createFullBackup(a)
  assert.equal(report.issues.length,0)
  assert.equal(report.files,1);assert.equal(report.receipts,1)
  const encrypted=await sealBackup(snapshot,phrase),opened=await openBackup(encrypted,phrase)
  assert.equal((await verifySnapshot(opened)).revision,confirmed.revision)
  await assert.rejects(restoreFullBackup(a,opened),/no está vacía/)
  const recovered=await restoreFullBackup(b,opened)
  assert.deepEqual(recovered.groups,report.groups)
  assert.equal(recovered.sessionsRestored,0)
  await send(b,'state',null,cookie,401)
  const next=(await send(b,'login',login)).cookie
  const restored=await send(b,'state',null,next)
  assert.equal(restored.revision,confirmed.revision)
  assert.deepEqual(restored.data,confirmed.data)
  const retry=await send(b,'change',cmd,next)
  assert.deepEqual(retry.receipt,confirmed.receipt)
  assert.equal(retry.data.units[0].lots.filter(l=>l.code==='BK-OFF-01').length,1)
  const download=await pgApi(new Request('https://minera.test/api/evidence/'+attachment,{headers:{cookie:next}}),b)
  assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),pdf)
  assert.equal((await send(a,'state',null,cookie)).revision,confirmed.revision)
  console.log('Ensayo sintético de recuperación: '+(Date.now()-started)+' ms, '+encrypted.length+' bytes cifrados.')
 }finally{
  await a.end();await b.end()
  await root.query('DROP DATABASE '+target);await root.query('DROP DATABASE '+source);await root.end()
 }
})

test('PostgreSQL real · piloto limpio, 10 lotes, revisión y persistencia tras reconexión',async()=>{
 const {controls}=await import('../public/pilot.js')
 const ns='wilo_pilot_'+randomBytes(8).toString('hex'),root=new pg.Pool()
 await root.query('CREATE SCHEMA '+ns)
 const connect=()=>new pg.Pool({options:'-c search_path='+ns})
 let pool=connect(),cookie='',a
 const send=async(path,body,status=200,session=cookie)=>{
  const r=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie:session},body:body?JSON.stringify(body):undefined}),pool)
  const obj=await r.json();assert.equal(r.status,status,obj.error);return {...obj,cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const change=async(op,input,extra={})=>a=await send('change',{op,input,revision:a.revision,unit:0,...extra})
 const login={email:'pilot-admin@example.test',password:randomBytes(18).toString('hex')},person={email:'pilot-field@example.test',password:randomBytes(18).toString('hex')}
 try{
  await initialize(pool,login.email,login.password,'empty')
  cookie=(await send('login',login)).cookie
  a=await send('state')
  await change('setupCompany',{company:'Minera piloto QA',legalName:'Minera piloto QA',ruc:'',unit0:'Sur',unit1:'Norte',location0:'Ica',location1:'Ica'})
  await change('member',{name:'Campo QA',...person,scope:'all',role:'field'})
  await change('pilotStart',{responsible:'Responsable QA',method:'Prueba sintética PG'})
  for(let i=0;i<10;i++){
   const code='PILOT-'+i,unit=i%2
   await change('newlot',{code,qty:'2',origin:'QA',shift:'Día'},{unit})
   await change('dispatch',{lot:code,guide:'G-'+i,plate:'ABC123',dest:'Planta QA',ticket:'S-'+i},{unit})
   await change('receive',{ticket:'R-'+i,qty:'2'},{unit,id:code})
   await change('pilotSample',{lot:code,before:'18',after:'7',match:'yes',note:'Comparación QA',sync:'0',support:'0'},{unit})
  }
  for(const [id] of controls)await change('pilotCheck',{status:'yes',note:'Referencia ficticia QA'},{id})
  await change('pilotReview',{note:'Revisión sintética QA'})
  const rev=a.revision
  assert.equal(a.data.pilot.reviews[0].status,'reviewable')
  assert.equal(a.data.pilot.reviews[0].integrity.ok,true)
  assert.equal(a.data.pilot.reviews[0].metrics.complete,10)
  await pool.end();pool=connect()
  a=await send('state')
  assert.equal(a.revision,rev);assert.equal(a.data.pilot.reviews[0].revision,rev)
  const field=(await send('login',person,200,'')).cookie
  const restricted=await send('state',null,200,field);assert.equal(restricted.data.pilot,undefined)
  await send('change',{op:'pilotReview',input:{note:'QA'},revision:rev,unit:0},403,field)
  await change('receive',{ticket:'R-NUEVO',qty:'2',reason:'Rectificación QA'},{id:'PILOT-0'})
  await change('pilotReview',{note:'Medición debe revisarse'})
  assert.equal(a.data.pilot.reviews[0].status,'blocked')
  assert.equal(a.data.pilot.reviews[0].metrics.complete,9)
 }finally{await pool.end();await root.query('DROP SCHEMA '+ns+' CASCADE');await root.end()}
})

test('PostgreSQL real · copias periódicas verificadas, fallo conserva última copia y bloqueo concurrente',async()=>{
 const {runBackup}=await import('../server/maintenance.js')
 const {mkdtemp,readdir,readFile,stat,writeFile,rm}=await import('node:fs/promises')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const {openBackup,verifySnapshot}=await import('../public/backup.js')
 const root=new pg.Pool()
 const ns='wilo_maint_'+randomBytes(8).toString('hex');await root.query('CREATE SCHEMA '+ns)
 const pool=new pg.Pool({options:'-c search_path='+ns,max:4})
 const dir=await mkdtemp(join(tmpdir(),'wilo-maint-qa-'))
 const log={email:'owner@example.test',password:randomBytes(18).toString('hex')},phrase=randomBytes(18).toString('hex')
 const send=async(path,body,cookie='')=>{
  const response=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie},body:body?JSON.stringify(body):undefined}),pool)
  const obj=await response.json();assert.equal(response.status,200,obj.error);return {...obj,cookie:response.headers.get('set-cookie')?.split(';')[0]}
 }
 try{
  await initialize(pool,log.email,log.password,'empty')
  const cookie=(await send('login',log)).cookie
  const before=await send('state',null,cookie)
  assert.equal(before.release.maintenance.latest,null)
  assert.equal(before.release.maintenance.available,true)
  const backup=await runBackup(pool,{directory:dir,phrase})
  assert.equal(backup.status,'verified');assert.equal(backup.revision,before.revision)
  const paths=await readdir(dir);assert.equal(paths.length,1);assert.match(paths[0],/\.wmbak$/)
  const file=join(dir,paths[0]),s=await stat(file);assert.equal(s.mode&0o777,0o600);assert.equal(s.size,backup.bytes)
  const opened=await openBackup(new Uint8Array(await readFile(file)),phrase)
  assert.equal((await verifySnapshot(opened)).issues.length,0)
  const after=await send('state',null,cookie);assert.equal(after.revision,before.revision);assert.equal(after.release.maintenance.lastGood.revision,before.revision);assert.equal(after.release.maintenance.backupCurrent,true)
  const blocker=await pool.connect();await blocker.query('SELECT pg_advisory_lock(8321709)')
  try{assert.equal((await runBackup(pool,{directory:dir,phrase})).status,'busy')}finally{await blocker.query('SELECT pg_advisory_unlock(8321709)');blocker.release()}
  const noDir=join(dir,'invalid');await writeFile(noDir,'QA')
  const fail=await runBackup(pool,{directory:noDir,phrase});assert.equal(fail.status,'failed')
  const failed=await send('state',null,cookie);assert.equal(failed.release.maintenance.latest.status,'failed');assert.equal(failed.release.maintenance.lastGood.revision,backup.revision)
  assert.equal(failed.release.checks.find(c=>c.key==='backup').ok,false)
  assert.ok((await stat(file)).isFile())
 }finally{await pool.end();await root.query('DROP SCHEMA '+ns+' CASCADE');await root.end();await rm(dir,{recursive:true,force:true})}
})
test('PostgreSQL real · recuperación de titular autorizada por operador local, conserva datos e invalida sesiones',async()=>{
 const {resetOwnerPassword}=await import('../server/postgres.js')
 const root=new pg.Pool(),ns='wilo_reset_'+randomBytes(8).toString('hex')
 await root.query('CREATE SCHEMA '+ns)
 const pool=new pg.Pool({options:'-c search_path='+ns})
 const login={email:'admin@example.test',password:randomBytes(18).toString('hex')},next=randomBytes(18).toString('hex')
 const send=async(path,body,cookie='',status=200)=>{
  const response=await pgApi(new Request('https://minera.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-wilo':'3',cookie},body:body?JSON.stringify(body):undefined}),pool)
  const obj=await response.json();assert.equal(response.status,status,obj.error);return {...obj,cookie:response.headers.get('set-cookie')?.split(';')[0]}
 }
 try{
  await initialize(pool,login.email,login.password,'empty')
  const c1=(await send('login',login)).cookie,c2=(await send('login',login)).cookie
  const a=await send('state',null,c1)
  const lot=await send('change',{op:'newlot',unit:0,revision:a.revision,input:{code:'QA-REC',qty:'8',origin:'Ensayo',shift:'Día'}},c1)
  await assert.rejects(resetOwnerPassword(pool,'otro@example.test',next),/No coincide/)
  await assert.rejects(resetOwnerPassword(pool,login.email,'corta'),/14/)
  assert.equal((await send('state',null,c1)).revision,lot.revision)
  const reset=await resetOwnerPassword(pool,login.email,next);assert.equal(reset.revision,lot.revision+1)
  await send('state',null,c1,401);await send('state',null,c2,401)
  await send('login',login,'',401)
  const newCookie=(await send('login',{email:login.email,password:next})).cookie
  const recovered=await send('state',null,newCookie)
  assert.deepEqual(recovered.data.units,lot.data.units)
  assert.equal(recovered.data.units[0].lots[0].code,'QA-REC')
  assert.equal(recovered.events[0].op,'ownerRecovery')
  assert.equal(JSON.stringify(recovered).includes(next),false)
  assert.equal(recovered.release.version,'1.0.0')
 }finally{await pool.end();await root.query('DROP SCHEMA '+ns+' CASCADE');await root.end()}
})
