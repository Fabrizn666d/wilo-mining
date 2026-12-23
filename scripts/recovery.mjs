// Usage: pipe a password (one line) into this CLI. Never put it in arguments.
import pg from 'pg'
import {readFile,writeFile,stat} from 'node:fs/promises'
import {createFullBackup,restoreFullBackup} from '../server/recovery.js'
import {sealBackup,openBackup,verifySnapshot,maxArchive} from '../public/backup.js'
const [action,path]=process.argv.slice(2)
let pool
function check(ok,msg){if(!ok)throw Error(msg)}
try{
 check(['create','verify','restore'].includes(action)&&path,'Uso: node scripts/recovery.mjs create|verify|restore /ruta/copia.wmbak')
 check(!process.stdin.isTTY,'Proporciona la frase de forma segura por stdin (sin incluirla en argumentos ni logs).')
 let pass=''
 for await(const part of process.stdin){pass+=part.toString();check(pass.length<512,'Entrada de frase demasiado larga.')}
 pass=pass.replace(/\r?\n$/,'')
 check(pass.length>=16&&pass.length<=128&&!/[\r\n]/.test(pass),'Se requiere una frase de 16–128 caracteres en una sola línea.')
 let result
 const start=Date.now()
 if(action==='create'){
  check(process.env.DATABASE_URL,'Configura DATABASE_URL.')
  pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1})
  const {snapshot,report}=await createFullBackup(pool)
  const encrypted=await sealBackup(snapshot,pass)
  // wx: never overwrite an existing copy; 0600: owner only.
  await writeFile(path,encrypted,{flag:'wx',mode:0o600})
  result={...report,encryptedBytes:encrypted.length}
 }else{
  check((await stat(path)).size<=maxArchive,'Archivo demasiado grande.')
  const snapshot=await openBackup(new Uint8Array(await readFile(path)),pass)
  if(action==='verify')result=await verifySnapshot(snapshot)
  else{
   const destination=process.env.WILO_RECOVERY_DATABASE_URL
   check(destination&&destination!==process.env.DATABASE_URL,'Configura WILO_RECOVERY_DATABASE_URL con una base distinta y nueva.')
   pool=new pg.Pool({connectionString:destination,max:1})
   result=await restoreFullBackup(pool,snapshot)
  }
 }
 console.log(JSON.stringify({action,ok:result.issues.length===0,elapsedMs:Date.now()-start,...result},null,2))
 if(result.issues.length)process.exitCode=2
}catch(e){
 // Database connection errors may include infrastructure details; do not print arbitrary SQL/errors.
 console.error('No se completó la operación: '+(e.code?'Error de acceso, almacenamiento o base de datos ('+e.code+').':e.message))
 process.exitCode=1
}finally{if(pool)await pool.end()}

