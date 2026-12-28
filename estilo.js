// Estilo visual de la app. Cada persona elige el suyo y queda guardado en su dispositivo.
// Se carga en el <head>, antes de dibujar la página, para que no se vea un salto entre estilos.
{
  const KEY = 'cc-estilo';
  const ESTILOS = [
    { id: 'clasico', name: 'Clásico', desc: 'Azul, sobrio y claro', bar: '#1E3A8A' },
    { id: 'bodegon', name: 'Bodegón', desc: 'Mantel a cuadros y ticket', bar: '#A81E2B' },
    { id: 'fiesta', name: 'Fiesta', desc: 'Colores fuertes y todo más grande', bar: '#FFC93C' },
  ];
  const root = document.documentElement;
  const find = id => ESTILOS.find(e => e.id === id) || ESTILOS[0];
  const current = () => find(root.dataset.estilo).id;
  const apply = id => {
    const e = find(id);
    root.dataset.estilo = e.id;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', e.bar);
  };

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  apply(saved);
  // Si se cambia en otra pestaña, esta también se actualiza.
  addEventListener('storage', e => { if (e.key === KEY) apply(e.newValue); });

  addEventListener('DOMContentLoaded', () => {
    const dlg = document.createElement('dialog');
    dlg.id = 'estiloDlg';
    dlg.setAttribute('aria-labelledby', 'estiloT');
    dlg.innerHTML = `<h2 id="estiloT">Elegí el estilo</h2>
      <p class="sub">Cambia solo cómo la ves vos. Los demás siguen con el suyo.</p>
      <div class="estilos">${ESTILOS.map(e => `<button type="button" class="estilo" data-pick="${e.id}"><span class="mini mini-${e.id}" aria-hidden="true"><i></i><i></i><i></i></span><span><b>${e.name}</b><span class="sub">${e.desc}</span></span></button>`).join('')}</div>
      <button type="button" class="pri" data-close style="width:100%">Listo</button>`;
    document.body.appendChild(dlg);
    const mark = () => dlg.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === current()));
    dlg.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) return dlg.close();
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      apply(b.dataset.pick);
      try { localStorage.setItem(KEY, b.dataset.pick); } catch (x) {}
      mark();
    });
    document.getElementById('estiloBtn').addEventListener('click', () => { mark(); dlg.showModal(); });
  });
}
