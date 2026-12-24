// Si algo falla, el jugador ve un aviso simple. El detalle técnico queda escondido en la página, para las pruebas automáticas.
function showError(detail) {
  document.getElementById('errors').textContent += `${detail}\n`;
  document.getElementById('oops').hidden = false;
}
addEventListener('error', e => {
  if (e.target instanceof HTMLScriptElement) showError(`No se pudo cargar ${e.target.src}`);
  else if (e instanceof ErrorEvent) showError(e.message || String(e.error));
}, true);
addEventListener('unhandledrejection', e => showError(String(e.reason)));
document.getElementById('reloadBtn').addEventListener('click', () => location.reload());
document.getElementById('ignoreBtn').addEventListener('click', () => { document.getElementById('oops').hidden = true; });
