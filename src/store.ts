// ═══════════════════════════════════════════
// REACTIVE STORE — Central State Hub
// EventTarget-based, ~80 lines core
// Manages: theme config, companion data, extensions
// ═══════════════════════════════════════════

// ── Types ──
export interface ThemeConfig {
  preset: 'arcane' | 'steam' | 'forest' | 'neon' | 'royal' | 'void';
  mode: 'dark' | 'light' | 'amoled';
  primaryColor: string;
  secondaryColor: string;
  bgTexture: 'none' | 'parchment' | 'runes' | 'stars';
  fontDisplay: string;
  fontScale: number;
  gridDensity: 'compact' | 'comfortable' | 'cover-only';
  navStyle: 'bottom' | 'side-rail' | 'floating-orbs' | 'gesture';
  cardFrame: 'rounded' | 'sharp' | 'parchment' | 'holographic';
  animSpeed: number;
}

export interface CompanionData {
  enabled: boolean;
  name: string;
  level: number;
  xp: number;
  totalXp: number;
  stage: 'novice' | 'adept' | 'scholar' | 'sage' | 'archon';
  cosmetics: string[];
  equippedCosmetics: Record<string, string>;
  position: { x: string; y: string };
  size: number;
}

export interface ExtensionManifest {
  name: string;
  baseUrl: string;
  searchEndpoint: string;
  chapterListParser: string;
  imageScraperRules?: string;
  version: string;
  language: string;
  categorySupport: string[];
  loginRequired: boolean;
}

export interface Extension {
  id: string;
  manifest: ExtensionManifest;
  active: boolean;
  installedAt: string;
  lastSync: string | null;
  reliability: number; // 0-100
  blacklisted: boolean;
  url: string;
}

export interface ExtensionState {
  extensions: Extension[];
  consent: boolean;
}

// ── Store ──
class ArcaneStore extends EventTarget {
  theme: ThemeConfig;
  companion: CompanionData;
  extensions: ExtensionState;

  constructor() {
    super();
    this.theme = this.loadTheme();
    this.companion = this.loadCompanion();
    this.extensions = this.loadExtensions();
  }

  // ── Theme ──
  private loadTheme(): ThemeConfig {
    const raw = localStorage.getItem('ilib_theme_config');
    const defaults: ThemeConfig = {
      preset: 'arcane', mode: 'dark', primaryColor: '#d4af37',
      secondaryColor: '#1e3a5f', bgTexture: 'none',
      fontDisplay: 'Cinzel', fontScale: 1,
      gridDensity: 'comfortable', navStyle: 'bottom',
      cardFrame: 'rounded', animSpeed: 1,
    };
    if (!raw) return defaults;
    try { return { ...defaults, ...JSON.parse(raw) }; } catch { return defaults; }
  }

  setTheme(partial: Partial<ThemeConfig>) {
    this.theme = { ...this.theme, ...partial };
    this.persistTheme();
    this.applyTheme();
    this.dispatchEvent(new CustomEvent('themechange', { detail: this.theme }));
  }

  persistTheme() {
    localStorage.setItem('ilib_theme_config', JSON.stringify(this.theme));
  }

  applyTheme() {
    const html = document.documentElement;
    const t = this.theme;
    html.setAttribute('data-preset', t.preset === 'arcane' ? '' : t.preset);
    html.setAttribute('data-theme', t.mode);
    html.setAttribute('data-bg-texture', t.bgTexture);
    html.setAttribute('data-grid-density', t.gridDensity);
    html.setAttribute('data-card-frame', t.cardFrame);
    html.style.setProperty('--anim-speed', String(t.animSpeed));
    html.style.setProperty('--font-display', t.fontDisplay === 'Press Start 2P' ? "'Press Start 2P', monospace" : `'${t.fontDisplay}', Georgia, serif`);
    html.style.setProperty('--arcane-accent', t.primaryColor);
    html.style.setProperty('--mana-bar-fill', t.primaryColor);
    document.body.style.fontSize = `${t.fontScale * 100}%`;
  }

  // ── Companion ──
  private loadCompanion(): CompanionData {
    const raw = localStorage.getItem('ilib_companion');
    const defaults: CompanionData = {
      enabled: false, name: 'Mimir', level: 1, xp: 0, totalXp: 0,
      stage: 'novice', cosmetics: [], equippedCosmetics: {},
      position: { x: '20px', y: 'auto' }, size: 1,
    };
    if (!raw) return defaults;
    try { return { ...defaults, ...JSON.parse(raw) }; } catch { return defaults; }
  }

  setCompanion(partial: Partial<CompanionData>) {
    this.companion = { ...this.companion, ...partial };
    this.persistCompanion();
    this.dispatchEvent(new CustomEvent('companionchange', { detail: this.companion }));
  }

  persistCompanion() {
    localStorage.setItem('ilib_companion', JSON.stringify(this.companion));
  }

  // XP helpers
  addXp(amount: number, reason?: string) {
    const c = this.companion;
    if (!c.enabled) return;
    const newXp = c.xp + amount;
    const nextLevelXp = this.xpForLevel(c.level + 1);
    let newLevel = c.level;
    let remainingXp = newXp;
    let leveledUp = false;

    while (remainingXp >= this.xpForLevel(newLevel + 1)) {
      remainingXp -= this.xpForLevel(newLevel + 1);
      newLevel++;
      leveledUp = true;
    }

    const newStage = this.levelToStage(newLevel);
    this.setCompanion({
      xp: remainingXp,
      level: newLevel,
      totalXp: c.totalXp + amount,
      stage: newStage,
    });

    if (leveledUp) {
      this.dispatchEvent(new CustomEvent('levelup', { detail: { level: newLevel, stage: newStage, reason } }));
    }
  }

  xpForLevel(level: number): number {
    // Soft exponential: L1->2=100, L10->11=1000, L50->51=10000
    if (level <= 1) return 0;
    return Math.floor(100 * Math.pow(level - 1, 1.5));
  }

  xpToNextLevel(): number {
    return this.xpForLevel(this.companion.level + 1) - this.companion.xp;
  }

  levelProgress(): number {
    const needed = this.xpForLevel(this.companion.level + 1);
    if (needed === 0) return 100;
    return Math.round((this.companion.xp / needed) * 100);
  }

  levelToStage(level: number): CompanionData['stage'] {
    if (level >= 100) return 'archon';
    if (level >= 51) return 'sage';
    if (level >= 26) return 'scholar';
    if (level >= 11) return 'adept';
    return 'novice';
  }

  // ── Extensions ──
  private loadExtensions(): ExtensionState {
    const raw = localStorage.getItem('ilib_extensions');
    const defaults: ExtensionState = { extensions: [], consent: false };
    if (!raw) return defaults;
    try { return { ...defaults, ...JSON.parse(raw) }; } catch { return defaults; }
  }

  setExtensions(partial: Partial<ExtensionState>) {
    this.extensions = { ...this.extensions, ...partial };
    this.persistExtensions();
    this.dispatchEvent(new CustomEvent('extensionschange', { detail: this.extensions }));
  }

  persistExtensions() {
    localStorage.setItem('ilib_extensions', JSON.stringify(this.extensions));
  }

  addExtension(ext: Extension) {
    this.extensions.extensions.push(ext);
    this.persistExtensions();
    this.dispatchEvent(new CustomEvent('extensionschange', { detail: this.extensions }));
  }

  toggleExtension(id: string) {
    const e = this.extensions.extensions.find(x => x.id === id);
    if (e) { e.active = !e.active; this.persistExtensions(); this.dispatchEvent(new CustomEvent('extensionschange', { detail: this.extensions })); }
  }

  blacklistExtension(id: string) {
    const e = this.extensions.extensions.find(x => x.id === id);
    if (e) { e.blacklisted = true; e.active = false; this.persistExtensions(); this.dispatchEvent(new CustomEvent('extensionschange', { detail: this.extensions })); }
  }
}

export const store = new ArcaneStore();
