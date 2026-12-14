"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
const html=read("index.html"),app=read("app.js"),electron=read("electron-main.cjs");
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,"IDs duplicados");
const pages=[...html.matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(pages,["home","load","data","student","statistics","alerts","titulacion","sync"]);
for(const page of pages)assert.ok(html.includes('<section id="'+page+'"'),page);
for(const m of html.matchAll(/data-go="([^"]+)"/g))assert.ok(pages.includes(m[1]),m[1]);
for(const f of ["css/base.css","css/theme.css","assets/logo-japon.webp","assets/icon-japon.png"]){assert.ok(fs.statSync(path.join(__dirname,f)).size>0,f);assert.ok(html.includes("./"+f),f);assert.ok(electron.includes('"/'+f+'"'),f);}
for(const m of app.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.includes(m[1]),"Elemento requerido ausente: "+m[1]);
assert.ok(html.includes('data-page="home" aria-current="true"'));
assert.ok(html.includes('<section id="load" hidden>'));
assert.ok(html.includes('Versión 0.12.0'));
assert.ok(read("css/theme.css").includes("@media print"));
assert.ok(electron.includes('partition:"persist:titujapon"'));
assert.ok(electron.includes('port = 43187'));
console.log("OK: estructura de 8 módulos, recursos locales, IDs y compatibilidad de perfil Electron.");
