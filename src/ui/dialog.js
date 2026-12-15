// dialog.js: a small choice popup over the game. ask({title, body, choices:[{label, value, disabled?, alt?}]})
// resolves with the chosen value, or null if dismissed (Escape, or a tap outside the box).
export function ask({ title, body, choices }) {
  const host = document.getElementById('app') || document.body;
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', title);
    wrap.innerHTML = `<div class="dlg-box"><h3>${title}</h3><p>${body}</p><div class="dlg-btns">${choices.map((c, i) =>
      `<button class="btn${c.alt ? ' alt' : ''}" data-i="${i}" ${c.disabled ? 'disabled' : ''}>${c.label}</button>`).join('')}</div></div>`;
    const done = (v) => { document.removeEventListener('keydown', onKey, true); wrap.remove(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (b) done(choices[+b.dataset.i].value);
      else if (e.target === wrap) done(null);
    });
    document.addEventListener('keydown', onKey, true);
    host.appendChild(wrap);
    const first = wrap.querySelector('button:not([disabled])'); if (first) first.focus();
  });
}
