// Compatibilidad de ruta histórica: la conexión real se administra en cloud-backup.js.
// No se realizan escrituras anónimas ni pruebas públicas.
if (typeof document !== "undefined") {
  const status = document.getElementById("firebase-status");
  if (status && !document.getElementById("firebase-signin")) status.textContent = "La conexión requiere una cuenta autorizada.";
}
