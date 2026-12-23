import pg from 'pg'
import {stat,readFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import {runBackup,secretLine} from '../server/maintenance.js'
import {resetOwnerPassword} from '../server/postgres.js'
const [action,arg]=process.argv.slice(2)
let pool
async function stdinSecret(min,max){
 if(process.stdin.isTTY)throw Error('Proporciona la clave por stdin en una terminal privada.')
 let value=''
 for await(const chunk of process.stdin){value+=chunk.toString();if(value.length>512)throw Error('Entrada demasiado larga.')}
 return secretLine(value,min,max)
}
async function backupPhrase(){
 if(!process.env.WILO_BACKUP_SECRET_FILE)return stdinSecret(16,128)
 const path=process.env.WILO_BACKUP_SECRET_FILE,s=await stat(path)
 if(!s.isFile()||s.size>512)throw Error('Archivo de frase inválido.')
 return secretLine(await readFile(path,'utf8'))
}
let stopped=false
const stop=new AbortController()
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopped=true;stop.abort()})
try{
 if(!['backup','loop','reset-owner'].includes(action))throw Error('Uso: maintenance.mjs backup|loop [directorio] o reset-owner CORREO.')
 if(!process.env.DATABASE_URL)throw Error('Configura DATABASE_URL.')
 pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000})
 if(action==='reset-owner'){
  const password=await stdinSecret(14,100)
  const {revision}=await resetOwnerPassword(pool,arg,password)
  console.log(JSON.stringify({action,ok:true,revision,sessionsRevoked:true}))
 }else{
  if(action==='loop'&&!process.env.WILO_BACKUP_SECRET_FILE)throw Error('El modo programado requiere WILO_BACKUP_SECRET_FILE como archivo de solo lectura.')
  const minutes=Number(process.env.WILO_BACKUP_INTERVAL_MINUTES||360)
  if(!Number.isInteger(minutes)||minutes<15||minutes>1440)throw Error('Intervalo de respaldo válido: 15–1440 minutos.')
  do{
   try{
    const report=await runBackup(pool,{directory:arg||'/backups',phrase:await backupPhrase()})
    console.log(JSON.stringify({action:'backup',...report}))
    if(action==='backup'&&!['verified'].includes(report.status))process.exitCode=report.status==='attention'?2:1
   }catch(e){
    console.error('No fue posible iniciar el respaldo. Comprueba la frase, conexión y permisos del volumen.')
    if(action==='backup')process.exitCode=1
   }
   if(action!=='loop'||stopped)break
   await sleep(minutes*60000,undefined,{signal:stop.signal}).catch(()=>{})
  }while(!stopped)
 }
}catch(e){
 console.error('Mantenimiento no completado: '+(e.code?'Error de base de datos o almacenamiento.':e.message))
 process.exitCode=1
}finally{if(pool)await pool.end()}

