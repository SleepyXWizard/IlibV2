import { library, readingLog } from './lib';
import { store, CompanionData } from './store';

// ═══════════════════════════════════════════
// THE FAMILIAR — Companion System
// ═══════════════════════════════════════════

const STAGE_SPRITES: Record<string, string> = {
  novice: '🧙',
  adept: '🧙‍♂️',
  scholar: '🧙‍♀️',
  sage: '👑',
  archon: '🐉',
};

const STAGE_TITLES: Record<string, string> = {
  novice: 'Novice',
  adept: 'Adept',
  scholar: 'Scholar',
  sage: 'Sage',
  archon: 'Archon',
};

const COSMETICS = [
  { id: 'glasses', name: 'Scholar Glasses', icon: '👓', unlock: () => totalPagesRead() >= 1000, desc: 'Read 1,000 pages' },
  { id: 'cloak', name: 'Hooded Cloak', icon: '🧥', unlock: () => currentStreak() >= 7, desc: '7-day streak' },
  { id: 'shapeshifter', name: 'Shapeshifter', icon: '🎭', unlock: () => uniqueGenres() >= 10, desc: '10 genres explored' },
  { id: 'throne', name: 'Bookshelf Throne', icon: '🪑', unlock: () => library.length >= 50, desc: '50 tomes collected' },
  { id: 'pet', name: 'Floating Pet', icon: '🦉', unlock: () => totalHoursRead() >= 100, desc: '100 hours read' },
  { id: 'compass', name: 'Explorer Compass', icon: '🧭', unlock: () => sourcesUsed() >= 5, desc: '5 sources used' },
  { id: 'sash', name: 'Marathon Sash', icon: '🎀', unlock: () => maxChapters() >= 500, desc: '500 chapter series' },
  { id: 'starlight', name: 'Starlight Aura', icon: '✨', unlock: () => lateNightReads() >= 10, desc: '10 midnight reads' },
];

// Helpers
function totalPagesRead(): number {
  return library.reduce((sum, i) => sum + (i.readingPosition || 0), 0);
}

function currentStreak(): number {
  try {
    const d = JSON.parse(localStorage.getItem('ilib_streak') || '{}');
    return d.current || 0;
  } catch { return 0; }
}

function uniqueGenres(): number {
  return new Set(library.flatMap(i => i.tags || [])).size;
}

function totalHoursRead(): number {
  const totalMinutes = store.companion.totalXp / 1; // rough estimate
  return Math.floor(totalMinutes / 60);
}

function sourcesUsed(): number {
  return new Set(library.map(i => i.sourceId).filter(Boolean)).size +
    library.filter(i => i.tags?.includes('gutenberg')).length +
    library.filter(i => i.tags?.includes('standardebooks')).length;
}

function maxChapters(): number {
  return library.reduce((max, i) => Math.max(max, i.chapterProgress?.length || 0), 0);
}

function lateNightReads(): number {
  // Simplified: count items added after 22:00
  return library.filter(i => {
    const d = new Date(i.dateAdded);
    return d.getHours() >= 22;
  }).length;
}

// ═══════════════════════════════════════════
// FAMILIAR UI
// ═══════════════════════════════════════════
export function initFamiliar() {
  const corner = document.getElementById('familiar-corner');
  if (!corner) return;

  // Opt-in check
  if (!store.companion.enabled && !localStorage.getItem('ilib_familiar_prompted')) {
    localStorage.setItem('ilib_familiar_prompted', 'true');
    showOptIn();
    return;
  }

  if (!store.companion.enabled) {
    corner.classList.add('hidden');
    return;
  }

  corner.classList.remove('hidden');
  renderFamiliarCorner();

  corner.addEventListener('click', openFamiliarRoom);

  // Listen for level up
  store.addEventListener('levelup', (e: Event) => {
    const detail = (e as CustomEvent).detail;
    showLevelUp(detail.level, detail.stage);
  });
}

function showOptIn() {
  const toast = document.createElement('div');
  toast.className = 'toast info';
  toast.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px">
      <span style="font-size:1.5rem">🧙</span>
      <div>
        <strong>A Familiar awaits you!</strong><br>
        <span style="font-size:0.8rem">A magical companion to track your journey.</span>
      </div>
      <button id="familiar-optin-yes" class="btn-primary" style="margin-left:auto;font-size:0.75rem">Accept</button>
      <button id="familiar-optin-no" class="btn-secondary" style="font-size:0.75rem">Decline</button>
    </div>
  `;
  document.getElementById('toast-container')?.appendChild(toast);

  document.getElementById('familiar-optin-yes')?.addEventListener('click', () => {
    store.setCompanion({ enabled: true });
    initFamiliar();
    toast.remove();
  });

  document.getElementById('familiar-optin-no')?.addEventListener('click', () => {
    store.setCompanion({ enabled: false });
    toast.remove();
  });
}

function renderFamiliarCorner() {
  const corner = document.getElementById('familiar-corner');
  if (!corner) return;

  const c = store.companion;
  const sprite = STAGE_SPRITES[c.stage] || STAGE_SPRITES.novice;

  corner.innerHTML = `
    <div class="familiar-sprite">
      <div class="sprite-body">${sprite}</div>
      <div class="sprite-level">Lv.${c.level}</div>
    </div>
  `;
}

// ═══════════════════════════════════════════
// FAMILIAR HOME ROOM
// ═══════════════════════════════════════════
function openFamiliarRoom() {
  const overlay = document.getElementById('familiar-room-overlay');
  if (!overlay) return;
  renderFamiliarRoom();
  overlay.classList.remove('hidden');
}

export function closeFamiliarRoom() {
  document.getElementById('familiar-room-overlay')?.classList.add('hidden');
}

function renderFamiliarRoom() {
  const body = document.getElementById('familiar-room-body');
  if (!body) return;

  const c = store.companion;
  const sprite = STAGE_SPRITES[c.stage] || STAGE_SPRITES.novice;
  const rank = STAGE_TITLES[c.stage] || 'Novice';
  const progress = store.levelProgress();

  // Calculate stats
  const completed = library.filter(i => i.progress === 100).length;
  const inProgress = library.filter(i => (i.progress || 0) > 0 && i.progress < 100).length;
  const totalPages = totalPagesRead();
  const streak = currentStreak();
  const genres = uniqueGenres();
  const totalChapters = library.reduce((sum, i) => sum + (i.chapterProgress?.length || 0), 0);
  const sources = sourcesUsed();

  body.innerHTML = `
    <!-- Stage -->
    <div class="familiar-stage">
      <div class="familiar-stage-sprite">${sprite}</div>
      <div class="familiar-info">
        <div class="familiar-name">${c.name}</div>
        <div class="familiar-rank">${rank} — Level ${c.level}</div>
        <div class="xp-bar-wrap">
          <div class="xp-bar-labels">
            <span>XP: ${c.xp}</span>
            <span>Next: ${store.xpToNextLevel()}</span>
          </div>
          <div class="xp-bar-track">
            <div class="xp-bar-fill" style="width:${progress}%"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="familiar-stats-grid">
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${c.totalXp}</div>
        <div class="familiar-stat-label">Wisdom Score</div>
      </div>
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${totalPages}</div>
        <div class="familiar-stat-label">Archive Depth</div>
      </div>
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${totalChapters}</div>
        <div class="familiar-stat-label">Quests Complete</div>
      </div>
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${library.length}</div>
        <div class="familiar-stat-label">Tomes Mastered</div>
      </div>
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${streak}</div>
        <div class="familiar-stat-label">Discipline Chain</div>
      </div>
      <div class="familiar-stat-card">
        <div class="familiar-stat-val">${genres}</div>
        <div class="familiar-stat-label">Schools of Knowledge</div>
      </div>
    </div>

    <!-- Cosmetics -->
    <div class="settings-section">
      <div class="settings-section-title">Wardrobe</div>
      <div class="cosmetics-grid">
        ${COSMETICS.map(cos => {
          const unlocked = cos.unlock();
          const equipped = c.equippedCosmetics[cos.id];
          return `
            <div class="cosmetic-item ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}" data-cosmetic="${cos.id}">
              <div class="cosmetic-icon">${unlocked ? cos.icon : '🔒'}</div>
              <div class="cosmetic-name">${cos.name}</div>
              ${!unlocked ? `<div style="font-size:0.6rem;color:var(--ink-faint)">${cos.desc}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Share Card -->
    <div class="settings-section">
      <div class="settings-section-title">Share Your Journey</div>
      <div class="share-card-preview" id="share-card">
        <div class="share-sprite">${sprite}</div>
        <div class="share-name">${c.name}</div>
        <div class="share-rank">${rank}</div>
        <div class="share-level">Lv.${c.level}</div>
        <div class="share-stats">
          <div class="share-stat">
            <div class="share-stat-val">${c.totalXp}</div>
            <div class="share-stat-label">Wisdom</div>
          </div>
          <div class="share-stat">
            <div class="share-stat-val">${library.length}</div>
            <div class="share-stat-label">Tomes</div>
          </div>
          <div class="share-stat">
            <div class="share-stat-val">${streak}</div>
            <div class="share-stat-label">Streak</div>
          </div>
        </div>
      </div>
      <div style="text-align:center;margin-top:12px">
        <button class="btn-primary" id="download-share-card">💾 Download Card</button>
      </div>
    </div>

    <!-- Settings -->
    <div class="settings-section">
      <div class="settings-section-title">Companion Settings</div>
      <div class="settings-row">
        <div>
          <label>Companion Name</label>
        </div>
        <input type="text" id="familiar-name-input" value="${c.name}" style="max-width:200px">
        <button class="btn-secondary" id="familiar-rename-btn">Rename</button>
      </div>
      <div class="settings-row">
        <div>
          <label>Show in Library</label>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" id="familiar-show-lib" ${c.enabled ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>
      <div class="settings-row" style="margin-top:12px">
        <button class="btn-danger" id="familiar-dismiss-btn">Dismiss Familiar</button>
      </div>
    </div>
  `;

  // Cosmetic click handlers
  document.querySelectorAll('.cosmetic-item:not(.locked)').forEach(el => {
    el.addEventListener('click', () => {
      const id = (el as HTMLElement).dataset.cosmetic!;
      const current = store.companion.equippedCosmetics[id];
      const updated = { ...store.companion.equippedCosmetics };
      if (current) {
        delete updated[id];
      } else {
        updated[id] = id;
      }
      store.setCompanion({ equippedCosmetics: updated });
      renderFamiliarRoom();
    });
  });

  // Share card download
  document.getElementById('download-share-card')?.addEventListener('click', () => {
    generateShareCard();
  });

  // Rename
  document.getElementById('familiar-rename-btn')?.addEventListener('click', () => {
    const input = document.getElementById('familiar-name-input') as HTMLInputElement;
    const name = input.value.trim();
    if (name) {
      store.setCompanion({ name });
      renderFamiliarRoom();
    }
  });

  // Show toggle
  document.getElementById('familiar-show-lib')?.addEventListener('change', (e) => {
    const enabled = (e.target as HTMLInputElement).checked;
    store.setCompanion({ enabled });
    renderFamiliarCorner();
  });

  // Dismiss
  document.getElementById('familiar-dismiss-btn')?.addEventListener('click', () => {
    if (confirm('Dismiss your Familiar? They will miss you.')) {
      store.setCompanion({ enabled: false });
      closeFamiliarRoom();
      initFamiliar();
    }
  });
}

function generateShareCard() {
  const card = document.getElementById('share-card');
  if (!card) return;

  // Use html2canvas approach with native canvas
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 800;
    canvas.height = 1000;

    // Background
    const gradient = ctx.createLinearGradient(0, 0, 800, 1000);
    gradient.addColorStop(0, '#141e36');
    gradient.addColorStop(1, '#0c1222');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 800, 1000);

    // Border
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 760, 960);

    // Inner glow
    ctx.shadowColor = 'rgba(212, 175, 55, 0.3)';
    ctx.shadowBlur = 40;
    ctx.strokeRect(30, 30, 740, 940);
    ctx.shadowBlur = 0;

    const c = store.companion;
    const sprite = STAGE_SPRITES[c.stage] || STAGE_SPRITES.novice;

    // Sprite
    ctx.font = '120px serif';
    ctx.textAlign = 'center';
    ctx.fillText(sprite, 400, 300);

    // Name
    ctx.fillStyle = '#e2d9f3';
    ctx.font = 'bold 48px Cinzel, serif';
    ctx.fillText(c.name, 400, 420);

    // Rank
    ctx.fillStyle = '#d4af37';
    ctx.font = '24px IBM Plex Mono, monospace';
    ctx.fillText((STAGE_TITLES[c.stage] || 'Novice').toUpperCase(), 400, 470);

    // Level
    ctx.font = 'bold 120px Cinzel, serif';
    ctx.fillStyle = '#d4af37';
    ctx.fillText(`Lv.${c.level}`, 400, 600);

    // Divider
    ctx.strokeStyle = 'rgba(212,175,55,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(200, 650);
    ctx.lineTo(600, 650);
    ctx.stroke();

    // Stats
    const stats = [
      { label: 'WISDOM', val: String(c.totalXp) },
      { label: 'TOMES', val: String(library.length) },
      { label: 'STREAK', val: String(currentStreak()) },
    ];

    stats.forEach((s, i) => {
      const x = 200 + i * 200;
      ctx.fillStyle = '#d4af37';
      ctx.font = 'bold 40px Cinzel, serif';
      ctx.fillText(s.val, x, 740);
      ctx.fillStyle = '#9b8ec4';
      ctx.font = '18px IBM Plex Mono, monospace';
      ctx.fillText(s.label, x, 775);
    });

    // Footer
    ctx.fillStyle = 'rgba(212,175,55,0.4)';
    ctx.font = '16px IBM Plex Mono, monospace';
    ctx.fillText('THE ARCANE ARCHIVE', 400, 940);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `arcane_familiar_${c.name.toLowerCase().replace(/\s+/g, '_')}_lv${c.level}.png`;
    a.click();
  } catch (e) {
    console.error('Share card generation failed:', e);
  }
}

// ═══════════════════════════════════════════
// LEVEL UP OVERLAY
// ═══════════════════════════════════════════
function showLevelUp(level: number, stage: string) {
  const overlay = document.createElement('div');
  overlay.className = 'levelup-overlay';
  overlay.innerHTML = `
    <div class="levelup-particles" id="levelup-particles"></div>
    <div class="levelup-content">
      <div class="levelup-title">LEVEL UP!</div>
      <div style="font-size:3rem;margin:16px 0">${STAGE_SPRITES[stage] || '🧙'}</div>
      <div class="levelup-sub">Reached Level ${level} — ${STAGE_TITLES[stage] || 'Novice'}</div>
    </div>
  `;
  document.body.appendChild(overlay);

  // Particles
  const container = overlay.querySelector('#levelup-particles') as HTMLElement;
  if (container) {
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div');
      p.className = 'levelup-particle';
      const angle = (Math.PI * 2 * i) / 30;
      const dist = 100 + Math.random() * 200;
      p.style.cssText = `
        left: 50%; top: 50%;
        --tx: ${Math.cos(angle) * dist}px;
        --ty: ${Math.sin(angle) * dist}px;
        animation-delay: ${Math.random() * 0.3}s;
      `;
      container.appendChild(p);
    }
  }

  overlay.addEventListener('click', () => overlay.remove());
  setTimeout(() => overlay.remove(), 4000);
}

export { showLevelUp };
