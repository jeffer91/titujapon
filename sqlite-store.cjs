"use strict";
const {DatabaseSync}=require("node:sqlite");
const normalize=v=>String(v??"").normalize("NFC").trim().replace(/\s+/g," ").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function canonicalPeriod(v){let s=normalize(v).replace(/^PERIODO(?:\s*[:–-]\s*|\s+)/,"").replace(/[–—]/g,"-").replace(/\s*-\s*/g," - ").trim();const months="ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE";return s.replace(new RegExp("\\b("+months+")\\s+(20\\d{2})\\s+(?:A|HASTA|AL)\\s+("+months+")\\s+(20\\d{2})\\b","g"),"$1 $2 - $3 $4").replace(/\bSETIEMBRE\b/g,"SEPTIEMBRE")}
const tables=["matriculas","calificaciones"];
const catalogs={career:"carreras",period:"periodos",site:"sedes",modality:"modalidades",shift:"jornadas",subject:"asignaturas",teacher:"docentes"};
const json=JSON.stringify;
const parse=s=>JSON.parse(s);
function openStore(file){
 const db=new DatabaseSync(file);
 db.function("canonical_period",{deterministic:true},canonicalPeriod);
 db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;");
 const version=db.prepare("PRAGMA user_version").get().user_version;
 if(version>5){db.close();throw Error("La base fue creada con una versión más reciente.");}
 if(version===0){
  db.exec("BEGIN IMMEDIATE");
  try{
   db.exec("CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL DEFAULT 0, migrated INTEGER NOT NULL DEFAULT 0); INSERT OR IGNORE INTO metadata(id) VALUES(1); CREATE TABLE IF NOT EXISTS estudiantes (id TEXT PRIMARY KEY CHECK(length(id)=10 AND id NOT GLOB '*[^0-9]*'));");
   for(const name of Object.values(catalogs))db.exec("CREATE TABLE IF NOT EXISTS "+name+" (nombre TEXT PRIMARY KEY)");
   for(const t of tables){
    db.exec("CREATE TABLE IF NOT EXISTS "+t+" (key TEXT PRIMARY KEY, id TEXT NOT NULL REFERENCES estudiantes(id), name TEXT NOT NULL, name_norm TEXT NOT NULL, career TEXT NOT NULL REFERENCES carreras(nombre), period TEXT REFERENCES periodos(nombre), site TEXT REFERENCES sedes(nombre), modality TEXT REFERENCES modalidades(nombre), shift TEXT REFERENCES jornadas(nombre), level TEXT NOT NULL, subject TEXT REFERENCES asignaturas(nombre), teacher TEXT REFERENCES docentes(nombre), status TEXT, grade REAL CHECK(grade IS NULL OR grade BETWEEN 0 AND 10), attendance REAL CHECK(attendance IS NULL OR attendance BETWEEN 0 AND 100), balance REAL, payload TEXT NOT NULL CHECK(json_valid(payload)))");
    for(const [suffix,cols] of [["id","id"],["name","name_norm"],["career","career,id"],["period","period,id"],["career_period","career,period,id"],["student_period","id,period"],["site","site,id"],["status","status,id"],["subject","subject,id"],["balance","balance"]])db.exec("CREATE INDEX IF NOT EXISTS idx_"+t+"_"+suffix+" ON "+t+"("+cols+")");
   }
   db.exec("CREATE TABLE IF NOT EXISTS importaciones (seq INTEGER PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload))); CREATE TABLE IF NOT EXISTS incidencias (seq INTEGER PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload))); CREATE VIEW IF NOT EXISTS registros AS SELECT 'matricula' AS type,* FROM matriculas UNION ALL SELECT 'nota' AS type,* FROM calificaciones; CREATE VIEW IF NOT EXISTS financiero AS SELECT id,period, CASE WHEN COUNT(DISTINCT balance)=1 THEN MIN(balance) END AS saldo,COUNT(DISTINCT balance) AS saldos_distintos FROM calificaciones GROUP BY id,period; PRAGMA user_version=1; COMMIT;");
  }catch(e){db.exec("ROLLBACK");db.close();throw e;}
 }
 if(version<2){
  // Trigram index for substring searches; older SQLite builds retain the safe scan fallback.
  db.exec("BEGIN IMMEDIATE");
  try{
   for(const t of tables){
    const f=t+"_fts";
    db.exec("CREATE VIRTUAL TABLE "+f+" USING fts5(name_norm,content='"+t+"',content_rowid='rowid',tokenize='trigram')");
    db.exec("INSERT INTO "+f+"("+f+") VALUES('rebuild')");
    db.exec("CREATE TRIGGER "+t+"_fts_ai AFTER INSERT ON "+t+" BEGIN INSERT INTO "+f+"(rowid,name_norm) VALUES(new.rowid,new.name_norm); END; CREATE TRIGGER "+t+"_fts_ad AFTER DELETE ON "+t+" BEGIN INSERT INTO "+f+"("+f+",rowid,name_norm) VALUES('delete',old.rowid,old.name_norm); END; CREATE TRIGGER "+t+"_fts_au AFTER UPDATE OF name_norm ON "+t+" WHEN old.name_norm<>new.name_norm BEGIN INSERT INTO "+f+"("+f+",rowid,name_norm) VALUES('delete',old.rowid,old.name_norm); INSERT INTO "+f+"(rowid,name_norm) VALUES(new.rowid,new.name_norm); END;");
   }
   db.exec("PRAGMA user_version=2; COMMIT");
  }catch(e){db.exec("ROLLBACK");if(!/no such module|no such tokenizer|unknown tokenizer/i.test(e.message)){db.close();throw e;}}
 }

 if(version<3){
  db.exec("BEGIN IMMEDIATE");
  try{
   db.exec("CREATE TABLE IF NOT EXISTS cursos(nombre TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS categorias_cursos(nombre TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS inscripciones_cursos (key TEXT PRIMARY KEY,id TEXT NOT NULL REFERENCES estudiantes(id),name TEXT NOT NULL,name_norm TEXT NOT NULL,career TEXT NOT NULL REFERENCES carreras(nombre),period TEXT REFERENCES periodos(nombre),site TEXT REFERENCES sedes(nombre),modality TEXT REFERENCES modalidades(nombre),shift TEXT REFERENCES jornadas(nombre),level TEXT NOT NULL,subject TEXT REFERENCES asignaturas(nombre),teacher TEXT REFERENCES docentes(nombre),status TEXT,grade REAL CHECK(grade IS NULL OR grade BETWEEN 0 AND 10),attendance REAL,balance REAL,payload TEXT NOT NULL CHECK(json_valid(payload)),course TEXT NOT NULL REFERENCES cursos(nombre),category TEXT NOT NULL REFERENCES categorias_cursos(nombre),parallel TEXT NOT NULL,start_date TEXT NOT NULL,end_date TEXT NOT NULL,period_hint TEXT,withdrawn TEXT,registration TEXT)");
   for(const [suffix,cols] of [["id","id"],["name","name_norm"],["career_period","career,period,id"],["period","period,id"],["student_period","id,period"],["site","site,id"],["status","status,id"],["course","course,id"],["category","category,id"],["dates","start_date,end_date"],["parallel","course,parallel"],["registration","registration"],["hint","period_hint"]])db.exec("CREATE INDEX IF NOT EXISTS idx_cursos_"+suffix+" ON inscripciones_cursos("+cols+")");
   db.exec("DROP VIEW registros; CREATE VIEW registros AS SELECT 'matricula' AS type,* FROM matriculas UNION ALL SELECT 'nota' AS type,* FROM calificaciones UNION ALL SELECT 'curso' AS type,key,id,name,name_norm,career,period,site,modality,shift,level,subject,teacher,status,grade,attendance,balance,payload FROM inscripciones_cursos; PRAGMA user_version=3; COMMIT");
  }catch(e){db.exec("ROLLBACK");db.close();throw e}
 }
 if(version<4){
  db.exec("BEGIN IMMEDIATE");
  try{
   const t="inscripciones_cursos",f=t+"_fts";
   db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS "+f+" USING fts5(name_norm,content='"+t+"',content_rowid='rowid',tokenize='trigram')");
   db.exec("INSERT INTO "+f+"("+f+") VALUES('rebuild')");
   db.exec("CREATE TRIGGER IF NOT EXISTS "+t+"_fts_ai AFTER INSERT ON "+t+" BEGIN INSERT INTO "+f+"(rowid,name_norm) VALUES(new.rowid,new.name_norm); END; CREATE TRIGGER IF NOT EXISTS "+t+"_fts_ad AFTER DELETE ON "+t+" BEGIN INSERT INTO "+f+"("+f+",rowid,name_norm) VALUES('delete',old.rowid,old.name_norm); END; CREATE TRIGGER IF NOT EXISTS "+t+"_fts_au AFTER UPDATE OF name_norm ON "+t+" WHEN old.name_norm<>new.name_norm BEGIN INSERT INTO "+f+"("+f+",rowid,name_norm) VALUES('delete',old.rowid,old.name_norm); INSERT INTO "+f+"(rowid,name_norm) VALUES(new.rowid,new.name_norm); END;");
   db.exec("PRAGMA user_version=4; COMMIT");
  }catch(e){db.exec("ROLLBACK");if(!/no such module|no such tokenizer|unknown tokenizer/i.test(e.message)){db.close();throw e}}
 }
 if(version<5){
  db.exec("BEGIN IMMEDIATE");
  try{
   for(const t of [...tables,"inscripciones_cursos"]){
    for(const [suffix,cols] of [["period_modality","period,modality,id"],["period_shift","period,shift,id"],["period_level","period,level,id"]])db.exec("CREATE INDEX IF NOT EXISTS idx_"+t+"_"+suffix+" ON "+t+"("+cols+")");
    // The old id-only index is covered by id,period; retain other indexes until measured.
    db.exec("DROP INDEX IF EXISTS idx_"+(t==="inscripciones_cursos"?"cursos":t)+"_id");
   }
   db.exec("PRAGMA user_version=5; COMMIT");
  }catch(e){db.exec("ROLLBACK");db.close();throw e}
 }
 const hasFts=db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE type='table' AND name IN ('matriculas_fts','calificaciones_fts','inscripciones_cursos_fts')").get().n===3;
 const statements=new Map(),statsCache=new Map();
 const stmt=sql=>{if(statements.has(sql)){const s=statements.get(sql);statements.delete(sql);statements.set(sql,s);return s}const s=db.prepare(sql);statements.set(sql,s);if(statements.size>128)statements.delete(statements.keys().next().value);return s};
 let commitsSinceOptimize=0;
 function optimize(){try{db.exec("PRAGMA optimize");return true}catch{return false}}
 optimize();
 function afterWrite(){statsCache.clear();if(++commitsSinceOptimize>=10){optimize();commitsSinceOptimize=0}}

 const meta=()=>stmt("SELECT rev,migrated FROM metadata WHERE id=1").get();
 function transaction(fn){db.exec("BEGIN IMMEDIATE");try{const x=fn();db.exec("COMMIT");return x}catch(e){db.exec("ROLLBACK");throw e}}
 function validate(r){
  if(!r||!["nota","matricula","curso"].includes(r.type)||typeof r.id!=="string"||!/^\d{10}$/.test(r.id)||typeof r.name!=="string"||!r.name.trim()||typeof r.career!=="string"||!r.career.trim()||typeof r.level!=="string"||!Array.isArray(r.origins))throw Error("Registro académico inválido.");
  const expected=r.type==="curso"?json([r.type,r.id,normalize(r.course),normalize(r.parallel),r.startDate,r.endDate]):r.type==="matricula"?json([r.type,r.id,normalize(r.career),r.level,normalize(r.site),normalize(r.modality),normalize(r.shift),r.period]):json([r.type,r.id,normalize(r.career),r.level,normalize(r.modality),normalize(r.shift),r.period,normalize(r.subject)]);
  if(r.key!==expected)throw Error("Clave académica incoherente.");if(r.type==="curso"&&(!r.course||!r.category||!r.parallel||!/^\d{4}-\d{2}-\d{2}$/.test(r.startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(r.endDate)||r.startDate>r.endDate))throw Error("Curso, paralelo o fechas inválidos.");
  for(const [field,min,max] of [["grade",0,10],["attendance",0,100],["balance",-1000000,1000000],["failedAssigned",0,10000],["failedRecord",0,10000]]){const v=r[field];if(v!=null&&(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(field.startsWith("failed")&&!Number.isInteger(v))))throw Error("Valor inválido: "+field);}
 }
 function put(r){
  validate(r);
  stmt("INSERT OR IGNORE INTO estudiantes(id) VALUES(?)").run(r.id);
  for(const [k,t] of Object.entries(catalogs)){if(r[k])stmt("INSERT OR IGNORE INTO "+t+"(nombre) VALUES(?)").run(r[k]);}
  const t=r.type==="curso"?"inscripciones_cursos":r.type==="nota"?"calificaciones":"matriculas";
  const fields=["key","id","name","name_norm","career","period","site","modality","shift","level","subject","teacher","status","grade","attendance","balance","payload"];
  const values=[r.key,r.id,r.name,normalize(r.name),r.career,r.period||null,r.site||null,r.modality||null,r.shift||null,r.level,r.subject||null,r.teacher||null,r.status||null,r.grade??null,r.attendance??null,r.balance??null,json(r)];
  if(r.type==="curso"){stmt("INSERT OR IGNORE INTO cursos(nombre) VALUES(?)").run(r.course);stmt("INSERT OR IGNORE INTO categorias_cursos(nombre) VALUES(?)").run(r.category);fields.push("course","category","parallel","start_date","end_date","period_hint","withdrawn","registration");values.push(r.course,r.category,r.parallel,r.startDate,r.endDate,r.periodHint||null,r.withdrawn||null,r.registration||null)}
  stmt("INSERT INTO "+t+"("+fields.join(",")+") VALUES("+fields.map(()=>"?").join(",")+") ON CONFLICT(key) DO UPDATE SET "+fields.slice(1).map(f=>f+"=excluded."+f).join(",")+" WHERE "+t+".payload<>excluded.payload").run(...values);
 }
 function log(t,items){if(!Array.isArray(items))throw Error("Historial inválido.");if(t==="importaciones"){const addPeriod=stmt("INSERT OR IGNORE INTO periodos(nombre) VALUES(?)");for(const h of items){for(const p of [h.period,...(Array.isArray(h.files)?h.files.flatMap(f=>[f.period,...(Array.isArray(f.periods)?f.periods:[])]):[])])if(typeof p==="string"&&p.trim()&&p.length<=500)addPeriod.run(p)}}const existing=stmt("SELECT payload FROM "+t+" ORDER BY seq").all();let prefix=0;while(prefix<existing.length&&prefix<items.length&&existing[prefix].payload===json(items[prefix]))prefix++;if(prefix<existing.length)stmt("DELETE FROM "+t+" WHERE seq>?").run(prefix);const add=stmt("INSERT INTO "+t+"(seq,payload) VALUES(?,?)");for(let i=prefix;i<items.length;i++)add.run(i+1,json(items[i]));}
 function snapshot(){const m=meta();return {version:1,rev:m.rev,records:stmt("SELECT payload FROM registros ORDER BY type,key").all().map(r=>parse(r.payload)),history:stmt("SELECT payload FROM importaciones ORDER BY seq").all().map(r=>parse(r.payload)),issues:stmt("SELECT payload FROM incidencias ORDER BY seq").all().map(r=>parse(r.payload))}}
 function migrate(legacy){const result=transaction(()=>{const m=meta();if(m.migrated)return {rev:m.rev,migrated:false};if(m.rev!==0||stmt("SELECT COUNT(*) AS n FROM registros").get().n!==0)throw Error("SQLite no está vacía; no se puede migrar automáticamente.");if(!legacy||legacy.version!==1||!Array.isArray(legacy.records)||!Number.isSafeInteger(legacy.rev)||legacy.rev<0)throw Error("Respaldo local anterior inválido.");const keys=new Set();for(const r of legacy.records){if(keys.has(r.key))throw Error("Duplicado en la base anterior.");keys.add(r.key);put(r);}log("importaciones",legacy.history);log("incidencias",legacy.issues);const rev=Math.max(1,legacy.rev);stmt("UPDATE metadata SET rev=?,migrated=1 WHERE id=1").run(rev);return {rev,migrated:true,count:keys.size}});if(result.migrated){afterWrite();optimize()}return result}
 function commit(change){const result=transaction(()=>{const m=meta();if(!m.migrated||!change||change.expectedRev!==m.rev)throw Error("La base cambió. Recarga antes de guardar.");if(!Array.isArray(change.records))throw Error("Cambios inválidos.");const keys=new Set();for(const r of change.records){if(keys.has(r.key))throw Error("Clave repetida en los cambios.");keys.add(r.key);put(r);}log("importaciones",change.history);log("incidencias",change.issues);stmt("UPDATE metadata SET rev=rev+1 WHERE id=1").run();return {rev:m.rev+1,changed:keys.size}});afterWrite();if(result.changed>=1000){optimize();commitsSinceOptimize=0}return result}
 function periodFilter(value,clauses,args){
  if(value==="__SIN_DATO__"){clauses.push("(period IS NULL OR period='')");return}
  const canonical=canonicalPeriod(value);const aliases=stmt("SELECT nombre FROM periodos WHERE canonical_period(nombre)=?").all(canonical).map(x=>x.nombre);
  if(!aliases.length)aliases.push(String(value));clauses.push("period IN ("+aliases.map(()=>"?").join(",")+")");args.push(...aliases);
 }
 function filterPeriodSet(values,clauses,args){if(values===undefined)return;if(!Array.isArray(values)||values.length>10000||values.some(v=>typeof v!=="string"||v.length>500))throw Error("Filtro de tipos inválido.");clauses.push("canonical_period(period) IN (SELECT value FROM json_each(?))");args.push(JSON.stringify([...new Set(values.map(canonicalPeriod))]))}
 function query(options={}){
  const {view="students",career="",period="",search="",offset=0,limit=50}=options;
  if(!["students","matricula","nota","financial","curso"].includes(view)||!Number.isSafeInteger(offset)||offset<0||!(limit===null||(Number.isSafeInteger(limit)&&limit>0&&limit<=500)))throw Error("Consulta inválida.");
  const source=view==="curso"?"inscripciones_cursos":view==="matricula"?"matriculas":view==="nota"||view==="financial"?"calificaciones":"registros";
  const clauses=[],args=[];
  if(career){clauses.push("career=?");args.push(String(career))}
  if(period)periodFilter(period,clauses,args);filterPeriodSet(options.periodSet,clauses,args)
  const q=normalize(search);
  if(q){if(/^\d+$/.test(q)){clauses.push("id>=? AND id<?");args.push(q,q+"\uffff")}else if(hasFts&&[...q].length>=3){const phrase='"'+q.replace(/"/g,'""')+'"';const active=source==="registros"?[...tables,"inscripciones_cursos"]:[source];clauses.push("key IN ("+active.map(t=>"SELECT a.key FROM "+t+" a JOIN "+t+"_fts ON a.rowid="+t+"_fts.rowid WHERE "+t+"_fts MATCH ?").join(" UNION ALL ")+")");args.push(...active.map(()=>phrase));clauses.push("instr(name_norm,?)>0");args.push(q)}else{clauses.push("instr(name_norm,?)>0");args.push(q)}}
  const where=clauses.length?" WHERE "+clauses.join(" AND "):"";
  const grouped=view==="students"||view==="financial";
  const group=view==="students"?"id":"id,canonical_period(period)";
  const base=grouped?"SELECT id,json_group_array(DISTINCT name) AS names,json_group_array(DISTINCT career) AS careers,json_group_array(DISTINCT canonical_period(period)) AS periods,json_group_array(DISTINCT balance) AS balances FROM "+source+where+" GROUP BY "+group:"SELECT id,key,payload FROM "+source+where;
  const countSql=grouped?"SELECT COUNT(*) AS n FROM (SELECT "+group+" FROM "+source+where+" GROUP BY "+group+")":"SELECT COUNT(*) AS n FROM "+source+where; const total=stmt(countSql).get(...args).n;
  const sql=base+" ORDER BY "+(grouped?group:"id,key")+(limit===null?"":" LIMIT ? OFFSET ?");
  const rows=stmt(sql).all(...args,...(limit===null?[]:[limit,offset])).map(r=>{if(!grouped)return parse(r.payload);const balances=parse(r.balances).filter(x=>x!==null);return {id:r.id,name:parse(r.names).join(" / "),career:parse(r.careers).join(" / "),period:parse(r.periods).filter(Boolean).join(" / "),balance:balances.length===1?balances[0]:balances.length>1?"CONFLICTO: "+balances.join(" / "):null}});
  return {rows,total};
 }

 function computeStatistics(filters={}){
  const clauses=[],args=[];
  for(const k of ["period","career","site","modality","shift","level"]){const v=filters[k];if(v===undefined||v==="")continue;if(typeof v!=="string"||v.length>500)throw Error("Filtro inválido.");if(k==="period")periodFilter(v,clauses,args);else if(v==="__SIN_DATO__")clauses.push("("+k+" IS NULL OR "+k+"='')");else{clauses.push(k+"=?");args.push(v)}}
  filterPeriodSet(filters.periodSet,clauses,args);const where=clauses.length?" WHERE "+clauses.join(" AND "):"";
  const counts=stmt("SELECT COUNT(DISTINCT id) AS students,COUNT(CASE WHEN type='matricula' THEN 1 END) AS matriculas,COUNT(CASE WHEN type='nota' THEN 1 END) AS grades,COUNT(CASE WHEN type='curso' THEN 1 END) AS courses,AVG(CASE WHEN type='nota' THEN grade END) AS average FROM registros"+where).get(...args);
  const states={APROBADO:0,REPROBADO:0,"EN CURSO":0,SUPLETORIO:0,OTROS:0};
  for(const r of stmt("SELECT status,COUNT(*) AS n FROM calificaciones"+where+" GROUP BY status").all(...args))states[Object.hasOwn(states,r.status)?r.status:"OTROS"]+=r.n;
  const money=stmt("SELECT COUNT(DISTINCT balance) AS n,MIN(balance) AS b FROM calificaciones"+where+" GROUP BY id,canonical_period(period)").all(...args);
  const financial={positive:0,zero:0,negative:0,unknown:0,conflict:0,total:0};for(const r of money){if(r.n===0)financial.unknown++;else if(r.n>1)financial.conflict++;else if(r.b>0){financial.positive++;financial.total+=r.b}else if(r.b===0)financial.zero++;else financial.negative++}
  const groups=k=>{const field=k==="period"?"canonical_period(period)":k;return stmt("SELECT COALESCE(NULLIF("+field+",''),'Sin información') AS label,COUNT(DISTINCT id) AS count FROM registros"+where+" GROUP BY COALESCE(NULLIF("+field+",''),'Sin información') ORDER BY count DESC,label").all(...args)};
  const courseStates={APROBADO:0,REPROBADO:0,"EN CURSO":0,OTROS:0};for(const r of stmt("SELECT status,COUNT(*) AS n FROM inscripciones_cursos"+where+" GROUP BY status").all(...args))courseStates[Object.hasOwn(courseStates,r.status)?r.status:"OTROS"]+=r.n;
  const categories=stmt("SELECT category AS label,COUNT(*) AS count FROM inscripciones_cursos"+where+" GROUP BY category ORDER BY count DESC,label").all(...args);
  return {...counts,states,courseStates,categories,financial,careers:groups("career"),periods:groups("period")};
 }
 function statistics(filters={}){
  const fields=["period","career","site","modality","shift","level"];
  const k=json([meta().rev,...fields.map(f=>filters[f]??""),filters.periodSet??null]);if(statsCache.has(k)){const result=statsCache.get(k);statsCache.delete(k);statsCache.set(k,result);return result}
  const result=computeStatistics(filters);statsCache.set(k,result);if(statsCache.size>32)statsCache.delete(statsCache.keys().next().value);return result;
 }
 function diagnostics(){
  const scalar=name=>Object.values(db.prepare("PRAGMA "+name).get())[0];
  const count=t=>stmt("SELECT COUNT(*) AS n FROM "+t).get().n;
  const plans={};
  for(const [name,sql,args] of [
   ["ficha","SELECT payload FROM registros WHERE id=?",["0000000000"]],
   ["cursos_periodo_carrera","SELECT key FROM inscripciones_cursos WHERE career=? AND period=? ORDER BY id",["FICTICIO","FICTICIO"]],
   ["periodo_modalidad","SELECT id FROM inscripciones_cursos WHERE period=? AND modality=?",["FICTICIO","FICTICIO"]],
   ["periodo_jornada","SELECT id FROM inscripciones_cursos WHERE period=? AND shift=?",["FICTICIO","FICTICIO"]],
   ["periodo_nivel","SELECT id FROM calificaciones WHERE period=? AND level=?",["FICTICIO","FICTICIO"]]
  ])plans[name]=db.prepare("EXPLAIN QUERY PLAN "+sql).all(...args).map(r=>r.detail);
  return {schema:scalar("user_version"),journal:scalar("journal_mode"),foreignKeys:scalar("foreign_keys"),pageBytes:scalar("page_size")*scalar("page_count"),freeBytes:scalar("page_size")*scalar("freelist_count"),indexes:info().indexes,fts:hasFts,counts:{students:count("estudiantes"),matriculas:count("matriculas"),grades:count("calificaciones"),courses:count("inscripciones_cursos")},cacheEntries:statsCache.size,plans};
 }
 function maintenance(){const optimized=optimize();const checkpoint=db.prepare("PRAGMA wal_checkpoint(PASSIVE)").get();return {optimized,checkpoint,diagnostics:diagnostics()}}
 function detail(id){if(typeof id!=="string"||!/^\d{10}$/.test(id))throw Error("Identificación inválida.");return stmt("SELECT payload FROM registros WHERE id=? ORDER BY type,key").all(id).map(r=>parse(r.payload))}
 function info(){return {...meta(),file,engine:"SQLite",fts:hasFts,students:stmt("SELECT COUNT(*) AS n FROM estudiantes").get().n,records:stmt("SELECT COUNT(*) AS n FROM registros").get().n,indexes:stmt("SELECT COUNT(*) AS n FROM sqlite_schema WHERE type='index' AND name LIKE 'idx_%'").get().n}}
 function integrity(){return {integrity:stmt("PRAGMA integrity_check").all().map(x=>Object.values(x)[0]),foreignKeys:stmt("PRAGMA foreign_key_check").all().length}}
 return {snapshot,migrate,commit,query,statistics,detail,info,integrity,diagnostics,maintenance,close:()=>{optimize();db.close()}};
}
module.exports={openStore};
