"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("TituSQLite",Object.freeze({
 info:()=>ipcRenderer.invoke("titu:info"),
 snapshot:()=>ipcRenderer.invoke("titu:snapshot"),
 migrate:legacy=>ipcRenderer.invoke("titu:migrate",legacy),
 commit:changes=>ipcRenderer.invoke("titu:commit",changes),
 query:options=>ipcRenderer.invoke("titu:query",options),
 statistics:filters=>ipcRenderer.invoke("titu:statistics",filters),
 detail:id=>ipcRenderer.invoke("titu:detail",id),
 integrity:()=>ipcRenderer.invoke("titu:integrity"),
 diagnostics:()=>ipcRenderer.invoke("titu:diagnostics"),
 maintenance:()=>ipcRenderer.invoke("titu:maintenance")
}));

contextBridge.exposeInMainWorld("TituSchedule",Object.freeze({load:()=>ipcRenderer.invoke("titu:schedule-load"),save:value=>ipcRenderer.invoke("titu:schedule-save",value),clear:()=>ipcRenderer.invoke("titu:schedule-clear")}));
