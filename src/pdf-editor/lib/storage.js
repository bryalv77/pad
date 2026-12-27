/**
 * Cloudflare R2 storage adapter for the PDF workspace.
 */
import { safeName } from '../core/file-limits.js';
import { button, el, formatBytes, icon, modal, promptText } from './ui.js';

export const FOLDER = 'Cloudflare R2';

const DEFAULT_PAD_ID = 'document';

export function getPadContext() {
  try {
    const params = new URLSearchParams(globalThis.location?.search || '');
    const padId = (params.get('pad') || DEFAULT_PAD_ID).trim().toLowerCase();
    const activePath = params.get('activePath') || null;
    const activeName = params.get('activeName') || null;
    return { padId: padId || DEFAULT_PAD_ID, activePath, activeName };
  } catch {
    return { padId: DEFAULT_PAD_ID, activePath: null, activeName: null };
  }
}

function apiBaseUrl() {
  return '/api/pdf';
}

function getGuestId() {
  try {
    const key = 'pad:guest-id';
    let id = globalThis.localStorage?.getItem(key);
    if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      const rand =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      id = `g_${rand}`;
      globalThis.localStorage?.setItem(key, id);
    }
    return id;
  } catch {
    return 'g_anonymous_session';
  }
}

let tokenReqSeq = 0;
const pendingTokens = new Map();
let bridgeListening = false;

function ensureBridgeListener() {
  if (bridgeListening || typeof globalThis.addEventListener !== 'function') return;
  bridgeListening = true;
  globalThis.addEventListener('message', (event) => {
    if (event.origin !== globalThis.location?.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'pdf:token' && pendingTokens.has(data.reqId)) {
      const resolve = pendingTokens.get(data.reqId);
      pendingTokens.delete(data.reqId);
      resolve(typeof data.token === 'string' ? data.token : null);
    }
  });
}

async function getAuthToken() {
  if (typeof globalThis.window === 'undefined' || globalThis.window.parent === globalThis.window) {
    return null;
  }
  ensureBridgeListener();
  const reqId = `tok-${++tokenReqSeq}`;
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      pendingTokens.delete(reqId);
      resolve(null);
    }, 3000);
    pendingTokens.set(reqId, (token) => {
      clearTimeout(timeout);
      resolve(token);
    });
    try {
      globalThis.window.parent.postMessage({ type: 'pdf:get-token', reqId }, globalThis.location.origin);
    } catch {
      clearTimeout(timeout);
      pendingTokens.delete(reqId);
      resolve(null);
    }
  });
}

function postToParent(payload) {
  if (typeof globalThis.window === 'undefined' || globalThis.window.parent === globalThis.window) {
    return;
  }
  try {
    globalThis.window.parent.postMessage(payload, globalThis.location.origin);
  } catch {
    /* ignore cross-origin failures */
  }
}

export function notifyParentSaved(file) {
  if (!file?.path) return;
  postToParent({
    type: 'pdf:saved',
    file: {
      activePath: file.path,
      fileName: file.name || file.path.split('/').pop() || 'Untitled.pdf',
      size: Number(file.size) || 0,
      updatedAt: Number(file.modified) || Date.now(),
    },
  });
}

export function notifyParentStatus(status) {
  postToParent({ type: 'pdf:status', status });
}

export function notifyParentReady() {
  postToParent({ type: 'pdf:ready' });
}

/** Never running in a desktop window. */
export const isApp = () => false;

/** Never launched from an external desktop shell. */
export function isDesktopLaunch() {
  return false;
}

export function desktopLaunchSettled() {
  return Promise.resolve();
}

export const sessionToken = () => `r2:${getPadContext().padId}`;

export async function currentUser() {
  const { padId } = getPadContext();
  return { username: `R2 · ${padId}`, uuid: padId };
}

export async function isSignedIn() {
  return true;
}

const LOST_CONNECTION =
  /^(?:failed to fetch|networkerror when attempting to fetch resource\.?|load failed)$/i;

export const isConnectionFailure = (error) =>
  error?.code === 'connection-failed' ||
  LOST_CONNECTION.test(String(error?.message || error?.error?.message || '').trim());

export const isStorageFull = (error) =>
  [error?.code, error?.error?.code].includes('storage_limit_reached') ||
  /storage (capacity|limit|quota)|quota exceeded/i.test(
    String(error?.message || error?.error?.message || ''),
  );

export const isSignInCancelled = (error) => error?.code === 'sign-in-cancelled';

export async function signIn() {
  return currentUser();
}

export function onAuth() {}

export async function signOut() {}

async function r2Fetch(params, { method = 'GET', body, headers = {}, signal } = {}, done = 'loaded') {
  signal?.throwIfAborted();
  const { padId } = getPadContext();
  const url = new URL(apiBaseUrl(), globalThis.location?.href || 'http://localhost');
  url.searchParams.set('padId', padId);
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') url.searchParams.set(k, String(v));
  }
  const token = await getAuthToken();
  signal?.throwIfAborted();
  const reqHeaders = new Headers(headers);
  const guestId = token || getGuestId();
  if (guestId) {
    reqHeaders.set('X-Guest-Id', guestId);
    reqHeaders.set('Authorization', `Bearer ${guestId}`);
  }

  let res;
  try {
    res = await fetch(url.toString(), {
      method,
      body,
      headers: reqHeaders,
      credentials: 'include',
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error;
    const failure = new Error(
      `The PDF could not be ${done} because the connection to Cloudflare R2 failed. ${
        done === 'saved' ? 'Your changes are still here. ' : ''
      }Check your connection and try again.`,
    );
    failure.code = 'connection-failed';
    throw failure;
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const err = new Error(
      payload?.message || `Cloudflare R2 request failed (${res.status}).`,
    );
    err.status = res.status;
    err.code =
      res.status === 404
        ? 'ENOENT'
        : res.status === 409
          ? 'already-exists'
          : payload?.error || `http-${res.status}`;
    throw err;
  }
  return res;
}

export async function listFiles() {
  const res = await r2Fetch({ action: 'list' }, { method: 'GET' }, 'listed');
  const data = await res.json();
  return Array.isArray(data?.files) ? data.files : [];
}

export async function readFile(path, { maxBytes = Infinity, signal } = {}) {
  const res = await r2Fetch({ path }, { method: 'GET', signal }, 'read');
  const contentLength = Number(res.headers.get('Content-Length') || 0);
  if (contentLength > maxBytes) {
    throw new Error(`Choose a PDF smaller than ${maxBytes / (1024 * 1024)} MB.`);
  }
  const buf = await res.arrayBuffer();
  signal?.throwIfAborted();
  if (buf.byteLength > maxBytes) {
    throw new Error(`Choose a PDF smaller than ${maxBytes / (1024 * 1024)} MB.`);
  }
  return new Uint8Array(buf);
}

export async function readBlob(path, { maxBytes = Infinity, signal } = {}) {
  const bytes = await readFile(path, { maxBytes, signal });
  return new Blob([bytes], { type: 'application/pdf' });
}

export async function saveFile(name, bytes, path = null) {
  notifyParentStatus('saving');
  try {
    const clean = safeName(name);
    const res = await r2Fetch(
      {
        name: clean,
        ...(path ? { path, overwrite: '1' } : { overwrite: '0' }),
      },
      {
        method: 'PUT',
        body: new Blob([bytes], { type: 'application/pdf' }),
        headers: {
          'Content-Type': 'application/pdf',
          'X-File-Name': encodeURIComponent(clean),
          'X-Overwrite': path ? '1' : '0',
        },
      },
      'saved',
    );
    const data = await res.json();
    const file = data?.file || null;
    if (file) notifyParentSaved(file);
    notifyParentStatus('saved');
    return file;
  } catch (error) {
    notifyParentStatus('error');
    throw error;
  }
}

export async function pickFile() {
  const files = await listFiles();
  return new Promise((resolve) => {
    let chosen = null;
    const list = el('div', { class: 'stack' });
    if (!files.length) {
      list.append(
        el(
          'p',
          { class: 'muted' },
          'No PDFs are saved in Cloudflare R2 for this pad yet. Open a local file or create a blank PDF and save it first.',
        ),
      );
    } else {
      const dateFormat = new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      for (const file of files) {
        const meta = `${formatBytes(file.size || 0)} · ${file.modified ? dateFormat.format(new Date(file.modified)) : 'Just now'}`;
        list.append(
          el(
            'button',
            {
              type: 'button',
              class: 'btn',
              style: 'justify-content: space-between; width: 100%; text-align: left;',
              onclick: () => {
                chosen = file;
                dialog.close();
              },
            },
            el(
              'span',
              { style: 'display:inline-flex;align-items:center;gap:8px;min-width:0;overflow:hidden;text-overflow:ellipsis;' },
              icon('FileText', 16),
              el('span', { style: 'overflow:hidden;text-overflow:ellipsis;' }, file.name),
            ),
            el('span', { class: 'muted', style: 'font-size:12px;flex-shrink:0;' }, meta),
          ),
        );
      }
    }
    const dialog = modal('Open from Cloudflare R2', list, [
      button('Cancel', null, () => dialog.close()),
    ]);
    dialog.addEventListener('close', () => resolve(chosen), { once: true });
  });
}

export async function saveAs(name, bytes) {
  const stem = safeName(name).replace(/\.pdf$/i, '');
  const nextName = await promptText('Save a copy to Cloudflare R2', 'File name', stem);
  if (!nextName) return null;
  return saveFile(nextName, bytes, null);
}

export async function deleteFile(path) {
  await r2Fetch({ path }, { method: 'DELETE' }, 'deleted');
}

export async function renameFile(path, name) {
  const res = await r2Fetch(
    { action: 'rename' },
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, newName: safeName(name) }),
    },
    'renamed',
  );
  const data = await res.json();
  const file = data?.file || null;
  if (file) notifyParentSaved(file);
  return file;
}

export function isNotFound(error) {
  const code = error?.code || error?.error?.code || '';
  if (code === 'subject_does_not_exist' || code === 'ENOENT' || code === 'not-found' || error?.status === 404) {
    return true;
  }
  const message = String(error?.message || error?.error?.message || '').toLowerCase();
  return /not found|does not exist|no such/.test(message);
}

export const isDirItem = (item) =>
  !!(item?.is_dir || item?.isDir || item?.isDirectory || item?.fsentry_is_dir);

export const inTrash = () => false;

export function fileInfo(item) {
  if (!item?.path) return null;
  const modified = Number(item.modified);
  return {
    path: item.path,
    name: item.name || item.path.split('/').pop(),
    uid: item.uid || item.id || item.path,
    size: Number(item.size) || 0,
    modified: modified > 0 ? (modified < 1e12 ? modified * 1000 : modified) : 0,
    dir: isDirItem(item),
  };
}

export const canStat = () => true;

export async function statFile(target) {
  const path = typeof target === 'string' ? target : target?.path || target?.uid;
  if (!path) return null;
  try {
    const res = await r2Fetch({ action: 'stat', path }, { method: 'GET' }, 'checked');
    const data = await res.json();
    return fileInfo(data?.file);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export function setWindowTitle() {}

export function onWindowClose() {
  return false;
}

export function exitApp() {}
