(function () {
  'use strict';

  var DB = window.VIET_FOOD_DB;
  if (!DB) {
    return;
  }

  var STORAGE_SAVED_KEY = 'viet_food_saved_ids_v1';
  var STORAGE_CHECKED_KEY = 'viet_food_checked_items_v1';

  var state = {
    view: 'catalog',
    region: 'all',
    category: 'all',
    spice: 'all',
    sort: 'default',
    query: '',
    selectedRegion: 'north',
    ingredientCategory: 'all',
    savedIds: loadSavedIds(),
    checkedItems: loadCheckedItems(),
    activeDishId: null
  };

  var dom = {
    navLinks: document.querySelectorAll('[data-nav]'),
    navSavedCount: document.getElementById('nav-saved-count'),
    kpiSavedCount: document.getElementById('kpi-saved-count'),
    views: {
      catalog: document.getElementById('view-catalog'),
      regions: document.getElementById('view-regions'),
      ingredients: document.getElementById('view-ingredients'),
      saved: document.getElementById('view-saved')
    },
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    scrollCatalogBtn: document.getElementById('scroll-catalog-btn'),
    randomDishBtn: document.getElementById('random-dish-btn'),
    regionFilters: document.getElementById('region-filters'),
    categoryFilters: document.getElementById('category-filters'),
    spiceFilter: document.getElementById('spice-filter'),
    sortSelect: document.getElementById('sort-select'),
    resultsCount: document.getElementById('results-count'),
    dishGrid: document.getElementById('dish-grid'),
    catalogEmpty: document.getElementById('catalog-empty'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    vietnamMapSvg: document.getElementById('vietnam-map-svg'),
    regionDetailPanel: document.getElementById('region-detail-panel'),
    ingredientFilters: document.getElementById('ingredient-filters'),
    ingredientsGrid: document.getElementById('ingredients-grid'),
    savedContent: document.getElementById('saved-content'),
    modal: document.getElementById('dish-modal'),
    modalAccession: document.getElementById('modal-accession'),
    modalBody: document.getElementById('modal-body'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalPrevBtn: document.getElementById('modal-prev-btn'),
    modalNextBtn: document.getElementById('modal-next-btn'),
    toast: document.getElementById('toast')
  };

  var toastTimer = null;

  function loadSavedIds() {
    try {
      var raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
      if (!raw) return ['pho-bo', 'banh-mi'];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return ['pho-bo', 'banh-mi'];
    }
  }

  function persistSavedIds() {
    try {
      window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(state.savedIds));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadCheckedItems() {
    try {
      var raw = window.localStorage.getItem(STORAGE_CHECKED_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function persistCheckedItems() {
    try {
      window.localStorage.setItem(STORAGE_CHECKED_KEY, JSON.stringify(state.checkedItems));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      dom.toast.hidden = true;
    }, 2400);
  }

  function isSaved(dishId) {
    return state.savedIds.indexOf(dishId) !== -1;
  }

  function toggleSaved(dishId) {
    var idx = state.savedIds.indexOf(dishId);
    var dish = findDishById(dishId);
    if (idx === -1) {
      state.savedIds.push(dishId);
      if (dish) showToast('已加入口袋名單：' + dish.nameZh);
    } else {
      state.savedIds.splice(idx, 1);
      if (dish) showToast('已從口袋名單移除：' + dish.nameZh);
    }
    persistSavedIds();
    updateSavedCounters();
    renderCatalog();
    if (state.view === 'saved') {
      renderSavedView();
    }
    if (state.activeDishId === dishId) {
      renderModalContent(dish);
    }
  }

  function updateSavedCounters() {
    var count = state.savedIds.length;
    if (dom.navSavedCount) {
      dom.navSavedCount.textContent = '(' + count + ')';
    }
    if (dom.kpiSavedCount) {
      dom.kpiSavedCount.textContent = count + ' 道';
    }
  }

  function findDishById(dishId) {
    for (var i = 0; i < DB.DISHES.length; i += 1) {
      if (DB.DISHES[i].id === dishId) return DB.DISHES[i];
    }
    return null;
  }

  function getFilteredDishes() {
    var q = state.query.trim().toLowerCase();
    var filtered = DB.DISHES.filter(function (dish) {
      if (state.region !== 'all' && dish.region !== state.region) return false;
      if (state.category !== 'all' && dish.category !== state.category) return false;
      if (state.spice !== 'all' && String(dish.spiceLevel) !== state.spice) return false;

      if (q) {
        var haystack = [
          dish.nameZh,
          dish.nameVi,
          dish.city,
          dish.regionLabel,
          dish.categoryLabel,
          dish.summary,
          dish.history
        ]
          .concat(
            dish.ingredients.map(function (ing) {
              return ing.name + ' ' + ing.role;
            })
          )
          .join(' ')
          .toLowerCase();
        if (haystack.indexOf(q) === -1) return false;
      }
      return true;
    });

    var sorted = filtered.slice();
    if (state.sort === 'time-asc') {
      sorted.sort(function (a, b) {
        return a.prepMinutes - b.prepMinutes;
      });
    } else if (state.sort === 'calories-asc') {
      sorted.sort(function (a, b) {
        return a.calories - b.calories;
      });
    } else if (state.sort === 'spice-desc') {
      sorted.sort(function (a, b) {
        return b.spiceLevel - a.spiceLevel;
      });
    }

    return sorted;
  }

  function buildDishCardHtml(dish) {
    var saved = isSaved(dish.id);
    return (
      '<article class="dish-card" data-dish-id="' + escapeHtml(dish.id) + '">' +
      '  <div class="dish-card-media" data-open-dish="' + escapeHtml(dish.id) + '">' +
      '    <img src="' + escapeHtml(dish.image) + '" alt="' + escapeHtml(dish.nameZh + ' ' + dish.nameVi) + '" loading="lazy" referrerpolicy="no-referrer" />' +
      '  </div>' +
      '  <div class="dish-card-body">' +
      '    <div class="dish-meta-kicker">' +
      '      <span>' + escapeHtml(dish.regionLabel) + '</span>' +
      '      <span aria-hidden="true">·</span>' +
      '      <span>' + escapeHtml(dish.categoryLabel) + '</span>' +
      '      <span aria-hidden="true">·</span>' +
      '      <span class="tabular-nums">' + escapeHtml(dish.accession) + '</span>' +
      '    </div>' +
      '    <div class="dish-title-row">' +
      '      <h3 class="dish-card-title" data-open-dish="' + escapeHtml(dish.id) + '">' +
      '        ' + escapeHtml(dish.nameZh) +
      '        <span class="dish-vi-name">' + escapeHtml(dish.nameVi) + '</span>' +
      '      </h3>' +
      '      <button type="button" class="bookmark-btn' + (saved ? ' is-saved' : '') + '" data-toggle-save="' + escapeHtml(dish.id) + '" aria-pressed="' + (saved ? 'true' : 'false') + '">' +
      (saved ? '已收藏' : '收藏') +
      '      </button>' +
      '    </div>' +
      '    <p class="dish-card-desc">' + escapeHtml(dish.summary) + '</p>' +
      '    <div class="dish-card-footer">' +
      '      <div class="dish-card-specs">' +
      '        <span>' + escapeHtml(dish.prepTime) + '</span>' +
      '        <span aria-hidden="true">·</span>' +
      '        <span>' + escapeHtml(dish.spiceLabel) + '</span>' +
      '        <span aria-hidden="true">·</span>' +
      '        <span class="tabular-nums">' + escapeHtml(String(dish.calories)) + ' kcal</span>' +
      '      </div>' +
      '      <button type="button" class="card-detail-link" data-open-dish="' + escapeHtml(dish.id) + '">詳閱檔案 →</button>' +
      '    </div>' +
      '  </div>' +
      '</article>'
    );
  }

  function renderCatalog() {
    var list = getFilteredDishes();
    if (dom.resultsCount) {
      dom.resultsCount.textContent = '顯示 ' + list.length + ' / ' + DB.DISHES.length + ' 道料理';
    }
    if (!dom.dishGrid || !dom.catalogEmpty) return;

    if (list.length === 0) {
      dom.dishGrid.innerHTML = '';
      dom.catalogEmpty.hidden = false;
      return;
    }

    dom.catalogEmpty.hidden = true;
    dom.dishGrid.innerHTML = list.map(buildDishCardHtml).join('');
    attachImageFallbacks(dom.dishGrid);
  }

  function attachImageFallbacks(container) {
    var imgs = container.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i += 1) {
      imgs[i].addEventListener('error', function () {
        var parent = this.parentElement;
        if (!parent) return;
        this.style.display = 'none';
        parent.style.display = 'flex';
        parent.style.alignItems = 'center';
        parent.style.justifyContent = 'center';
        parent.style.padding = '20px';
        parent.style.textAlign = 'center';
        parent.style.color = '#78716C';
        parent.textContent = this.alt || '越南料理影像檔案';
      });
    }
  }

  function renderRegionsView() {
    var activeRegion = null;
    for (var i = 0; i < DB.REGIONS.length; i += 1) {
      if (DB.REGIONS[i].id === state.selectedRegion) {
        activeRegion = DB.REGIONS[i];
        break;
      }
    }
    if (!activeRegion) activeRegion = DB.REGIONS[0];

    if (dom.vietnamMapSvg) {
      var regions = dom.vietnamMapSvg.querySelectorAll('[data-region-select]');
      for (var j = 0; j < regions.length; j += 1) {
        var el = regions[j];
        if (el.tagName.toLowerCase() === 'path') {
          if (el.getAttribute('data-region-select') === activeRegion.id) {
            el.classList.add('is-selected');
          } else {
            el.classList.remove('is-selected');
          }
        }
      }
    }

    var regionDishes = DB.DISHES.filter(function (d) {
      return d.region === activeRegion.id;
    });

    var tabsHtml =
      '<div class="region-tabs-inline">' +
      DB.REGIONS.map(function (reg) {
        var active = reg.id === activeRegion.id;
        return (
          '<button type="button" class="seg-btn' +
          (active ? ' is-active' : '') +
          '" data-region-select="' +
          escapeHtml(reg.id) +
          '">' +
          escapeHtml(reg.nameZh.split(' · ')[0]) +
          '</button>'
        );
      }).join('') +
      '</div>';

    var dishesHtml = regionDishes
      .map(function (d) {
        return (
          '<button type="button" class="mini-dish-card" data-open-dish="' +
          escapeHtml(d.id) +
          '">' +
          '  <img src="' +
          escapeHtml(d.image) +
          '" alt="' +
          escapeHtml(d.nameZh) +
          '" referrerpolicy="no-referrer" />' +
          '  <div>' +
          '    <h4 class="mini-dish-title">' +
          escapeHtml(d.nameZh) +
          '</h4>' +
          '    <span class="mini-dish-meta">' +
          escapeHtml(d.nameVi + ' · ' + d.categoryLabel) +
          '</span>' +
          '  </div>' +
          '</button>'
        );
      })
      .join('');

    if (dom.regionDetailPanel) {
      dom.regionDetailPanel.innerHTML =
        tabsHtml +
        '<p class="editorial-kicker">' +
        escapeHtml(activeRegion.nameVi) +
        '</p>' +
        '<h2 class="section-title">' +
        escapeHtml(activeRegion.nameZh) +
        '</h2>' +
        '<p class="view-lead" style="margin-top: 12px;">' +
        escapeHtml(activeRegion.summary) +
        '</p>' +
        '<div class="region-facts">' +
        '  <div><span class="region-fact-label">核心飲食城市</span><strong>' +
        escapeHtml(activeRegion.cities) +
        '</strong></div>' +
        '  <div><span class="region-fact-label">風土味覺哲學</span><strong>' +
        escapeHtml(activeRegion.philosophy) +
        '</strong></div>' +
        '</div>' +
        '<h3 style="margin: 0 0 10px; font-family: var(--font-display);">區域料理特徵</h3>' +
        '<ul class="region-notes-list">' +
        activeRegion.signatureNotes
          .map(function (n) {
            return '<li>' + escapeHtml(n) + '</li>';
          })
          .join('') +
        '</ul>' +
        '<h3 style="margin: 0 0 14px; font-family: var(--font-display);">收錄本區料理（' +
        regionDishes.length +
        ' 道）</h3>' +
        '<div class="region-dishes-grid">' +
        dishesHtml +
        '</div>';
    }
  }

  function renderIngredientsView() {
    if (!dom.ingredientsGrid) return;
    var items = DB.INGREDIENTS.filter(function (ing) {
      if (state.ingredientCategory === 'all') return true;
      return ing.category === state.ingredientCategory;
    });

    dom.ingredientsGrid.innerHTML = items
      .map(function (ing) {
        var relatedButtons = ing.dishes
          .map(function (dishId) {
            var dish = findDishById(dishId);
            if (!dish) return '';
            return (
              '<button type="button" class="inline-dish-link" data-open-dish="' +
              escapeHtml(dish.id) +
              '">' +
              escapeHtml(dish.nameZh) +
              '</button>'
            );
          })
          .join('');

        return (
          '<article class="ingredient-card">' +
          '  <div class="ingredient-kicker">' +
          escapeHtml(ing.category + ' · 產地：' + ing.origin) +
          '</div>' +
          '  <h2 class="ingredient-title">' +
          escapeHtml(ing.nameZh) +
          '</h2>' +
          '  <div class="ingredient-vi">' +
          escapeHtml(ing.nameVi) +
          '</div>' +
          '  <p class="ingredient-desc">' +
          escapeHtml(ing.description) +
          '</p>' +
          '  <div class="ingredient-dishes">' +
          '    <span class="ingredient-dishes-label">代表料理：</span>' +
          relatedButtons +
          '  </div>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderSavedView() {
    if (!dom.savedContent) return;
    var savedDishes = state.savedIds
      .map(findDishById)
      .filter(function (d) {
        return d !== null;
      });

    if (savedDishes.length === 0) {
      dom.savedContent.innerHTML =
        '<div class="empty-state">' +
        '  <h3>尚未收藏任何越南料理</h3>' +
        '  <p>前往美食圖鑑點擊任一料理卡片的「收藏」按鈕，即可在此彙整您的專屬菜單與採買清單。</p>' +
        '  <button type="button" class="btn-primary" data-go-catalog>探索美食圖鑑</button>' +
        '</div>';
      return;
    }

    var ingredientMap = {};
    savedDishes.forEach(function (dish) {
      dish.ingredients.forEach(function (ing) {
        if (!ingredientMap[ing.name]) {
          ingredientMap[ing.name] = {
            name: ing.name,
            sources: []
          };
        }
        if (ingredientMap[ing.name].sources.indexOf(dish.nameZh) === -1) {
          ingredientMap[ing.name].sources.push(dish.nameZh);
        }
      });
    });

    var aggregated = Object.keys(ingredientMap).map(function (key) {
      return ingredientMap[key];
    });

    var cardsHtml =
      '<div class="dish-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr));">' +
      savedDishes.map(buildDishCardHtml).join('') +
      '</div>';

    var shoppingHtml =
      '<aside class="shopping-panel" aria-label="自動彙整採買清單">' +
      '  <div class="shopping-header">' +
      '    <h2>彙整採買清單</h2>' +
      '    <span class="tabular-nums" style="font-size:0.84rem; color: var(--ink-muted);">' +
      aggregated.length +
      ' 項食材</span>' +
      '  </div>' +
      '  <ul class="shopping-list">' +
      aggregated
        .map(function (item) {
          var checked = Boolean(state.checkedItems['shop:' + item.name]);
          return (
            '<li>' +
            '  <input type="checkbox" data-check-item="shop:' +
            escapeHtml(item.name) +
            '"' +
            (checked ? ' checked' : '') +
            ' aria-label="勾選 ' +
            escapeHtml(item.name) +
            '" />' +
            '  <div>' +
            '    <span class="shopping-item-name" style="' +
            (checked ? 'text-decoration: line-through; color: var(--ink-muted);' : '') +
            '">' +
            escapeHtml(item.name) +
            '</span>' +
            '    <span class="shopping-item-source">用於：' +
            escapeHtml(item.sources.join('、')) +
            '</span>' +
            '  </div>' +
            '</li>'
          );
        })
        .join('') +
      '  </ul>' +
      '  <div style="display:flex; gap:10px; flex-wrap:wrap;">' +
      '    <button type="button" id="copy-shopping-btn" class="btn-primary">複製採買清單</button>' +
      '    <button type="button" id="clear-saved-btn" class="btn-secondary">清空口袋名單</button>' +
      '  </div>' +
      '</aside>';

    dom.savedContent.innerHTML =
      '<div class="saved-layout">' + cardsHtml + shoppingHtml + '</div>';
    attachImageFallbacks(dom.savedContent);
  }

  function renderModalContent(dish) {
    if (!dish || !dom.modalBody) return;
    if (dom.modalAccession) {
      dom.modalAccession.textContent =
        'ACC. ' + dish.accession + ' · ' + dish.regionLabel + ' · ' + dish.city;
    }

    var saved = isSaved(dish.id);
    var flavorLabels = [
      { key: 'umami', label: '鮮醇 Umami' },
      { key: 'acid', label: '酸爽 Acidity' },
      { key: 'heat', label: '辛辣 Heat' },
      { key: 'herbs', label: '草本 Herb' },
      { key: 'sweet', label: '甘甜 Sweet' }
    ];

    var flavorsHtml = flavorLabels
      .map(function (f) {
        var val = dish.flavorProfile[f.key] || 0;
        var pct = Math.round((val / 5) * 100);
        return (
          '<div class="flavor-row">' +
          '  <span>' +
          escapeHtml(f.label) +
          '</span>' +
          '  <div class="flavor-track"><div class="flavor-fill" style="width:' +
          pct +
          '%"></div></div>' +
          '  <span class="tabular-nums">' +
          val +
          '/5</span>' +
          '</div>'
        );
      })
      .join('');

    var ingredientsHtml = dish.ingredients
      .map(function (ing) {
        var key = 'dish:' + dish.id + ':' + ing.name;
        var checked = Boolean(state.checkedItems[key]);
        return (
          '<li>' +
          '  <label>' +
          '    <span class="ingredient-check-left">' +
          '      <input type="checkbox" data-check-item="' +
          escapeHtml(key) +
          '"' +
          (checked ? ' checked' : '') +
          ' />' +
          '      <span style="' +
          (checked ? 'text-decoration: line-through; color: var(--ink-muted);' : '') +
          '">' +
          escapeHtml(ing.name) +
          '</span>' +
          '    </span>' +
          '    <span class="ingredient-role">' +
          escapeHtml(ing.role) +
          '</span>' +
          '  </label>' +
          '</li>'
        );
      })
      .join('');

    dom.modalBody.innerHTML =
      '<div class="modal-grid">' +
      '  <div>' +
      '    <div class="modal-image-wrap">' +
      '      <img src="' +
      escapeHtml(dish.image) +
      '" alt="' +
      escapeHtml(dish.nameZh) +
      '" referrerpolicy="no-referrer" />' +
      '    </div>' +
      '    <p class="figure-caption">' +
      escapeHtml(dish.imageCaption) +
      '</p>' +
      '    <div class="modal-block">' +
      '      <h3>五味風味光譜</h3>' +
      '      <div class="flavor-bars">' +
      flavorsHtml +
      '      </div>' +
      '    </div>' +
      '    <div class="modal-block">' +
      '      <h3>道地餐桌搭配</h3>' +
      '      <p>' +
      escapeHtml(dish.pairings.join(' · ')) +
      '</p>' +
      '    </div>' +
      '  </div>' +
      '  <div>' +
      '    <h2 id="modal-title" class="modal-dish-title">' +
      escapeHtml(dish.nameZh) +
      '</h2>' +
      '    <p class="modal-dish-subtitle">' +
      escapeHtml(dish.nameVi + ' · 音譯：' + dish.pronunciation) +
      '</p>' +
      '    <div class="modal-specs">' +
      '      <div><span class="spec-label">發源城市</span><span class="spec-value">' +
      escapeHtml(dish.city) +
      '</span></div>' +
      '      <div><span class="spec-label">烹調工序</span><span class="spec-value">' +
      escapeHtml(dish.prepTime) +
      '</span></div>' +
      '      <div><span class="spec-label">辣度指標</span><span class="spec-value">' +
      escapeHtml(dish.spiceLabel) +
      '</span></div>' +
      '      <div><span class="spec-label">預估熱量</span><span class="spec-value tabular-nums">約 ' +
      escapeHtml(String(dish.calories)) +
      ' kcal</span></div>' +
      '    </div>' +
      '    <div class="modal-block">' +
      '      <h3>料理身世與文化</h3>' +
      '      <p>' +
      escapeHtml(dish.history) +
      '</p>' +
      '    </div>' +
      '    <div class="modal-block">' +
      '      <h3>道地吃法指南</h3>' +
      '      <p>' +
      escapeHtml(dish.etiquette) +
      '</p>' +
      '    </div>' +
      '    <div class="modal-block">' +
      '      <h3>核心食材與備料清單</h3>' +
      '      <ul class="ingredient-checklist">' +
      ingredientsHtml +
      '      </ul>' +
      '    </div>' +
      '    <div class="modal-save-row">' +
      '      <button type="button" class="' +
      (saved ? 'btn-secondary' : 'btn-primary') +
      '" data-toggle-save="' +
      escapeHtml(dish.id) +
      '">' +
      (saved ? '✓ 已收錄至我的清單（點擊移除）' : '+ 收錄至我的清單') +
      '</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    attachImageFallbacks(dom.modalBody);
  }

  function openDishModal(dishId, updateHash) {
    var dish = findDishById(dishId);
    if (!dish || !dom.modal) return;
    state.activeDishId = dishId;
    renderModalContent(dish);
    dom.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (updateHash !== false) {
      window.location.hash = '#/dish/' + dishId;
    }
  }

  function closeDishModal(updateHash) {
    if (!dom.modal || dom.modal.hidden) return;
    dom.modal.hidden = true;
    state.activeDishId = null;
    document.body.style.overflow = '';
    if (updateHash !== false) {
      window.location.hash = '#/' + state.view;
    }
  }

  function stepModalDish(delta) {
    if (!state.activeDishId) return;
    var list = getFilteredDishes();
    if (list.length === 0) list = DB.DISHES;
    var currentIndex = -1;
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === state.activeDishId) {
        currentIndex = i;
        break;
      }
    }
    if (currentIndex === -1) {
      list = DB.DISHES;
      for (var j = 0; j < list.length; j += 1) {
        if (list[j].id === state.activeDishId) {
          currentIndex = j;
          break;
        }
      }
    }
    var nextIndex = (currentIndex + delta + list.length) % list.length;
    openDishModal(list[nextIndex].id, true);
  }

  function switchView(viewName, updateHash) {
    if (!dom.views[viewName]) viewName = 'catalog';
    state.view = viewName;

    Object.keys(dom.views).forEach(function (key) {
      var section = dom.views[key];
      if (section) {
        section.hidden = key !== viewName;
      }
    });

    for (var i = 0; i < dom.navLinks.length; i += 1) {
      var link = dom.navLinks[i];
      if (!link.classList.contains('nav-link')) continue;
      if (link.getAttribute('data-nav') === viewName) {
        link.classList.add('is-active');
      } else {
        link.classList.remove('is-active');
      }
    }

    if (viewName === 'regions') renderRegionsView();
    if (viewName === 'ingredients') renderIngredientsView();
    if (viewName === 'saved') renderSavedView();

    if (updateHash !== false) {
      window.location.hash = '#/' + viewName;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function syncFromHash() {
    var hash = window.location.hash || '#/catalog';
    if (hash.indexOf('#/dish/') === 0) {
      var dishId = hash.replace('#/dish/', '');
      switchView(state.view, false);
      openDishModal(dishId, false);
      return;
    }

    closeDishModal(false);
    var route = hash.replace('#/', '') || 'catalog';
    if (dom.views[route]) {
      switchView(route, false);
    } else {
      switchView('catalog', false);
    }
  }

  function bindEvents() {
    window.addEventListener('hashchange', syncFromHash);

    if (dom.searchInput) {
      dom.searchInput.addEventListener('input', function () {
        state.query = this.value;
        if (dom.clearSearchBtn) {
          dom.clearSearchBtn.hidden = !state.query;
        }
        renderCatalog();
      });
    }

    if (dom.clearSearchBtn) {
      dom.clearSearchBtn.addEventListener('click', function () {
        state.query = '';
        if (dom.searchInput) dom.searchInput.value = '';
        dom.clearSearchBtn.hidden = true;
        renderCatalog();
        if (dom.searchInput) dom.searchInput.focus();
      });
    }

    if (dom.scrollCatalogBtn) {
      dom.scrollCatalogBtn.addEventListener('click', function () {
        var el = document.getElementById('catalog-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      });
    }

    if (dom.randomDishBtn) {
      dom.randomDishBtn.addEventListener('click', function () {
        var idx = Math.floor(Math.random() * DB.DISHES.length);
        openDishModal(DB.DISHES[idx].id, true);
      });
    }

    if (dom.regionFilters) {
      dom.regionFilters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-region]');
        if (!btn) return;
        state.region = btn.getAttribute('data-region');
        var buttons = dom.regionFilters.querySelectorAll('.seg-btn');
        for (var i = 0; i < buttons.length; i += 1) {
          buttons[i].classList.toggle('is-active', buttons[i] === btn);
        }
        renderCatalog();
      });
    }

    if (dom.categoryFilters) {
      dom.categoryFilters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-category]');
        if (!btn) return;
        state.category = btn.getAttribute('data-category');
        var buttons = dom.categoryFilters.querySelectorAll('.seg-btn');
        for (var i = 0; i < buttons.length; i += 1) {
          buttons[i].classList.toggle('is-active', buttons[i] === btn);
        }
        renderCatalog();
      });
    }

    if (dom.spiceFilter) {
      dom.spiceFilter.addEventListener('change', function () {
        state.spice = this.value;
        renderCatalog();
      });
    }

    if (dom.sortSelect) {
      dom.sortSelect.addEventListener('change', function () {
        state.sort = this.value;
        renderCatalog();
      });
    }

    if (dom.resetFiltersBtn) {
      dom.resetFiltersBtn.addEventListener('click', function () {
        state.region = 'all';
        state.category = 'all';
        state.spice = 'all';
        state.sort = 'default';
        state.query = '';
        if (dom.searchInput) dom.searchInput.value = '';
        if (dom.clearSearchBtn) dom.clearSearchBtn.hidden = true;
        if (dom.spiceFilter) dom.spiceFilter.value = 'all';
        if (dom.sortSelect) dom.sortSelect.value = 'default';

        var rBtns = dom.regionFilters.querySelectorAll('.seg-btn');
        for (var i = 0; i < rBtns.length; i += 1) {
          rBtns[i].classList.toggle('is-active', rBtns[i].getAttribute('data-region') === 'all');
        }
        var cBtns = dom.categoryFilters.querySelectorAll('.seg-btn');
        for (var j = 0; j < cBtns.length; j += 1) {
          cBtns[j].classList.toggle('is-active', cBtns[j].getAttribute('data-category') === 'all');
        }
        renderCatalog();
      });
    }

    if (dom.ingredientFilters) {
      dom.ingredientFilters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-ing-cat]');
        if (!btn) return;
        state.ingredientCategory = btn.getAttribute('data-ing-cat');
        var buttons = dom.ingredientFilters.querySelectorAll('.seg-btn');
        for (var i = 0; i < buttons.length; i += 1) {
          buttons[i].classList.toggle('is-active', buttons[i] === btn);
        }
        renderIngredientsView();
      });
    }

    // Delegated clicks across the entire document
    document.addEventListener('click', function (e) {
      var saveBtn = e.target.closest('[data-toggle-save]');
      if (saveBtn) {
        e.stopPropagation();
        toggleSaved(saveBtn.getAttribute('data-toggle-save'));
        return;
      }

      var openBtn = e.target.closest('[data-open-dish]');
      if (openBtn) {
        openDishModal(openBtn.getAttribute('data-open-dish'), true);
        return;
      }

      var regionSelect = e.target.closest('[data-region-select]');
      if (regionSelect) {
        state.selectedRegion = regionSelect.getAttribute('data-region-select');
        renderRegionsView();
        return;
      }

      if (e.target.closest('[data-go-catalog]')) {
        switchView('catalog', true);
        return;
      }

      if (e.target.id === 'copy-shopping-btn') {
        var savedDishes = state.savedIds.map(findDishById).filter(Boolean);
        var lines = ['【越南風味誌 — 採買備料清單】', ''];
        var unique = {};
        savedDishes.forEach(function (d) {
          lines.push('● ' + d.nameZh + '（' + d.nameVi + '）');
          d.ingredients.forEach(function (ing) {
            unique[ing.name] = true;
          });
        });
        lines.push('', '所需食材總覽：');
        Object.keys(unique).forEach(function (name) {
          lines.push('- [ ] ' + name);
        });
        var text = lines.join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            showToast('已複製採買清單至剪貼簿');
          });
        } else {
          showToast('已整理採買清單（共 ' + Object.keys(unique).length + ' 項）');
        }
        return;
      }

      if (e.target.id === 'clear-saved-btn') {
        state.savedIds = [];
        persistSavedIds();
        updateSavedCounters();
        renderCatalog();
        renderSavedView();
        showToast('已清空口袋名單');
      }
    });

    document.addEventListener('change', function (e) {
      var checkInput = e.target.closest('[data-check-item]');
      if (!checkInput) return;
      var key = checkInput.getAttribute('data-check-item');
      state.checkedItems[key] = checkInput.checked;
      persistCheckedItems();
      if (state.view === 'saved') {
        renderSavedView();
      }
      if (state.activeDishId) {
        var dish = findDishById(state.activeDishId);
        if (dish) renderModalContent(dish);
      }
    });

    if (dom.modalCloseBtn) {
      dom.modalCloseBtn.addEventListener('click', function () {
        closeDishModal(true);
      });
    }

    if (dom.modalPrevBtn) {
      dom.modalPrevBtn.addEventListener('click', function () {
        stepModalDish(-1);
      });
    }

    if (dom.modalNextBtn) {
      dom.modalNextBtn.addEventListener('click', function () {
        stepModalDish(1);
      });
    }

    if (dom.modal) {
      dom.modal.addEventListener('click', function (e) {
        if (e.target === dom.modal) {
          closeDishModal(true);
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dom.modal && !dom.modal.hidden) {
        closeDishModal(true);
      }
    });
  }

  function init() {
    updateSavedCounters();
    renderCatalog();
    renderRegionsView();
    renderIngredientsView();
    bindEvents();
    syncFromHash();
  }

  init();
})();
