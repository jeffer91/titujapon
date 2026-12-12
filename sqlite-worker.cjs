"use strict";
const {isMainThread,parentPort,workerData,Worker}=require("node:worker_threads");
const methods=new Set(["info","snapshot","migrate","commit","query","statistics","detail","integrity","diagnostics","maintenance"]);
if(!isMainThread){
 let store;
 try{store=require("./sqlite-store.cjs").openStore(workerData.file);parentPort.postMessage({ready:true})}
 catch(e){parentPort.postMessage({ready:false,error:e.message});parentPort.close()}
 if(store)parentPort.on("message",({id,method,arg})=>{
  try{if(method==="close"){store.close();store=null;parentPort.postMessage({id,result:true});parentPort.close();return}if(!methods.has(method))throw Error("Operación no autorizada.");parentPort.postMessage({id,result:store[method](arg)})}
  catch(e){parentPort.postMessage({id,error:e.message})}
 });
}else{
 function createStoreWorker(file){
  const worker=new Worker(__filename,{workerData:{file}}),pending=new Map();let next=0,closing=false,closed=false,readyResolve,readyReject;
  const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject});
  function fail(error){closed=true;readyReject(error);for(const {reject} of pending.values())reject(error);pending.clear()}
  worker.on("message",m=>{if(Object.hasOwn(m,"ready")){if(m.ready)readyResolve();else fail(Error(m.error||"No se pudo iniciar SQLite."));return}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);if(m.error)p.reject(Error(m.error));else p.resolve(m.result)});
  worker.on("error",fail);worker.on("exit",code=>fail(Error("El proceso de SQLite terminó ("+code+").")));
  async function invoke(method,arg){await ready;if(closed||closing&&method!=="close")throw Error("Base local cerrada.");return new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});try{worker.postMessage({id,method,arg})}catch(e){pending.delete(id);reject(e)}})}
  const api={ready,close:async()=>{if(closed||closing)return;closing=true;try{await invoke("close")}finally{closed=true;await worker.terminate()}}};
  for(const method of methods)api[method]=arg=>invoke(method,arg);
  return api;
 }
 module.exports={createStoreWorker};
}
