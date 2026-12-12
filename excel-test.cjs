"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),XLSX=require("xlsx");
const script=fs.readFileSync(path.join(__dirname,"app.js"),"utf8").replace(/(?:if\(typeof document!=="undefined"\))?start\(\);\s*$/,"");
const t=new Function("window",script+"\nreturn {parseRows,matrixRows,plan,empty,validBackup};")({});
const paths=process.argv.slice(2);if(!paths.length){console.error('Uso: npm run test:excel -- "archivo1.xlsx" "archivo2.xlsx"');process.exitCode=1;}
else{
const batches=[];
for(const file of paths){const wb=XLSX.readFile(file,{cellDates:true,nodim:true});for(const sheet of wb.SheetNames){const rows=t.matrixRows(wb.Sheets[sheet],XLSX);const b=t.parseRows(rows,path.basename(file)+"/"+sheet,"PERIODO DE PRUEBA NO GUARDADO");batches.push(b);console.log(JSON.stringify({file:path.basename(file),sheet,type:b.type,received:b.received,parsed:b.parsed.length,issues:b.issues.length,period:b.period||"Por confirmar"}));}}
const p=t.plan(batches,t.empty());t.validBackup({...t.empty(),records:p.records});const repeat=t.plan(batches,{...t.empty(),records:p.records});assert.equal(repeat.counts.added,0);
console.log(JSON.stringify({counts:p.counts,records:p.records.length,students:new Set(p.records.map(r=>r.id)).size,byType:Object.fromEntries(["matricula","nota","curso"].map(type=>[type,p.records.filter(r=>r.type===type).length])),repeatNew:repeat.counts.added}));
console.log("Prueba de lectura en memoria: no guarda ni sincroniza datos.");
}
