// Fleet panel (under the Holdings tab): every wagon you own (buy, repair, guards, money, sell) and, below, your skills.
import * as inventoryUi from './inventory_ui.js';
import * as skillsUi from './skills_ui.js';

export function mount(root, state, api) {
  root.innerHTML = '<div class="fl-wagons"></div><h2 class="sec">Crew and skills</h2><div class="fl-skills"></div>';
  inventoryUi.mount(root.querySelector('.fl-wagons'), state, api);
  skillsUi.mount(root.querySelector('.fl-skills'), state, api);
}
export function update(state, now) {
  inventoryUi.update(state, now);
  skillsUi.update(state, now);
}
