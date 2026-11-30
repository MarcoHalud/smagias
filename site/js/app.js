const CATEGORIES = [
  'spells',
  'feats',
  'magic-items',
  'classes',
  'equipment',
  'character-creation',
  'character-origins',
  'playing-the-game',
  'rules-glossary',
  'gameplay-toolbox',
  'animals',
  'monsters',
  'monsters-a-z',
];

const DATA_FILES = {
  en: Object.fromEntries(CATEGORIES.map((cat) => [cat, `./data/${cat}.json`])),
  'pt-br': Object.fromEntries(CATEGORIES.map((cat) => [cat, `./data/${cat}.pt-br.json`])),
};

const I18N = {
  en: {
    htmlLang: 'en',
    categories: {
      spells: 'Spells',
      feats: 'Feats',
      'magic-items': 'Magic Items',
      classes: 'Classes',
      equipment: 'Equipment',
      'character-creation': 'Character Creation',
      'character-origins': 'Character Origins',
      'playing-the-game': 'Playing the Game',
      'rules-glossary': 'Rules Glossary',
      'gameplay-toolbox': 'Gameplay Toolbox',
      animals: 'Animals',
      monsters: 'Monsters',
      'monsters-a-z': 'Monsters A–Z',
      search: 'Search All',
      favorites: 'Favorites',
    },
    searchPlaceholder: 'Filter by name, school, class, or text...',
    loading: (cat) => `Loading ${cat}...`,
    countAll: (total, cat) => `${total} record(s) in ${cat}.`,
    countFiltered: (shown, total, cat) => `${shown} of ${total} record(s) in ${cat}.`,
    searchPrompt: 'Type a term above to search across all categories.',
    searchResults: (shown, total, query) => `${shown} result(s) for "${query}" across ${total} total records.`,
    prevMatch: 'Previous match (Shift+Enter)',
    nextMatch: 'Next match (Enter)',
    emptyFavorites: 'No favorite items yet. Click ☆ on any spell, feat, or magic item to save it.',
    addFavorite: 'Add to favorites',
    removeFavorite: 'Remove from favorites',
    error: (path, msg) => `Error loading ${path}: ${msg}`,
    meta: {
      castingTime: 'Casting Time',
      range: 'Range',
      components: 'Components',
      duration: 'Duration',
    },
  },
  'pt-br': {
    htmlLang: 'pt-BR',
    categories: {
      spells: 'Magias',
      feats: 'Talentos',
      'magic-items': 'Itens Mágicos',
      classes: 'Classes',
      equipment: 'Equipamento',
      'character-creation': 'Criação de Personagem',
      'character-origins': 'Origens de Personagem',
      'playing-the-game': 'Jogando o Jogo',
      'rules-glossary': 'Glossário de Regras',
      'gameplay-toolbox': 'Caixa de Ferramentas',
      animals: 'Animais',
      monsters: 'Monstros',
      'monsters-a-z': 'Monstros A–Z',
      search: 'Busca Geral',
      favorites: 'Favoritos',
    },
    searchPlaceholder: 'Filtrar por nome, escola, classe ou texto...',
    loading: (cat) => `Carregando ${cat}...`,
    countAll: (total, cat) => `${total} registro(s) em ${cat}.`,
    countFiltered: (shown, total, cat) => `${shown} de ${total} registro(s) em ${cat}.`,
    searchPrompt: 'Digite um termo acima para buscar em todas as categorias.',
    searchResults: (shown, total, query) => `${shown} resultado(s) para "${query}" em ${total} registros.`,
    prevMatch: 'Ocorrência anterior (Shift+Enter)',
    nextMatch: 'Próxima ocorrência (Enter)',
    emptyFavorites: 'Nenhum item favoritado ainda. Clique em ☆ em qualquer magia, talento ou item mágico para salvar.',
    addFavorite: 'Adicionar aos favoritos',
    removeFavorite: 'Remover dos favoritos',
    error: (path, msg) => `Erro ao carregar ${path}: ${msg}`,
    meta: {
      castingTime: 'Tempo de Conjuração',
      range: 'Alcance',
      components: 'Componentes',
      duration: 'Duração',
    },
  },
};

const LANG_STORAGE_KEY = 'smagias-lang';
const FAVORITES_STORAGE_KEY = 'smagias-favorites';

const urlLang = new URLSearchParams(window.location.search).get('lang');
const storedLang = localStorage.getItem(LANG_STORAGE_KEY);
let currentLang = DATA_FILES[urlLang] ? urlLang : DATA_FILES[storedLang] ? storedLang : 'pt-br';
let currentCategory = 'spells';

const cache = new Map();
const favorites = loadFavorites();
let searchHits = [];
let currentHitIndex = -1;

const statusEl = document.getElementById('status');
const listEl = document.getElementById('items-list');
const searchInput = document.getElementById('search-input');
const searchNavEl = document.getElementById('search-nav');
const hitCounterEl = document.getElementById('hit-counter');
const prevHitBtn = document.getElementById('prev-hit');
const nextHitBtn = document.getElementById('next-hit');
const categoryButtons = document.querySelectorAll('nav button[data-source]');
const langButtons = document.querySelectorAll('.lang-switch button[data-lang]');

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveFavorites() {
  localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
}

function makeFavoriteId(category, index) {
  return `${category}:${index}`;
}

function toggleFavorite(category, index) {
  const id = makeFavoriteId(category, index);
  if (favorites.has(id)) {
    favorites.delete(id);
  } else {
    favorites.add(id);
  }
  saveFavorites();
  applyLanguageUI();
  if (currentCategory === 'favorites') {
    loadAllCategoriesView(currentLang, 'favorites');
  }
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatInline(text) {
  let html = escapeHtml(text);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[^\\])_(.+?)_/g, '$1<em>$2</em>');
  return html;
}

function renderDescription(markdown) {
  if (!markdown) return '';

  const blocks = [];
  const tableRegex = /<table>[\s\S]*?<\/table>/gi;
  let lastIndex = 0;

  for (const match of markdown.matchAll(tableRegex)) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'md', content: markdown.slice(lastIndex, match.index) });
    }
    blocks.push({ type: 'html', content: match[0] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < markdown.length) {
    blocks.push({ type: 'md', content: markdown.slice(lastIndex) });
  }

  return blocks
    .map((block) => {
      if (block.type === 'html') {
        return block.content;
      }

      const lines = block.content.split(/\r?\n/);
      const out = [];
      let inList = false;
      let paragraph = [];

      const flushParagraph = () => {
        if (paragraph.length > 0) {
          out.push(`<p>${formatInline(paragraph.join(' '))}</p>`);
          paragraph = [];
        }
      };

      const closeList = () => {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
      };

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          flushParagraph();
          closeList();
          continue;
        }

        const headingMatch = trimmed.match(/^(#{2,5})\s+(.+)$/);
        if (headingMatch) {
          flushParagraph();
          closeList();
          const level = Math.min(headingMatch[1].length + 1, 6);
          out.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
          continue;
        }

        const listMatch = trimmed.match(/^(?:-|•)\s+(.+)$/);
        if (listMatch) {
          flushParagraph();
          if (!inList) {
            out.push('<ul>');
            inList = true;
          }
          out.push(`<li>${formatInline(listMatch[1])}</li>`);
          continue;
        }

        closeList();
        paragraph.push(trimmed);
      }

      flushParagraph();
      closeList();
      return out.join('');
    })
    .join('');
}

function createCard(item, category, index, showCategoryBadge = false) {
  const strings = I18N[currentLang];
  const article = document.createElement('article');
  article.className = 'card';

  const header = document.createElement('div');
  header.className = 'card-header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'card-title-group';

  const title = document.createElement('h2');
  title.textContent = item.name;
  titleGroup.appendChild(title);

  if (showCategoryBadge) {
    const badge = document.createElement('span');
    badge.className = 'card-badge';
    badge.textContent = strings.categories[category] ?? category;
    titleGroup.appendChild(badge);
  }

  const isFav = favorites.has(makeFavoriteId(category, index));
  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'fav-btn';
  favBtn.setAttribute('aria-pressed', String(isFav));
  favBtn.setAttribute('aria-label', isFav ? strings.removeFavorite : strings.addFavorite);
  favBtn.title = isFav ? strings.removeFavorite : strings.addFavorite;
  favBtn.textContent = isFav ? '★' : '☆';
  favBtn.addEventListener('click', () => {
    toggleFavorite(category, index);
    if (currentCategory !== 'favorites') {
      const active = favorites.has(makeFavoriteId(category, index));
      favBtn.setAttribute('aria-pressed', String(active));
      favBtn.setAttribute('aria-label', active ? strings.removeFavorite : strings.addFavorite);
      favBtn.title = active ? strings.removeFavorite : strings.addFavorite;
      favBtn.textContent = active ? '★' : '☆';
    }
  });

  header.appendChild(titleGroup);
  header.appendChild(favBtn);
  article.appendChild(header);

  const subtitleText = item.subtitle ?? item.category;
  if (subtitleText) {
    const subtitle = document.createElement('p');
    subtitle.className = 'card-subtitle';
    subtitle.textContent = subtitleText;
    article.appendChild(subtitle);
  }

  const metaLabels = strings.meta;
  const metaFields = [
    [metaLabels.castingTime, item.castingTime],
    [metaLabels.range, item.range],
    [metaLabels.components, item.components],
    [metaLabels.duration, item.duration],
  ].filter(([, value]) => Boolean(value));

  if (metaFields.length > 0) {
    const meta = document.createElement('div');
    meta.className = 'spell-meta';
    for (const [label, value] of metaFields) {
      const p = document.createElement('p');
      p.innerHTML = `<strong>${label}:</strong> ${escapeHtml(value)}`;
      meta.appendChild(p);
    }
    article.appendChild(meta);
  }

  if (item.description) {
    const desc = document.createElement('div');
    desc.className = 'card-description';
    desc.innerHTML = renderDescription(item.description);
    article.appendChild(desc);
  }

  return article;
}

function applyLanguageUI() {
  const strings = I18N[currentLang];
  document.documentElement.lang = strings.htmlLang;
  searchInput.placeholder = strings.searchPlaceholder;
  prevHitBtn.title = strings.prevMatch;
  prevHitBtn.setAttribute('aria-label', strings.prevMatch);
  nextHitBtn.title = strings.nextMatch;
  nextHitBtn.setAttribute('aria-label', strings.nextMatch);

  for (const btn of categoryButtons) {
    const source = btn.dataset.source;
    const label = strings.categories[source] ?? source;
    btn.textContent = source === 'favorites' ? `${label} (${favorites.size})` : label;
  }

  for (const btn of langButtons) {
    const isActive = btn.dataset.lang === currentLang;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  }
}

function normalizeText(text) {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getMatchPriority(item, query) {
  const name = normalizeText(item.name);
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (name.includes(query)) return 2;
  return 3;
}

function highlightMatches(container, query) {
  searchHits = [];
  currentHitIndex = -1;

  if (!query) {
    searchNavEl.hidden = true;
    hitCounterEl.textContent = '0 / 0';
    return;
  }

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('button, mark')) continue;
    if (node.nodeValue && normalizeText(node.nodeValue).includes(query)) {
      textNodes.push(node);
    }
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue;
    const normChars = [];
    const indexMap = [];

    for (let i = 0; i < raw.length; i += 1) {
      const stripped = raw[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (const ch of stripped) {
        normChars.push(ch);
        indexMap.push(i);
      }
    }

    const normText = normChars.join('');
    const ranges = [];
    let pos = 0;
    while ((pos = normText.indexOf(query, pos)) !== -1) {
      const start = indexMap[pos];
      const lastNormIdx = pos + query.length - 1;
      let end = indexMap[lastNormIdx] + 1;
      while (end < raw.length && /[\u0300-\u036f]/.test(raw[end].normalize('NFD'))) {
        if (raw[end].normalize('NFD').replace(/[\u0300-\u036f]/g, '') === '') {
          end += 1;
        } else {
          break;
        }
      }
      ranges.push([start, end]);
      pos += query.length;
    }

    if (ranges.length === 0) continue;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start > cursor) {
        frag.appendChild(document.createTextNode(raw.slice(cursor, start)));
      }
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      mark.textContent = raw.slice(start, end);
      frag.appendChild(mark);
      searchHits.push(mark);
      cursor = end;
    }
    if (cursor < raw.length) {
      frag.appendChild(document.createTextNode(raw.slice(cursor)));
    }
    textNode.parentNode.replaceChild(frag, textNode);
  }

  searchNavEl.hidden = searchHits.length === 0;
  if (searchHits.length > 0) {
    setActiveHit(0, false);
  } else {
    hitCounterEl.textContent = '0 / 0';
  }
}

function setActiveHit(nextIndex, scroll = true) {
  if (searchHits.length === 0) return;

  if (currentHitIndex >= 0 && searchHits[currentHitIndex]) {
    searchHits[currentHitIndex].classList.remove('current-hit');
  }

  currentHitIndex = ((nextIndex % searchHits.length) + searchHits.length) % searchHits.length;
  const activeHit = searchHits[currentHitIndex];
  activeHit.classList.add('current-hit');
  hitCounterEl.textContent = `${currentHitIndex + 1} / ${searchHits.length}`;

  if (scroll) {
    activeHit.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderEntries(entries, showCategoryBadge = false) {
  const strings = I18N[currentLang];
  const categoryLabel = strings.categories[currentCategory] ?? currentCategory;
  const rawQuery = searchInput.value.trim();
  const query = normalizeText(rawQuery);
  const filtered = query
    ? entries
        .filter(({ item }) => {
          const haystack = normalizeText(
            [
              item.name,
              item.subtitle,
              item.category,
              item.castingTime,
              item.range,
              item.components,
              item.duration,
              item.description,
            ]
              .filter(Boolean)
              .join(' '),
          );
          return haystack.includes(query);
        })
        .sort((a, b) => getMatchPriority(a.item, query) - getMatchPriority(b.item, query))
    : entries;

  if (currentCategory === 'favorites' && entries.length === 0) {
    statusEl.textContent = strings.emptyFavorites;
  } else if (currentCategory === 'search' && !query) {
    statusEl.textContent = strings.searchPrompt;
    listEl.innerHTML = '';
    highlightMatches(listEl, '');
    return;
  } else if (currentCategory === 'search') {
    statusEl.textContent = strings.searchResults(filtered.length, entries.length, searchInput.value.trim());
  } else {
    statusEl.textContent =
      filtered.length === entries.length
        ? strings.countAll(entries.length, categoryLabel)
        : strings.countFiltered(filtered.length, entries.length, categoryLabel);
  }

  listEl.innerHTML = '';
  const fragment = document.createDocumentFragment();
  for (const { item, category, index } of filtered) {
    fragment.appendChild(createCard(item, category, index, showCategoryBadge));
  }
  listEl.appendChild(fragment);
  highlightMatches(listEl, query);
}

async function fetchCategoryItems(lang, category) {
  const cacheKey = `${lang}:${category}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const path = DATA_FILES[lang]?.[category];
  if (!path) return [];

  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`${path} (HTTP ${response.status})`);
  }

  const items = await response.json();
  cache.set(cacheKey, items);
  return items;
}

async function loadAllCategoriesView(lang, mode) {
  const strings = I18N[lang];
  statusEl.textContent = strings.loading(strings.categories[mode]);
  listEl.innerHTML = '';

  try {
    const datasets = await Promise.all(
      CATEGORIES.map(async (cat) => ({
        category: cat,
        items: await fetchCategoryItems(lang, cat),
      })),
    );

    if (currentLang !== lang || currentCategory !== mode) return;

    const entries = [];
    for (const { category, items } of datasets) {
      items.forEach((item, index) => {
        if (mode === 'search' || favorites.has(makeFavoriteId(category, index))) {
          entries.push({ item, category, index });
        }
      });
    }

    renderEntries(entries, true);
  } catch (error) {
    statusEl.textContent = strings.error(mode, error.message);
  }
}

async function loadData(lang = currentLang, category = currentCategory) {
  currentLang = lang;
  currentCategory = category;
  applyLanguageUI();

  if (category === 'favorites' || category === 'search') {
    await loadAllCategoriesView(lang, category);
    if (category === 'search') {
      searchInput.focus();
    }
    return;
  }

  const strings = I18N[lang];
  const categoryLabel = strings.categories[category] ?? category;
  const cacheKey = `${lang}:${category}`;

  if (cache.has(cacheKey)) {
    const entries = cache.get(cacheKey).map((item, index) => ({ item, category, index }));
    renderEntries(entries, false);
    return;
  }

  statusEl.textContent = strings.loading(categoryLabel);
  listEl.innerHTML = '';

  try {
    const items = await fetchCategoryItems(lang, category);
    if (currentLang === lang && currentCategory === category) {
      const entries = items.map((item, index) => ({ item, category, index }));
      renderEntries(entries, false);
    }
  } catch (error) {
    statusEl.textContent = strings.error(DATA_FILES[lang]?.[category] ?? category, error.message);
  }
}

for (const button of categoryButtons) {
  button.addEventListener('click', () => {
    for (const btn of categoryButtons) {
      btn.classList.toggle('active', btn === button);
    }
    loadData(currentLang, button.dataset.source);
  });
}

for (const button of langButtons) {
  button.addEventListener('click', () => {
    const nextLang = button.dataset.lang;
    if (!DATA_FILES[nextLang] || nextLang === currentLang) return;
    localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    loadData(nextLang, currentCategory);
  });
}

searchInput.addEventListener('input', () => {
  if (currentCategory === 'favorites' || currentCategory === 'search') {
    loadAllCategoriesView(currentLang, currentCategory);
    return;
  }
  const cacheKey = `${currentLang}:${currentCategory}`;
  if (cache.has(cacheKey)) {
    const entries = cache.get(cacheKey).map((item, index) => ({ item, category: currentCategory, index }));
    renderEntries(entries, false);
  }
});

searchInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || searchHits.length === 0) return;
  event.preventDefault();
  setActiveHit(currentHitIndex + (event.shiftKey ? -1 : 1));
});

prevHitBtn.addEventListener('click', () => {
  setActiveHit(currentHitIndex - 1);
});

nextHitBtn.addEventListener('click', () => {
  setActiveHit(currentHitIndex + 1);
});

loadData(currentLang, currentCategory);
