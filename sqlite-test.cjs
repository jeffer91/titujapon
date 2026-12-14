"use strict";
const assert=require("node:assert/strict");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const path=require("node:path");
const {openStore}=require("./sqlite-store.cjs");
const dir=mkdtempSync(path.join(tmpdir(),"titu-sqlite-test-"));
let db;
const id="0123456789",period="CONVALIDACION 2026",career="CARRERA A";
const make=(type,subject="",balance=null)=>{
 const r={type,id,name:"ANA PRUEBA",career,level:"3",modality:"HÍBRIDA",shift:"NOCTURNA",period:type==="nota"?period:"",origins:[{source:"FICTICIO",row:2,original:{}}]};
 if(type==="matricula"){Object.assign(r,{site:"QUITO",failedAssigned:0,failedRecord:1});r.key=JSON.stringify([type,id,career,"3","QUITO","HIBRIDA","NOCTURNA",""])}
 else{Object.assign(r,{subject,teacher:"DOCENTE FICTICIO",grade:8.5,attendance:90,status:"APROBADO",balance});r.key=JSON.stringify([type,id,career,"3","HIBRIDA","NOCTURNA",period,subject])}
 return r;
};
try{
 db=openStore(path.join(dir,"test.sqlite"));
 const m=make("matricula"),a=make("nota","ASIGNATURA A",50),b=make("nota","ASIGNATURA B",50);
 assert.equal(db.info().migrated,0);
 const legacy={version:1,rev:3,records:[m,a,b],history:[{date:"2026-01-01",type:"prueba"}],issues:[{kind:"ficticia"}]};
 assert.equal(db.migrate(legacy).count,3);
 assert.equal(db.migrate(legacy).migrated,false);
 assert.equal(db.snapshot().records.length,3);
 assert.equal(db.query({view:"students",search:"012345"}).total,1);
 assert.equal(db.query({view:"students",search:"PRUE"}).total,1);
 assert.equal(db.query({view:"nota",career,period,limit:1,offset:1}).rows.length,1);
 assert.equal(db.query({view:"nota",career,period,limit:1,offset:1}).total,2);
 assert.equal(db.query({view:"financial"}).rows[0].balance,50);
 assert.equal(db.detail(id).length,3);
 const stats=db.statistics({career,period});
 assert.equal(stats.students,1);
 assert.equal(stats.grades,2);
 assert.equal(stats.average,8.5);
 assert.equal(stats.states.APROBADO,2);
 assert.equal(stats.financial.total,50);
 assert.equal(stats.financial.positive,1);
 assert.equal(db.statistics({site:"QUITO"}).grades,0);
 assert.equal(db.statistics({period:"__SIN_DATO__"}).matriculas,1);
 assert.equal(db.query({view:"matricula",period:"__SIN_DATO__"}).total,1);
 const updated={...a,name:"ANA CORREGIDA",grade:9,balance:60};
 assert.equal(db.commit({expectedRev:3,records:[updated],history:legacy.history,issues:legacy.issues}).changed,1);
 assert.equal(db.query({view:"nota",search:"CORREG"}).total,1);
 assert.match(db.query({view:"financial"}).rows[0].balance,/CONFLICTO/);
 assert.throws(()=>db.commit({expectedRev:3,records:[],history:[],issues:[]}));
 const invalid={...b,grade:15};
 assert.throws(()=>db.commit({expectedRev:4,records:[{...updated,grade:7},invalid],history:[],issues:[]}));
 assert.equal(db.detail(id).find(r=>r.key===a.key).grade,9);
 assert.equal(db.snapshot().history.length,1);
 assert.equal(db.integrity().foreignKeys,0);
 assert.deepEqual(db.integrity().integrity,["ok"]);
 db.close();db=openStore(path.join(dir,"test.sqlite"));
 assert.equal(db.snapshot().rev,4);assert.equal(db.snapshot().records.length,3);
 const course={type:"curso",id,name:"ANA PRUEBA",career,course:"EXAMEN COMPLEXIVO 2026-1",parallel:"A",startDate:"2026-08-31",endDate:"2026-10-10",category:"TITULACIÓN",periodHint:"2026-1",period:"",level:"",site:"QUITO",modality:"",shift:"PRESENCIAL",grade:0,status:"APROBADO",withdrawn:"NO",origins:[{source:"FICTICIO",row:2,original:{}}]};
 course.key=JSON.stringify(["curso",id,course.course,course.parallel,course.startDate,course.endDate]);
 assert.equal(db.commit({expectedRev:4,records:[course],history:legacy.history,issues:legacy.issues}).changed,1);
 assert.equal(db.query({view:"curso",search:"PRUE"}).total,1);
 assert.equal(db.query({view:"students",search:"012345"}).total,1);
 assert.equal(db.detail(id).length,4);
 assert.equal(db.statistics().courses,1);
 assert.equal(db.statistics().courseStates.APROBADO,1);
 assert.equal(db.statistics().grades,2);
 assert.equal(db.statistics().average,8.75);
 assert.equal(db.query({view:"financial"}).total,1);
 const confirmed={...course,period};
 assert.equal(db.commit({expectedRev:5,records:[confirmed],history:legacy.history,issues:legacy.issues}).changed,1);
 assert.equal(db.query({view:"curso",period}).total,1);
 assert.equal(db.snapshot().records.length,4);
 assert.equal(db.integrity().foreignKeys,0);
 assert.deepEqual(db.integrity().integrity,["ok"]);
 db.close();db=openStore(path.join(dir,"test.sqlite"));assert.equal(db.detail(id).length,4);
 const aliasDb=openStore(path.join(dir,"aliases.sqlite"));
 try{
  const alias=(raw,subject)=>{const r={...make("nota",subject,50),period:raw};r.key=JSON.stringify(["nota",id,career,"3","HIBRIDA","NOCTURNA",raw,subject]);return r};
  const first=alias("ABRIL 2026 A SEPTIEMBRE 2026","MATERIA A"),second=alias("ABRIL 2026 – SEPTIEMBRE 2026","MATERIA B");
  aliasDb.migrate({version:1,rev:1,records:[first,second],history:[],issues:[]});
  const canonical="ABRIL 2026 - SEPTIEMBRE 2026";
  assert.equal(aliasDb.query({view:"nota",period:canonical}).total,2);
  assert.equal(aliasDb.query({view:"financial",period:canonical}).total,1);
  assert.equal(aliasDb.statistics({period:canonical}).financial.total,50);
  assert.equal(aliasDb.statistics().periods.length,1);
  assert.equal(aliasDb.snapshot().records[0].period,first.period);
  assert.equal(aliasDb.integrity().foreignKeys,0);
  const regular=alias("REGULAR | OCTUBRE 2026 - MARZO 2027","MATERIA C"),online=alias("EN LINEA | OCTUBRE 2026 - MARZO 2027","MATERIA C");
  assert.equal(aliasDb.commit({expectedRev:1,records:[regular,online],history:[],issues:[]}).changed,2);
  assert.equal(aliasDb.query({view:"nota",period:regular.period}).total,1);
  assert.equal(aliasDb.query({view:"nota",periodSet:[regular.period,canonical]}).total,3);
  assert.equal(aliasDb.query({view:"nota",periodSet:[]}).total,0);
  assert.equal(aliasDb.statistics({periodSet:[online.period]}).grades,1);
  assert.equal(aliasDb.statistics({periodSet:[regular.period,canonical]}).grades,3);
  assert.equal(aliasDb.query({view:"financial"}).total,3);
  assert.equal(aliasDb.integrity().foreignKeys,0);
 }finally{aliasDb.close()}
 console.log("OK: migración, persistencia, búsqueda, índices, paginación, saldos, cursos, períodos equivalentes, revisiones, rollback e integridad.");
 if(process.argv.includes("--bench")){
  const n=100000,records=[];
  for(let i=0;i<n;i++){
   const student=String(i+1000000000),r=make("nota","ASIGNATURA A",0);r.id=student;r.name="ESTUDIANTE FICTICIO "+student;r.key=JSON.stringify(["nota",student,career,"3","HIBRIDA","NOCTURNA",period,r.subject]);records.push(r);
  }
  console.time("Importación 100.000");db.commit({expectedRev:6,records,history:legacy.history,issues:legacy.issues});console.timeEnd("Importación 100.000");
  console.time("Consulta paginada 100.000");assert.equal(db.query({view:"nota",career,period,limit:50}).rows.length,50);console.timeEnd("Consulta paginada 100.000");
  console.time("Búsqueda identificación");assert.equal(db.query({view:"students",search:"1000099999"}).total,1);console.timeEnd("Búsqueda identificación");
  assert.equal(db.integrity().foreignKeys,0);
 }
}finally{if(db)db.close();rmSync(dir,{recursive:true,force:true})}
