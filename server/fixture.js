// Adaptador local de la interfaz SQL de D1. No se importa en producción.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
export function localDB(){
 const db=new DatabaseSync(':memory:')
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'))
 return {prepare(sql){
  const stmt=db.prepare(sql)
  let args=[]
  return {bind(...params){args=params;return this},first(){return stmt.get(...args)},run(){return {meta:stmt.run(...args)}}}
 }}
}

export function localBucket(){
 const map=new Map()
 return {async put(key,body){map.set(key,new Uint8Array(body))},async get(key){const bytes=map.get(key);return bytes?{arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}:null},async delete(key){map.delete(key)}}
}
