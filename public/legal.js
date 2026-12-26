// Formato simple y seguro: ## título, - lista, **negrita** y [texto](enlace). Todo lo demás se muestra como texto.
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const linea = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(((?:https:\/\/|mailto:|\/(?![\/\\]))[^\s)]*)\)/g, '<a href="$2">$1</a>');
export function formato(t) {
  let h = '', lista = false;
  for (const l of t.split('\n').map(x => x.trim())) {
    const li = l.startsWith('- ');
    if (lista && !li) { h += '</ul>'; lista = false; }
    if (!l) continue;
    if (li) { if (!lista) { h += '<ul>'; lista = true; } h += `<li>${linea(l.slice(2))}</li>`; }
    else h += l.startsWith('## ') ? `<h3>${linea(l.slice(3))}</h3>` : `<p>${linea(l)}</p>`;
  }
  return h + (lista ? '</ul>' : '');
}
