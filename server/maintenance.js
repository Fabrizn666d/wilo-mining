import {mkdir,writeFile,open,readFile,link,unlink,stat} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {createFullBackup} from './recovery.js'
import {sealBackup,openBackup,verifySnapshot,maxArchive} from '../public/backup.js'
import {RELEASE} from '../public/release.js'
export function secretLine(value,min=16,max=128){
 const phrase=String(value).replace(/\r?\n$/,'')
 if(phrase.length<min||phrase.length>max||/[\r\n\0]/.test(phrase))throw Error('La frase debe tener entre '+min+' y '+max+' caracteres, en una sola línea.')
 return phrase
}
async function receipt(pool,r){
 await pool.query('INSERT INTO maintenance_status(id,latest,last_good) VALUES(1,$1,$2) ON CONFLICT(id) DO UPDATE SET latest=EXCLUDED.latest,last_good=COALESCE(EXCLUDED.last_good,maintenance_status.last_good)',[JSON.stringify(r),r.status==='verified'?JSON.stringify(r):null])
}
export async function runBackup(pool,{directory,phrase}){
 phrase=secretLine(phrase)
 const lock=await pool.connect()
 let locked=false,tmp=null,revision=null,finalName=null,encryptedBytes=null,startedAt=new Date().toISOString()
 const result=(status,issueCount=null)=>({version:RELEASE,status,startedAt,finishedAt:new Date().toISOString(),revision,bytes:encryptedBytes,issueCount})
 try{
  locked=(await lock.query('SELECT pg_try_advisory_lock(8321709) AS acquired')).rows[0].acquired
  if(!locked)return {status:'busy'}
  const dir=resolve(directory)
  await mkdir(dir,{recursive:true,mode:0o700})
  const {snapshot}=await createFullBackup(pool)
  revision=snapshot.revision
  const encrypted=await sealBackup(snapshot,phrase)
  encryptedBytes=encrypted.length
  finalName='wilo-'+new Date().toISOString().replace(/[:.]/g,'-')+'-r'+revision+'-'+randomUUID().slice(0,8)+'.wmbak'
  tmp=join(dir,'.'+finalName+'.tmp')
  const full=join(dir,finalName)
  await writeFile(tmp,encrypted,{flag:'wx',mode:0o600})
  const handle=await open(tmp,'r')
  try{await handle.sync()}finally{await handle.close()}
  // The copy has to be re-read from disk, authenticated and checked before recording success.
  if((await stat(tmp)).size>maxArchive)throw Error('Tamaño fuera del límite.')
  const reopened=await openBackup(new Uint8Array(await readFile(tmp)),phrase)
  const report=await verifySnapshot(reopened)
  if(reopened.revision!==revision)throw Error('La revisión de la copia no coincide.')
  // Atomic, no overwrite; file is complete before it gets its public filename.
  await link(tmp,full)
  await unlink(tmp);tmp=null
  const folder=await open(dir,'r')
  try{await folder.sync()}finally{await folder.close()}
  const r=result(report.issues.length?'attention':'verified',report.issues.length)
  await receipt(pool,r)
  return r
 }catch(e){
  // Fail closed without exposing paths, database credentials, or document content.
  const r=result('failed')
  if(locked)await receipt(pool,r).catch(()=>{})
  return r
 }finally{
  if(tmp)await unlink(tmp).catch(()=>{})
  if(locked)await lock.query('SELECT pg_advisory_unlock(8321709)').catch(()=>{})
  lock.release()
 }
}

