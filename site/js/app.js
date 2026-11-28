const DATA_FILES = {
  spells: './data/spells.json',
  feats: './data/feats.json',
  'magic-items': './data/magic-items.json',
};

const statusEl = document.getElementById('status');
const listEl = document.getElementById('items-list');
const buttons = document.querySelectorAll('nav button[data-source]');

async function loadCategory(category) {
  const path = DATA_FILES[category];
  if (!path) return;

  statusEl.textContent = `Carregando ${category}...`;
  listEl.innerHTML = '';

  try {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const items = await response.json();
    statusEl.textContent = `${items.length} registro(s) em ${category}.`;

    for (const item of items) {
      const li = document.createElement('li');
      li.textContent = item.name ?? JSON.stringify(item);
      listEl.appendChild(li);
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

loadCategory('spells');
