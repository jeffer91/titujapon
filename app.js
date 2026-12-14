"use strict";
const $=id=>document.getElementById(id), now=()=>new Date().toISOString(), clean=v=>String(v??"").normalize("NFC").trim().replace(/\s+/g," "), upper=v=>clean(v).toUpperCase(), norm=v=>upper(v).normalize("NFD").replace(/[\u0300-\u036f]/g,""), key=a=>JSON.stringify(a), empty=()=>({version:1,rev:0,records:[],history:[],issues:[]});
let state=empty(), db, staged=null, page=0, busy=false, sqlInfo=null, renderToken=0, searchTimer; const sqlite=globalThis.TituSQLite;
function msg(id,t,c=""){const e=$(id);e.textContent=t;e.className="status "+c}
function el(tag,t){const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e}
function table(target,headers,rows){const t=el("table"),h=el("thead"),tr=el("tr");headers.forEach(x=>tr.append(el("th",x)));h.append(tr);t.append(h);const b=el("tbody");for(const row of rows){const r=el("tr");for(const x of row){const td=el("td");if(x instanceof Node)td.append(x);else td.textContent=x??"—";r.append(td)}b.append(r)}t.append(b);target.replaceChildren(t);if(!rows.length)target.append(el("p","Sin registros."))}
function cards(target,items){target.replaceChildren(...items.map(([n,v])=>{const d=el("div");d.className="tile";d.append(el("span",n),el("b",v));return d}))}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open("titujapon-local",1);r.onupgradeneeded=()=>r.result.createObjectStore("data");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function readDB(){return new Promise((resolve,reject)=>{const t=db.transaction("data"),r=t.objectStore("data").get("snapshot");r.onsuccess=()=>resolve(r.result||empty());r.onerror=()=>reject(r.error)})}
async function writeDB(next){if(sqlite){const base=state,old=new Map(base.records.map(r=>[r.key,r]));const keys=new Set(next.records.map(r=>r.key));if(keys.size!==next.records.length||base.records.some(r=>!keys.has(r.key)))throw Error("La operación eliminaría registros o duplicaría claves.");const changed=next.records.filter(r=>{const p=old.get(r.key);return p!==r&&(!p||JSON.stringify(p)!==JSON.stringify(r))});const result=await sqlite.commit({expectedRev:base.rev,records:changed,history:next.history,issues:next.issues});next.rev=result.rev;state=next;return;}return new Promise((resolve,reject)=>{const t=db.transaction("data","readwrite"),s=t.objectStore("data"),r=s.get("snapshot");let conflict=false;r.onsuccess=()=>{if((r.result?.rev||0)!==state.rev){conflict=true;t.abort();return}next.rev=state.rev+1;s.put(next,"snapshot")};t.oncomplete=()=>{state=next;resolve()};t.onabort=t.onerror=()=>reject(new Error(conflict?"Otra pestaña cambió la base. Recarga antes de guardar.":"No se pudo guardar localmente."))})}
function number(v,label,min,max,integer=false){let s=clean(v);if(!s)return null;if(!/^-?\d+(?:[.,]\d+)?$/.test(s))throw Error(label+": formato inválido");let n=Number(s.replace(",","."));if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(label+": valor fuera de rango");return n}
function identification(v){const s=clean(v);if(!/^\d{10}$/.test(s))throw Error("Identificación requiere revisión: debe tener 10 dígitos; no se agregan ceros automáticamente");return s}
function level(v){const s=norm(v),m=s.match(/^(\d+)(?:ER|DO|TO|RO|MO|VO)?(?:\s*NIVEL)?$/);if(m&&Number(m[1])>0)return String(Number(m[1]));if(!s)throw Error("Nivel vacío");return upper(v)}
function canonical(v){const s=norm(v);return ({"HIBRIDA":"HÍBRIDA","EN LINEA":"EN LÍNEA","LINEA TUTORIADA":"LÍNEA TUTORIADA","SEMIPRESENCIAL":"SEMIPRESENCIAL"})[s]||upper(v)}
const matHeaders=["IDENTIFICACION","APELLIDOS","NOMBRES","NIVEL","CARRERA","JORNADA","MODALIDAD","SEDE","# DE MATERIAS ASIGNADAS REPROBADAS","# DE MATERIAS RECORDREPROBADAS","COORDINACION"];
const gradeHeaders=["NOMBRE DEL ESTUDIANTE","CEDULA","CORREO INSTITUCIONAL","TELEFONO CELULAR","CARRERA","MODALIDAD","JORNADA","NIVEL","ASIGNATURA","DOCENTE","NOTA FINAL","ASISTENCIA","ESTADO","SALDO FINANCIERO"];

const courseHeaders=["COORDINACION","CURSO","PARALELO","FECHA INICIO","FECHA FIN","IDENTIFICACION","APELLIDOS Y NOMBRES","GENERO","SEDE","JORNADA","NIVEL","CARRERA","EMAIL INSTITUCIONAL","TELF. MOVIL","RETIRADO","NOTA FINAL","ESTADO DE MATRICULA","CURSO ACTIVO","CURSO CERRADO","OPCION DE REGISTRO"];
function courseDate(v){const s=clean(v);let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/),y,mo,d;if(m){[,y,mo,d]=m}else{m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);if(!m)throw Error("Fecha de curso inválida: "+s);[,d,mo,y]=m}const iso=y+"-"+mo.padStart(2,"0")+"-"+d.padStart(2,"0");const date=new Date(iso+"T00:00:00Z");if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==iso)throw Error("Fecha de curso inválida: "+s);return iso}
function courseCategory(v){const s=norm(v);if(/EXAMEN COMPLEXIVO|ARTICULO (CIENTIFICO|ACADEMICO)|PROYECTO EXPERIMENTAL|TITULACION/.test(s))return "TITULACIÓN";if(/FRANCES/.test(s))return "OTROS IDIOMAS";if(/INGLES|(?:^|\s)(?:A1|A2(?:[.,][12])?|B1|B2)(?:\s|$)/.test(s))return "INGLÉS";if(/PRACTICA LABORAL|PRACTICAS PREPROFESIONALES/.test(s))return "PRÁCTICAS";if(/COACHING|NEURO (LIDERAZGO|ORATORIA)/.test(s))return "HABILIDADES COMPLEMENTARIAS";if(/NIVELACION|UBICACION/.test(s))return "NIVELACIÓN";if(/DEPORT|FUTBOL|BALONCESTO|VOLEIBOL|AEROBIC/.test(s))return "DEPORTES";if(/CONTINGENCIA/.test(s))return "CONTINGENCIA";if(/ARRASTRE/.test(s))return "ARRASTRES";return "POR CLASIFICAR"}
function courseHint(v){const s=norm(v),m=s.match(/\b(?:20\d{2}|\d{2})\s*-\s*[12]\b/);if(!m)return "";const prefix=/CONVALIDACION/.test(s)?"CONVALIDACION ":/INTENSIVO/.test(s)?"INTENSIVO ":"";return prefix+m[0].replace(/\s/g,"")}
function courseGroup(r){return key([norm(r.course),norm(r.parallel),r.startDate,r.endDate])}
function parseCourse(get,period,origin){
 const id=identification(get("IDENTIFICACION")),name=upper(get("APELLIDOS Y NOMBRES")),career=upper(get("CARRERA")),course=upper(get("CURSO")),parallel=upper(get("PARALELO")),startDate=courseDate(get("FECHA INICIO")),endDate=courseDate(get("FECHA FIN"));
 if(!name||!career||!course||!parallel||startDate>endDate)throw Error("Nombre, carrera, curso, paralelo o fechas inconsistentes");
 const email=clean(get("EMAIL INSTITUCIONAL")).toLowerCase(),phone=clean(get("TELF. MOVIL")).replace(/[\s()-]/g,""),status=upper(get("ESTADO DE MATRICULA")),withdrawn=norm(get("RETIRADO")),closed=upper(get("CURSO CERRADO")),active=upper(get("CURSO ACTIVO"));
 // Contactos inválidos se mantienen en origen, sin rechazar una inscripción académica válida.
 const contactWarnings=[];if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))contactWarnings.push("Correo de curso inválido");if(phone&&!/^\+?\d{7,15}$/.test(phone))contactWarnings.push("Teléfono de curso inválido");
 if(status&&!["APROBADO","REPROBADO","EN CURSO","SUPLETORIO"].includes(status))throw Error("Estado de matrícula de curso no reconocido");
 if(withdrawn&&!["SI","NO"].includes(withdrawn))throw Error("Estado de retiro inválido");
 if(closed&&!["ABIERTO","CERRADO"].includes(closed))throw Error("Estado de cierre inválido");
 const r={type:"curso",id,name,career,course,parallel,startDate,endDate,category:courseCategory(course),periodHint:courseHint(course),period,level:clean(get("NIVEL"))?level(get("NIVEL")):"",site:upper(get("SEDE")),shift:canonical(get("JORNADA")),modality:"",coordination:upper(get("COORDINACION")),gender:upper(get("GENERO")),email:contactWarnings.some(x=>x.startsWith("Correo"))?"":email,phone:contactWarnings.some(x=>x.startsWith("Teléfono"))?"":phone,withdrawn,grade:number(get("NOTA FINAL"),"Nota de curso",0,10),status,active,closed,registration:upper(get("OPCION DE REGISTRO")),origins:[origin]};
 r.key=key([r.type,id,norm(course),norm(parallel),startDate,endDate]);return {r,contactWarnings}
}


// Evidencias documentales de titulación, separadas de las asignaturas y de la verificación oficial.
const tituLabels={complexivo:"Examen complexivo / defensa",acta:"Acta de grado",asistencia:"Listado sin cédula"};
const tituAliases={
 id:["CEDULA","IDENTIFICACION","NUMERO DE CEDULA","N° DE CEDULA"],name:["NOMBRES COMPLETOS","APELLIDOS Y NOMBRES","NOMBRES Y APELLIDOS","NOMBRE DEL ESTUDIANTE","NOMBRES","ESTUDIANTE"],career:["CARRERA","CARRERAS"],email:["CORREO INSTITUCIONAL","EMAIL INSTITUCIONAL","CORREO","EMAIL"],site:["SEDE"],shift:["JORNADA"],modality:["MODALIDAD","MODALIADAD"],period:["PERIODO"],opportunity:["OPORTUNIDAD","OPORTUNIDADES","OPORTUNIDAD COMPLEXIVO"],date:["FECHA DEL EXAMEN COMPLEXIVO","FECCHA DEL EXAMEN COMPLEXIVO","FECHA PARA EL EXAMEN","FECHA DEL EXAMEN","FECHA DE LA DEFENSA","FECHA"],time:["HORARIO DEL EXAMEN COMPLEXIVO","HORARIO DEL EXAMEN","HORA DEL EXAMEN","HORARIO","HORA"],grade:["NOTA DE EXAMEN COMPLEXIVO","NOTA","NOTAS"],result:["ESTADO","APROBADO"],caseGrade:["NOTA DEL CASO","NOTA CASO PRACTICO"],mechanism:["MECANISMO DE TITULACION"],graduation:["ESTATUS GRADUACION","ESTADO DE GRADUACION"],acta:["ACTAS DE GRADO","ACTA DE GRADO"],responsible:["RESPONSABLE","RESPOSABLE"],registration:["REGISTRO DE TITULO"],folder:["CARPETA","CARPETAS"],caseNumber:["CASO PRACTICO","CASO"],tribunal:["TRIBUNAL"],general:["GENERAL ESTATUS"],medical:["CERTIFICADO MEDICO"],bank:["BANCO DE PREGUNTAS","NOMBRE DEL BANCO DE PREGUNTAS","NOMBRE DEL BANCO D PREGUNTAS","NOMBRE DEL BANCO","BANCO PREGUNTAS","BANCO"],bankCount:["CANTIDAD DE PREGUNTAS","CANTIDAD","NUMERO DE PREGUNTAS","NUMERO BANCO DE PREGUNTAS","N° DE PREGUNTAS"]
};
const tituHead=v=>norm(v).replace(/:\s*$/,"").replace(/\s+/g," ");
function tituContext(source){return /EXAMEN COMPLEXIVO|DEFENSAS 2026|ACTAS DE GRADO/.test(norm(source))}
function tituHeaderBlocks(row,source){
 const h=row.map(tituHead),find=(k,from=0,to=h.length)=>h.findIndex((v,i)=>i>=from&&i<to&&tituAliases[k].includes(v));
 const act=find("acta"),name=find("name");
 if(act>=0&&name>=0)return [{kind:"acta",from:0,to:h.length,h}];
 const starts=h.map((v,i)=>tituAliases.id.includes(v)?i:-1).filter(i=>i>=0),blocks=[];
 for(let j=0;j<starts.length;j++){
  const from=j?starts[j]:0,to=starts[j+1]??h.length;
  if(find("name",from,to)<0||find("career",from,to)<0)continue;
  const explicit=h.slice(from,to).some(x=>/EXAMEN COMPLEXIVO|MECANISMO DE TITULACION|FECHA DE LA DEFENSA|ESTATUS GRADUACION|BANCO.*PREGUNTA|CERTIFICADO MEDICO|OPORTUNIDAD COMPLEXIVO/.test(x));
  // No aceptar un reporte curricular incompleto únicamente porque tiene cédula y nota.
  if(!explicit&&!tituContext(source))continue;
  if(h.slice(from,to).some(x=>["ASIGNATURA","SALDO FINANCIERO","PARALELO","ESTADO DE MATRICULA"].includes(x)))continue;
  blocks.push({kind:"complexivo",from,to,h});
 }
 if(!blocks.length&&tituContext(source)&&name>=0&&h.includes("FIRMA")&&!starts.length)blocks.push({kind:"asistencia",from:0,to:h.length,h});
 return blocks;
}
function tituDate(value){
 const s=norm(value);if(!s)return "";
 try{if(/^\d{4}-\d{1,2}-\d{1,2}(?:[ T].*)?$|^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s))return courseDate(s)}catch(_){}
 const months=["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
 const m=s.match(/^(\d{1,2})\s+DE\s+([A-Z]+)\s+(?:DEL?|DELO)\s+(\d{4})$/);
 if(m){const month=months.indexOf(m[2].replace("SETIEMBRE","SEPTIEMBRE"))+1;if(month)try{return courseDate(m[3]+"-"+month+"-"+m[1])}catch(_){}}
 return ""; // no convertir períodos, títulos de hojas o fechas ambiguas en fechas de examen.
}
function tituName(v){const s=clean(v);return s.length>=5&&s.length<=200&&/^[\p{L}][\p{L}\s.'’\-]+$/u.test(s)&&s.split(" ").length>=2&&!/^(PENDIENTE|APROBADO|REPROBADO|LISTADO|TOTAL|NOMBRES|APELLIDOS|EXAMEN COMPLEXIVO|SEGUNDA OPORTUNIDAD|PRIMERA OPORTUNIDAD|SIN INFORMACION|NO APLICA|NO HABILITADO|GRADUADO|INSTITUTO|MATRIZ|FIRMA|BANCO DE PREGUNTAS)(?:\s|$)/.test(norm(s))}
function tituSignature(r){return key([r.kind,r.source,r.row,r.block,r.values]);}
function parseTituRows(rows,source){
 let blocks=[],recognized=false,received=0;const evidence=[],issues=[];
 for(let i=0;i<rows.length;i++){
  const row=rows[i];const next=tituHeaderBlocks(row,source);
  if(next.length){blocks=next;recognized=true;continue}
  if(!blocks.length)continue;
  for(const b of blocks){
   const {h,from,to,kind}=b;
   const entries=[];for(let j=from;j<Math.min(to,row.length);j++){const v=clean(row[j]);if(v)entries.push([j+1,h[j]||"COLUMNA "+(j+1),v]);}
   if(!entries.length)continue;
   const index=k=>h.findIndex((v,j)=>j>=from&&j<to&&tituAliases[k].includes(v));
   const get=k=>{for(const alias of tituAliases[k]){const j=h.findIndex((v,n)=>n>=from&&n<to&&v===alias);if(j>=0&&clean(row[j]))return clean(row[j]);}return ""};
   let rawId=get("id"),name=get("name"),career=get("career"),email=get("email"),site=get("site"),shift=get("shift"),period=get("period"),grad=get("graduation");
   let shifted=false;
   // Variante observada: se insertó ESTATUS GRADUACION en las filas pero no en el encabezado.
   const ni=index("name"),ci=index("career"),ei=index("email");
   if(kind==="complexivo"&&ni>=0&&ci>=0&&ei>=0&&/^(PENDIENTE GRADUAR|PENDIENTE DE GRADUAR|GRADUADO)$/.test(norm(name))&&tituName(row[ni+1])&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(row[ei+1]))){
    shifted=true;grad=name;name=clean(row[ni+1]);career=clean(row[ci+1]);email=clean(row[ei+1]);site=clean(row[index("site")+1]);shift=clean(row[index("shift")+1]);period=clean(row[index("period")+1]);
   }
   if(!rawId&&!name&&!(kind==="acta"&&get("acta")))continue;
   received++;
   const warn=(message)=>issues.push({kind:"Advertencia",source,row:i+1,message,original:Object.fromEntries(entries.map(([n,h,v])=>[n+" "+h,v]))});
   if(!tituName(name)){warn("Fila sin nombre estudiantil interpretable; no incorporada. Revisar encabezado o desplazamiento de columnas.");continue}
   const id=/^\d{10}$/.test(rawId)?rawId:"";
   if(kind==="complexivo"&&!id)warn(rawId?"Identificación inválida o incompleta; se conserva sin vincular, no se agregan ceros.":"Sin cédula: evidencia sin vincular.");
   if(kind==="complexivo"&&!career)warn("Carrera no informada; evidencia conservada sin inferir carrera.");
   const rawGrade=shifted?"":get("grade");let grade=null;
   if(rawGrade){try{grade=number(rawGrade,"Nota de examen",0,10)}catch(_){warn("Nota no numérica o fuera de 0–10; se conserva el texto original.")}}
   const rawDate=shifted?"":get("date");
   const date=tituDate(rawDate);
   const rawResult=shifted?"":get("result");const result=norm(rawResult)==="RERPOBADO"?"REPROBADO":norm(rawResult);
   const fields={kind,id,rawId,name:upper(name),career:upper(career),email:email.toLowerCase(),site:upper(site),shift:upper(shift),modality:shifted?"":upper(get("modality")),period:normalizePeriod(period),opportunity:shifted?"":upper(get("opportunity")),date,rawDate,time:shifted?"":get("time"),grade,rawGrade,result,caseGrade:shifted?"":get("caseGrade"),mechanism:get("mechanism"),graduation:grad,acta:get("acta"),responsible:shifted?"":get("responsible"),registration:shifted?"":get("registration"),folder:shifted?"":get("folder"),caseNumber:shifted?"":get("caseNumber"),tribunal:shifted?"":get("tribunal"),general:shifted?"":get("general"),medical:shifted?"":get("medical"),bank:get("bank"),bankCount:get("bankCount")};
   if(shifted)warn("Se detectó una columna de estado de graduación insertada. Se recuperaron identidad y contacto; otros campos quedan en la fila original.");
   if(kind==="acta"&&!fields.acta)warn("Acta sin número informado.");
   // Todas las columnas, incluidas notas repetidas, requisitos y tribunales, conservan su posición original.
   const r={...fields,source,row:i+1,block:from,values:entries};
   evidence.push(r);
  }
 }
 if(!recognized)return null;
 const periods=[...new Set(evidence.map(r=>r.period).filter(Boolean))];
 return {parsed:[],evidence,issues,received,corrected:0,source,type:blocks.length&&blocks.every(b=>b.kind==="acta")?"acta":blocks.length&&blocks.every(b=>b.kind==="asistencia")?"asistencia":"complexivo",period:"",periods,periodSource:"Por fila; sin inferir"};
}
function parseWorkbookSheets(wb,name,period,api=XLSX){
 const batches=[],failures=[];for(const sheet of wb.SheetNames){
  const source=name+" / "+sheet;
  try{const rows=matrixRows(wb.Sheets[sheet],api);if(!rows.some(r=>r.some(v=>clean(v)))){failures.push({source,message:"Hoja vacía."});continue}batches.push(parseRows(rows,source,period))}
  catch(e){failures.push({source,message:e.message||String(e)})}
 }
 if(!batches.length)throw Error(failures[0]?.message||"No se encontraron hojas compatibles.");
 // Una hoja auxiliar no impide importar las hojas válidas. Se notifica cada omisión.
 for(const x of failures)batches.push({parsed:[],evidence:[],issues:[{kind:"Hoja omitida",source:x.source,row:0,message:x.message}],received:0,corrected:0,source:x.source,type:"omitida",period:"",periodSource:"No importada"});
 return batches;
}
function tituEvidence(history=state.history){
 const records=new Map();for(const h of history){if(h.type!=="Importación documental de titulación"||!Array.isArray(h.evidence))continue;for(const r of h.evidence){if(r&&tituLabels[r.kind]&&Array.isArray(r.values))records.set(tituSignature(r),r)}}
 return [...records.values()];
}
function tituPlan(batches,history){
 const existing=new Set(tituEvidence(history).map(tituSignature)),newEvidence=[];let duplicate=0;
 for(const b of batches)for(const r of b.evidence||[]){const k=tituSignature(r);if(existing.has(k)){duplicate++;continue}existing.add(k);newEvidence.push(r)}
 return {newEvidence,duplicate};
}
function validateTituHistory(history){
 for(const h of history){if(h?.type!=="Importación documental de titulación")continue;if(!Array.isArray(h.evidence)||h.evidence.length>200000)throw Error("Respaldo documental inválido.");for(const r of h.evidence){if(!r||!Object.hasOwn(tituLabels,r.kind)||typeof r.source!=="string"||typeof r.name!=="string"||!Number.isInteger(r.row)||r.row<1||!Number.isInteger(r.block)||r.block<0||typeof r.id!=="string"||r.id&&!/^\d{10}$/.test(r.id)||!Array.isArray(r.values)||r.values.some(v=>!Array.isArray(v)||v.length!==3||!Number.isInteger(v[0])||typeof v[1]!=="string"||typeof v[2]!=="string"))throw Error("Evidencia documental inválida en respaldo.");}}
}
let tituPage=0,tituTimer;
const tituCols=["Tipo","Cédula","Estudiante","Carrera","Período","Fecha registrada","Oportunidad","Nota","Estado registrado","Acta","Sede","Origen"];
function tituDisplay(r){return [tituLabels[r.kind],r.id||"Sin vincular",r.name,r.career||"—",r.period||"—",r.date||r.rawDate||"—",r.opportunity||"—",r.grade??(r.rawGrade||"—"),r.result||r.graduation||r.general||"—",r.acta||"—",r.site||"—",r.source+" · fila "+r.row]}
function tituRows(){
 const q=norm($("titu-search").value),kind=$("titu-kind").value,link=$("titu-link").value;
 return tituEvidence().filter(r=>(!kind||r.kind===kind)&&(!link||(link==="yes"?!!r.id:!r.id))&&(!q||norm([r.id,r.rawId,r.name,r.career,r.acta,r.period,r.source].join(" ")).includes(q)));
}
function tituDetail(r){
 const root=$("detail-content");root.replaceChildren(el("h2",r.name),el("p",tituLabels[r.kind]+" · "+r.source+" · fila "+r.row));
 if(!r.id)root.append(el("p","Sin cédula verificada: no se vincula automáticamente a ningún estudiante."));
 const target=el("div");target.className="scroll";table(target,["Columna Excel","Campo original","Valor original"],r.values);root.append(target);$("detail").showModal();
}
function renderTitu(){
 const all=tituEvidence(),rows=tituRows();cards($("titu-kpis"),[["Evidencias de complexivo",all.filter(r=>r.kind==="complexivo").length],["Actas de grado",all.filter(r=>r.kind==="acta").length],["Sin cédula verificada",all.filter(r=>!r.id).length],["Cédulas distintas en evidencias",new Set(all.map(r=>r.id).filter(Boolean)).size]]);
 tituPage=Math.min(tituPage,Math.max(0,Math.ceil(rows.length/50)-1));const pageRows=rows.slice(tituPage*50,tituPage*50+50);
 table($("titu-table"),[...tituCols,"Detalle"],pageRows.map(r=>{const b=el("button","Ver origen");b.className="action secondary";b.onclick=()=>tituDetail(r);return [...tituDisplay(r),b]}));
 $("titu-page").textContent=rows.length+" evidencias · página "+(tituPage+1)+" de "+Math.max(1,Math.ceil(rows.length/50));$("titu-prev").disabled=tituPage===0;$("titu-next").disabled=(tituPage+1)*50>=rows.length;
}
function renderStudentTitu(){
 const all=tituEvidence(),names=new Set(studentRecords.map(r=>norm(r.name)).filter(Boolean));
 const rows=all.filter(r=>r.id===studentId||!r.id&&names.has(norm(r.name)));
 table($("student-titu"),["Vinculación",...tituCols,"Detalle"],rows.map(r=>{const b=el("button","Ver origen");b.className="action secondary";b.onclick=()=>tituDetail(r);return [r.id?"Cédula coincidente":"Nombre coincidente · por verificar",...tituDisplay(r),b]}));
}
function bindTitu(){
 $("titu-search").oninput=()=>{clearTimeout(tituTimer);tituTimer=setTimeout(()=>{tituPage=0;renderTitu()},150)};
 for(const id of ["titu-kind","titu-link"])$(id).onchange=()=>{tituPage=0;renderTitu()};
 $("titu-prev").onclick=()=>{if(tituPage>0){tituPage--;renderTitu()}};$("titu-next").onclick=()=>{tituPage++;renderTitu()};
 $("titu-export").onclick=()=>{if(!window.XLSX){alert("Biblioteca Excel no disponible.");return}const rows=tituRows(),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([tituCols,...rows.map(tituDisplay)]),"Evidencias");XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["Origen","Fila","Columna","Campo","Valor original"],...rows.flatMap(r=>r.values.map(v=>[r.source,r.row,...v]))]),"Origen");XLSX.writeFile(wb,"titujapon-evidencias-titulacion.xlsx")};
}

function parseRows(rows,source,assignedPeriod=""){let idx=-1,type="",headers=[];for(let i=0;i<Math.min(rows.length,30);i++){let h=rows[i].map(v=>norm(v).replace(/:\s*$/,''));if(courseHeaders.every(x=>h.includes(x))){idx=i;type="curso";headers=h;break}if(matHeaders.every(x=>h.includes(x))){idx=i;type="matricula";headers=h;break}if(gradeHeaders.every(x=>h.includes(x))){idx=i;type="nota";headers=h;break}}
if(idx<0){const t=parseTituRows(rows,source);if(t)return t;throw Error("Encabezados desconocidos o incompletos: "+source);}
let period="";for(const r of rows.slice(0,idx))for(const c of r){const s=norm(c);if(/^PERIODO(?:\s*[:–-]\s*|\s+)/.test(s))period=normalizePeriod(s.replace(/^PERIODO(?:\s*[:–-]\s*|\s+)/,""))}
const detected=period;const supplied=normalizePeriod(assignedPeriod);if(!period&&type!=="curso")period=supplied;if(period.length>120)throw Error("Período demasiado largo: "+source);if(!period&&type!=="curso")throw Error("Selecciona o escribe el período para el archivo sin período: "+source);
const parsed=[],issues=[];let received=0,corrected=0;
for(let i=idx+1;i<rows.length;i++){const row=rows[i];if(!row.some(x=>clean(x)))continue;received++;const get=h=>row[headers.indexOf(h)]??"",original=Object.fromEntries(headers.map((h,j)=>[h,row[j]??""]).filter(([h])=>h));const origin={source,row:i+1,original,date:now(),period,periodSource:detected?"Excel":type==="curso"?"Por confirmar":"Asignado"};try{
if(type==="curso"){const {r,contactWarnings}=parseCourse(get,period,origin);parsed.push(r);if(contactWarnings.length)issues.push({kind:"Advertencia",source,row:i+1,message:contactWarnings.join("; "),original});continue}
const id=identification(get(type==="matricula"?"IDENTIFICACION":"CEDULA"));const career=upper(get("CARRERA")),lvl=level(get("NIVEL")),modality=canonical(get("MODALIDAD")),shift=canonical(get("JORNADA"));const name=type==="matricula"?upper(clean(get("APELLIDOS"))+" "+clean(get("NOMBRES"))):upper(get("NOMBRE DEL ESTUDIANTE"));if(!name||!career)throw Error("Nombre o carrera vacío");
let data={type,id,name,career,level:lvl,modality,shift,period};
if(type==="matricula"){Object.assign(data,{lastName:upper(get("APELLIDOS")),firstName:upper(get("NOMBRES")),site:upper(get("SEDE")),coordination:upper(get("COORDINACION")),failedAssigned:number(get(matHeaders[8]),"Reprobadas asignadas",0,10000,true),failedRecord:number(get(matHeaders[9]),"Reprobadas récord",0,10000,true)});data.key=key([type,id,norm(career),lvl,norm(data.site),norm(modality),norm(shift),period]);}
else{let email=clean(get("CORREO INSTITUCIONAL")).toLowerCase(),phone=clean(get("TELEFONO CELULAR")).replace(/[\s()-]/g,""),subject=upper(get("ASIGNATURA")),status=upper(get("ESTADO"));if(!subject)throw Error("Asignatura vacía");if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){issues.push({kind:"Advertencia",source,row:i+1,message:"Correo inválido; se conserva el registro académico",original});email=""}if(phone&&!/^\+?\d{7,15}$/.test(phone)){issues.push({kind:"Advertencia",source,row:i+1,message:"Teléfono inválido; se conserva el registro académico",original});phone=""}if(!["APROBADO","REPROBADO","EN CURSO","SUPLETORIO"].includes(status))throw Error("Estado no reconocido");Object.assign(data,{email,phone,subject,teacher:upper(get("DOCENTE")),grade:number(get("NOTA FINAL"),"Nota",0,10),attendance:number(get("ASISTENCIA"),"Asistencia",0,100),status,balance:number(get("SALDO FINANCIERO"),"Saldo",-1000000,1000000)});data.key=key([type,id,norm(career),lvl,norm(modality),norm(shift),period,norm(subject)]);}
if(name!==clean(type==="nota"?get("NOMBRE DEL ESTUDIANTE"):clean(get("APELLIDOS"))+" "+clean(get("NOMBRES")))||lvl!==clean(get("NIVEL"))||modality!==clean(get("MODALIDAD"))||shift!==clean(get("JORNADA")))corrected++;
parsed.push({...data,origins:[origin]});
}catch(e){issues.push({kind:"Error",source,row:i+1,message:e.message,original})}}
return {parsed,issues,received,corrected,source,type,period,periodSource:detected?"Excel":type==="curso"?"Por confirmar":"Asignado"}}
const recordData=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!["origins","modified","revisions"].includes(k)));
const same=(a,b)=>{const x=recordData(a),y=recordData(b),ks=Object.keys(x);return ks.length===Object.keys(y).length&&ks.every(k=>Object.hasOwn(y,k)&&x[k]===y[k])};
function combine(old,r){let out={...old},conflicts=[];for(const [k,v] of Object.entries(recordData(r))){if(v===null||v==="")continue;if(out[k]===null||out[k]===""||out[k]===undefined)out[k]=v;else if(out[k]!==v&&!(k==="period"&&equivalentPeriod(out[k],v)))conflicts.push(k)}if(conflicts.length)return {conflicts};const origins=new Map();for(const x of [...(old.origins||[]),...(r.origins||[])]){const k=key([x.source,x.row,x.original,x.period??null,x.periodSource??null]);if(!origins.has(k))origins.set(k,x)}out.origins=[...origins.values()];return {out}}
function logicalKey(r){
 if(r.type==="nota")return key([r.type,r.id,norm(r.career),normalizePeriod(r.period),norm(r.subject)]);
 if(r.type==="matricula")return key([r.type,r.id,norm(r.career),normalizePeriod(r.period),r.level]);
 return r.key;
}
function periodAdjusted(r,period){if(r.period===period)return r;const x={...r,period};if(r.type==="nota")x.key=key([r.type,r.id,norm(r.career),r.level,norm(r.modality),norm(r.shift),period,norm(r.subject)]);else if(r.type==="matricula")x.key=key([r.type,r.id,norm(r.career),r.level,norm(r.site),norm(r.modality),norm(r.shift),period]);return x}
function plan(batches,base=state){
 const map=new Map(base.records.map(r=>[r.key,r])),issues=batches.flatMap(x=>x.issues),counts={received:batches.reduce((s,b)=>s+b.received,0),corrected:batches.reduce((s,b)=>s+b.corrected,0),added:0,updated:0,duplicate:0,conflict:0,possibleDuplicate:0};
 const byLogical=new Map(),labels=new Map();
 for(const r of base.records){const k=logicalKey(r);if(!byLogical.has(k))byLogical.set(k,[]);byLogical.get(k).push(r);if(r.period){const p=normalizePeriod(r.period);if(!labels.has(p))labels.set(p,new Set());labels.get(p).add(r.period)}}
 const groups=new Map();
 for(const b of batches)for(const raw of b.parsed){const p=normalizePeriod(raw.period),ls=labels.get(p);const r=map.has(raw.key)&&raw.type!=="curso"?raw:periodAdjusted(raw,ls?.size===1?[...ls][0]:p);const k=logicalKey(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 for(const [lk,rows] of groups){
  const existing=byLogical.get(lk)||[], exactKeys=new Set(rows.map(r=>r.key)), first=rows[0];
  // An exact key can be updated even if a historical sibling exists. A new variant requires review.
  const unmatched=rows.filter(r=>!map.has(r.key));
  const allKeys=new Set([...existing.map(r=>r.key),...exactKeys]);
  if(allKeys.size>1&&unmatched.length){
   counts.possibleDuplicate+=rows.length;counts.conflict+=rows.length;
   issues.push({kind:"Posible duplicado",source:first.origins?.[0]?.source,row:first.origins?.[0]?.row,message:"Coincidencia de estudiante, carrera, período y unidad académica con claves diferentes. Se retiene para revisión, sin borrar registros previos.",records:rows,existing:existing[0],candidates:existing.map(r=>r.key)});continue
  }
  const exactGroups=new Map();for(const r of rows){if(!exactGroups.has(r.key))exactGroups.set(r.key,[]);exactGroups.get(r.key).push(r)}
  for(const [k,rs] of exactGroups){let candidate=map.get(k),prior=candidate,fail=false,dup=0;for(const r of rs){if(!candidate){candidate=r;continue}const merged=combine(candidate,r);if(merged.conflicts){fail=true;issues.push({kind:"Conflicto",source:r.origins?.[0]?.source,row:r.origins?.[0]?.row,message:"Campos contradictorios: "+merged.conflicts.join(", "),incoming:r,existing:candidate});continue}if(same(candidate,merged.out))dup++;candidate=merged.out}
   if(fail){counts.conflict+=rs.length;issues.push({kind:"Grupo retenido",message:"Todas las filas de esta clave requieren revisión",source:rs[0].origins?.[0]?.source,row:rs[0].origins?.[0]?.row,records:rs});continue}
   counts.duplicate+=dup;if(!prior)counts.added++;else if(!same(prior,candidate))counts.updated++;map.set(k,candidate)
  }
 }
 const doc=tituPlan(batches,base.history);return {records:[...map.values()],issues,counts:{...counts,evidenceAdded:doc.newEvidence.length,evidenceDuplicate:doc.duplicate},newEvidence:doc.newEvidence,files:batches.map(b=>({source:b.source,type:b.type,period:b.period,periods:b.periods||[],unconfirmed:b.unconfirmed||0,periodSource:b.periodSource,received:b.received,hash:b.hash||"",fileName:b.fileName||"",requestedPeriod:b.requestedPeriod||"",validRows:b.parsed.length+(b.evidence?.length||0),rowIssues:b.issues.length})),rev:base.rev}
}

let importBatches=null;
function prepareImport(batches){
 const priorPeriods=new Map([...$("course-period-groups").querySelectorAll("input[data-group]")].map(i=>[i.dataset.group,i.value]));importBatches=batches;$("course-period-groups").replaceChildren();const groups=new Map();for(const batch of batches)for(const r of batch.parsed)if(r.type==="curso"&&!r.period){const k=courseGroup(r);if(!groups.has(k))groups.set(k,{r,count:0});groups.get(k).count++}
 $("course-period-panel").hidden=!groups.size;
 if(groups.size){const rows=[...groups].map(([k,{r,count}])=>{const input=el("input");input.setAttribute("list","period-list");input.placeholder="Sin confirmar";input.maxLength=120;input.dataset.group=k;input.value=priorPeriods.get(k)||"";return [r.course,r.parallel,r.startDate,r.endDate,r.periodHint||"—",count,input]});table($("course-period-groups"),["Curso","Paralelo","Inicio","Fin","Referencia del nombre","Filas","Período confirmado"],rows);$("course-period-panel").open=false}
 updateCoursePlan();
}
function updateCoursePlan(){if(!importBatches||busy&&$("preview").hidden===false)return;const map=new Map([...$("course-period-groups").querySelectorAll("input[data-group]")].map(i=>[i.dataset.group,normalizePeriod(i.value)]));const resolve=periodResolver();const batches=importBatches.map(b=>{if(b.type!=="curso")return b;const parsed=b.parsed.map(r=>{const period=resolve(r.period||map.get(courseGroup(r))||"");return {...r,period,origins:r.origins.map(o=>({...o,period,periodSource:r.period?"Excel":period?"Confirmado por usuario":"Por confirmar"}))}});const periods=[...new Set(parsed.map(r=>r.period).filter(Boolean))];return {...b,parsed,period:periods.length===1&&parsed.every(r=>r.period)?periods[0]:"",periods,unconfirmed:parsed.filter(r=>!r.period).length,periodSource:"Por grupo"}});const p=plan(batches);const old=new Set(),other=new Set(),ids=new Set();for(const r of state.records){old.add(r.id);if(r.type!=="curso")other.add(r.id)}for(const b of batches)for(const r of b.parsed){if(r.type==="curso")ids.add(r.id);else other.add(r.id)}p.courseCross={total:ids.size,existing:[...ids].filter(id=>old.has(id)).length,matched:[...ids].filter(id=>other.has(id)).length,new:[...ids].filter(id=>!old.has(id)).length};showPlan(p);$("course-cross").textContent=ids.size?"Cursos: "+p.courseCross.total+" identificaciones válidas · "+p.courseCross.existing+" ya registradas · "+p.courseCross.matched+" coinciden con matrículas/calificaciones (incluidas en esta carga) · "+p.courseCross.new+" nuevas respecto de la base.":""}

function showPlan(p){staged=p;table($("file-periods"),["Archivo / hoja","Tipo","Período","Origen","Filas"],p.files.map(f=>[f.source,tituLabels[f.type]||(f.type==="omitida"?"Hoja omitida":f.type==="curso"?"Cursos":f.type==="nota"?"Calificaciones":"Matriculados"),f.type==="curso"?[...(f.periods||[]),...(f.unconfirmed?["Sin confirmar ("+f.unconfirmed+")"]:[])].join(" / ")||"Sin confirmar":f.period,f.periodSource,f.received]));$("issue-details").open=false;$("issue-details").querySelector("summary").textContent="Incidencias de validación ("+p.issues.length+")";$("preview").hidden=false;cards($("stats"),Object.entries({"Filas recibidas":p.counts.received,"Filas normalizadas (nivel / texto)":p.counts.corrected,"Nuevos registros académicos":p.counts.added,"Nuevas evidencias de titulación":p.counts.evidenceAdded||0,"Evidencias repetidas":p.counts.evidenceDuplicate||0,"Completados":p.counts.updated,"Sin cambios / duplicados":p.counts.duplicate,"Filas en grupos conflictivos":p.counts.conflict,"Posibles duplicados":p.counts.possibleDuplicate||0,"Incidencias":p.issues.length}));table($("review"),["Tipo","Archivo","Fila","Detalle"],p.issues.slice(0,200).map(x=>[x.kind,x.source,x.row,x.message]));$("save").disabled=false;msg("load-status","Análisis terminado. Revisa y confirma el guardado.","ok")}
function matrixRows(sheet,api=XLSX){
 // Los reportes del sistema pueden declarar !ref=A1 aun cuando contienen miles de celdas.
 let minR=Infinity,minC=Infinity,maxR=-1,maxC=-1;
 for(const address of Object.keys(sheet)){if(!/^[A-Z]+[1-9]\d*$/.test(address))continue;const p=api.utils.decode_cell(address);minR=Math.min(minR,p.r);minC=Math.min(minC,p.c);maxR=Math.max(maxR,p.r);maxC=Math.max(maxC,p.c)}
 if(maxR<0)return [];
 if(maxR>200000||maxC>250)throw Error("La hoja excede los límites del importador.");
 const range=api.utils.encode_range({s:{r:0,c:0},e:{r:maxR,c:maxC}});
 return api.utils.sheet_to_json(sheet,{range,header:1,raw:false,dateNF:"yyyy-mm-dd",defval:"",blankrows:true});
}

async function parseWorkbookBackground(file,period,buffer){buffer=buffer||await file.arrayBuffer();if(!sqlite||typeof Worker==="undefined"){const wb=XLSX.read(buffer,{type:"array",cellDates:true,nodim:true});return parseWorkbookSheets(wb,file.name,period,XLSX)}return new Promise((resolve,reject)=>{const worker=new Worker("./excel-worker.js");let settled=false;const finish=(fn,v)=>{if(settled)return;settled=true;worker.terminate();fn(v)};worker.onmessage=e=>e.data.error?finish(reject,Error(e.data.error)):finish(resolve,e.data.batches);worker.onerror=e=>finish(reject,Error(e.message||"No se pudo analizar Excel en segundo plano."));worker.onmessageerror=()=>finish(reject,Error("Error de comunicación con importador."));try{worker.postMessage({buffer,name:file.name,period},[buffer])}catch(e){finish(reject,e)}})}
let importQueue=[],queueSequence=0,queueRunning=false;
const queueLabels={pending:"En espera",working:"Procesando",ready:"Analizado",failed:"Error",duplicate:"Archivo idéntico",cancelled:"Cancelado",saved:"Guardado"};
function renderQueue(){
 const entries=importQueue,active=entries.some(x=>["pending","working","ready"].includes(x.status));
 $("queue-panel").hidden=!entries.length;$("queue-summary").textContent=entries.filter(x=>["ready","saved","failed","duplicate","cancelled"].includes(x.status)).length+" / "+entries.length+" archivos procesados";
 $("queue-progress").max=Math.max(1,entries.length);$("queue-progress").value=entries.filter(x=>!["pending","working"].includes(x.status)).length;
 $("queue-clear").disabled=busy||queueRunning;$("analyze").disabled=busy||queueRunning;
 const rows=entries.map(x=>{const period=el("input");period.setAttribute("list","period-list");period.maxLength=120;period.value=x.period;period.placeholder="Si el Excel no lo trae";period.disabled=!["pending","failed"].includes(x.status);period.oninput=()=>{x.period=period.value};period.onchange=()=>{x.period=normalizePeriod(period.value);period.value=x.period};const buttons=el("div");buttons.className="actions";const button=(label,fn)=>{const b=el("button",label);b.className="action secondary";b.onclick=fn;buttons.append(b)};
 if(x.status==="failed"||x.status==="duplicate"){button("Reintentar",()=>{if(x.status==="duplicate"&&importQueue.some(y=>y.id===x.duplicateOf&&["ready","working","pending"].includes(y.status)))return;x.status="pending";x.logged=false;x.force=true;x.message="";renderQueue();runQueue()})}
 if(["pending","failed","duplicate","ready"].includes(x.status)){button("Quitar",()=>{if(x.status==="ready"&&busy)return;x.status="cancelled";x.message="Retirado de la cola";x.file=null;x.batches=null;x.text=undefined;renderQueue();if(!busy)rebuildQueuePlan()})}
 const label=el("span",queueLabels[x.status]||x.status);label.className="queue-state "+x.status;
 return [x.name,period,label,x.batches?.reduce((n,b)=>n+b.received,0)??x.savedRows??"—",x.message||"—",buttons]});
 table($("queue-table"),["Archivo","Período alternativo","Estado","Filas","Detalle","Acciones"],rows);
 if(queueRunning||entries.some(x=>x.status==="pending"||x.status==="working"))$("save").disabled=true;
}
function enqueue(files){const period=normalizePeriod($("load-period").value);for(const file of files){if(!/\.(xlsx|xls)$/i.test(file.name)){msg("load-status","Formato no admitido: "+file.name,"warn");continue}importQueue.push({id:++queueSequence,file,name:file.name,period,status:"pending",message:""})}$("files").value="";renderQueue();if(queueRunning)return;if(importQueue.some(x=>x.status==="pending"))runQueue()}
async function digestFile(buffer){if(!globalThis.crypto?.subtle)throw Error("SHA-256 no disponible. Abre la aplicación mediante Electron o HTTPS.");const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",buffer));return [...bytes].map(v=>v.toString(16).padStart(2,"0")).join("")}
function priorHash(hash){return state.history.some(h=>(h.files||[]).some(f=>f.hash===hash))}
async function runQueue(){
 if(queueRunning||busy)return;queueRunning=true;busy=true;staged=null;$("preview").hidden=true;renderQueue();
 try{while(true){const x=importQueue.find(e=>e.status==="pending");if(!x)break;x.period=normalizePeriod(x.period);x.status="working";x.message="Leyendo archivo y calculando SHA-256";renderQueue();
  try{
   if(x.text!==undefined){x.batches=[parseRows(x.text.split(/\r?\n/).map(r=>r.split("\t")),x.name,x.period)];x.status="ready";x.message="Analizado";continue}
   const buffer=await x.file.arrayBuffer();x.hash=await digestFile(buffer);
   const duplicate=importQueue.find(y=>y!==x&&y.status==="ready"&&y.hash===x.hash&&equivalentPeriod(y.period,x.period));
   if(duplicate&&!x.force){x.status="duplicate";x.duplicateOf=duplicate.id;x.message="Mismo contenido y período alternativo que "+duplicate.name;continue}
   const earlier=priorHash(x.hash);x.message="Validando filas…";renderQueue();
   const batches=await parseWorkbookBackground(x.file,x.period,buffer);
   const manual=batches.filter(b=>b.periodSource==="Asignado");if(manual.length){const previous=state.history.flatMap(h=>h.files||[]).filter(b=>b.hash===x.hash&&b.periodSource==="Asignado");const queued=importQueue.filter(y=>y!==x&&y.status==="ready"&&y.hash===x.hash).flatMap(y=>y.batches||[]).filter(b=>b.periodSource==="Asignado");if([...previous,...queued].some(b=>!equivalentPeriod(b.period,manual[0].period)))throw Error("Este contenido ya tiene otro período asignado. Verifica el período previo antes de reintentar; no se crean nuevos registros.")}x.batches=batches.map(b=>({...b,hash:x.hash,fileName:x.name,requestedPeriod:x.period}));x.status="ready";x.message=(earlier?"Archivo ya importado; cotejado de nuevo":"Análisis completado")+" · "+batches.filter(b=>b.type!=="omitida").length+" hojas reconocidas · "+batches.filter(b=>b.type==="omitida").length+" omitidas";
  }catch(e){x.status="failed";x.message=e.message||String(e);x.batches=null}
  finally{renderQueue()}
 }
 }finally{busy=false;queueRunning=false;renderQueue()}
 rebuildQueuePlan();
}
function rebuildQueuePlan(){const batches=importQueue.filter(x=>x.status==="ready").flatMap(x=>x.batches||[]);staged=null;importBatches=null;$("preview").hidden=true;
 if(batches.length){try{prepareImport(batches);const failed=importQueue.filter(x=>x.status==="failed").length;const omitted=batches.filter(b=>b.type==="omitida").length;if(failed||omitted)msg("load-status","Archivos válidos listos para guardar. "+failed+" archivo(s) con error; "+omitted+" hoja(s) omitida(s). Revisa incidencias antes de guardar.","warn")}catch(e){msg("load-status",e.message,"error")}}
 else msg("load-status","No hay archivos válidos listos para guardar. Revisa la cola.","warn");
}
function historicalDuplicateGroups(records=state.records){const groups=new Map();for(const r of records){const k=logicalKey(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}return [...groups.values()].filter(rs=>new Set(rs.map(r=>r.key)).size>1).map(rs=>({id:rs[0].id,type:rs[0].type,career:rs[0].career,period:normalizePeriod(rs[0].period),subject:rs[0].subject||"",records:rs.map(r=>({key:r.key,period:r.period,level:r.level,modality:r.modality,shift:r.shift,site:r.site,origins:r.origins}))}))}
function reviewHistorical(){const groups=historicalDuplicateGroups();msg("backup-status",groups.length+" grupos de posibles duplicados históricos. No se borró ni modificó ningún registro.",groups.length?"warn":"ok");if(groups.length&&confirm("¿Descargar informe privado de grupos para revisión?"))download(groups,"revision-duplicados-titujapon.json")}
function clearQueue(){if(busy||queueRunning)return;if(importQueue.some(x=>x.status==="ready")&&!confirm("¿Descartar los archivos analizados que aún no se guardaron?"))return;importQueue=[];staged=null;importBatches=null;$("preview").hidden=true;$("course-period-groups").replaceChildren();renderQueue();msg("load-status","Cola vacía.")}
function download(data,name){const a=el("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

function normalizePeriod(v){let s=norm(v).replace(/^PERIODO(?:\s*[:–-]\s*|\s+)/,"").replace(/[–—]/g,"-").replace(/\s*-\s*/g," - ").trim();const months="ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|SETIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE";s=s.replace(new RegExp("\\b("+months+")\\s+(20\\d{2})\\s+(?:A|HASTA|AL)\\s+("+months+")\\s+(20\\d{2})\\b","g"),"$1 $2 - $3 $4").replace(/\bSETIEMBRE\b/g,"SEPTIEMBRE");return s}
function equivalentPeriod(a,b){return normalizePeriod(a)===normalizePeriod(b)}
function periodResolver(records=state.records){const aliases=new Map();for(const r of records){if(!r.period)continue;const p=normalizePeriod(r.period);if(!aliases.has(p))aliases.set(p,new Set());aliases.get(p).add(r.period)}return v=>{const p=normalizePeriod(v),ls=aliases.get(p);return ls?.size===1?[...ls][0]:p}}
function resolvePeriod(v){return periodResolver()(v)}
function knownPeriods(){return [...new Set([...state.records.map(r=>r.period),...state.history.flatMap(h=>[h.period,...(h.files||[]).flatMap(f=>[f.period,...(f.periods||[])])])].filter(Boolean).map(normalizePeriod))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}))}
function refreshPeriods(){$("period-list").replaceChildren(...knownPeriods().map(p=>{const o=el("option");o.value=p;return o}));$("history-count").textContent=state.history.length>100?"(últimos 100 de "+state.history.length+")":"("+state.history.length+")"}
async function registerPeriod(){if(busy)return;const period=resolvePeriod($("load-period").value);if(!period||period.length>120){msg("load-status","Escribe un período válido.","error");return}if(knownPeriods().includes(normalizePeriod(period))){$("load-period").value=period;msg("load-status","Período ya registrado: "+period,"ok");return}busy=true;try{await writeDB({...state,history:[...state.history,{date:now(),type:"Registro de período",period,issues:0}]});$("load-period").value=period;refresh();if(importBatches)updateCoursePlan();msg("load-status","Período registrado: "+period,"ok")}catch(e){msg("load-status",e.message,"error")}finally{busy=false;if(importBatches)updateCoursePlan();if(importQueue.some(x=>x.status==="pending"))runQueue()}}
const statFields={"stat-period":"period","stat-career":"career","stat-site":"site","stat-modality":"modality","stat-shift":"shift","stat-level":"level"};
const noValue="__SIN_DATO__";
function refreshStatFilters(){for(const [id,k] of Object.entries(statFields)){const sel=$(id),old=sel.value,values=k==="period"?knownPeriods():[...new Set(state.records.map(r=>r[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));sel.replaceChildren(new Option("Todos",""),...values.map(v=>new Option(v,v)));if(state.records.some(r=>!r[k]))sel.append(new Option("Sin información",noValue));sel.value=[...sel.options].some(o=>o.value===old)?old:""}}
function summarizeStats(records,filters={}){
 const rs=records.filter(r=>Object.entries(filters).every(([k,v])=>!v||(v===noValue?!r[k]:k==="period"?equivalentPeriod(r[k],v):r[k]===v))),grades=rs.filter(r=>r.type==="nota"),mats=rs.filter(r=>r.type==="matricula"),courses=rs.filter(r=>r.type==="curso"),ids=new Set(rs.map(r=>r.id));
 const states={APROBADO:0,REPROBADO:0,"EN CURSO":0,SUPLETORIO:0,OTROS:0},money=new Map(),group=(field)=>{const map=new Map();for(const r of rs){const k=(field==="period"?normalizePeriod(r[field]):r[field])||"Sin información";if(!map.has(k))map.set(k,new Set());map.get(k).add(r.id)}return [...map].map(([label,set])=>({label,count:set.size})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,"es"))};
 let sum=0,n=0;for(const r of grades){states[Object.hasOwn(states,r.status)?r.status:"OTROS"]++;if(typeof r.grade==="number"&&Number.isFinite(r.grade)){sum+=r.grade;n++}const k=key([r.id,normalizePeriod(r.period)]);if(!money.has(k))money.set(k,new Set());if(typeof r.balance==="number"&&Number.isFinite(r.balance))money.get(k).add(r.balance)}
 const financial={positive:0,zero:0,negative:0,unknown:0,conflict:0,total:0};for(const v of money.values()){if(v.size===0)financial.unknown++;else if(v.size>1)financial.conflict++;else{const b=[...v][0];if(b>0){financial.positive++;financial.total+=b}else if(b===0)financial.zero++;else financial.negative++}}
 const courseStates={APROBADO:0,REPROBADO:0,"EN CURSO":0,OTROS:0},cats=new Map();for(const r of courses){courseStates[Object.hasOwn(courseStates,r.status)?r.status:"OTROS"]++;cats.set(r.category,(cats.get(r.category)||0)+1)}return {students:ids.size,matriculas:mats.length,grades:grades.length,courses:courses.length,courseStates,categories:[...cats].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count),average:n?sum/n:null,states,financial,careers:group("career"),periods:group("period")};
}
let statToken=0;
async function renderStatistics(){const token=++statToken,filters=Object.fromEntries(Object.entries(statFields).map(([id,k])=>[k,$(id).value]));try{const s=sqlite?await sqlite.statistics(filters):summarizeStats(state.records,filters);if(token!==statToken)return;const fmt=n=>Number(n).toLocaleString("es-EC"),pct=n=>n.toLocaleString("es-EC",{maximumFractionDigits:1})+" %",dec=n=>n===null?"—":n.toLocaleString("es-EC",{minimumFractionDigits:2,maximumFractionDigits:2});const resolved=s.states.APROBADO+s.states.REPROBADO;cards($("stat-kpis"),[["Estudiantes únicos",fmt(s.students)],["Registros de matrícula",fmt(s.matriculas)],["Asignaturas registradas",fmt(s.grades)],["Nota media (con nota)",dec(s.average)],["Aprobación de asignaturas",resolved?pct(100*s.states.APROBADO/resolved):"—"]]);const bars=[];for(const [label,value] of Object.entries(s.states)){const row=el("div");row.className="bar-row";const track=el("div");track.className="bar-track";const fill=el("div");fill.className="bar-fill";fill.style.width=(s.grades?100*value/s.grades:0)+"%";fill.style.background=({APROBADO:"#16805a",REPROBADO:"#bd3939","EN CURSO":"#3578bc",SUPLETORIO:"#a87516"})[label]||"#697889";track.append(fill);const v=el("span",fmt(value)+(s.grades?" · "+pct(100*value/s.grades):""));v.className="bar-value";row.append(el("span",label),track,v);bars.push(row)}$("stat-states").replaceChildren(...bars);const f=s.financial;cards($("stat-money"),[["Con deuda",fmt(f.positive)],["Saldo cero",fmt(f.zero)],["Saldo negativo",fmt(f.negative)],["Sin saldo",fmt(f.unknown)],["Conflictos de saldo",fmt(f.conflict)],["Deuda conocida","$"+dec(f.total)]]);cards($("stat-course-kpis"),[["Inscripciones",fmt(s.courses||0)],...Object.entries(s.courseStates||{}).map(([k,v])=>[k,fmt(v)])]);table($("stat-course-cats"),["Categoría sugerida","Inscripciones"],(s.categories||[]).map(x=>[x.label,fmt(x.count)]));table($("stat-careers"),["Carrera","Estudiantes únicos"],s.careers.map(x=>[x.label,fmt(x.count)]));table($("stat-periods"),["Período","Estudiantes únicos"],s.periods.map(x=>[x.label,fmt(x.count)]));msg("stat-status",s.students?"":"No hay datos con estos filtros.")}catch(e){if(token===statToken)msg("stat-status","Error al consultar: "+e.message,"error")}}

function refresh(){refreshPeriods();refreshStatFilters();refreshAlertFilters();alertCache=null;const records=state.records,ids=new Set(records.map(r=>r.id));$("local-status").textContent=ids.size.toLocaleString("es-EC")+" estudiantes · "+records.length.toLocaleString("es-EC")+" registros locales · "+(sqlite?"SQLite":"IndexedDB");table($("history"),["Fecha","Archivos / acción","Períodos","Filas","Incidencias"],state.history.slice(-100).reverse().map(h=>[h.date,h.files?.map(f=>f.source).join(" / ")||h.type,h.period||[...new Set((h.files||[]).flatMap(f=>[f.period,...(f.periods||[])]).filter(Boolean))].join(" / ")||"—",h.counts?.received??"—",h.issues??0]));const summary=[["Estudiantes únicos",ids.size],["Matrículas",records.filter(r=>r.type==="matricula").length],["Calificaciones",records.filter(r=>r.type==="nota").length],["Inscripciones en cursos",records.filter(r=>r.type==="curso").length],["Incidencias históricas",state.issues.length]];cards($("data-stats"),summary);cards($("home-kpis"),[summary[0],["Registros locales",records.length],...summary.slice(1)].map(([label,count])=>[label,count.toLocaleString("es-EC")]));table($("home-history"),["Fecha","Acción","Filas"],state.history.slice(-5).reverse().map(h=>[String(h.date||"—").slice(0,10),h.type||"Importación",h.counts?.received??"—"]));$("local-status").dataset.state="ready";msg("home-status","");for(const [id,k] of [["career","career"],["period","period"]]){const sel=$(id),v=sel.value;sel.replaceChildren(new Option("Todos",""),...(k==="period"?knownPeriods():[...new Set(records.map(r=>r[k]).filter(Boolean))].sort()).map(x=>new Option(x,x)));if(k==="period"&&records.some(r=>!r.period))sel.append(new Option("Sin período",noValue));sel.value=[...sel.options].some(o=>o.value===v)?v:""}renderData();if(!$("statistics").hidden)renderStatistics();if(!$("alerts").hidden)renderAlerts();if(!$("titulacion").hidden)renderTitu();if(studentId&&!$("student").hidden)openStudent(studentId,true)}
function rowsForView(){const q=norm($("search").value),career=$("career").value,period=$("period").value,view=$("view").value;const records=state.records.filter(r=>(!career||r.career===career)&&(!period||(period===noValue?!r.period:equivalentPeriod(r.period,period)))&&(norm(r.name).includes(q)||r.id.includes(q)));if(view==="matricula"||view==="nota"||view==="curso")return records.filter(r=>r.type===view);const groups=new Map();for(const r of records){if(view==="financial"&&r.type!=="nota")continue;const k=view==="students"?r.id:key([r.id,normalizePeriod(r.period)]);if(!groups.has(k))groups.set(k,{id:r.id,name:r.name,career:new Set(),period:new Set(),balances:new Set(),names:new Set()});let x=groups.get(k);x.career.add(r.career);if(r.period)x.period.add(normalizePeriod(r.period));x.names.add(r.name);if(r.balance!==null&&r.balance!==undefined)x.balances.add(r.balance)}return [...groups.values()].map(x=>({...x,career:[...x.career].join(" / "),period:[...x.period].join(" / "),name:[...x.names].join(" / "),balance:x.balances.size===1?[...x.balances][0]:x.balances.size>1?"CONFLICTO: "+[...x.balances].join(" / "):null}))}
function display(r,view){if(view==="curso")return [r.id,r.name,r.career,r.period||"Sin confirmar",r.course,r.parallel,r.startDate,r.endDate,r.category,r.status||"—",r.withdrawn||"—",r.registration||"—"];if(view==="students")return [r.id,r.name,r.career,r.period];if(view==="matricula")return [r.id,r.name,r.career,r.level,r.site,r.modality,r.shift,r.failedAssigned,r.failedRecord];if(view==="nota")return [r.id,r.name,r.career,r.period,r.level,r.subject,r.grade,r.attendance,r.status];return [r.id,r.name,r.period,r.balance??"Sin información"]}
const heads={curso:["Identificación","Estudiante","Carrera","Período confirmado","Curso","Paralelo","Inicio","Fin","Categoría sugerida","Estado","Retirado","Registro"],students:["Identificación","Estudiante","Carreras","Períodos"],matricula:["Identificación","Estudiante","Carrera","Nivel","Sede","Modalidad","Jornada","Reprobadas asignadas","Reprobadas récord"],nota:["Identificación","Estudiante","Carrera","Período","Nivel","Asignatura","Nota","Asistencia","Estado"],financial:["Identificación","Estudiante","Período","Saldo (no sumado)"]};
function filters(){return {view:$("view").value,career:$("career").value,period:$("period").value,search:$("search").value}}
async function renderData(){const token=++renderToken,options=filters(),view=options.view;try{let total,rows;if(sqlite){let result=await sqlite.query({...options,offset:page*50,limit:50});if(token!==renderToken)return;total=result.total;const clamped=Math.max(0,Math.min(page,Math.ceil(total/50)-1));if(clamped!==page){page=clamped;result=await sqlite.query({...options,offset:page*50,limit:50});if(token!==renderToken)return;}rows=result.rows;}else{const all=rowsForView();total=all.length;page=Math.min(page,Math.max(0,Math.ceil(total/50)-1));rows=all.slice(page*50,(page+1)*50)}if(token!==renderToken)return;$("pagination").textContent=total+" registros · página "+(page+1)+" de "+Math.max(1,Math.ceil(total/50));$("prev").disabled=page===0;$("next").disabled=(page+1)*50>=total;table($("db-table"),[...heads[view],"Ficha"],rows.map(r=>{const b=el("button","Ver ficha");b.className="action secondary";b.onclick=()=>openStudent(r.id);return [...display(r,view),b]}))}catch(e){if(token===renderToken)$("db-table").replaceChildren(el("p","Error de consulta: "+e.message))}}

let studentId="",studentRecords=[],studentPage=0,studentSearchToken=0,studentDetailToken=0;
const distinct=(rs,k)=>[...new Set(rs.map(r=>r[k]).filter(x=>x!==null&&x!==undefined&&x!==""))].sort((a,b)=>String(a).localeCompare(String(b),"es",{numeric:true}));
const showValues=(rs,k)=>distinct(rs,k).join(" / ")||"Sin información";

const graduationLabels={pending:"No graduado · verificado",candidate:"Por verificar · con indicios",unknown:"Sin verificación · sin indicios",graduated:"Graduado · verificado"};
const graduationKey=(id,career)=>key([id,norm(career)]);
function graduationReviews(history){
 const map=new Map();
 for(const h of history){if(h.type!=="Verificación de graduación")continue;const r=h.graduation;if(!r||!/^\d{10}$/.test(r.id)||typeof r.career!=="string"||!clean(r.career)||!["pending","graduated","unverified"].includes(r.status)||typeof r.source!=="string"||r.status!=="unverified"&&!clean(r.source)||!Number.isFinite(Date.parse(h.date)))continue;
  const k=graduationKey(r.id,r.career),old=map.get(k),time=Date.parse(h.date),next={...r,date:h.date,time};
  if(!old||time>old.time)map.set(k,next);
  else if(time===old.time&&(old.status!==next.status||old.source!==next.source))map.set(k,{...next,status:"unverified",source:"Verificaciones simultáneas contradictorias; revisar fuentes."})
 }
 return map;
}
function graduationGroups(records){
 const groups=new Map();
 for(const r of records){const k=graduationKey(r.id,r.career);if(!groups.has(k))groups.set(k,{id:r.id,career:r.career,records:[]});groups.get(k).records.push(r)}
 return [...groups.values()];
}
function graduationEvidence(group,review,filters={}){
 if(filters.career&&norm(group.career)!==norm(filters.career))return null;
 const rs=group.records.filter(r=>!filters.period||(filters.period===noValue?!r.period:equivalentPeriod(r.period,filters.period)));
 if(!rs.length||filters.site&&!rs.some(r=>filters.site===noValue?!r.site:r.site===filters.site)||filters.level&&!rs.some(r=>r.level===filters.level))return null;
 const names=distinct(group.records,"name"),q=norm(filters.search);
 if(q&&!(group.id.includes(q)||names.some(n=>norm(n).includes(q))))return null;
 const notes=rs.filter(r=>r.type==="nota"),mats=rs.filter(r=>r.type==="matricula"),courses=rs.filter(r=>r.type==="curso"&&norm(r.category)==="TITULACION");
 const failed=notes.filter(r=>r.status==="REPROBADO").length,ongoing=notes.filter(r=>["EN CURSO","SUPLETORIO"].includes(r.status)).length,matFailed=mats.some(r=>(r.failedAssigned??0)>0||(r.failedRecord??0)>0);
 const money=new Map();for(const r of notes){const p=normalizePeriod(r.period);if(!money.has(p))money.set(p,new Set());if(typeof r.balance==="number"&&Number.isFinite(r.balance))money.get(p).add(r.balance)}
 const debt=[...money.values()].some(s=>s.size===1&&[...s][0]>0),balanceConflict=[...money.values()].some(s=>s.size>1);
 const titApproved=courses.some(r=>r.status==="APROBADO"&&norm(r.withdrawn)==="NO"),titOther=courses.some(r=>r.status!=="APROBADO"||norm(r.withdrawn)!=="NO");
 const reasons=[];if(courses.length)reasons.push(titApproved?"Curso de titulación: aprobación registrada":"Curso de titulación registrado");if(titOther)reasons.push("Curso de titulación: otros estados / retiro no confirmado");if(failed)reasons.push(failed+" asignatura(s) reprobada(s) registradas");if(matFailed)reasons.push("Matrícula con materias reprobadas registradas");if(ongoing)reasons.push(ongoing+" asignatura(s) en curso o supletorio");if(debt)reasons.push("Saldo positivo registrado");if(balanceConflict)reasons.push("Saldos contradictorios");if(filters.level)reasons.push("Nivel de referencia seleccionado");
 // Reprobaciones y deuda por sí solas no prueban cercanía al egreso.
 const candidate=!!(courses.length||filters.level);
 const status=review?.status==="graduated"?"graduated":review?.status==="pending"?"pending":candidate?"candidate":"unknown";
 const priorities={pending:0,candidate:1,unknown:2,graduated:3};
 return {id:group.id,name:names.join(" / "),career:group.career,periods:[...new Set(rs.map(r=>normalizePeriod(r.period)).filter(Boolean))].join(" / ")||"Sin período",sites:distinct(rs,"site").join(" / ")||"Sin información",levels:distinct(rs,"level").join(" / ")||"Sin información",status,priority:priorities[status],reasons,review:review||null};
}
function graduationRows(records,history,filters={}){
 const reviews=graduationReviews(history);return graduationGroups(records).map(g=>graduationEvidence(g,reviews.get(graduationKey(g.id,g.career)),filters)).filter(Boolean).sort((a,b)=>a.priority-b.priority||a.name.localeCompare(b.name,"es")||a.id.localeCompare(b.id)||a.career.localeCompare(b.career,"es"));
}
let alertCache=null,alertPage=0,alertRows=[],alertTimer;
function alertFilters(){return {period:$("alert-period").value,career:$("alert-career").value,site:$("alert-site").value,level:$("alert-level").value,search:$("alert-search").value}}
function refreshAlertFilters(){
 const fields=[["alert-period","period"],["alert-career","career"],["alert-site","site"],["alert-level","level"]];
 for(const [id,k] of fields){const select=$(id),old=select.value,values=k==="period"?knownPeriods():[...new Set(state.records.map(r=>r[k]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),"es",{numeric:true}));select.replaceChildren(new Option("Todos",""),...values.map(v=>new Option(v,v)));if(["period","site"].includes(k)&&state.records.some(r=>!r[k]))select.append(new Option("Sin información",noValue));select.value=[...select.options].some(o=>o.value===old)?old:""}
}
function alertMatches(r,filter){return filter==="all"||filter==="follow"&&["pending","candidate"].includes(r.status)||filter===r.status}
function alertValues(r){return [r.id,r.name,r.career,r.periods,r.sites,r.levels,graduationLabels[r.status],r.reasons.join(" · ")||"Sin indicios en el alcance",r.review?.source||"—",r.review?.date||"—"]}
const alertHeaders=["Identificación","Estudiante","Carrera","Período(s)","Sede(s)","Nivel(es)","Estado","Indicios registrados","Fuente de verificación","Fecha de revisión"];
function renderAlerts(){
 const filters=alertFilters(),cacheKey=key([state.rev,filters]);
 if(alertCache?.key!==cacheKey)alertCache={key:cacheKey,rows:graduationRows(state.records,state.history,filters)};
 const all=alertCache.rows,counts={pending:0,candidate:0,unknown:0,graduated:0};for(const r of all)counts[r.status]++;
 cards($("alert-kpis"),[["Estudiantes únicos",new Set(all.map(r=>r.id)).size],["No graduados verificados",counts.pending],["Por verificar con indicios",counts.candidate],["Sin verificación ni indicios",counts.unknown],["Graduados verificados",counts.graduated]]);
 alertRows=all.filter(r=>alertMatches(r,$("alert-filter").value));alertPage=Math.max(0,Math.min(alertPage,Math.ceil(alertRows.length/40)-1));
 table($("alert-table"),[...alertHeaders,"Acciones"],alertRows.slice(alertPage*40,(alertPage+1)*40).map(r=>{const values=alertValues(r),tag=el("span",values[6]);tag.className="tag "+r.status;values[6]=tag;const actions=el("div");actions.className="actions";const view=el("button","Ver ficha"),verify=el("button","Verificar");view.className=verify.className="action secondary";view.onclick=async()=>{await openStudent(r.id);if(studentId===r.id&&[...$("student-career").options].some(o=>o.value===r.career)){$("student-career").value=r.career;renderStudent()}};verify.onclick=()=>verifyGraduation(r);actions.append(view,verify);return [...values,actions]}));
 $("alert-page").textContent=alertRows.length+" registros estudiante-carrera · página "+(alertPage+1)+" de "+Math.max(1,Math.ceil(alertRows.length/40));$("alert-prev").disabled=alertPage===0;$("alert-next").disabled=(alertPage+1)*40>=alertRows.length;$("alert-export").disabled=!alertRows.length;
 msg("alert-status",!alertRows.length?"No hay coincidencias. Selecciona Todos o un nivel de referencia para ampliar la revisión.":counts.pending?"":"Todavía no hay no graduados verificados en este alcance; los indicios requieren comprobación.");
}
async function verifyGraduation(r){
 if(busy){alert("Hay una operación en curso.");return}const rev=state.rev;
 const options=["Sin verificar","No graduado · verificado","Graduado · verificado"],selected=await askValue("Estado oficial: "+r.name+" · "+r.career,options);
 if(selected===null)return;
 const status=selected===options[1]?"pending":selected===options[2]?"graduated":"unverified";
 let source=await askValue(status==="unverified"?"Motivo de devolver a revisión":"Fuente oficial consultada (acta, registro o reporte; sin datos innecesarios)",null,r.review?.source||"");
 if(source===null)return;source=clean(source);if(status!=="unverified"&&!source){alert("Se requiere una referencia de la fuente oficial.");return}if(source.length>500){alert("La referencia no puede superar 500 caracteres.");return}
 if(busy||state.rev!==rev){alert("La base cambió. Vuelve a abrir la verificación.");return}
 if(!confirm("¿Registrar "+selected+" para esta carrera? La verificación anterior se conserva en el historial."))return;
 busy=true;try{await writeDB({...state,history:[...state.history,{date:now(),type:"Verificación de graduación",graduation:{id:r.id,career:r.career,status,source},issues:0}]});alertCache=null;refresh();msg("alert-status","Verificación guardada localmente.","ok")}catch(e){msg("alert-status",e.message,"error")}finally{busy=false;if(importQueue.some(x=>x.status==="pending"))runQueue();else if(importQueue.some(x=>x.status==="ready"))rebuildQueuePlan()}
}
function exportAlerts(){if(!window.XLSX){alert("Biblioteca Excel no disponible.");return}if(!alertRows.length)return;const rows=[alertHeaders,...alertRows.map(alertValues)],wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Alertas");XLSX.writeFile(wb,"alertas-graduacion-titujapon.xlsx")}
function bindAlerts(){for(const id of ["alert-period","alert-career","alert-site","alert-level","alert-filter"])$(id).onchange=()=>{alertPage=0;renderAlerts()};$("alert-search").oninput=()=>{clearTimeout(alertTimer);alertTimer=setTimeout(()=>{alertPage=0;renderAlerts()},180)};$("alert-clear").onclick=()=>{for(const id of ["alert-period","alert-career","alert-site","alert-level","alert-search"])$(id).value="";$("alert-filter").value="follow";alertPage=0;renderAlerts()};$("alert-prev").onclick=()=>{alertPage--;renderAlerts()};$("alert-next").onclick=()=>{alertPage++;renderAlerts()};$("alert-export").onclick=exportAlerts}

function studentSummary(rs,filters={}){
 const selected=rs.filter(r=>Object.entries(filters).every(([k,v])=>!v||(v===noValue?!r[k]:k==="period"?equivalentPeriod(r[k],v):r[k]===v)));
 const mats=selected.filter(r=>r.type==="matricula"),grades=selected.filter(r=>r.type==="nota"),courses=selected.filter(r=>r.type==="curso"),money=new Map();
 for(const r of grades){const p=normalizePeriod(r.period);if(!money.has(p))money.set(p,new Set());if(typeof r.balance==="number"&&Number.isFinite(r.balance))money.get(p).add(r.balance)}
 return {mats,grades,courses,selected,financial:[...money].map(([period,set])=>({period,values:[...set],state:set.size===0?"Sin información":set.size>1?"Requiere revisión":[...set][0]>0?"Con saldo pendiente":[...set][0]===0?"Sin saldo pendiente":"Saldo negativo"})).sort((a,b)=>a.period.localeCompare(b.period,"es"))};
}

let predictorTimer, predictorToken=0, predictorRows=[], predictorIndex=-1;
function predictorEligible(q){q=clean(q);return /^\d+$/.test(q)?q.length>=3:norm(q).length>=2}
function closePredictor(){clearTimeout(predictorTimer);predictorToken++;predictorRows=[];predictorIndex=-1;$("student-predictor").hidden=true;const input=$("student-search");input.setAttribute("aria-expanded","false");input.removeAttribute("aria-activedescendant");$("student-suggestions").replaceChildren();$("student-suggestion-status").textContent=""}
function selectPredictor(index){predictorIndex=index;const opts=[...$("student-suggestions").children];opts.forEach((o,i)=>o.setAttribute("aria-selected",String(i===index)));const input=$("student-search");if(index>=0&&opts[index]){input.setAttribute("aria-activedescendant",opts[index].id);opts[index].scrollIntoView({block:"nearest"})}else input.removeAttribute("aria-activedescendant")}
function predictorLocal(q,limit=8){
 const map=new Map(),numeric=/^\d+$/.test(q),term=norm(q);
 for(const r of state.records){if(!(numeric?r.id.startsWith(q):norm(r.name).includes(term)))continue;let row=map.get(r.id);if(!row){row={id:r.id,names:new Set(),careers:new Set()};map.set(r.id,row)}if(r.name)row.names.add(r.name);if(r.career)row.careers.add(r.career)}
 const rows=[...map.values()].sort((a,b)=>Number(b.id===q)-Number(a.id===q)||a.id.localeCompare(b.id));return {total:rows.length,rows:rows.slice(0,limit).map(r=>({id:r.id,name:[...r.names].join(" / "),career:[...r.careers].join(" / ")}))}
}
async function showPredictor(q,token){
 if(token!==predictorToken||clean($("student-search").value)!==q||document.activeElement!==$("student-search")||$("student").hidden)return;
 const box=$("student-predictor"),status=$("student-suggestion-status"),list=$("student-suggestions"),input=$("student-search");box.hidden=false;input.setAttribute("aria-expanded","true");status.textContent="Buscando coincidencias…";
 try{
 const result=sqlite?await sqlite.query({view:"students",search:q,limit:8,offset:0}):predictorLocal(q,8);
 if(token!==predictorToken||clean(input.value)!==q||document.activeElement!==input||$("student").hidden)return;
 predictorRows=result.rows;predictorIndex=-1;list.replaceChildren(...predictorRows.map((r,i)=>{const option=el("div");option.id="student-suggestion-"+i;option.className="student-suggestion";option.setAttribute("role","option");option.setAttribute("aria-selected","false");option.append(el("b",r.name||"Sin nombre registrado"),el("small",r.id+" · "+(r.career||"Carrera sin información")));option.addEventListener("pointerdown",e=>e.preventDefault());option.onclick=()=>openStudent(r.id);return option}));
 status.textContent=result.total?result.total+" coincidencia"+(result.total===1?"":"s")+(result.total>8?" · primeras 8; Buscar muestra todas":""):"No se encontraron coincidencias";
 }catch(e){if(token===predictorToken){status.textContent="No se pudo consultar. Usa Buscar.";predictorRows=[]}}
}
function schedulePredictor(){closePredictor();const q=clean($("student-search").value);if(!predictorEligible(q))return;const token=predictorToken;predictorTimer=setTimeout(()=>showPredictor(q,token),180)}
function predictorKey(e){const visible=!$("student-predictor").hidden;if(e.key==="Escape"){if(visible||predictorTimer){e.preventDefault();closePredictor()}return}if(visible&&predictorRows.length&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();const n=predictorRows.length;selectPredictor(e.key==="ArrowDown"?(predictorIndex+1)%n:predictorIndex<0?n-1:(predictorIndex+n-1)%n);return}if(e.key==="Enter"){e.preventDefault();if(visible&&predictorRows[predictorIndex])openStudent(predictorRows[predictorIndex].id);else{studentPage=0;studentSearch()}}}
function bindPredictor(){const input=$("student-search");input.addEventListener("input",()=>{studentSearchToken++;studentDetailToken++;studentId="";studentRecords=[];$("student-sheet").hidden=true;$("student-results").hidden=true;msg("student-status","");schedulePredictor()});input.addEventListener("focus",()=>{if(!studentId)schedulePredictor()});input.addEventListener("blur",closePredictor);input.addEventListener("keydown",predictorKey)}

function studentNavigate(){const b=document.querySelector('nav button[data-page="student"]');if(b)b.click()}
function studentField(label,value){const d=el("div");d.className="student-field";d.append(el("small",label),el("b",value));return d}
function studentClear(){closePredictor();studentSearchToken++;studentDetailToken++;studentId="";studentRecords=[];studentPage=0;$("student-search").value="";$("student-results").hidden=true;$("student-sheet").hidden=true;$("student-result-table").replaceChildren();$("student-name").textContent="";$("student-id").textContent="";msg("student-status","Busca un estudiante por identificación o nombre.")}
async function studentSearch(){
 closePredictor();const q=clean($("student-search").value),token=++studentSearchToken;studentDetailToken++;studentId="";studentRecords=[];$("student-sheet").hidden=true;
 if(!q){studentClear();return}
 msg("student-status","Buscando…");
 try{
  let rows,total;
  if(sqlite){const result=await sqlite.query({view:"students",search:q,offset:studentPage*25,limit:25});rows=result.rows;total=result.total}
  else{const map=new Map();for(const r of state.records){if(!map.has(r.id))map.set(r.id,[]);map.get(r.id).push(r)}const matches=[...map].filter(([id,rs])=>/^\d+$/.test(q)?id.startsWith(q):rs.some(r=>norm(r.name).includes(norm(q)))).sort((a,b)=>a[0].localeCompare(b[0]));total=matches.length;rows=matches.slice(studentPage*25,(studentPage+1)*25).map(([id,rs])=>({id,name:showValues(rs,"name"),career:showValues(rs,"career"),period:showValues(rs,"period")}))}
  if(token!==studentSearchToken)return;
  $("student-results").hidden=!total;$("student-prev").disabled=studentPage===0;$("student-next").disabled=(studentPage+1)*25>=total;$("student-page").textContent=total+" coincidencias · página "+(studentPage+1);
  table($("student-result-table"),["Identificación","Estudiante","Carreras","Períodos",""],rows.map(r=>{const b=el("button","Abrir ficha");b.className="action secondary";b.onclick=()=>openStudent(r.id);return [r.id,r.name,r.career,r.period||"Sin período",b]}));
  msg("student-status",total?"":"No se encontraron estudiantes con esa búsqueda.");
  if(total===1&&rows.length===1&&rows[0].id===q)await openStudent(rows[0].id);
 }catch(e){if(token===studentSearchToken)msg("student-status",e.message,"error")}
}
async function openStudent(id,keepFilters=false){
 closePredictor();studentSearchToken++;const token=++studentDetailToken;studentNavigate();studentId=id;$("student-sheet").hidden=true;msg("student-status","Consultando ficha…");
 const oldPeriod=keepFilters?$("student-period").value:"",oldCareer=keepFilters?$("student-career").value:"";
 try{
  const rs=sqlite?await sqlite.detail(id):state.records.filter(r=>r.id===id);
  if(token!==studentDetailToken)return;
  if(!rs.length){studentId="";studentRecords=[];msg("student-status","No hay registros para esta identificación.");return}
  studentRecords=rs;$("student-results").hidden=true;$("student-search").value=id;$("student-name").textContent=showValues(rs,"name");$("student-id").textContent="Identificación: "+id;
  const names=distinct(rs,"name"),emails=distinct(rs,"email"),phones=distinct(rs,"phone"),warnings=[];
  if(new Set(names.map(norm)).size>1)warnings.push("Variantes de nombre: verificar identidad.");
  if(emails.length>1)warnings.push("Varios correos registrados.");
  if(phones.length>1)warnings.push("Varios teléfonos registrados.");
  $("student-personal").replaceChildren(...[["Correo institucional",showValues(rs,"email")],["Teléfono",showValues(rs,"phone")],["Carreras registradas",showValues(rs,"career")],["Sedes registradas",showValues(rs,"site")],["Períodos registrados",showValues(rs,"period")],["Coordinación",showValues(rs,"coordination")]].map(([k,v])=>studentField(k,v)));
  const reviews=graduationReviews(state.history);table($("student-graduation"),["Carrera","Estado verificado","Fuente","Fecha"],[...new Map(rs.map(r=>[norm(r.career),r.career])).values()].map(career=>{const r=reviews.get(graduationKey(id,career));return [career,r?.status==="pending"?graduationLabels.pending:r?.status==="graduated"?graduationLabels.graduated:"Sin verificar",r?.source||"—",r?.date||"—"]}));
 msg("student-alert",warnings.join(" "),"warn");
  for(const [input,k,old] of [["student-period","period",oldPeriod],["student-career","career",oldCareer]]){const s=$(input);s.replaceChildren(new Option("Todos",""),...(k==="period"?[...new Set(distinct(rs,k).map(normalizePeriod))]:distinct(rs,k)).map(x=>new Option(x,x)));if(rs.some(r=>!r[k]))s.append(new Option("Sin información",noValue));s.value=[...s.options].some(o=>o.value===old)?old:""}
  $("student-sheet").hidden=false;renderStudent();msg("student-status","");
 }catch(e){if(token===studentDetailToken)msg("student-status","No se pudo abrir la ficha: "+e.message,"error")}
}
function renderStudent(){
 if(!studentId)return;const s=studentSummary(studentRecords,{period:$("student-period").value,career:$("student-career").value}),fmt=v=>v==null?"—":typeof v==="number"?v.toLocaleString("es-EC",{maximumFractionDigits:2}):v||"—";
 cards($("student-kpis"),[["Matrículas",s.mats.length],["Asignaturas",s.grades.length],["Aprobadas",s.grades.filter(r=>r.status==="APROBADO").length],["Reprobadas",s.grades.filter(r=>r.status==="REPROBADO").length],["En curso",s.grades.filter(r=>r.status==="EN CURSO").length],["Supletorios",s.grades.filter(r=>r.status==="SUPLETORIO").length],["Cursos",s.courses.length]]);
 table($("student-matriculas"),["Período","Carrera","Nivel","Sede","Modalidad","Jornada","Reprobadas asignadas","Reprobadas récord"],s.mats.map(r=>[r.period||"Sin período",r.career,r.level,r.site||"—",r.modality||"—",r.shift||"—",fmt(r.failedAssigned),fmt(r.failedRecord)]));
 table($("student-grades"),["Período","Carrera","Nivel","Asignatura","Docente","Nota","Asistencia","Estado"],s.grades.map(r=>[r.period||"Sin período",r.career,r.level,r.subject,r.teacher||"—",fmt(r.grade),fmt(r.attendance),r.status||"—"]));
 table($("student-financial"),["Período","Saldo registrado (USD)","Situación"],s.financial.map(r=>[r.period||"Sin período",r.values.length?r.values.map(v=>"$"+v.toLocaleString("es-EC",{minimumFractionDigits:2,maximumFractionDigits:2})).join(" / "):"Sin información",r.state]));
 table($("student-courses"),["Período confirmado","Referencia","Curso","Categoría sugerida","Paralelo","Inicio","Fin","Estado","Nota registrada","Retirado"],s.courses.map(r=>[r.period||"Sin confirmar",r.periodHint||"—",r.course,r.category,r.parallel,r.startDate,r.endDate,r.status||"Sin información",fmt(r.grade),r.withdrawn||"—"]));
 const sourceMap=new Map();for(const r of s.selected)for(const o of r.origins||[]){const k=key([o.source,o.row,r.key,o.period,o.periodSource]);sourceMap.set(k,[r.type==="curso"?"Cursos":r.type==="nota"?"Calificaciones":"Matriculados",r.period||"Sin período",o.source,o.row,o.date||"—"])}
 $("student-source-count").textContent="("+sourceMap.size+" referencias)";
 table($("student-sources"),["Fuente","Período","Archivo","Fila","Fecha de importación"],[...sourceMap.values()]);
 const belongs=x=>x?.id===studentId||x?.existing?.id===studentId||x?.incoming?.id===studentId||(x?.records||[]).some(r=>r.id===studentId)||Object.entries(x?.original||{}).some(([k,v])=>["CEDULA","IDENTIFICACION"].includes(norm(k))&&clean(v)===studentId);
 const issues=state.issues.filter(belongs);
 table($("student-issues"),["Incidencia","Archivo","Fila","Detalle"],issues.map(x=>[x.kind,x.source,x.row,x.message]));renderStudentTitu();
}
function printStudent(){if(!studentId||$("student-sheet").hidden)return;document.body.classList.add("print-student");try{window.print()}finally{document.body.classList.remove("print-student")}}

async function detail(id){try{const rs=sqlite?await sqlite.detail(id):state.records.filter(r=>r.id===id),root=$("detail-content");root.replaceChildren(el("h2",rs[0]?.name||id),el("p","Identificación: "+id));for(const r of rs){const d=el("details"),s=el("summary",[r.type,r.career,r.period,r.subject].filter(Boolean).join(" · "));d.append(s);let fields=el("div");for(const [k,v] of Object.entries(recordData(r)))if(k!=="key")fields.append(el("p",k+": "+(v??"Sin información")));d.append(fields);const edit=el("button","Editar datos no identificadores");edit.className="action secondary";edit.onclick=()=>editRecord(r);d.append(edit);const o=el("details");o.append(el("summary","Procedencia y valores originales"),el("pre",JSON.stringify({origins:r.origins,revisions:r.revisions||[]},null,2)));d.append(o);root.append(d)}$("detail").showModal()}catch(e){alert("No se pudo abrir la ficha: "+e.message)}}
function askValue(title,options,value=""){return new Promise(resolve=>{const dialog=el("dialog"),heading=el("h2",title),input=options?el("select"):el("input"),actions=el("div"),ok=el("button","Aceptar"),cancel=el("button","Cancelar");actions.className="actions";ok.className="action";cancel.className="action secondary";if(options){for(const x of options)input.append(new Option(x,x));}else{input.value=value;input.style.width="100%"}input.setAttribute("aria-label",title);let result=null;ok.onclick=()=>{result=input.value;dialog.close()};cancel.onclick=()=>dialog.close();input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();ok.click()}});dialog.addEventListener("close",()=>{dialog.remove();resolve(result)},{once:true});actions.append(ok,cancel);dialog.append(heading,input,actions);document.body.append(dialog);dialog.showModal();input.focus()})}
async function editRecord(r){if(busy){alert("Hay una operación en curso.");return}const originalRev=state.rev;const fields=r.type==="curso"?["name","email","phone","category","status","period"]:r.type==="nota"?["name","email","phone","teacher","grade","attendance","status","balance"]:["name","firstName","lastName","coordination","failedAssigned","failedRecord"];const field=await askValue("Campo a editar",fields);if(!field||!fields.includes(field))return;const raw=await askValue("Nuevo valor (vacío = sin información)",null,r[field]??"");if(raw===null)return;try{let v=clean(raw);if(["grade","attendance","balance","failedAssigned","failedRecord"].includes(field)){const ranges={grade:[0,10],attendance:[0,100],balance:[-1000000,1000000],failedAssigned:[0,10000,true],failedRecord:[0,10000,true]};v=number(raw,field,...ranges[field])}else if(field==="email"){v=v.toLowerCase();if(v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw Error("Correo inválido")}else if(field==="phone"){v=v.replace(/[\s()-]/g,"");if(v&&!/^\+?\d{7,15}$/.test(v))throw Error("Teléfono inválido")}else {v=upper(v);if(field==="period")v=normalizePeriod(v);if(field==="category"&&!v)throw Error("Categoría obligatoria");if(field==="status"&&!["APROBADO","REPROBADO","EN CURSO","SUPLETORIO"].includes(v))throw Error("Estado inválido");if(field==="name"&&!v)throw Error("Nombre obligatorio")}if(v===r[field])return;if(busy||originalRev!==state.rev)throw Error("La base cambió. Abre la ficha nuevamente.");if(!confirm("Confirmar corrección de "+field+"? Se conserva el valor anterior."))return;const next={...r,[field]:v,modified:now(),revisions:[...(r.revisions||[]),{date:now(),field,previous:r[field]??null,value:v}]};busy=true;try{await writeDB({...state,records:state.records.map(x=>x.key===r.key?next:x),history:[...state.history,{date:now(),type:"Edición manual",issues:0}]})}finally{busy=false;if(importQueue.some(x=>x.status==="pending"))runQueue();else if(importQueue.some(x=>x.status==="ready"))rebuildQueuePlan()}refresh();$("detail").close();detail(r.id)}catch(e){alert(e.message)}}
function validBackup(x){if(!x||x.version!==1||!Array.isArray(x.records)||!Array.isArray(x.history)||!Array.isArray(x.issues)||x.records.length>1000000)throw Error("Formato de respaldo inválido.");validateTituHistory(x.history);const seen=new Set();for(const r of x.records){if(!r||!["nota","matricula","curso"].includes(r.type)||typeof r.key!=="string"||typeof r.name!=="string"||typeof r.career!=="string"||!Array.isArray(r.origins)||!/^\d{10}$/.test(r.id)||seen.has(r.key))throw Error("Registro inválido o duplicado en respaldo.");const expected=r.type==="curso"?key([r.type,r.id,norm(r.course),norm(r.parallel),r.startDate,r.endDate]):r.type==="matricula"?key([r.type,r.id,norm(r.career),r.level,norm(r.site),norm(r.modality),norm(r.shift),r.period]):key([r.type,r.id,norm(r.career),r.level,norm(r.modality),norm(r.shift),r.period,norm(r.subject)]);if(r.key!==expected)throw Error("Clave de registro incoherente.");if(r.type==="curso"&&(!r.course||!r.category||!r.parallel||courseDate(r.startDate)!==r.startDate||courseDate(r.endDate)!==r.endDate||r.startDate>r.endDate||r.grade!=null&&(typeof r.grade!=="number"||!Number.isFinite(r.grade)||r.grade<0||r.grade>10)))throw Error("Curso inválido en respaldo.");seen.add(r.key);if(r.type==="nota"){for(const [k,min,max] of [["grade",0,10],["attendance",0,100],["balance",-1000000,1000000]])if(r[k]!==null&&(typeof r[k]!=="number"||!Number.isFinite(r[k])||r[k]<min||r[k]>max))throw Error("Valores numéricos inválidos.");}}return x}
async function mergeBackup(x){if(busy)throw Error("Espera a terminar la operación local antes de combinar respaldos.");busy=true;try{validBackup(x);const p=plan([{parsed:x.records,issues:[],received:x.records.length,corrected:0,source:"Respaldo",type:"backup",period:""}]);const unique=items=>[...new Map(items.map(v=>[JSON.stringify(v),v])).values()];const next={...state,records:p.records,issues:unique([...state.issues,...x.issues,...p.issues]),history:[...unique([...state.history,...x.history]),{date:now(),type:"Combinación de respaldo",counts:p.counts,issues:p.issues.length}]};if(!confirm("Combinar "+x.records.length+" registros del respaldo? Conflictos: "+p.issues.length+". No se sobrescribirán."))return null;await writeDB(next);refresh();return p.counts}finally{busy=false;if(importQueue.some(x=>x.status==="pending"))runQueue();else if(importQueue.some(x=>x.status==="ready"))rebuildQueuePlan()}}
if(typeof window!=="undefined")window.TituLocal={snapshot:()=>{if(!db)throw Error("Base local no disponible");return structuredClone(state)},isBusy:()=>busy,mergeBackup};
async function showDbReport(maintain){const ids=["db-diagnostics","db-maintenance"];for(const id of ids)$(id).disabled=true;try{msg("backup-status",maintain?"Optimizando SQLite…":"Consultando diagnóstico…");const result=maintain?await sqlite.maintenance():await sqlite.diagnostics();$("db-report-text").textContent=JSON.stringify(result,null,2);$("db-report").hidden=false;$("db-report").open=true;msg("backup-status",maintain?(result.optimized?"Mantenimiento realizado. No se eliminaron registros.":"No se pudo ejecutar PRAGMA optimize."):"Diagnóstico disponible.",maintain&&!result.optimized?"warn":"ok")}catch(e){msg("backup-status",e.message,"error")}finally{for(const id of ids)$(id).disabled=false}}
function bindShell(){
 const toggle=$("menu-toggle");
 const syncMenu=()=>{const collapsed=document.body.classList.contains("nav-collapsed");toggle.setAttribute("aria-expanded",String(!collapsed));const label=collapsed?"Expandir menú":"Contraer menú";toggle.setAttribute("aria-label",label);toggle.title=label;};
 try{if(localStorage.getItem("titu:nav-collapsed")==="1")document.body.classList.add("nav-collapsed")}catch(_){}
 syncMenu();toggle.addEventListener("click",()=>{const collapsed=document.body.classList.toggle("nav-collapsed");syncMenu();try{localStorage.setItem("titu:nav-collapsed",collapsed?"1":"0")}catch(_){}});
 for(const shortcut of document.querySelectorAll("[data-go]"))shortcut.addEventListener("click",()=>{const destination=shortcut.dataset.go;const target=document.querySelector('nav button[data-page="'+destination+'"]');if(target){target.click();if(destination==="student")$("student-search").focus();else if(destination==="load"&&shortcut.textContent.includes("Importar"))$("files").focus();else $("main-content").scrollIntoView({block:"start"});}});
}
async function start(){try{if(sqlite){sqlInfo=await sqlite.info();if(!sqlInfo.migrated){db=await openDB();try{const legacy=await readDB();await sqlite.migrate(legacy)}finally{db.close();db=null}}state=await sqlite.snapshot();sqlInfo=await sqlite.info();db=sqlite;$("engine-title").textContent="Base local · SQLite";$("engine-description").textContent="Archivo local con tablas relacionales, índices y WAL. La base anterior de IndexedDB se conserva sin cambios. Guarda respaldos privados."; $("engine-path").textContent=sqlInfo.file+" · "+sqlInfo.indexes+" índices de consulta";$("integrity").hidden=false;$("db-diagnostics").hidden=false;$("db-maintenance").hidden=false;$("db-diagnostics").onclick=()=>showDbReport(false);$("db-maintenance").onclick=()=>showDbReport(true);$("integrity").onclick=async()=>{try{const x=await sqlite.integrity();msg("backup-status",x.integrity.length===1&&x.integrity[0]==="ok"&&x.foreignKeys===0?"Integridad correcta · 0 errores de claves foráneas":"Incidencias de integridad: "+JSON.stringify(x),x.integrity[0]==="ok"&&x.foreignKeys===0?"ok":"error")}catch(e){msg("backup-status",e.message,"error")}}}else{if(/Electron\//.test(navigator.userAgent))throw Error("No se cargó el motor SQLite de escritorio.");db=await openDB();state=await readDB();}$("engine-title").textContent=sqlite?"Base local · SQLite":"Base local · IndexedDB (web)";refresh()}catch(e){msg("load-status","No se pudo abrir la base local: "+e.message,"error");$("local-status").textContent="Base local no disponible";$("local-status").dataset.state="error";msg("home-status","No se pudo abrir la base local: "+e.message,"error");return}
bindShell();bindTitu();bindAlerts();$("review-duplicates").onclick=reviewHistorical;for(const b of document.querySelectorAll("nav button"))b.onclick=()=>{for(const c of document.querySelectorAll("nav button")){c.setAttribute("aria-current",String(c===b));$(c.dataset.page).hidden=c!==b}if(b.dataset.page!=="student")closePredictor();if(b.dataset.page==="statistics")renderStatistics();if(b.dataset.page==="alerts")renderAlerts();if(b.dataset.page==="titulacion")renderTitu()};
$("student-find").onclick=()=>{studentPage=0;studentSearch()};bindPredictor();$("student-reset").onclick=studentClear;$("student-prev").onclick=()=>{if(studentPage>0){studentPage--;studentSearch()}};$("student-next").onclick=()=>{studentPage++;studentSearch()};$("student-period").onchange=renderStudent;$("student-career").onchange=renderStudent;$("student-edit").onclick=()=>{if(studentId)detail(studentId)};$("student-print").onclick=printStudent;
$("course-period-apply").onclick=updateCoursePlan;$("course-period-groups").oninput=()=>{$("save").disabled=true;msg("load-status","Aplica los períodos de cursos antes de guardar.","warn")};$("register-period").onclick=registerPeriod;for(const id of Object.keys(statFields))$(id).onchange=renderStatistics;$("stat-clear").onclick=()=>{for(const id of Object.keys(statFields))$(id).value="";renderStatistics()};$("files").onchange=()=>enqueue([...$("files").files]);$("analyze").onclick=()=>{if($("files").files.length)enqueue([...$("files").files]);else runQueue()};$("queue-clear").onclick=clearQueue;$("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("drag")};$("drop").ondragleave=()=>$("drop").classList.remove("drag");$("drop").ondrop=e=>{e.preventDefault();$("drop").classList.remove("drag");enqueue([...e.dataTransfer.files])};
$("paste-analyze").onclick=()=>{const value=$("paste").value;if(!clean(value))return;importQueue.push({id:++queueSequence,name:"Portapapeles",text:value,period:normalizePeriod($("load-period").value),status:"pending",message:""});renderQueue();runQueue()};
$("save").onclick=async()=>{if(!staged||busy||queueRunning||importQueue.some(x=>x.status==="pending"||x.status==="working")||$("save").disabled)return;busy=true;$("save").disabled=true;try{if(staged.rev!==state.rev)throw Error("La base cambió. Repite el análisis.");await writeDB({...state,records:staged.records,issues:[...state.issues,...staged.issues],history:[...state.history,{date:now(),files:staged.files,queueResults:importQueue.filter(x=>!x.logged&&!["pending","working","saved"].includes(x.status)).map(x=>({name:x.name,hash:x.hash||"",period:x.period,status:x.status,message:x.message,rows:x.batches?.reduce((n,b)=>n+b.received,0)||0})),counts:staged.counts,issues:staged.issues.length},...(staged.newEvidence?.length?[{date:now(),type:"Importación documental de titulación",evidence:staged.newEvidence,counts:{received:staged.newEvidence.length},issues:0}]:[])]});for(const x of importQueue){if(!["pending","working"].includes(x.status))x.logged=true;if(x.status==="ready"){x.status="saved";x.savedRows=x.batches?.reduce((n,b)=>n+b.received,0)??0;x.batches=null;x.file=null;x.text=undefined;x.message="Incluido en el guardado; revisar incidencias si corresponde"}}staged=null;importBatches=null;$("course-period-groups").replaceChildren();$("preview").hidden=true;refresh();renderQueue();msg("load-status","Importación guardada localmente.","ok")}catch(e){msg("load-status",e.message,"error");$("save").disabled=false}finally{busy=false;renderQueue();if(importQueue.some(x=>x.status==="pending"))runQueue()}};
$("issues-export").onclick=()=>{if(staged)download(staged.issues,"incidencias-titujapon.json")};for(const id of ["view","career","period","search"])$(id).addEventListener(id==="search"?"input":"change",()=>{page=0;clearTimeout(searchTimer);if(id==="search"){renderToken++;searchTimer=setTimeout(renderData,180)}else renderData()});$("prev").onclick=()=>{page--;renderData()};$("next").onclick=()=>{page++;renderData()};$("close-detail").onclick=()=>$("detail").close();
$("export").onclick=async()=>{if(!window.XLSX){alert("Biblioteca Excel no disponible");return}const options=filters(),view=options.view;try{$("export").disabled=true;const rows=sqlite?(await sqlite.query({...options,limit:null})).rows:rowsForView();const ws=XLSX.utils.aoa_to_sheet([heads[view],...rows.map(r=>display(r,view))]),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Datos");XLSX.writeFile(wb,"titujapon-"+view+".xlsx")}catch(e){alert(e.message)}finally{$("export").disabled=false}};
$("backup").onclick=()=>download(state,"titujapon-respaldo-"+now().slice(0,10)+".json");$("restore").onchange=async()=>{try{const f=$("restore").files[0];if(!f)return;const p=await mergeBackup(JSON.parse(await f.text()));if(p)msg("backup-status","Combinación completada: "+p.added+" nuevos, "+p.conflict+" conflictos.","ok")}catch(e){msg("backup-status",e.message,"error")}finally{$("restore").value=""}};
}
if(typeof document!=="undefined")start();
