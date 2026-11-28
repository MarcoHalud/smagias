const DATA_FILES = {
  spells: './data/spells.json',
  feats: './data/feats.json',
  'magic-items': './data/magic-items.json',
};

const cache = new Map();
let currentCategory = 'spells';

const statusEl = document.getElementById('status');
const listEl = document.getElementById('items-list');
const searchInput = document.getElementById('search-input');
const buttons = document.querySelectorAll('nav button[data-source]');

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

        const listMatch = trimmed.match(/^-\s+(.+)$/);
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

function createCard(item) {
  const article = document.createElement('article');
  article.className = 'card';

  const title = document.createElement('h2');
  title.textContent = item.name;
  article.appendChild(title);

  const subtitleText = item.subtitle ?? item.category;
  if (subtitleText) {
    const subtitle = document.createElement('p');
    subtitle.className = 'card-subtitle';
    subtitle.textContent = subtitleText;
    article.appendChild(subtitle);
  }

  const metaFields = [
    ['Casting Time', item.castingTime],
    ['Range', item.range],
    ['Components', item.components],
    ['Duration', item.duration],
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

function renderItems(items) {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = query
    ? items.filter((item) => {
        const haystack = [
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
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      })
    : items;

  statusEl.textContent =
    filtered.length === items.length
      ? `${items.length} registro(s) em ${currentCategory}.`
      : `${filtered.length} de ${items.length} registro(s) em ${currentCategory}.`;

  listEl.innerHTML = '';
  const fragment = document.createDocumentFragment();
  for (const item of filtered) {
    fragment.appendChild(createCard(item));
  }
  listEl.appendChild(fragment);
}

async function loadCategory(category) {
  currentCategory = category;
  const path = DATA_FILES[category];
  if (!path) return;

  if (cache.has(category)) {
    renderItems(cache.get(category));
    return;
  }

  statusEl.textContent = `Carregando ${category}...`;
  listEl.innerHTML = '';

  try {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const items = await response.json();
    cache.set(category, items);
    if (currentCategory === category) {
      renderItems(items);
    }
  } catch (error) {
    statusEl.textContent = `Erro ao carregar ${path}: ${error.message}`;
  }
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    for (const btn of buttons) {
      btn.classList.toggle('active', btn === button);
    }
    loadCategory(button.dataset.source);
  });
}

searchInput.addEventListener('input', () => {
  if (cache.has(currentCategory)) {
    renderItems(cache.get(currentCategory));
  }
});

loadCategory('spells');
