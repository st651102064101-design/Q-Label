'use strict';

(() => {
  const FILTER_CATEGORY_ORDER = ['Standards and Technology', 'Industries', 'Shapes and Orientation'];
  const LOCAL_JSON = {
    'Standards and Technology': 'assets/template-browser/filters/standards.json',
    Industries: 'assets/template-browser/filters/industries.json',
    'Shapes and Orientation': 'assets/template-browser/filters/shapes.json',
  };
  const TAB_ICON = {
    'Standards and Technology': 'tab-icons/standards.svg',
    Industries: 'tab-icons/industries.svg',
    'Shapes and Orientation': 'tab-icons/shapes.svg',
  };

  function iconsBase() {
    return window.QLabelBrandUi?.filterIconsBase || 'assets/template-browser';
  }

  function usePackagedIcons() {
    return window.QLabelBrandUi?.usePackagedFilterIcons !== false;
  }

  function filterCategoryIconUrl(categoryName) {
    const rel = TAB_ICON[categoryName] || TAB_ICON['Standards and Technology'];
    return `${iconsBase()}/${rel}`;
  }

  function filterItemSlug(name) {
    return (
      String(name || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'item'
    );
  }

  function filterItemIconUrl(_iconRelative, name) {
    if (usePackagedIcons()) return `${iconsBase()}/item-icons/${filterItemSlug(name)}.svg`;
    const FILTER_IMAGE_CDN = 'https://bartender-images-cdn.bartendercloud.com';
    return `${FILTER_IMAGE_CDN}/${String(_iconRelative || '')
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/')}`;
  }

  async function readJson(url) {
    const response = await fetch(url, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`Filter catalog request failed (${response.status})`);
    return response.json();
  }

  async function loadCategory(name) {
    return readJson(LOCAL_JSON[name]);
  }

  let cache = null;
  async function loadCategories() {
    if (cache) return cache;
    const entries = await Promise.all(FILTER_CATEGORY_ORDER.map(async (name) => [name, await loadCategory(name)]));
    cache = Object.fromEntries(entries);
    return cache;
  }

  window.QLabelTemplateBrowserFilters = {
    FILTER_CATEGORY_ORDER,
    filterCategoryIconUrl,
    filterItemIconUrl,
    filterItemSlug,
    loadCategories,
  };
})();
