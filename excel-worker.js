"use strict";
importScripts("/vendor/xlsx.full.min.js","/app.js");
self.onmessage=event=>{
 try{const {buffer,name,period}=event.data;const wb=XLSX.read(buffer,{type:"array",cellDates:true,nodim:true});const batches=wb.SheetNames.map(s=>parseRows(matrixRows(wb.Sheets[s],XLSX),name+" / "+s,period));self.postMessage({batches})}
 catch(e){self.postMessage({error:e.message||String(e)})}
};
