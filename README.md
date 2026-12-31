# Hanyu Vocab Bookmarks

Vocabulary bookmarks for **Hanyu Jiaocheng (3rd Edition)**, Books 1–3 (six volumes: 1-1, 1-2, 2-1, 2-2, 3-1, 3-2).

Every card shows a simplified Chinese word, its pinyin, an English meaning, and one simple example sentence with Chinese, pinyin and English. Cards are organised by **book → lesson → core vocabulary / supplementary words**.

## Open it

Double-click `index.html`, or open it in any modern browser. No server or installation is needed — the site works offline once loaded.

## How to use

- **Filters (book and lesson menu)**: select whole books, single lessons, or just the supplementary words for a lesson. A check mark means included, a cross means hidden, and a dash means partly selected. Use **Select all**, **Clear**, and **Expand all / Collapse all** for quick changes. On small screens, open the menu with **Filters**; close it with **Close**, the **Show N cards** button, tapping outside, or `Esc`.
- **Search**: find cards by Chinese character, pinyin (with or without tones and spaces) or English meaning.
- **Study / Self-test**: Study shows everything at once. Self-test hides pinyin, meaning and example until you tap a card; **Hide all** hides every revealed answer again.
- **Shuffle**: randomize the order of the visible cards while keeping your current selection and search.
- **One by one**: study the visible cards in a focused single-card viewer, in the current filtered and shuffled order. Use **Previous** / **Next** (or the left / right arrow keys) to move between cards, and **Close** (or `Esc`) to return to the grid.
- **Audio**: when your browser supports Chinese speech synthesis, tap the speaker buttons to hear a word or its example sentence.
- The layout adapts to desktop and mobile screens.

## Collection

- 6 books, 76 lessons, 3,369 word cards
- 3,347 regular words and phrases plus 22 grammar patterns / suffixes
- Words and definitions follow the 3rd-edition Hanyu Jiaocheng lesson vocabulary and supplementary word lists
- Example sentences are original, simple sentences written for this project; sentence pinyin is generated with `pypinyin` and corrected against the textbook pinyin for each target word

## Files

- `index.html` — page structure and inlined styles (inlined so the first paint does not wait for a separate CSS request)
- `data.js` — generated vocabulary data (books, lessons, cards, sentences)
- `app.js` — filters, search, self-test mode, shuffle, one-by-one viewer, speech and accessibility
- `LICENSE` — MIT license

## License

MIT License © 2026 Ali (Guliyev-Ali). See [LICENSE](LICENSE).
