import {readFile} from 'node:fs/promises'
import {pgStore} from './postgres.js'
import {collectSnapshot} from './backup.js'
import {serialize} from './service.js'
import {decodeBytes,verifySnapshot} from '../public/backup.js'
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)}
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v)
function fullAccess(snapshot){
 ensure(snapshot.kind==='vps-completo','Solo el respaldo completo del VPS puede restaurar accesos.')
 const subjects=new Set()
 for(const a of snapshot.state.users){
  ensure(typeof a.subject==='string'&&a.subject&&!subjects.has(a.subject)&&typeof a.secret==='string'&&/^[a-f0-9]{32}\.[a-f0-9]{128}$/.test(a.secret),'El respaldo no contiene credenciales PostgreSQL válidas.')
  subjects.add(a.subject)
 }
}
export async function createFullBackup(pool){
 const client=await pool.connect()
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const store=pgStore(client),record=await store.read()
  ensure(record,'No hay una instalación inicializada.')
  const result=await collectSnapshot(store,record,{full:true})
  fullAccess(result.snapshot)
  await client.query('COMMIT')
  return result
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}
export async function restoreFullBackup(pool,snapshot){
 const report=await verifySnapshot(snapshot)
 fullAccess(snapshot)
 ensure(report.issues.length===0,'El respaldo tiene inconsistencias. Revisa la auditoría antes de restaurar.')
 serialize(snapshot.state)
 const client=await pool.connect()
 try{
  await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
  await client.query("SELECT pg_advisory_xact_lock(8321708)")
  // Never restore over a live database, even if it contains empty application tables.
  const {rows}=await client.query("SELECT c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%' AND c.relkind IN ('r','p','v','m','f','S') LIMIT 1")
  ensure(rows.length===0,'La base de destino no está vacía. Crea una base nueva y aislada; no se modificó nada.')
  await client.query('SET LOCAL search_path TO public')
  await client.query(await readFile(new URL('../db/postgres.sql',import.meta.url),'utf8'))
  await client.query('INSERT INTO workspace(id,revision,payload) VALUES(1,$1,$2)',[snapshot.revision,serialize(snapshot.state)])
  const store=pgStore(client)
  for(const f of snapshot.files)await store.putFile(f.id,decodeBytes(f.content))
  const reread=await store.read()
  ensure(reread.revision===snapshot.revision&&canonical(reread.state)===canonical(snapshot.state),'Los registros restaurados no coinciden.')
  const roundtrip=await collectSnapshot(store,reread,{full:true})
  ensure(roundtrip.report.issues.length===0&&canonical(roundtrip.snapshot.files)===canonical(snapshot.files),'Los adjuntos restaurados no coinciden.')
  const sessions=await client.query('SELECT count(*)::integer AS n FROM sessions')
  ensure(sessions.rows[0].n===0,'No se deben restaurar sesiones previas.')
  await client.query('COMMIT')
  return {...roundtrip.report,sessionsRestored:0}
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
}

