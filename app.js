(() => {
  "use strict";

  const DATA = window.HANYU_DATA;
  if (!DATA || !Array.isArray(DATA.books)) return;

  const books = DATA.books;
  const PAGE_SIZE = 24;

  /* ---------- DOM ---------- */
  const $ = (id) => document.getElementById(id);
  const filtersEl = $("filters");
  const cardsEl = $("cards");
  const emptyEl = $("empty-state");
  const visibleCountEl = $("visible-count");
  const scopeTotalEl = $("scope-total");
  const scopeNoteEl = $("scope-note");
  const cardsWordEl = $("cards-word");
  const liveStatusEl = $("live-status");
  const selectAllBtn = $("select-all");
  const clearAllBtn = $("clear-all");
  const toggleExpandBtn = $("toggle-expand");
  const searchInput = $("search-input");
  const searchClearBtn = $("search-clear");
  const modeBtns = Array.from(document.querySelectorAll(".mode-btn"));
  const modeHintEl = $("mode-hint");
  const shuffleBtn = $("shuffle-cards");
  const shuffleLabel = $("shuffle-label");
  const hideAllBtn = $("hide-all");
  const loadMoreWrap = $("load-more-wrap");
  const loadMoreBtn = $("load-more");
  const loadMoreNote = $("load-more-note");

  const libraryPanel = $("library-panel");
  const sidebarBackdrop = $("sidebar-backdrop");
  const openLibraryBtn = $("open-library");
  const sidebarCloseBtn = $("sidebar-close");
  const sidebarDoneBtn = $("sidebar-done");
  const sidebarDoneCount = $("sidebar-done-count");

  const studyOpenBtn = $("study-mode");
  const overlay = $("study-overlay");
  const dialog = $("study-dialog");
  const stage = $("study-stage");
  const studyCloseBtn = $("study-close");
  const studyPrevBtn = $("study-prev");
  const studyNextBtn = $("study-next");
  const studyProgressEl = $("study-progress");
  const studyProgressBar = $("study-progress-bar");
  const studySectionEl = $("study-section");
  const studyModePill = $("study-mode-pill");

  /* ---------- Data index ---------- */
  const toneless = (s) =>
    String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  function buildSearch(card) {
    const pinyinFlat = toneless(card.p).replace(/\s+/g, "");
    const enFlat = card.en.toLowerCase().replace(/\s+/g, "");
    const normal = [
      card.w,
      card.p,
      card.en,
      card.pos,
      card.x[0],
      card.x[2],
    ].join(" ").toLowerCase();
    return { normal, compact: [pinyinFlat, card.w.toLowerCase(), enFlat] };
  }

  const allCards = [];
  const cardById = new Map();
  const deckById = new Map();
  const deckCardCount = new Map();
  const allDeckIds = [];
  const allBookDeckIds = new Map();

  books.forEach((book) => {
    const bookDecks = [];
    book.lessons.forEach((lesson) => {
      lesson.decks.forEach((deck) => {
        const deckRec = {
          id: deck.id,
          kind: deck.kind,
          name: deck.name,
          book,
          lesson,
          cardIds: deck.cards.map((c) => c.id),
        };
        deck.cards.forEach((raw) => {
          const card = {
            id: raw.id,
            w: raw.w,
            p: raw.p,
            pos: raw.pos,
            en: raw.en,
            x: raw.x,
            sp: !!raw.sp,
            _book: book,
            _lesson: lesson,
            _deck: deckRec,
          };
          card._search = buildSearch(card);
          allCards.push(card);
          cardById.set(card.id, card);
        });
        deckById.set(deck.id, deckRec);
        deckCardCount.set(deck.id, deckRec.cardIds.length);
        allDeckIds.push(deck.id);
        bookDecks.push(deck.id);
      });
    });
    allBookDeckIds.set(book.id, bookDecks);
  });

  /* ---------- State ---------- */
  const selected = new Set(allDeckIds);
  let mode = "study"; // "study" | "test"
  const revealed = new Set();
  let shuffleOn = false;
  const shuffleRank = new Map();
  let renderLimit = PAGE_SIZE;
  let renderedCount = 0;
  let currentVisible = [];
  let viewerCards = [];
  let viewerIndex = 0;
  let viewerOpen = false;
  let lastFocus = null;
  let announceTimer = null;

  /* ---------- Helpers ---------- */
  const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
  const escapeAttr = escapeHtml;

  function wordLengthClass(word) {
    const n = Array.from(String(word).replace(/[.…\s]/g, "")).length;
    if (n <= 2) return "";
    if (n <= 4) return "len-m";
    if (n <= 6) return "len-l";
    return "len-xl";
  }

  function highlightChinese(card) {
    const zh = card.x[0];
    if (card.sp) return escapeHtml(zh);
    const idx = zh.indexOf(card.w);
    if (idx < 0) return escapeHtml(zh);
    return (
      escapeHtml(zh.slice(0, idx)) +
      "<mark>" +
      escapeHtml(card.w) +
      "</mark>" +
      escapeHtml(zh.slice(idx + card.w.length))
    );
  }

  function announcement(msg) {
    if (!liveStatusEl) return;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      liveStatusEl.textContent = "";
      window.requestAnimationFrame(() => {
        liveStatusEl.textContent = msg;
      });
    }, 120);
  }

  /* ---------- Filters ---------- */
  function buildFilters() {
    filtersEl.innerHTML = books
      .map((book, bi) => {
        const bookDecks = allBookDeckIds.get(book.id);
        const bookCount = bookDecks.reduce((n, id) => n + (deckCardCount.get(id) || 0), 0);
        const lessonsHtml = book.lessons
          .map((lesson) => {
            const lDecks = lesson.decks.map((d) => d.id);
            const lCount = lDecks.reduce((n, id) => n + (deckCardCount.get(id) || 0), 0);
            const supp = lesson.decks.find((d) => d.kind === "supp");
            let suppHtml = "";
            if (supp) {
              const sc = deckCardCount.get(supp.id) || 0;
              suppHtml = `<label class="filter-option supp-row" title="Select supplementary words for Lesson ${lesson.number}">
                <input type="checkbox" class="filter-check" data-deck="${escapeAttr(supp.id)}" aria-label="Select supplementary words for Lesson ${lesson.number}" checked>
                <span class="toggle-box" aria-hidden="true"></span>
                <span class="supp-label">
                  <span class="supp-tag">Supplementary</span>
                  <span class="supp-hint">${sc} word${sc === 1 ? "" : "s"} · 补充词语</span>
                </span>
                <span class="filter-count" aria-hidden="true">${sc}</span>
              </label>`;
            }
            return `<div class="lesson-block">
              <label class="filter-option" title="Lesson ${lesson.number}: ${escapeAttr(lesson.zhTitle)} ${escapeAttr(lesson.enTitle)}">
                <input type="checkbox" class="filter-check" data-decks="${escapeAttr(lDecks.join("|"))}" aria-label="Select Lesson ${lesson.number}: ${escapeAttr(lesson.zhTitle + " " + lesson.enTitle)}" checked>
                <span class="toggle-box" aria-hidden="true"></span>
                <span class="filter-text">
                  <span class="lesson-no">Lesson ${lesson.number}</span>
                  <span class="lesson-name"><span class="zh">${escapeHtml(lesson.zhTitle)}</span> ${escapeHtml(lesson.enTitle)}</span>
                </span>
                <span class="filter-count" aria-hidden="true">${lCount}</span>
              </label>
              ${suppHtml}
            </div>`;
          })
          .join("");
        const open = bi === 0;
        return `<div class="book-filter${open ? " is-open" : ""}" data-book="${escapeAttr(book.id)}">
          <div class="book-row">
            <label class="book-toggle" title="Select whole ${escapeAttr(book.title)}">
              <input type="checkbox" class="filter-check" data-decks="${escapeAttr(bookDecks.join("|"))}" aria-label="Select whole ${escapeAttr(book.title)}" checked>
              <span class="toggle-box" aria-hidden="true"></span>
            </label>
            <button type="button" class="book-expand" aria-expanded="${open ? "true" : "false"}" aria-controls="book-body-${escapeAttr(book.id)}">
              <span class="book-titles">
                <span class="book-name">${escapeHtml(book.title)} <span class="book-cn">${escapeHtml(book.cn)}</span></span>
                <span class="book-sub">${book.lessons.length} lessons · ${bookCount} words</span>
              </span>
              <svg class="book-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
            <span class="filter-count" aria-hidden="true" title="${bookCount} words">${bookCount}</span>
          </div>
          <div class="book-body" id="book-body-${escapeAttr(book.id)}">${lessonsHtml}</div>
        </div>`;
      })
      .join("");
  }

  function updateFilterStates() {
    filtersEl.querySelectorAll(".filter-check").forEach((input) => {
      const ids = (input.dataset.decks || input.dataset.deck || "").split("|").filter(Boolean);
      let n = 0;
      ids.forEach((id) => {
        if (selected.has(id)) n += 1;
      });
      input.checked = ids.length > 0 && n === ids.length;
      input.indeterminate = n > 0 && n < ids.length;
    });
  }

  function syncExpandLabel() {
    const bookEls = Array.from(filtersEl.querySelectorAll(".book-filter"));
    const allOpen = bookEls.length > 0 && bookEls.every((el) => el.classList.contains("is-open"));
    toggleExpandBtn.textContent = allOpen ? "Collapse all" : "Expand all";
    toggleExpandBtn.setAttribute("aria-expanded", String(allOpen));
  }

  function applySelectionChange() {
    updateFilterStates();
    updateResults(true);
    syncControls();
    announceResults();
  }

  filtersEl.addEventListener("change", (e) => {
    const input = e.target.closest(".filter-check");
    if (!input) return;
    const ids = (input.dataset.decks || input.dataset.deck || "").split("|").filter(Boolean);
    if (input.checked) {
      ids.forEach((id) => selected.add(id));
    } else {
      ids.forEach((id) => selected.delete(id));
    }
    applySelectionChange();
  });

  filtersEl.addEventListener("click", (e) => {
    const expandBtn = e.target.closest(".book-expand");
    if (!expandBtn) return;
    const bookFilter = expandBtn.closest(".book-filter");
    if (!bookFilter) return;
    const open = bookFilter.classList.toggle("is-open");
    expandBtn.setAttribute("aria-expanded", String(open));
    syncExpandLabel();
  });

  selectAllBtn.addEventListener("click", () => {
    allDeckIds.forEach((id) => selected.add(id));
    applySelectionChange();
  });

  clearAllBtn.addEventListener("click", () => {
    selected.clear();
    applySelectionChange();
  });

  toggleExpandBtn.addEventListener("click", () => {
    const bookEls = Array.from(filtersEl.querySelectorAll(".book-filter"));
    const anyClosed = bookEls.some((el) => !el.classList.contains("is-open"));
    bookEls.forEach((el) => {
      el.classList.toggle("is-open", anyClosed);
      const btn = el.querySelector(".book-expand");
      if (btn) btn.setAttribute("aria-expanded", String(anyClosed));
    });
    syncExpandLabel();
  });

  /* ---------- Sidebar (mobile) ---------- */
  function openSidebar() {
    libraryPanel.classList.add("is-open");
    sidebarBackdrop.hidden = false;
    openLibraryBtn.setAttribute("aria-expanded", "true");
    document.body.classList.add("sidebar-open");
  }

  function closeSidebar() {
    if (!libraryPanel.classList.contains("is-open")) return;
    libraryPanel.classList.remove("is-open");
    sidebarBackdrop.hidden = true;
    openLibraryBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("sidebar-open");
  }

  openLibraryBtn.addEventListener("click", () => {
    if (libraryPanel.classList.contains("is-open")) closeSidebar();
    else openSidebar();
  });
  sidebarCloseBtn.addEventListener("click", closeSidebar);
  sidebarBackdrop.addEventListener("click", closeSidebar);
  if (sidebarDoneBtn) sidebarDoneBtn.addEventListener("click", closeSidebar);

  /* ---------- Search, visible list ---------- */
  function matchesQuery(card, q) {
    const ql = q.toLowerCase();
    if (card._search.normal.includes(ql)) return true;
    if (/[\u4e00-\u9fff]/.test(ql)) return false;
    const qc = toneless(ql).replace(/\s+/g, "");
    if (!qc) return false;
    return card._search.compact.some((part) => part && part.includes(qc));
  }

  function getVisibleCards() {
    const q = searchInput.value.trim();
    if (selected.size === 0) return [];
    const list = [];
    for (const card of allCards) {
      if (!selected.has(card._deck.id)) continue;
      if (q && !matchesQuery(card, q)) continue;
      list.push(card);
    }
    if (shuffleOn) {
      list.sort((a, b) => (shuffleRank.get(a.id) || 0) - (shuffleRank.get(b.id) || 0));
    }
    return list;
  }

  function scopeSummary() {
    if (selected.size === 0) return "nothing selected";
    if (selected.size === allDeckIds.length) return "all books & lessons";
    const parts = [];
    books.forEach((book) => {
      const bookDecks = allBookDeckIds.get(book.id);
      const selBook = bookDecks.filter((id) => selected.has(id));
      if (!selBook.length) return;
      if (selBook.length === bookDecks.length) {
        parts.push(book.title);
        return;
      }
      const bits = [];
      book.lessons.forEach((lesson) => {
        const lDecks = lesson.decks.map((d) => d.id);
        const selL = lDecks.filter((id) => selected.has(id));
        if (!selL.length) return;
        if (selL.length === lDecks.length) {
          bits.push(`Lesson ${lesson.number}`);
        } else if (selL.length === 1) {
          const deck = lesson.decks.find((d) => d.id === selL[0]);
          bits.push(`Lesson ${lesson.number} ${deck && deck.kind === "supp" ? "supp." : "core"}`);
        } else {
          bits.push(`Lesson ${lesson.number}`);
        }
      });
      if (bits.length === 1) parts.push(`${book.title} · ${bits[0]}`);
      else if (bits.length <= 2) parts.push(`${book.title} · ${bits.join(", ")}`);
      else parts.push(`${book.title} · ${bits.length} lessons`);
    });
    if (parts.length <= 2) return parts.join(" · ");
    return `${parts.slice(0, 2).join(" · ")} +${parts.length - 2} more`;
  }

  function updateCounts() {
    let selectedCardCount = 0;
    selected.forEach((id) => {
      selectedCardCount += deckCardCount.get(id) || 0;
    });
    const visible = currentVisible.length;
    visibleCountEl.textContent = visible.toLocaleString("en-US");
    if (sidebarDoneCount) sidebarDoneCount.textContent = visible.toLocaleString("en-US");
    scopeTotalEl.textContent = ` of ${selectedCardCount.toLocaleString("en-US")}`;
    cardsWordEl.textContent = visible === 1 ? "card" : "cards";
    const q = searchInput.value.trim();
    const parts = [scopeSummary()];
    if (q) parts.push(`search “${q}”`);
    scopeNoteEl.textContent = ` · ${parts.join(" · ")}`;
  }

  function announceResults() {
    const total = currentVisible.length;
    const q = searchInput.value.trim();
    let msg = total === 0 ? "No cards visible." : `Showing ${total} card${total === 1 ? "" : "s"}.`;
    if (q) msg += ` Search: ${q}.`;
    announcement(msg);
  }

  function syncControls() {
    selectAllBtn.disabled = selected.size === allDeckIds.length;
    clearAllBtn.disabled = selected.size === 0;
  }

  /* ---------- Card markup ---------- */
  function cardHTML(card, isViewer) {
    const book = card._book;
    const lesson = card._lesson;
    const deck = card._deck;
    const isSupp = deck.kind === "supp";
    const concealed = mode === "test" && !revealed.has(card.id);
    const lenClass = wordLengthClass(card.w);
    const classes = ["vocab-card", isViewer ? "is-viewer" : "", concealed ? "is-concealed" : ""]
      .filter(Boolean)
      .join(" ");
    const posLabel = card.pos && card.pos !== "—" ? card.pos : "phrase";
    const posClass = card.pos === "—" ? "pos-badge is-phrase" : "pos-badge";
    const revealBtn = concealed
      ? `<button type="button" class="card-reveal-btn" aria-label="Reveal pinyin, meaning and example for ${escapeAttr(card.w)}"></button>`
      : "";
    return `<article class="${classes}" role="listitem" data-id="${escapeAttr(card.id)}">
      <div class="card-ribbons" aria-hidden="true"><i class="r1"></i><i class="r2"></i><i class="r3"></i></div>
      <div class="card-top">
        <div class="card-context">
          <span class="mini-seal${isSupp ? " is-supp" : ""}" aria-hidden="true">${isSupp ? "补" : "词"}</span>
          <span class="context-text">${escapeHtml(book.title)} · Lesson ${lesson.number}</span>
          <span class="context-tag${isSupp ? " is-supp" : ""}">${isSupp ? "Supplementary" : "Core"}</span>
        </div>
        <div class="card-audio">
          <button type="button" class="audio-btn" data-audio="word" aria-label="Play pronunciation of ${escapeAttr(card.w)}" title="Play word">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.5a8 8 0 0 1 0 11"/></svg>
          </button>
        </div>
      </div>
      <div class="card-word ${lenClass}">${escapeHtml(card.w)}</div>
      <div class="answer-wrap">
        <div class="card-answer">
          <p class="card-pinyin">${escapeHtml(card.p)}</p>
          <p class="card-meaning"><span class="${posClass}">${escapeHtml(posLabel)}</span><span class="meaning-text">${escapeHtml(card.en)}</span></p>
          <div class="sentence-box">
            <div class="sentence-head">
              <span class="sentence-label">Example</span>
              <button type="button" class="audio-btn" data-audio="sentence" aria-label="Play example sentence" title="Play example sentence">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.5a8 8 0 0 1 0 11"/></svg>
              </button>
            </div>
            <p class="sentence-zh">${highlightChinese(card)}</p>
            <p class="sentence-pinyin">${card.x[1]}</p>
            <p class="sentence-en">${escapeHtml(card.x[2])}</p>
          </div>
        </div>
        <div class="conceal-cover" aria-hidden="true">
          <span class="conceal-eye"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg></span>
          <span class="conceal-title">Tap to reveal</span>
          <span class="conceal-sub">Pinyin, meaning &amp; example</span>
          <span class="conceal-bars" aria-hidden="true"><i></i><i></i><i></i></span>
        </div>
        ${revealBtn}
      </div>
    </article>`;
  }

  function emptyHTML() {
    const q = searchInput.value.trim();
    if (selected.size === 0) {
      return `<div class="empty-seal" aria-hidden="true">空</div>
        <h2>No words selected</h2>
        <p>Choose a book, a lesson or a supplementary set from the library to start reviewing.</p>
        <div class="empty-actions">
          <button type="button" class="primary-btn" data-empty-action="select-all">Select all books</button>
          ${q ? '<button type="button" class="ghost-btn" data-empty-action="clear-search">Clear search</button>' : ""}
        </div>`;
    }
    return `<div class="empty-seal" aria-hidden="true">空</div>
      <h2>No matches</h2>
      <p>No cards match “${escapeHtml(q)}” in the current selection. Try a Chinese character, pinyin or an English word.</p>
      <div class="empty-actions">
        <button type="button" class="primary-btn" data-empty-action="clear-search">Clear search</button>
        <button type="button" class="ghost-btn" data-empty-action="select-all">Select all books</button>
      </div>`;
  }

  function updateHideAll() {
    const anyRevealed = mode === "test" && currentVisible.some((c) => revealed.has(c.id));
    hideAllBtn.hidden = !anyRevealed;
  }

  /* ---------- Grid rendering ---------- */
  function renderGrid(reset) {
    const total = currentVisible.length;
    if (total === 0) {
      cardsEl.innerHTML = "";
      renderedCount = 0;
      emptyEl.innerHTML = emptyHTML();
      emptyEl.hidden = false;
      loadMoreWrap.hidden = true;
      return;
    }
    emptyEl.hidden = true;
    emptyEl.innerHTML = "";
    if (reset) {
      cardsEl.innerHTML = "";
      renderedCount = 0;
    }
    const upTo = Math.min(renderLimit, total);
    if (upTo > renderedCount) {
      const html = currentVisible.slice(renderedCount, upTo).map((c) => cardHTML(c, false)).join("");
      cardsEl.insertAdjacentHTML("beforeend", html);
      renderedCount = upTo;
    }
    if (total > upTo) {
      loadMoreWrap.hidden = false;
      loadMoreBtn.textContent = "Show more cards";
      loadMoreNote.textContent = `Showing ${upTo.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} visible cards`;
    } else {
      loadMoreWrap.hidden = true;
    }
  }

  function updateResults(resetLimit) {
    currentVisible = getVisibleCards();
    if (resetLimit) renderLimit = PAGE_SIZE;
    if (renderLimit > currentVisible.length) {
      // keep PAGE_SIZE-ish window even when list shrinks; render uses min
    }
    renderGrid(true);
    updateCounts();
    syncControls();
    updateHideAll();
  }

  loadMoreBtn.addEventListener("click", () => {
    renderLimit += PAGE_SIZE;
    renderGrid(false);
    updateHideAll();
  });

  emptyEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-empty-action]");
    if (!btn) return;
    const action = btn.dataset.emptyAction;
    if (action === "select-all") {
      allDeckIds.forEach((id) => selected.add(id));
      applySelectionChange();
      if (searchInput.value.trim()) {
        // keep search but if no matches anywhere, still fine
      }
    } else if (action === "clear-search") {
      clearSearch();
    }
  });

  function clearSearch() {
    searchInput.value = "";
    searchClearBtn.hidden = true;
    updateResults(true);
    syncControls();
    announceResults();
    searchInput.focus();
  }

  searchInput.addEventListener("input", () => {
    searchClearBtn.hidden = searchInput.value.length === 0;
    updateResults(true);
    announceResults();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && searchInput.value) {
      e.preventDefault();
      clearSearch();
    }
  });

  searchClearBtn.addEventListener("click", clearSearch);

  /* ---------- Mode switch ---------- */
  function setMode(nextMode) {
    if (nextMode !== "study" && nextMode !== "test") return;
    if (mode === nextMode) return;
    mode = nextMode;
    revealed.clear();
    modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (mode === "test") {
      modeHintEl.hidden = false;
      modeHintEl.textContent = "Self-test hides pinyin, meaning and example. Tap any card to reveal its answer.";
    } else {
      modeHintEl.hidden = true;
      modeHintEl.textContent = "";
    }
    studyModePill.textContent = mode === "test" ? "Self-test" : "Study mode";
    renderGrid(true);
    updateHideAll();
    if (viewerOpen) renderViewer();
    announcement(mode === "test" ? "Self-test mode on. Answers hidden." : "Study mode on. Answers visible.");
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  /* ---------- Shuffle ---------- */
  shuffleBtn.addEventListener("click", () => {
    shuffleOn = !shuffleOn;
    if (shuffleOn) {
      const ids = allCards.map((c) => c.id);
      for (let i = ids.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      ids.forEach((id, index) => shuffleRank.set(id, index));
      shuffleLabel.textContent = "Shuffled";
    } else {
      shuffleLabel.textContent = "Shuffle";
    }
    shuffleBtn.setAttribute("aria-pressed", String(shuffleOn));
    updateResults(true);
    announceResults();
  });

  /* ---------- Hide all (self-test) ---------- */
  hideAllBtn.addEventListener("click", () => {
    if (!revealed.size) return;
    revealed.clear();
    renderGrid(true);
    updateHideAll();
    if (viewerOpen) renderViewer();
    announcement("All answers hidden.");
  });

  /* ---------- Speech ---------- */
  const canSpeak =
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined";
  let zhVoice = null;

  function pickVoice() {
    if (!canSpeak) return;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      zhVoice =
        voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
        voices.find((v) => /^zh/i.test(v.lang)) ||
        voices.find((v) => /chinese|中文|普通话|mandarin/i.test(`${v.name} ${v.lang}`)) ||
        null;
    } catch (err) {
      zhVoice = null;
    }
  }

  if (!canSpeak) {
    document.body.classList.add("no-tts");
  } else {
    pickVoice();
    try {
      if ("onvoiceschanged" in window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = pickVoice;
      }
    } catch (err) {
      /* ignore */
    }
  }

  function speak(text) {
    if (!canSpeak || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      if (zhVoice) utterance.voice = zhVoice;
      utterance.rate = String(text).length > 12 ? 0.88 : 0.82;
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      /* ignore speech errors */
    }
  }

  function handleCardClick(e) {
    const audioBtn = e.target.closest(".audio-btn");
    if (audioBtn) {
      e.preventDefault();
      e.stopPropagation();
      const cardEl = audioBtn.closest(".vocab-card");
      const card = cardEl ? cardById.get(cardEl.dataset.id) : null;
      if (!card) return;
      if (audioBtn.dataset.audio === "sentence") speak(card.x[0]);
      else speak(card.w);
      return;
    }
    if (mode !== "test") return;
    const cardEl = e.target.closest(".vocab-card");
    if (!cardEl || !cardEl.classList.contains("is-concealed")) return;
    revealCard(cardEl.dataset.id);
  }

  function revealCard(id) {
    const card = cardById.get(id);
    if (!card) return;
    revealed.add(id);
    const selectors = [
      cardsEl.querySelector(`.vocab-card[data-id="${id}"]`),
      stage.querySelector(`.vocab-card[data-id="${id}"]`),
    ];
    selectors.forEach((el) => {
      if (!el) return;
      el.classList.remove("is-concealed");
      const btn = el.querySelector(".card-reveal-btn");
      if (btn) btn.remove();
    });
    updateHideAll();
  }

  cardsEl.addEventListener("click", handleCardClick);
  stage.addEventListener("click", handleCardClick);

  /* ---------- One by one viewer ---------- */
  function renderViewer() {
    const card = viewerCards[viewerIndex];
    if (!card) return;
    const book = card._book;
    const lesson = card._lesson;
    const deck = card._deck;
    studySectionEl.textContent = `${book.title} · Lesson ${lesson.number} · ${lesson.zhTitle} ${lesson.enTitle} · ${
      deck.kind === "supp" ? "Supplementary words" : "Lesson vocabulary"
    }`;
    stage.innerHTML = cardHTML(card, true);
    studyProgressEl.textContent = `${viewerIndex + 1} / ${viewerCards.length}`;
    studyProgressBar.style.width = `${((viewerIndex + 1) / viewerCards.length) * 100}%`;
    studyPrevBtn.disabled = viewerIndex === 0;
    studyNextBtn.disabled = viewerIndex === viewerCards.length - 1;
    studyModePill.textContent = mode === "test" ? "Self-test" : "Study mode";
    stage.scrollTop = 0;
  }

  function openViewer() {
    if (!currentVisible.length) return;
    viewerCards = currentVisible.slice();
    viewerIndex = 0;
    viewerOpen = true;
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    overlay.hidden = false;
    document.body.classList.add("study-open");
    renderViewer();
    window.requestAnimationFrame(() => {
      try {
        dialog.focus({ preventScroll: true });
      } catch (err) {
        dialog.focus();
      }
    });
  }

  function closeViewer() {
    if (!viewerOpen) return;
    viewerOpen = false;
    overlay.hidden = true;
    document.body.classList.remove("study-open");
    stage.innerHTML = "";
    viewerCards = [];
    if (canSpeak) {
      try {
        window.speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
    }
    if (lastFocus && document.contains(lastFocus)) {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (err) {
        lastFocus.focus();
      }
    }
    lastFocus = null;
  }

  function goViewer(delta) {
    if (!viewerOpen) return;
    const next = viewerIndex + delta;
    if (next < 0 || next >= viewerCards.length) return;
    viewerIndex = next;
    if (canSpeak) {
      try {
        window.speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
    }
    renderViewer();
    if (delta > 0 && studyNextBtn.disabled) {
      (studyPrevBtn.disabled ? dialog : studyPrevBtn).focus();
    } else if (delta < 0 && studyPrevBtn.disabled) {
      (studyNextBtn.disabled ? dialog : studyNextBtn).focus();
    }
  }

  studyOpenBtn.addEventListener("click", openViewer);
  studyCloseBtn.addEventListener("click", closeViewer);
  studyPrevBtn.addEventListener("click", () => goViewer(-1));
  studyNextBtn.addEventListener("click", () => goViewer(1));
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeViewer();
  });

  /* ---------- Global keyboard ---------- */
  document.addEventListener("keydown", (e) => {
    if (viewerOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeViewer();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goViewer(-1);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goViewer(1);
        return;
      }
      if (e.key === "Tab") {
        const focusables = Array.from(
          dialog.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null && window.getComputedStyle(el).visibility !== "hidden");
        if (!focusables.length) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === dialog || !dialog.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialog.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (e.key === "Escape" && libraryPanel.classList.contains("is-open")) {
      closeSidebar();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 960) closeSidebar();
  });

  /* ---------- Init ---------- */
  const stats = DATA.stats || {};
  const statBooks = $("stat-books");
  const statLessons = $("stat-lessons");
  const statCards = $("stat-cards");
  if (statBooks) statBooks.textContent = String(stats.books != null ? stats.books : books.length);
  if (statLessons)
    statLessons.textContent = String(
      stats.lessons != null ? stats.lessons : books.reduce((n, b) => n + b.lessons.length, 0)
    );
  if (statCards)
    statCards.textContent = Number(
      stats.cards != null ? stats.cards : allCards.length
    ).toLocaleString("en-US");

  buildFilters();
  syncExpandLabel();
  updateFilterStates();
  updateResults(true);
  syncControls();
  document.documentElement.classList.remove("is-loading");
  cardsEl.removeAttribute("aria-busy");
})();
