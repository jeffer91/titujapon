"use strict";
const {createStoreWorker}=require("./sqlite-worker.cjs");
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{performance}=require("node:perf_hooks");
const n=Number(process.argv[2]||15000);
if(!Number.isSafeInteger(n)||n<100||n>1000000)throw Error("Cantidad entre 100 y 1.000.000.");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"titu-mixed-")),file=path.join(dir,"mixed.sqlite");
const timing=async(label,fn)=>{const t=performance.now(),out=await fn();console.log(label+": "+(performance.now()-t).toFixed(1)+" ms");return out};
function row(i){
 const id=String(1000000000+Math.floor(i/3)),name="ESTUDIANTE FICTICIO "+id,career="CARRERA "+Math.floor(i/3)%20,period="PERIODO "+(2025+Math.floor(i/3)%4),level=String(1+Math.floor(i/3)%6),modality="PRESENCIAL",shift="MATUTINA",site="QUITO";
 const base={id,name,career,period,level,modality,shift,site,origins:[{source:"SINTETICO",row:i+1,original:{ficticio:true}}]};
 if(i%3===0)return {...base,type:"matricula",key:JSON.stringify(["matricula",id,career,level,site,modality,shift,period]),failedAssigned:0,failedRecord:0};
 if(i%3===1){const subject="MATERIA "+i%30;return {...base,type:"nota",subject,key:JSON.stringify(["nota",id,career,level,modality,shift,period,subject]),grade:8,attendance:95,status:"APROBADO",balance:10}}
 const course="CURSO "+i%100,parallel="A",startDate="2026-01-01",endDate="2026-03-01";return {...base,type:"curso",course,parallel,startDate,endDate,category:"INGLÉS",status:"APROBADO",grade:0,key:JSON.stringify(["curso",id,course,parallel,startDate,endDate])};
}
(async()=>{
 let db=createStoreWorker(file);
 try{
  await db.ready;await db.migrate({version:1,rev:0,records:[],history:[],issues:[]});let rev=(await db.info()).rev;
  await timing("Importación mixta "+n,async()=>{for(let i=0;i<n;i+=10000){const records=Array.from({length:Math.min(n-i,10000)},(_,j)=>row(i+j));rev=(await db.commit({expectedRev:rev,records,history:[],issues:[]})).rev}});
  const info=await db.info();assert.equal(info.records,n);assert.equal(info.students,Math.ceil(n/3));
  const id=row(n-1).id,detail=await timing("Ficha indexada",()=>db.detail(id));assert.equal(detail.length,n%3||3);
  const q=await timing("Paginación cursos",()=>db.query({view:"curso",limit:50}));assert.equal(q.total,Math.floor(n/3));assert.equal(q.rows.length,Math.min(50,q.total));
  const filters={period:row(0).period,career:row(0).career};
  const a=await timing("Estadísticas filtradas",()=>db.statistics(filters)),b=await timing("Estadísticas en caché",()=>db.statistics(filters));assert.deepEqual(a,b);
  assert.equal((await db.statistics()).courses,Math.floor(n/3));
  assert.equal((await db.query({view:"students",search:id})).total,1);
  const old=row(1),updated={...old,grade:9};rev=(await db.commit({expectedRev:rev,records:[updated],history:[],issues:[]})).rev;
  const after=await db.statistics(filters);assert.ok(after.average>a.average,"La caché debe invalidarse después de un cambio");
  assert.equal((await db.info()).records,n);
  const diagnostics=await db.diagnostics();assert.equal(diagnostics.schema,5);assert.equal(diagnostics.foreignKeys,1);assert.equal(diagnostics.indexes,39);console.log(JSON.stringify(diagnostics,null,2));
  const maintenance=await db.maintenance();assert.equal(maintenance.optimized,true);
  const integrity=await timing("Integridad",()=>db.integrity());assert.deepEqual(integrity.integrity,["ok"]);assert.equal(integrity.foreignKeys,0);
  await db.close();db=createStoreWorker(file);await db.ready;assert.equal((await db.info()).records,n);
  console.log("OK: importación mixta, índices, worker, caché, relectura y mantenimiento. Solo datos ficticios.");
 }finally{await db.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
