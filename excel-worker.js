"use strict";
importScripts("/vendor/xlsx.full.min.js","/app.js");
self.onmessage=event=>{
 try{const {buffer,name,period}=event.data;const wb=XLSX.read(buffer,{type:"array",cellDates:true,nodim:true});const batches=parseWorkbookSheets(wb,name,period,XLSX);self.postMessage({batches})}
 catch(e){self.postMessage({error:e.message||String(e)})}
};
