import {backupApi} from './backup.js'
import {readFile} from 'node:fs/promises'
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {evidenceDownload} from './evidence.js'
import {service,bootstrap,serialize,parseRequest,ApiError,failure,json} from './service.js'
const derive=promisify(scrypt)
const hash=value=>createHash('sha256').update(value).digest('hex')
const key=(password,salt)=>derive(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
async function passwordHash(password){
 if(typeof password!=='string'||password.length<14||password.length>100)throw new ApiError(422,'La contraseña debe tener entre 14 y 100 caracteres.')
 const salt=randomBytes(16).toString('hex')
 return salt+'.'+(await key(password,salt)).toString('hex')
}
export function pgStore(pool){
 return {
  engine:'PostgreSQL',
  async readMaintenance(){
   const row=(await pool.query('SELECT latest,last_good FROM maintenance_status WHERE id=1')).rows[0]
   return {available:true,latest:row?.latest||null,lastGood:row?.last_good||null}
  },
  async putFile(id,bytes){await pool.query('INSERT INTO evidence_files(id,body) VALUES ($1,$2)',[id,Buffer.from(bytes)])},
  async getFile(id){return (await pool.query('SELECT body FROM evidence_files WHERE id=$1',[id])).rows[0]?.body},
  async removeFile(id){await pool.query('DELETE FROM evidence_files WHERE id=$1',[id])},
  async read(){return (await pool.query('SELECT revision,payload AS state FROM workspace WHERE id=1')).rows[0]},
  async insert(state){await pool.query('INSERT INTO workspace(id,revision,payload) VALUES(1,1,$1) ON CONFLICT DO NOTHING',[serialize(state)])},
  async save({state,revision}){
   return (await pool.query('UPDATE workspace SET revision=revision+1,payload=$1 WHERE id=1 AND revision=$2',[serialize(state),revision])).rowCount===1
  }
 }
}
export async function initialize(pool,email,password,mode='demo'){
 if(!['empty','demo'].includes(mode))throw Error('WILO_SEED_MODE debe ser empty o demo.')
 await pool.query(await readFile(new URL('../db/postgres.sql',import.meta.url),'utf8'))
 const store=pgStore(pool)
 if(!await store.read()){
  if(typeof email!=='string'||email.trim().length>100||!/^\S+@\S+\.\S+$/.test(email.trim()))throw Error('Configura WILO_ADMIN_EMAIL para la primera ejecución.')
  await bootstrap(store,{email:email.trim().toLowerCase(),subject:crypto.randomUUID(),name:'Administrador principal',secret:await passwordHash(password)},mode)
 }
}
export async function pgApi(req,pool){
 try{
  const path=new URL(req.url).pathname
  const isFile=path.startsWith('/api/evidence/')
  const isBackup=['/api/backup','/api/integrity'].includes(path)
  const cmd=isFile||isBackup?null:await parseRequest(req)
  const token=req.headers.get('cookie')?.match(/(?:^|; *)__Host-wilo=([a-f0-9]{64})(?:;|$)/)?.[1]
  const cookie='; Path=/; Secure; HttpOnly; SameSite=Strict'
  const store=pgStore(pool)
  if(path==='/api/logout'){
   if(token)await pool.query('DELETE FROM sessions WHERE digest=$1',[hash(token)])
   return json({ok:true},200,{'Set-Cookie':'__Host-wilo=; Max-Age=0'+cookie})
  }
  if(path==='/api/login'){
   const email=String(cmd.email||'').trim().toLowerCase()
   if(!email||email.length>100||typeof cmd.password!=='string'||cmd.password.length>100)throw new ApiError(400,'Revisa tus datos de acceso.')
   await pool.query('DELETE FROM attempts WHERE until_at<=now()')
   const {rows}=await pool.query("INSERT INTO attempts(account,tries,until_at) VALUES($1,1,now()+interval '10 minutes') ON CONFLICT(account) DO UPDATE SET tries=attempts.tries+1 RETURNING tries",[hash(email)])
   if(rows[0].tries>6)throw new ApiError(429,'Espera diez minutos antes de intentar de nuevo.')
   const {state}=await store.read()
   const user=state.users.find(u=>u.email===email&&u.enabled)
   const [salt,saved]=(user||state.users[0]).secret.split('.')
   const valid=timingSafeEqual(Buffer.from(saved,'hex'),await key(cmd.password,salt))
   if(!valid||!user)throw new ApiError(401,'Correo o contraseña incorrectos.')
   const next=randomBytes(32).toString('hex')
   await pool.query('DELETE FROM attempts WHERE account=$1',[hash(email)])
   await pool.query('DELETE FROM sessions WHERE expires_at<=now() OR digest=$1',[hash(token||'')])
   await pool.query("INSERT INTO sessions VALUES ($1,$2,$3,now()+interval '8 hours')",[hash(next),user.subject,user.epoch||0])
   return json({ok:true},200,{'Set-Cookie':'__Host-wilo='+next+'; Max-Age=28800'+cookie})
  }
  const identity=token&&(await pool.query('SELECT subject,epoch FROM sessions WHERE digest=$1 AND expires_at>now()',[hash(token)])).rows[0]
  if(!identity)return json({login:true,engine:'PostgreSQL'},401)
  if(isBackup)return await backupApi(req,store,identity)
  if(isFile)return await evidenceDownload(req,store,identity)
  try{
   return json(await service(store,identity,cmd,passwordHash))
  }catch(err){
   if(err.status!==403||cmd)throw err
   await pool.query('DELETE FROM sessions WHERE digest=$1',[hash(token)])
   return json({login:true,engine:'PostgreSQL'},403,{'Set-Cookie':'__Host-wilo=; Max-Age=0'+cookie})
  }
 }catch(e){return failure(e)}
}

// Only the VPS operator invoking the local maintenance CLI can use this path.
// The matching owner is mandatory, and previous sessions are revoked atomically.
export async function resetOwnerPassword(pool,email,password){
 if(typeof email!=='string'||!email.trim()||email.length>100)throw Error('Indica el correo del titular de la instalación.')
 const secret=await passwordHash(password)
 const client=await pool.connect()
 try{
  await client.query('BEGIN')
  const {rows}=await client.query('SELECT revision,payload AS state FROM workspace WHERE id=1 FOR UPDATE')
  const record=rows[0],owner=record?.state.users.find(u=>u.owner===true&&u.role==='admin'&&u.scope==='all'&&u.enabled&&u.email===email.trim().toLowerCase())
  if(!owner)throw Error('No coincide con un titular administrador habilitado. No se modificó nada.')
  owner.secret=secret;owner.epoch=(owner.epoch||0)+1
  record.state.events.unshift({at:new Date().toISOString(),actor:'Operador autorizado del VPS',op:'ownerRecovery',ref:'Credencial de titular renovada',unit:'Empresa'})
  record.state.events.length=Math.min(record.state.events.length,200)
  await client.query('UPDATE workspace SET revision=revision+1,payload=$1 WHERE id=1',[serialize(record.state)])
  await client.query('DELETE FROM sessions WHERE subject=$1',[owner.subject])
  await client.query('DELETE FROM attempts WHERE account=$1',[hash(owner.email)])
  await client.query('COMMIT')
  return {revision:record.revision+1}
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}
