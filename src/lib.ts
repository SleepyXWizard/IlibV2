import DOMPurify from 'dompurify';
import { store } from './store';

// ═══════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════
export interface ILibItem {
  id: string;
  title: string;
  author: string;
  type: 'book' | 'article' | 'pdf' | 'video' | 'other';
  tags: string[];
  notes: string;
  progress: number;
  rating: number;
  favorite: boolean;
  dateAdded: string;
  dateModified?: string;
  lastRead: string | null;
  hasFile?: boolean;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  fileHash?: string;
  coverUrl?: string;
  quotes?: Array<{ text: string; date: string }>;
  readingPosition?: number;
  sourceId?: string;
  chapterProgress?: number[];
}

export interface StreakData {
  current: number;
  best: number;
  lastVisit: string;
  readToday: boolean;
}

// ═══════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════
export let library: ILibItem[] = [];
export let readingLog: Record<string, number> = {};

// ═══════════════════════════════════════════
// MIGRATION (idempotent)
// ═══════════════════════════════════════════
export function runMigration() {
  const migratedKey = 'ilib_arcane_migrated_v4';
  if (localStorage.getItem(migratedKey)) return;

  // Migrate existing library items
  try {
    const raw = localStorage.getItem('ilib_library');
    if (raw) {
      const items: ILibItem[] = JSON.parse(raw);
      let changed = false;
      for (const item of items) {
        if (item.readingPosition === undefined) { item.readingPosition = 0; changed = true; }
        if (item.coverUrl === undefined) { item.coverUrl = ''; changed = true; }
        if (item.sourceId === undefined) { item.sourceId = ''; changed = true; }
        if (item.chapterProgress === undefined) { item.chapterProgress = []; changed = true; }
      }
      if (changed) {
        localStorage.setItem('ilib_library', JSON.stringify(items));
      }
    }
  } catch (e) {
    console.warn('Migration error:', e);
  }

  localStorage.setItem(migratedKey, 'true');
}

// ═══════════════════════════════════════════
// LOCALSTORAGE
// ═══════════════════════════════════════════
export function loadLibrary() {
  try {
    library = JSON.parse(localStorage.getItem('ilib_library') || '[]');
  } catch {
    library = [];
  }
}

export function saveLibrary() {
  localStorage.setItem('ilib_library', JSON.stringify(library));
}

export function loadReadingLog() {
  try {
    readingLog = JSON.parse(localStorage.getItem('ilib_reading_log') || '{}');
  } catch {
    readingLog = {};
  }
}

export function saveReadingLog() {
  localStorage.setItem('ilib_reading_log', JSON.stringify(readingLog));
}

// ═══════════════════════════════════════════
// STREAK
// ═══════════════════════════════════════════
export function getStreakData(): StreakData {
  try {
    return JSON.parse(localStorage.getItem('ilib_streak') || '{}');
  } catch {
    return { current: 0, best: 0, lastVisit: '', readToday: false };
  }
}

export function saveStreakData(data: StreakData) {
  localStorage.setItem('ilib_streak', JSON.stringify(data));
}

export function initStreak() {
  const data = getStreakData();
  const today = new Date().toISOString().slice(0, 10);

  if (!data.lastVisit) {
    data.current = 1;
    data.best = 1;
    data.lastVisit = today;
    data.readToday = false;
    saveStreakData(data);
  } else if (data.lastVisit !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yestStr = yesterday.toISOString().slice(0, 10);
    data.current = data.lastVisit === yestStr ? (data.current || 0) + 1 : 1;
    data.lastVisit = today;
    data.readToday = false;
    if (data.current > data.best) data.best = data.current;
    saveStreakData(data);
  }

  const el = document.getElementById('streak-current');
  if (el) el.textContent = String(data.current || 0);
  const best = document.getElementById('best-streak-val');
  if (best) best.textContent = String(data.best || 0);
}

export function markReadToday() {
  const data = getStreakData();
  if (!data.readToday) {
    data.readToday = true;
    saveStreakData(data);
    const today = new Date().toISOString().slice(0, 10);
    readingLog[today] = (readingLog[today] || 0) + 1;
    saveReadingLog();
    const todayEl = document.getElementById('stat-today');
    if (todayEl) todayEl.textContent = `${readingLog[today] || 0} today`;

    // XP: streak bonus
    store.addXp(50 * (data.current || 1), 'streak');
  }
}

// ═══════════════════════════════════════════
// XP HOOKS (new — for The Familiar)
// ═══════════════════════════════════════════
export function emitReadingTimeMinutes(minutes: number) {
  const capped = Math.min(minutes, 120); // cap 120/day
  store.addXp(capped, 'reading_time');
}

export function emitChapterRead(count = 1) {
  const xpPerChapter = 10 + Math.floor(Math.random() * 41); // 10-50
  store.addXp(xpPerChapter * count, 'chapter');
}

export function emitBookFinished() {
  const baseXp = 100 + Math.floor(Math.random() * 201); // 100-300
  store.addXp(baseXp, 'book_complete');
  store.addXp(50, 'streak'); // bonus
}

export function emitNewSourceAdded() {
  store.addXp(25, 'new_source');
}

export function emitNewGenre() {
  store.addXp(100, 'new_genre');
}

// ═══════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════
export function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function escHtml(s: string): string {
  return String(s || '').replace(/[&<>]/g, m =>
    m === '&' ? '&amp;' : m === '<' ? '&lt;' : '&gt;'
  );
}

export function formatDate(iso: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric'
  });
}

export function formatBytes(b: number): string {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return `${b.toFixed(1)} ${u[i]}`;
}

// ═══════════════════════════════════════════
// DOM UTILS
// ═══════════════════════════════════════════
export function safeSetHTML(el: HTMLElement | null, html: string) {
  if (el) el.innerHTML = DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

export function showToast(msg: string, type: 'success' | 'error' | 'info' = 'info', dur = 3000) {
  let c = document.getElementById('toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toast-container';
    document.body.appendChild(c);
  }

  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);

  setTimeout(() => {
    t.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => t.remove(), 300);
  }, dur);
}

export function announce(msg: string) {
  const el = document.getElementById('aria-live');
  if (el) el.textContent = msg;
}

// ═══════════════════════════════════════════
// THEME
// ═══════════════════════════════════════════
export function initTheme() {
  const saved = localStorage.getItem('ilib_theme');
  if (saved) document.documentElement.setAttribute('data-theme', saved);
  // Apply the full theme config from the store
  store.applyTheme();
}

export function toggleTheme() {
  const html = document.documentElement;
  const cur = html.getAttribute('data-theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('ilib_theme', next);
  // Sync with store
  store.setTheme({ mode: next as ThemeConfig['mode'] });
  return next;
}

// ═══════════════════════════════════════════
// INDEXEDDB FILE STORAGE
// ═══════════════════════════════════════════
const DB_NAME = 'ilib_files_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = e => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('files'))
        db.createObjectStore('files', { keyPath: 'id' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export async function saveFileBlob(id: string, blob: Blob) {
  const db = await openDB();
  const tx = db.transaction('files', 'readwrite');
  tx.objectStore('files').put({ id, blob });
  return new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function getFileBlob(id: string): Promise<Blob | null> {
  const db = await openDB();
  const tx = db.transaction('files', 'readonly');
  const req = tx.objectStore('files').get(id);
  return new Promise(res => {
    req.onsuccess = () => res(req.result?.blob || null);
    req.onerror = () => res(null);
  });
}

export async function deleteFileBlob(id: string) {
  const db = await openDB();
  const tx = db.transaction('files', 'readwrite');
  tx.objectStore('files').delete(id);
  return new Promise<void>(res => {
    tx.oncomplete = () => res();
  });
}

// ═══════════════════════════════════════════
// PERSISTENT STORAGE
// ═══════════════════════════════════════════
export async function initPersistentStorage() {
  if (!navigator.storage || !navigator.storage.persist) return;
  try {
    const isPersisted = await navigator.storage.persisted();
    if (isPersisted) return;
    const granted = await navigator.storage.persist();
    if (granted) {
      console.log('Persistent storage granted');
    }
  } catch (e) {
    console.warn('Persistent storage request failed:', e);
  }
}

export async function checkStorageEstimate() {
  if (!navigator.storage || !navigator.storage.estimate) return null;
  try {
    const estimate = await navigator.storage.estimate();
    const used = estimate.usage || 0;
    const quota = estimate.quota || 1;
    const pct = Math.round((used / quota) * 100);
    return { used, quota, percent: pct };
  } catch (e) { return null; }
}

// ═══════════════════════════════════════════
// PASSWORD PROTECTION
// ═══════════════════════════════════════════
export function getPasswordHash(): string | null {
  return localStorage.getItem('ilib_password');
}

export function getPasswordHint(): string | null {
  return localStorage.getItem('ilib_password_hint');
}

export async function hashPassword(pwd: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(pwd));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function setPassword(pwd: string, hint: string) {
  const hash = await hashPassword(pwd);
  localStorage.setItem('ilib_password', hash);
  if (hint) localStorage.setItem('ilib_password_hint', hint);
}

export async function verifyPassword(pwd: string): Promise<boolean> {
  const stored = getPasswordHash();
  if (!stored) return true;
  const hash = await hashPassword(pwd);
  return hash === stored;
}

export function removePassword() {
  localStorage.removeItem('ilib_password');
  localStorage.removeItem('ilib_password_hint');
}

export function hasPassword(): boolean {
  return !!getPasswordHash();
}

// ═══════════════════════════════════════════
// EXPORT / IMPORT
// ═══════════════════════════════════════════
export function exportLibrary(): string {
  return JSON.stringify({
    version: 4,
    exportedAt: new Date().toISOString(),
    library,
    readingLog,
    streak: getStreakData(),
    companion: JSON.parse(localStorage.getItem('ilib_companion') || '{}'),
    extensions: JSON.parse(localStorage.getItem('ilib_extensions') || '{}'),
    themeConfig: JSON.parse(localStorage.getItem('ilib_theme_config') || '{}'),
  }, null, 2);
}

export async function importLibrary(jsonStr: string): Promise<boolean> {
  try {
    const data = JSON.parse(jsonStr);
    if (data.library && Array.isArray(data.library)) {
      library = data.library;
      saveLibrary();
      if (data.readingLog) {
        readingLog = data.readingLog;
        saveReadingLog();
      }
      if (data.streak) {
        saveStreakData(data.streak);
      }
      if (data.companion) {
        localStorage.setItem('ilib_companion', JSON.stringify(data.companion));
      }
      if (data.extensions) {
        localStorage.setItem('ilib_extensions', JSON.stringify(data.extensions));
      }
      if (data.themeConfig) {
        localStorage.setItem('ilib_theme_config', JSON.stringify(data.themeConfig));
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ═══════════════════════════════════════════
// EXTERNAL SEARCH CONSENT
// ═══════════════════════════════════════════
export function getExternalSearchConsent(): boolean {
  return localStorage.getItem('ilib_external_search') === 'true';
}

export function setExternalSearchConsent(v: boolean) {
  localStorage.setItem('ilib_external_search', v ? 'true' : 'false');
}

// ═══════════════════════════════════════════
// AUTO-LOCK
// ═══════════════════════════════════════════
let autoLockTimer: number | null = null;
let autoLockMinutes = 15;

export function getAutoLockMinutes(): number {
  const v = localStorage.getItem('ilib_autolock');
  return v ? parseInt(v) : 15;
}

export function setAutoLockMinutes(mins: number) {
  autoLockMinutes = mins;
  localStorage.setItem('ilib_autolock', String(mins));
  resetAutoLock();
}

export function resetAutoLock() {
  if (autoLockTimer) clearTimeout(autoLockTimer);
  const mins = getAutoLockMinutes();
  if (mins > 0) {
    autoLockTimer = window.setTimeout(() => {
      if (hasPassword()) {
        document.getElementById('lock-screen')?.classList.remove('hidden');
      }
    }, mins * 60 * 1000);
  }
}

export function initAutoLock() {
  autoLockMinutes = getAutoLockMinutes();
  const events = ['mousedown', 'keydown', 'touchstart'];
  events.forEach(e => document.addEventListener(e, resetAutoLock, { passive: true }));
  resetAutoLock();
}

// ═══════════════════════════════════════════
// REFERENCE TO THEME CONFIG TYPE
// ═══════════════════════════════════════════
export type { ThemeConfig } from './store';
