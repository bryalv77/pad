/** Stubbed user menu: Pad owns session state and Cloudflare R2 access. */
export const USER_MENU_TAG = 'pad-user-menu';

export function configureUserMenu() {}
export function hasUserMenu() {
  return false;
}
export function userMenuSlot() {
  const slot = document.createElement('span');
  slot.className = 'user-menu-slot';
  slot.hidden = true;
  return slot;
}
export function refreshUserMenus() {}
