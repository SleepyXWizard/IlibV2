import { library, ILibItem, saveLibrary, markReadToday, escHtml, formatDate, formatBytes } from './lib';
import { openDetail } from './modals';

let currentFilter = 'all';
let searchQuery = '';
let currentSort = 'date-desc';
let ratingFilter = 'all';

const typeLabels: Record<string, string> = {
  book: 'Book', article: 'Article', pdf: 'PDF',
  video: 'Video', other: 'Other'
};

const typeIcons: Record<string, string> = {
  book: '📜', article: '📄', pdf: '📕', video: '🎬', other: '📦'
};

export function applyFiltersAndRender() {
  const items = [...library];
  let filtered = items.filter(i => {
    if (currentFilter === 'favorites') return i.favorite;
    if (currentFilter !== 'all') return i.type === currentFilter;
    return true;
  });

  if (ratingFilter !== 'all') {
    filtered = filtered.filter(i => (i.rating || 0) >= parseInt(ratingFilter));
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(i =>
      i.title.toLowerCase().includes(q) ||
      i.author.toLowerCase().includes(q) ||
      i.tags.some(t => t.toLowerCase().includes(q))
    );
  }

  filtered.sort((a, b) => {
    switch (currentSort) {
      case 'date-desc': return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
      case 'date-asc': return new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
      case 'title-asc': return a.title.localeCompare(b.title);
      case 'rating-desc': return (b.rating || 0) - (a.rating || 0);
      case 'progress-desc': return (b.progress || 0) - (a.progress || 0);
      default: return 0;
    }
  });

  const grid = document.getElementById('library-grid')!;
  const empty = document.getElementById('empty-state')!;

  updateReadingShelf();

  if (!filtered.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    updateStats();
    return;
  }

  empty.classList.add('hidden');
  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    frag.appendChild(createCard(item));
  }
  grid.replaceChildren(frag);
  updateStats();
}

function createCard(item: ILibItem): HTMLElement {
  const card = document.createElement('article');
  card.className = `card ${item.favorite ? 'is-fav' : ''}`;
  card.dataset.id = item.id;
  card.dataset.type = item.type;
  card.style.animation = 'cardIn 0.3s ease both';

  const stars = [1,2,3,4,5].map(i =>
    `<span class="${i <= item.rating ? 'lit' : ''}">★</span>`
  ).join('');

  const tags = (item.tags || []).slice(0, 3).map(t =>
    `<span class="tag">${escHtml(t)}</span>`
  ).join('');

  const pct = item.progress || 0;
  const fileBadge = item.fileName
    ? `<span class="tag mono">${formatBytes(item.fileSize || 0)}</span>` : '';
  const readBtn = item.hasFile
    ? `<button class="card-read-btn" data-read>▶ Read</button>` : '';

  let coverHtml: string;
  if (item.coverUrl) {
    coverHtml = `<div class="card-cover"><img src="${item.coverUrl}" alt="" loading="lazy"></div>`;
  } else {
    coverHtml = `<div class="card-cover placeholder"><span class="cover-initials">${getInitials(item.title)}</span></div>`;
  }

  card.innerHTML = `
    ${coverHtml}
    <div class="card-content">
      <div class="card-header">
        <div class="card-title">${escHtml(item.title)}</div>
        <button class="card-fav ${item.favorite ? 'active' : ''}" data-fav aria-label="${item.favorite ? 'Remove from favorites' : 'Add to favorites'}">
          ${item.favorite ? '★' : '☆'}
        </button>
      </div>
      ${item.author ? `<div class="card-author mono">${escHtml(item.author)}</div>` : ''}
      <div class="card-meta">
        <span class="card-type">${typeIcons[item.type] || '📦'} ${typeLabels[item.type] || item.type}</span>
        ${item.rating ? `<span class="card-stars">${stars}</span>` : ''}
        ${fileBadge}
        ${readBtn}
      </div>
      ${tags ? `<div class="card-tags">${tags}</div>` : ''}
      <div class="card-progress">
        <div class="progress-track">
          <div class="progress-fill ${pct === 100 ? 'complete' : ''}" style="width:${pct}%"></div>
        </div>
        <div class="card-progress-label">
          <span>${pct === 100 ? '✓ Complete' : 'Reading'}</span>
          <span class="mono">${pct}%</span>
        </div>
      </div>
      <div class="card-date mono">${formatDate(item.dateAdded)}</div>
    </div>
  `;

  card.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-fav]')) {
      e.stopPropagation();
      toggleFavorite(item.id);
      return;
    }
    if (target.closest('[data-read]')) {
      e.stopPropagation();
      import('./modals').then(m => m.openReader(item.id));
      return;
    }
    openDetail(item.id);
  });

  return card;
}

function getInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function toggleFavorite(id: string) {
  const item = library.find(i => i.id === id);
  if (item) {
    item.favorite = !item.favorite;
    saveLibrary();
    applyFiltersAndRender();
  }
}

function updateStats() {
  const total = library.length;
  const completed = library.filter(i => i.progress === 100).length;
  const favs = library.filter(i => i.favorite).length;
  const today = new Date().toISOString().slice(0, 10);

  const elTotal = document.getElementById('stat-total');
  const elRead = document.getElementById('stat-read');
  const elFav = document.getElementById('stat-fav');
  const elToday = document.getElementById('stat-today');

  if (elTotal) elTotal.textContent = total.toString();
  if (elRead) elRead.textContent = completed.toString();
  if (elFav) elFav.textContent = favs.toString();
  if (elToday) elToday.textContent = `${library.filter(i => i.lastRead === today).length} today`;

  const counts: Record<string, number> = {
    all: total, book: 0, article: 0, pdf: 0, video: 0, favorites: favs
  };
  library.forEach(i => { if (counts[i.type] !== undefined) counts[i.type]++; });

  document.querySelectorAll('.pill').forEach(pill => {
    const filter = (pill as HTMLElement).dataset.filter;
    if (!filter) return;
    const count = counts[filter];
    if (count !== undefined) {
      let badge = pill.querySelector('.pill-count') as HTMLElement;
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'pill-count mono';
        pill.appendChild(badge);
      }
      badge.textContent = ` ${count}`;
    }
  });
}

function updateReadingShelf() {
  const shelf = document.getElementById('reading-shelf');
  const shelfGrid = document.getElementById('shelf-grid');
  const shelfCount = document.getElementById('shelf-count');
  if (!shelf || !shelfGrid || !shelfCount) return;

  const reading = library.filter(i => i.progress > 0 && i.progress < 100).slice(0, 10);
  shelfCount.textContent = String(reading.length);

  if (reading.length === 0) {
    shelf.classList.add('hidden');
    return;
  }

  shelf.classList.remove('hidden');
  const frag = document.createDocumentFragment();

  for (const item of reading) {
    const mini = document.createElement('div');
    mini.className = 'mini-card';
    mini.dataset.id = item.id;

    let coverHtml: string;
    if (item.coverUrl) {
      coverHtml = `<img src="${item.coverUrl}" alt="">`;
    } else {
      coverHtml = `<div class="mini-cover-placeholder">${getInitials(item.title)}</div>`;
    }

    mini.innerHTML = `
      <div class="mini-cover">
        ${coverHtml}
        <div class="mini-progress-overlay">
          <div class="mini-progress-fill" style="width:${item.progress || 0}%"></div>
        </div>
      </div>
      <div class="mini-info">
        <div class="mini-title">${escHtml(item.title)}</div>
        <div class="mini-pct">${item.progress || 0}%</div>
      </div>
    `;

    mini.addEventListener('click', () => openDetail(item.id));
    frag.appendChild(mini);
  }

  shelfGrid.replaceChildren(frag);
}

export function initFiltersAndCards() {
  const sortSelect = document.getElementById('sort-select') as HTMLSelectElement;
  const ratingSelect = document.getElementById('rating-filter') as HTMLSelectElement;
  const searchInput = document.getElementById('search-input') as HTMLInputElement;

  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      currentSort = sortSelect.value;
      applyFiltersAndRender();
    });
  }

  if (ratingSelect) {
    ratingSelect.addEventListener('change', () => {
      ratingFilter = ratingSelect.value;
      applyFiltersAndRender();
    });
  }

  if (searchInput) {
    let timer: number;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        searchQuery = searchInput.value.trim();
        applyFiltersAndRender();
      }, 220);
    });
  }

  document.querySelectorAll('.pill').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = (btn as HTMLElement).dataset.filter || 'all';
      document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      applyFiltersAndRender();
    });
  });

  applyFiltersAndRender();
}
