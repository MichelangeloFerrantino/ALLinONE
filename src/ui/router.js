const routes = new Map();
let currentRoute = null;
let isInitialized = false;

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return { path: null, params: {} };

  const [pathPart, queryPart] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const params = {};

  if (queryPart) {
    const search = new URLSearchParams(queryPart);
    for (const [k, v] of search.entries()) {
      params[k] = v;
    }
  }
  return { path, params };
}

function syncNavActive(path) {
  const baseSection = `/${path.split('/').filter(Boolean)[0] || 'gym'}`;
  document.querySelectorAll('.nav-btn[data-route]').forEach((btn) => {
    const isMatch = btn.dataset.route === baseSection;
    btn.classList.toggle('is-active', isMatch);
  });
}

async function renderCurrent(path, params = {}) {
  const targetPath = routes.has(path) ? path : '/gym';
  const renderFn = routes.get(targetPath);
  const container = document.getElementById('main-content');

  currentRoute = { path: targetPath, params };
  syncNavActive(targetPath);

  if (!container || typeof renderFn !== 'function') return;
  await renderFn(container, params);
}

export function registerRoute(path, renderFn) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  routes.set(normalized, renderFn);
}

export function navigate(path, params = {}) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const query = new URLSearchParams(params).toString();
  const nextHash = query ? `#${normalized}?${query}` : `#${normalized}`;

  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  } else {
    renderCurrent(normalized, params);
  }
}

export function initRouter(defaultRoute = '/gym') {
  if (!isInitialized) {
    window.addEventListener('hashchange', () => {
      const { path, params } = parseHash();
      renderCurrent(path || defaultRoute, params);
    });

    document.addEventListener('click', (event) => {
      const navBtn = event.target.closest('.nav-btn[data-route]');
      if (navBtn) {
        event.preventDefault();
        navigate(navBtn.dataset.route);
      }
    });

    isInitialized = true;
  }

  const { path, params } = parseHash();
  return renderCurrent(path || defaultRoute, params);
}

export function getCurrentRoute() {
  return currentRoute;
}