import './styles.scss';
import {
  loadLibrary, loadReadingLog, initStreak, initTheme,
  initPersistentStorage, initAutoLock, hasPassword, verifyPassword,
  showToast, resetAutoLock, runMigration
} from './lib';
import { store } from './store';
import { initFiltersAndCards } from './cards';
import { initAddEditModal, initDetailModal } from './modals';
import { initReader } from './reader';
import { initExternalSearch } from './external';
import { initSettings } from './settings';
import { initStats } from './stats';
import { initWorkshop } from './enhancements';
import { initGuild } from './extensions';
import { initFamiliar } from './familiar';

// ═══════════════════════════════════════════
// MAIN INITIALIZATION
// ═══════════════════════════════════════════
async function init() {
  // Run migration first
  runMigration();

  // Load data
  loadLibrary();
  loadReadingLog();
  initStreak();
  initTheme();
  initPersistentStorage();

  // Apply stored theme
  store.applyTheme();

  // Init modules
  initFiltersAndCards();
  initAddEditModal();
  initDetailModal();
  initReader();
  initExternalSearch();
  initSettings();
  initStats();
  initWorkshop();
  initGuild();
  initFamiliar();
  initLockScreen();
  initDragDrop();
  initKeyboardShortcuts();
  initMobileNav();
  initAutoLock();
  initWorkshopOverlay();
  initGuildOverlay();
  initFamiliarOverlays();

  console.log('🔮 The Arcane Archive v4 — ready');
}

init();

// ═══════════════════════════════════════════
// LOCK SCREEN
// ═══════════════════════════════════════════
function initLockScreen() {
  const lockScreen = document.getElementById('lock-screen');
  if (!lockScreen) return;

  if (hasPassword()) {
    lockScreen.classList.remove('hidden');
  } else {
    lockScreen.classList.add('hidden');
  }

  document.getElementById('lock-unlock')?.addEventListener('click', async () => {
    const pwdInput = document.getElementById('lock-password') as HTMLInputElement;
    const hintEl = document.getElementById('lock-hint');
    const pwd = pwdInput.value;

    if (await verifyPassword(pwd)) {
      lockScreen!.classList.add('hidden');
      pwdInput.value = '';
      if (hintEl) hintEl.textContent = '';
      resetAutoLock();
    } else {
      if (hintEl) hintEl.textContent = 'The seal rejects your offering';
      pwdInput.style.borderColor = 'var(--danger)';
      setTimeout(() => {
        pwdInput.style.borderColor = '';
      }, 1000);
    }
  });

  document.getElementById('lock-password')?.addEventListener('keypress', async (e) => {
    if (e.key === 'Enter') {
      document.getElementById('lock-unlock')?.click();
    }
  });
}

// ═══════════════════════════════════════════
// DRAG & DROP
// ═══════════════════════════════════════════
function initDragDrop() {
  const dropZone = document.getElementById('drop-zone');
  const dropOverlay = document.getElementById('drop-overlay');
  if (!dropZone || !dropOverlay) return;

  let dragCounter = 0;

  document.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    if (e.dataTransfer?.types.includes('Files')) {
      dropOverlay.classList.remove('hidden');
    }
  });

  document.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter === 0) {
      dropOverlay.classList.add('hidden');
    }
  });

  document.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  document.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.classList.add('hidden');

    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    import('./modals').then(m => m.openAddModal());

    if (files.length === 1) {
      showToast(`Dropped: ${files[0].name}. Use the Add button to inscribe it.`, 'info', 4000);
    } else {
      showToast(`${files.length} files dropped. Inscribe them one at a time.`, 'info', 4000);
    }
  });
}

// ═══════════════════════════════════════════
// KEYBOARD SHORTCUTS
// ═══════════════════════════════════════════
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Cmd+K / Ctrl+K → focus search
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      document.getElementById('search-input')?.focus();
    }

    // N → add new (when no modals open)
    if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const anyModalOpen = document.querySelectorAll('.modal-overlay:not(.hidden)').length > 0;
      const searchFocused = document.activeElement?.id === 'search-input';
      if (!anyModalOpen && !searchFocused) {
        e.preventDefault();
        import('./modals').then(m => m.openAddModal());
      }
    }

    // Escape → close modals
    if (e.key === 'Escape') {
      const lockScreen = document.getElementById('lock-screen');
      if (lockScreen && !lockScreen.classList.contains('hidden')) return;

      const reader = document.getElementById('reader-overlay');
      if (reader && !reader.classList.contains('hidden')) {
        import('./modals').then(m => m.closeReader());
        return;
      }

      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(el => {
        el.classList.add('hidden');
      });
    }

    // Cmd, / Ctrl+, → settings
    if ((e.metaKey || e.ctrlKey) && e.key === ',') {
      e.preventDefault();
      document.getElementById('settings-btn')?.click();
    }
  });
}

// ═══════════════════════════════════════════
// MOBILE NAV
// ═══════════════════════════════════════════
function initMobileNav() {
  const bottomNav = document.getElementById('bottom-nav');
  if (!bottomNav) return;

  bottomNav.querySelectorAll('button[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = (btn as HTMLElement).dataset.view;

      bottomNav.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      switch (view) {
        case 'library':
          window.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        case 'updates':
          window.scrollTo({ top: 0, behavior: 'smooth' });
          showToast('Updates — check the Active Quests shelf', 'info');
          break;
        case 'history':
          document.getElementById('stats-btn')?.click();
          break;
        case 'browse':
          document.getElementById('external-search-btn')?.click();
          break;
        case 'more':
          document.getElementById('settings-btn')?.click();
          break;
      }
    });
  });
}

// ═══════════════════════════════════════════
// OVERLAY INIT
// ═══════════════════════════════════════════
function initWorkshopOverlay() {
  const overlay = document.getElementById('workshop-overlay');
  if (!overlay) return;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      import('./enhancements').then(m => m.closeWorkshop());
    }
  });
}

function initGuildOverlay() {
  const overlay = document.getElementById('guild-overlay');
  if (!overlay) return;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      import('./extensions').then(m => m.closeGuild());
    }
  });
}

function initFamiliarOverlays() {
  const room = document.getElementById('familiar-room-overlay');
  if (!room) return;

  document.getElementById('close-familiar-room')?.addEventListener('click', () => {
    import('./familiar').then(m => m.closeFamiliarRoom());
  });
}
