// Holdings panel: warehouses and buildings you own. Placeholder until the business systems exist.
let root;
export function mount(rootEl) {
  root = rootEl;
  root.innerHTML = `<h2 class="town-name">Holdings</h2>
    <p class="empty">You own no warehouses or buildings yet. Depots, warehouses and businesses you buy will be listed here.</p>`;
}
export function update() {}
