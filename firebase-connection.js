// TituJapón: conexión de prueba sin autenticación; exclusivamente datos ficticios.
const firebaseConfig = {
  apiKey: "AIzaSyDxKo3LsyEhaeIjXYlXrFl2xZt_-Nf82cA",
  authDomain: "japon-49890.firebaseapp.com",
  projectId: "japon-49890",
  storageBucket: "japon-49890.firebasestorage.app",
  messagingSenderId: "236964313579",
  appId: "1:236964313579:web:d6faa8369a2687915081ae"
};
const sdk = "https://www.gstatic.com/firebasejs/12.11.0/";
const status = document.getElementById("firebase-status");
const button = document.getElementById("firebase-test");
const readButton = document.getElementById("firebase-read");
const report = (message, state="neutral") => { status.textContent=message; status.dataset.state=state; };
async function main() {
  try {
    const [{initializeApp},{getFirestore,doc,setDoc,getDocFromServer}] = await Promise.all([
      import(sdk+"firebase-app.js"), import(sdk+"firebase-firestore.js")
    ]);
    const db=getFirestore(initializeApp(firebaseConfig));
    const ref=doc(db,"pruebas_titujapon","conexion");
    const check=async (write) => {
      button.disabled=readButton.disabled=true;
      report(write?"Probando escritura y lectura en el servidor…":"Consultando el servidor…");
      try {
        let token;
        if(write){
          token=crypto.randomUUID();
          await setDoc(ref,{tipo:"prueba_ficticia",token,fecha:new Date().toISOString()});
        }
        const snap=await getDocFromServer(ref);
        if(write && (!snap.exists() || snap.data().token!==token)) throw new Error("La lectura no coincide con la escritura; repite la prueba.");
        report(write?"Conexión verificada: escritura y lectura correctas.":snap.exists()?"Lectura correcta: documento de prueba encontrado.":"Lectura correcta: aún no existe un documento de prueba.","ok");
      } catch(e) {
        report("No se pudo verificar: "+(e.code||e.message||"error desconocido"),"error");
      } finally {button.disabled=readButton.disabled=false;}
    };
    button.addEventListener("click",()=>check(true));
    readButton.addEventListener("click",()=>check(false));
    await check(false);
  } catch(e) { report("No se pudo inicializar Firebase: "+(e.code||e.message||"error desconocido"),"error"); }
}
main();
