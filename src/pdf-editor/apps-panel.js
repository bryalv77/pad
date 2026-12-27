/** Stubbed apps launcher: Pad owns navigation between modes. */
export function appsButton() {
  const span = document.createElement('span');
  span.className = 'apps-btn';
  span.hidden = true;
  return span;
}

export function refreshAppsButtons() {}
export function setAppsAccount() {}
export function closeAppsPanel() {}
export const isAppsPanelOpen = () => false;
