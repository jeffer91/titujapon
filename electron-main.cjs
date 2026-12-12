"use strict";
const { app, BrowserWindow, Menu, dialog, ipcMain } = require("electron");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const host = "127.0.0.1", port = 43187, origin = "http://"+host+":"+port;
let server, win, store;
const {createStoreWorker}=require("./sqlite-worker.cjs");
let closingDatabase=false;
async function registerDatabase(){
  store=createStoreWorker(path.join(app.getPath("userData"),"titujapon.sqlite"));
  await store.ready;
  for(const name of ["info","snapshot","migrate","commit","query","statistics","detail","integrity","diagnostics","maintenance"]){
    ipcMain.handle("titu:"+name,(event,arg)=>{
      if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||![origin+"/",origin+"/index.html"].includes(event.senderFrame.url))throw Error("Acceso local no autorizado.");
      return store[name](arg);
    });
  }
}
const assets = new Map([
  ["/",["index.html","text/html; charset=utf-8"]],
  ["/index.html",["index.html","text/html; charset=utf-8"]],
  ["/app.js",["app.js","text/javascript; charset=utf-8"]],
  ["/excel-worker.js",["excel-worker.js","text/javascript; charset=utf-8"]],
  ["/firebase-connection.js",["firebase-connection.js","text/javascript; charset=utf-8"]],
  ["/cloud-backup.js",["cloud-backup.js","text/javascript; charset=utf-8"]],
  ["/vendor/xlsx.full.min.js",["node_modules/xlsx/dist/xlsx.full.min.js","text/javascript; charset=utf-8"]]
]);
function startServer() {
  return new Promise((resolve,reject)=>{
    server=http.createServer(async(req,res)=>{
      if(req.headers.host!==host+":"+port || req.method!=="GET" || !assets.has(req.url)){
        res.writeHead(404);res.end();return;
      }
      try{
        const [file,type]=assets.get(req.url);
        let body=await fs.readFile(path.join(__dirname,file));
        if(file==="index.html")body=body.toString("utf8").replace("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js","/vendor/xlsx.full.min.js");
        res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; script-src 'self' https://www.gstatic.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.googleapis.com https://www.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
        res.end(body);
      }catch(e){res.writeHead(500);res.end("No se pudo cargar el recurso local.");}
    });
    server.once("error",reject);
    server.listen(port,host,()=>{server.removeListener("error",reject);resolve()});
  });
}
async function createWindow(){
  win=new BrowserWindow({title:"TituJapón",width:1440,height:900,minWidth:850,minHeight:600,backgroundColor:"#f4f6fa",show:false,webPreferences:{preload:path.join(__dirname,"electron-preload.cjs"),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,partition:"persist:titujapon",spellcheck:false}});
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:"Archivo",submenu:[{label:"Cerrar",role:"quit"}]},{label:"Edición",submenu:[{role:"undo"},{role:"redo"},{type:"separator"},{role:"cut"},{role:"copy"},{role:"paste"},{role:"selectAll"}]},{label:"Vista",submenu:[{role:"reload"},{role:"toggleDevTools"},{role:"resetZoom"},{role:"zoomIn"},{role:"zoomOut"},{role:"togglefullscreen"}]}]));
  win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  win.webContents.on("will-navigate",(event,url)=>{if(url!==origin+"/"&&url!==origin+"/index.html")event.preventDefault()});
  win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  win.webContents.session.setPermissionCheckHandler(()=>false);
  win.once("ready-to-show",()=>win?.show());
  win.on("closed",()=>{win=null});
  await win.loadURL(origin+"/");
}
if(!app.requestSingleInstanceLock()) app.quit();
else{
  app.on("second-instance",()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
  app.whenReady().then(async()=>{await registerDatabase();await startServer();await createWindow()}).catch(e=>{dialog.showErrorBox("TituJapón","No se pudo iniciar la aplicación. Comprueba npm install y que el puerto "+port+" esté libre.\n"+e.message);app.quit()});
  app.on("activate",()=>{if(!win&&server?.listening)createWindow().catch(e=>dialog.showErrorBox("TituJapón",e.message))});
  app.on("window-all-closed",()=>{if(process.platform!=="darwin")app.quit()});
  app.on("before-quit",event=>{if(closingDatabase){event.preventDefault();return}if(!store){server?.close();return}event.preventDefault();closingDatabase=true;const current=store;current.close().catch(e=>console.error("Cierre SQLite:",e.message)).finally(()=>{store=null;closingDatabase=false;server?.close();app.quit()})});
}
