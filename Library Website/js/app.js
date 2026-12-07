/*
 * Heartwood LLC Book Sorter — the page itself: scanner input and results display.
 */
(function () {
  'use strict';

  var input = document.getElementById('isbn');
  var statusEl = document.getElementById('status');
  var statusText = document.getElementById('status-text');
  var resultEl = document.getElementById('result');
  var historyEl = document.getElementById('history');
  var historyList = document.getElementById('history-list');
  var manualForm = document.getElementById('manual');
  var manualInput = document.getElementById('manual-q');

  var HISTORY_KEY = 'heartwood-book-sorter-history';
  var cache = {};          // results already fetched this session (re-scans are instant)
  var runId = 0;           // ignores answers from an older scan if a new one has started
  var replaceNext = false; // the next scan/paste replaces what is in the box
  var lastKeyAt = 0, fastKeys = 0, settleTimer = null;

  /* ---------- tiny DOM helper (book data is untrusted text, so no innerHTML) ---------- */

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] == null || attrs[k] === false) return;
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    [].concat(kids || []).forEach(function (kid) {
      if (kid == null || kid === false) return;
      el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return el;
  }
  function svg(path, viewBox) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', viewBox || '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', path);
    s.appendChild(p);
    return s;
  }
  function link(text, href, cls) {
    return h('a', { href: href, target: '_blank', rel: 'noopener', class: cls || null, text: text });
  }
  function safeUrl(u) { return /^https:\/\//.test(u || '') ? u : ''; }

  /* ---------- ISBN handling ---------- */

  function valid13(s) {
    if (!/^97[89]\d{10}$/.test(s)) return false;
    var sum = 0;
    for (var i = 0; i < 13; i++) sum += (+s.charAt(i)) * (i % 2 ? 3 : 1);
    return sum % 10 === 0;
  }
  function valid10(s) {
    if (!/^\d{9}[\dX]$/.test(s)) return false;
    var sum = 0;
    for (var i = 0; i < 10; i++) sum += (10 - i) * (s.charAt(i) === 'X' ? 10 : +s.charAt(i));
    return sum % 11 === 0;
  }
  function to13(s10) {
    var core = '978' + s10.slice(0, 9), sum = 0;
    for (var i = 0; i < 12; i++) sum += (+core.charAt(i)) * (i % 2 ? 3 : 1);
    return core + ((10 - (sum % 10)) % 10);
  }

  // Works out what is in the box. kind: 'isbn13' | 'isbn10' | 'partial' | 'bad' | 'empty'
  function read(raw) {
    var d = String(raw || '').toUpperCase().replace(/[^0-9X]/g, '');
    if (!d) return { kind: 'empty' };
    if (d.length >= 13) {
      if (valid13(d.slice(0, 13))) return { kind: 'isbn13', isbn: d.slice(0, 13) };   // also covers the 5-digit price add-on
      var m = /97[89]\d{10}/.exec(d);
      if (m && valid13(m[0])) return { kind: 'isbn13', isbn: m[0] };
      if (/^97[89]/.test(d)) return { kind: 'bad', msg: 'That number didn’t read cleanly — please scan it again.' };
      return { kind: 'bad', msg: 'That isn’t an ISBN barcode. Scan the barcode that starts with 978 or 979.' };
    }
    if (d.length === 10 && valid10(d)) return { kind: 'isbn10', isbn: to13(d), looks13: /^97[89]/.test(d) };
    if (d.length === 12 && !/^97[89]/.test(d)) {
      return { kind: 'bad', msg: 'That looks like a store UPC code, not the ISBN. Try the barcode inside the front cover, or type the ISBN.' };
    }
    return { kind: 'partial', digits: d.length };
  }

  /* ---------- status line ---------- */

  function setStatus(kind, text) {
    statusEl.className = 'status status--' + kind;
    statusText.textContent = text;
  }

  /* ---------- scanner input ---------- */

  function focusBox() {
    if (document.activeElement !== input) input.focus({ preventScroll: true });
  }

  function markForReplace() {
    replaceNext = true;
    try { input.select(); } catch (e) { /* ignore */ }
  }

  // Called whenever the text in the box changes.
  function changed(pasted) {
    var now = performance.now();
    fastKeys = pasted ? 99 : (now - lastKeyAt < 70 ? fastKeys + 1 : 0);
    lastKeyAt = now;
    clearTimeout(settleTimer);
    var r = read(input.value);
    if (r.kind === 'isbn13') { start(r.isbn); return; }
    if (r.kind === 'isbn10' && pasted) { start(r.isbn); return; }
    // Wait a moment in case more characters are still arriving from the scanner.
    settleTimer = setTimeout(settle, 320);
  }

  function settle() {
    var r = read(input.value);
    var scanned = fastKeys >= 5;     // arrived in a burst (scanner or paste), not typed by hand
    if (r.kind === 'isbn13') { start(r.isbn); return; }
    if (r.kind === 'isbn10' && (scanned || !r.looks13)) { start(r.isbn); return; }
    if (r.kind === 'empty') { setStatus('ready', 'Ready to scan'); return; }
    if (r.kind === 'bad') { setStatus('error', r.msg); markForReplace(); return; }
    if (scanned) {
      setStatus('error', 'That scan was incomplete (' + r.digits + ' digits). Please scan again.');
      markForReplace();
    } else {
      setStatus('done', 'Typing… an ISBN has 13 digits (' + (r.digits || 0) + ' so far)');
    }
  }

  // New text replaces the old text — but the old text stays put until then.
  input.addEventListener('beforeinput', function (e) {
    if (replaceNext && e.inputType && e.inputType.indexOf('insert') === 0) {
      input.value = '';
      replaceNext = false;
    }
  });

  input.addEventListener('paste', function (e) {
    var text = (e.clipboardData || window.clipboardData).getData('text');
    e.preventDefault();
    replaceNext = false;
    input.value = String(text || '').trim();
    changed(true);
  });

  input.addEventListener('input', function () { changed(false); });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === 'Tab') {      // some scanners add Enter or Tab after the number
      e.preventDefault();
      clearTimeout(settleTimer);
      fastKeys = 99;
      settle();
    }
  });

  input.addEventListener('focus', function () { if (replaceNext) { try { input.select(); } catch (e) { /* ignore */ } } });

  // A scan should land in the box no matter where the cursor was left
  // (unless the title box is in use: a scan there is handled by that box).
  document.addEventListener('keydown', function (e) {
    if (e.target === input || e.target === manualInput || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9xX]$/.test(e.key)) focusBox();
  });
  document.addEventListener('paste', function (e) {
    if (e.target === input || e.target === manualInput) return;
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (!text) return;
    e.preventDefault();
    focusBox();
    replaceNext = false;
    input.value = String(text).trim();
    changed(true);
  });
  window.addEventListener('focus', function () { if (document.activeElement !== manualInput) focusBox(); });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('a, button, summary, input, details, label, form')) focusBox();
  });

  /* ---------- typing a book in by hand ---------- */

  // Hand an ISBN to the normal lookup, exactly as if it had been scanned.
  function runIsbn(isbn) {
    manualInput.value = '';
    replaceNext = false;
    input.value = isbn;
    start(isbn);
  }

  manualForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = manualInput.value.trim();
    if (!q) { manualInput.focus(); return; }
    var r = read(q), digits = q.replace(/[^0-9]/g, '').length;
    var wordy = /[a-z]/i.test(q.replace(/x\s*$/i, ''));
    if (!wordy && (r.kind === 'isbn13' || r.kind === 'isbn10')) { runIsbn(r.isbn); return; }
    if (!wordy && digits >= 10) {            // meant as an ISBN, but it does not check out
      setStatus('error', r.kind === 'bad' ? r.msg : 'That ISBN isn’t complete — an ISBN has 10 or 13 digits.');
      return;
    }
    findByTitle(q);
  });

  // If the scanner fires while the cursor is in the title box, treat it as a scan.
  manualInput.addEventListener('input', function () {
    var v = manualInput.value;
    if (/[a-wyz]/i.test(v)) return;
    var r = read(v);
    if (r.kind === 'isbn13') runIsbn(r.isbn);
  });

  function findByTitle(q) {
    clearTimeout(settleTimer);
    var my = ++runId;
    if (navigator.onLine === false) {
      setStatus('error', 'No internet connection.');
      renderMessage('error', 'No internet connection', ['This tool looks every book up online. Reconnect and try again.']);
      return;
    }
    setStatus('busy', 'Searching for “' + q + '”…');
    clear(resultEl);
    resultEl.appendChild(h('section', { class: 'card loading' }, [h('p', { class: 'loading__title', text: 'Searching for “' + q + '”…' })]));

    window.HWSources.search(q).then(function (res) {
      if (my !== runId) return;
      var items = (res.items || []).map(function (c) {
        var r = read(c.isbn);
        c.isbn = r.kind === 'isbn13' || r.kind === 'isbn10' ? r.isbn : '';
        return c;
      }).filter(function (c) { return c.isbn; });
      if (res.status !== 'ok' && res.status !== 'notfound') {
        setStatus('error', 'Couldn’t reach the book databases.');
        renderMessage('error', 'Couldn’t reach the book databases', ['Check the internet connection, then try again.']);
        return;
      }
      if (!items.length) {
        setStatus('error', 'No book found for “' + q + '”.');
        renderMessage('error', 'No book found', [
          'Nothing matched “' + q + '”. Check the spelling, or add the author’s last name and try again.',
          'If the book has an ISBN printed on the back cover or the copyright page, you can type that instead.'
        ]);
        return;
      }
      if (items.length === 1) { runIsbn(items[0].isbn); return; }
      setStatus('done', 'Choose the book from the list below.');
      renderPicks(q, items);
    }).catch(function (err) {
      if (my !== runId) return;
      console.error(err);
      setStatus('error', 'Something went wrong — please try again.');
      renderMessage('error', 'Something went wrong', ['The search could not be completed. Check the internet connection and try again.']);
    });
  }

  function renderPicks(q, items) {
    clear(resultEl);
    var rows = items.map(function (c) {
      var cover = safeUrl(c.cover) ? h('img', { class: 'pick__cover', alt: '', src: c.cover }) : h('span', { class: 'pick__cover' });
      if (cover.tagName === 'IMG') cover.addEventListener('error', function () { cover.removeAttribute('src'); cover.style.visibility = 'hidden'; });
      var by = [c.authors.slice(0, 2).join(', '), c.year, c.publisher].filter(Boolean).join(' · ');
      var btn = h('button', { type: 'button', class: 'pick' }, [
        cover,
        h('span', { class: 'pick__text' }, [
          h('span', { class: 'pick__name', text: c.title + (c.subtitle ? ': ' + c.subtitle : '') }),
          by ? h('span', { class: 'pick__by', text: by }) : null
        ]),
        h('span', { class: 'pick__go', 'aria-hidden': 'true', text: 'Choose ›' })
      ]);
      btn.addEventListener('click', function () { runIsbn(c.isbn); });
      return h('li', {}, [btn]);
    });
    resultEl.appendChild(h('section', { class: 'card picks', 'aria-label': 'Books found' }, [
      h('h2', { class: 'picks__title', text: 'Which book is it?' }),
      h('p', { class: 'picks__hint', text: 'Results for “' + q + '”. Not here? Add the author’s last name and search again.' }),
      h('ul', { class: 'picks__list' }, rows)
    ]));
  }

  /* ---------- running a lookup ---------- */

  var SOURCE_ORDER = ['csm', 'openLibrary', 'loc', 'google'];
  // Secondary source: checked for the age range only, and weighted below the main four.
  var EXTRA_SOURCES = ['lexile'];
  var SOURCE_NAMES = {
    csm: 'Common Sense Media', openLibrary: 'Open Library', loc: 'Library of Congress', google: 'Google Books',
    lexile: 'Lexile Find a Book'
  };

  function start(isbn) {
    clearTimeout(settleTimer);
    markForReplace();
    var my = ++runId;

    if (cache[isbn]) { show(cache[isbn]); return; }
    if (navigator.onLine === false) {
      setStatus('error', 'No internet connection.');
      renderMessage('error', 'No internet connection', ['This tool looks every book up online. Reconnect and scan again.']);
      return;
    }

    setStatus('busy', 'Looking up ' + isbn + '…');
    var progress = renderLoading(isbn);

    window.HWSources.lookup(isbn, function (key, status) {
      if (my === runId) progress(key, status);
    }).then(function (book) {
      var entry = { book: book, result: book.found ? window.HWClassify.classify(book) : null };
      if (book.found) cache[isbn] = entry;
      if (my !== runId) return;
      show(entry);
      if (book.found) remember(entry);
    }).catch(function (err) {
      if (my !== runId) return;
      console.error(err);
      setStatus('error', 'Something went wrong — please scan again.');
      renderMessage('error', 'Something went wrong', ['The lookup could not be completed. Check the internet connection and scan again.']);
    });
  }

  function show(entry) {
    var book = entry.book;
    if (!book.found) {
      var st = book.sources, allDown = SOURCE_ORDER.every(function (k) { return st[k].status === 'error' || st[k].status === 'limited' || st[k].status === 'unreachable'; });
      if (allDown) {
        setStatus('error', 'Couldn’t reach the book databases.');
        renderMessage('error', 'Couldn’t reach the book databases', ['Check the internet connection, then scan the book again.']);
      } else {
        setStatus('error', 'No record found for ' + book.isbn + '.');
        renderMessage('error', 'Book not found', [
          'None of the sources has a record for ISBN ' + book.isbn + '. It may be very new, self-published, or a number that didn’t scan correctly.',
          h('span', {}, ['Try scanning again, or look it up by hand on ',
            link('Common Sense Media', 'https://www.commonsensemedia.org/book-reviews'), ' or ',
            link('Google Books', 'https://www.google.com/search?tbm=bks&q=isbn:' + book.isbn), '.'])
        ]);
      }
      focusBox();
      return;
    }
    var r = entry.result;
    setStatus('done', 'Done — ' + r.designation + (r.genre ? ' · ' + r.genre.name : '') + '. Ready for the next scan.');
    renderResult(book, r);
    focusBox();
    if (replaceNext) { try { input.select(); } catch (e) { /* ignore */ } }
  }

  /* ---------- rendering ---------- */

  var STATUS_TEXT = {
    ok: 'Found', notfound: 'No record for this book', limited: 'Daily limit reached — skipped',
    error: 'Could not be reached', unreachable: 'Could not be reached', wait: 'Checking…'
  };

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  function renderLoading(isbn) {
    clear(resultEl);
    var rows = {};
    var list = h('ul', { class: 'sources' }, SOURCE_ORDER.map(function (k) {
      var mark = h('span', { class: 'spinner' });
      var small = h('small', { text: STATUS_TEXT.wait });
      rows[k] = { mark: mark, small: small };
      return h('li', {}, [mark, h('span', {}, [h('b', { text: SOURCE_NAMES[k] }), small])]);
    }));
    resultEl.appendChild(h('section', { class: 'card loading' }, [
      h('p', { class: 'loading__title', text: 'Checking ISBN ' + isbn + '…' }), list
    ]));
    return function (key, status) {
      var row = rows[key]; if (!row) return;
      row.mark.className = 'dot ' + (status === 'ok' ? 'dot--ok' : status === 'notfound' ? 'dot--miss' : 'dot--bad');
      row.small.textContent = STATUS_TEXT[status] || status;
    };
  }

  function renderMessage(kind, title, lines) {
    clear(resultEl);
    resultEl.appendChild(h('section', { class: 'card message message--' + kind },
      [h('h2', { text: title })].concat(lines.map(function (l) { return h('p', {}, [l]); }))));
  }

  var WARN_ICON = 'M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z';
  var BUBBLE_ICON = 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z';

  function becauseLine(book, r) {
    var mine = r.reasons.filter(function (x) { return x.side === r.designation; }).slice(0, 2);
    if (!mine.length) return null;
    var parts = [h('b', { text: 'Why ' + r.designation + ': ' })];
    mine.forEach(function (x, i) {
      if (i) parts.push(' · ');
      parts.push(x.source + ': ' + x.text);
    });
    return h('p', { class: 'book__because' }, parts);
  }

  function renderResult(book, r) {
    clear(resultEl);

    /* the answer: shelf + genre */
    var shelf = h('div', { class: 'shelf shelf--' + r.designation }, [
      h('div', { class: 'spine', 'aria-hidden': 'true' }, [
        h('span', { class: 'spine__code', text: r.designation }),
        r.authorLetters ? h('span', { class: 'spine__letters', text: r.authorLetters }) : null
      ]),
      h('div', { class: 'shelf__text' }, [
        h('p', { class: 'eyebrow', text: 'Spine label · ' + r.designation }),
        h('p', { class: 'shelf__name', text: r.label }),
        h('p', { class: 'shelf__sub', text: r.sublabel })
      ])
    ]);

    var genreKids;
    if (r.genre) {
      var chips = [];
      if (r.graphicNovel) chips.push(h('span', { class: 'chip chip--gn' }, [svg(BUBBLE_ICON), 'Graphic novel — add the GN spine symbol']));
      if (r.genre.fromGuide) chips.push(h('span', { class: 'chip', text: 'Placed by your genre guide' }));
      else if (r.genre.confidence === 'Low') chips.push(h('span', { class: 'chip chip--check', text: 'Best guess — worth a quick check' }));
      genreKids = [
        h('p', { class: 'eyebrow', text: r.format === 'picture' ? 'Picture book neighbourhood' : 'Genre' }),
        h('p', { class: 'genre__name', text: r.genre.name }),
        r.genre.alt ? h('p', { class: 'genre__alt' }, ['Could also fit: ', h('strong', { text: r.genre.alt })]) : null,
        chips.length ? h('div', { class: 'chips' }, chips) : null
      ];
    } else {
      genreKids = [
        h('p', { class: 'eyebrow', text: 'Dewey Decimal' }),
        h('p', { class: 'genre__name genre__name--dewey', text: r.dewey ? r.dewey : 'Number not listed' }),
        h('p', { class: 'genre__alt', text: r.dewey ? 'Non-fiction is shelved by Dewey number, not by genre.' : 'Non-fiction is shelved by Dewey number — the sources didn’t list one for this book.' })
      ];
    }
    var answer = h('div', { class: 'answer' }, [shelf, h('div', { class: 'genre' }, genreKids)]);

    /* cautions */
    var cautions = r.cautions.length ? h('div', { class: 'cautions' }, r.cautions.map(function (c) {
      return h('p', { class: 'caution' }, [svg(WARN_ICON), h('span', { text: c })]);
    })) : null;

    /* which book this is */
    var cover = h('img', { class: 'book__cover', alt: '', src: safeUrl(book.cover) || safeUrl(book.olCover) });
    cover.addEventListener('error', function () {
      if (cover.dataset.tried || !safeUrl(book.olCover) || cover.src === book.olCover) { cover.remove(); return; }
      cover.dataset.tried = '1'; cover.src = book.olCover;
    });
    var meta = [book.pages ? book.pages + ' pages' : '', book.publisher, 'ISBN ' + book.isbn].filter(Boolean).join(' · ');
    var factChips = [];
    var csmSt = book.sources.csm;
    if (book.csm) factChips.push(link('Common Sense Media: age ' + book.csm.age + '+ ↗', safeUrl(book.csm.url), 'chip'));
    else if ((csmSt.status === 'unreachable' || csmSt.status === 'error') && safeUrl(csmSt.url)) {
      factChips.push(link('Common Sense Media wasn’t reached — check it yourself ↗', csmSt.url, 'chip chip--check'));
    }
    var bookBox = h('div', { class: 'book' }, [
      cover,
      h('div', {}, [
        h('p', { class: 'book__title', text: book.title + (book.subtitle ? ': ' + book.subtitle : '') }),
        book.authors.length ? h('p', { class: 'book__by', text: 'by ' + book.authors.slice(0, 3).join(', ') }) : null,
        h('p', { class: 'book__meta', text: meta }),
        r.format === 'fiction' ? becauseLine(book, r) : null,
        factChips.length ? h('div', { class: 'chips' }, factChips) : null
      ])
    ]);

    /* why */
    var evidence = r.reasons.map(function (x) {
      return h('li', {}, [
        h('span', { class: 'tag tag--' + (x.side || 'none'), text: x.side ? (x.side === 'Adult' ? 'ADULT' : '→ ' + x.side) : 'GUIDE' }),
        h('span', {}, [h('span', { class: 'evidence__src', text: x.source + ': ' }), x.text])
      ]);
    });
    (r.info || []).forEach(function (x) {
      evidence.push(h('li', {}, [h('span', { class: 'tag', text: 'INFO' }), h('span', {}, [h('span', { class: 'evidence__src', text: x.source + ': ' }), x.text])]));
    });
    if (r.genre && !r.genre.fromGuide && r.genre.matched.length) {
      evidence.push(h('li', {}, [h('span', { class: 'tag', text: 'GENRE' }),
        h('span', {}, [h('span', { class: 'evidence__src', text: r.genre.name + ': ' }), 'matched on ' + r.genre.matched.join(', ')])]));
    }
    if (r.genre && r.genre.defaulted) {
      evidence.push(h('li', {}, [h('span', { class: 'tag', text: 'GENRE' }),
        h('span', { text: 'No clear genre words were found, so this is the default for realistic stories.' })]));
    }
    var srcRow = function (k) {
      var s = book.sources[k] || { name: SOURCE_NAMES[k], status: 'notfound', url: '' }, ok = s.status === 'ok';
      var label = STATUS_TEXT[s.status] || s.status;
      if (k === 'lexile' && book.lexile) {
        var lx = book.lexile;
        label = [lx.minAge ? 'Ages ' + lx.minAge + (lx.maxAge ? '–' + lx.maxAge : ' and up') : '',
          lx.measure ? (lx.code || '') + lx.measure + 'L' : ''].filter(Boolean).join(' · ') || 'Found';
      }
      if (k === 'csm' && s.status === 'notfound') {
        // Say what was searched, so a miss can be checked by hand through the link.
        var tried = (s.tried || []).slice(0, 3).map(function (q) { return '“' + q + '”'; }).join(', ');
        label = 'No matching review' + (tried ? ' — searched ' + tried : '');
      }
      if (k === 'csm' && book.csm) label = 'Age ' + book.csm.age + '+ — “' + book.csm.title + '”';
      if (k === 'loc' && ok && s.match === 'title') label = 'Found — record for another edition of this title';
      var url = safeUrl(s.url);
      return h('li', {}, [
        h('span', { class: 'dot ' + (ok ? 'dot--ok' : s.status === 'notfound' ? 'dot--miss' : 'dot--bad') }),
        h('span', {}, [h('b', {}, [url ? link(s.name, url) : s.name]), h('small', { text: label })])
      ]);
    };
    var srcItems = SOURCE_ORDER.map(srcRow), extraItems = EXTRA_SOURCES.map(srcRow);
    var csmDown = book.sources.csm.status === 'unreachable' || book.sources.csm.status === 'error';
    var why = h('details', { class: 'why' }, [
      h('summary', {}, ['Why this result', h('span', { class: 'why__conf', text: 'Confidence: ' + r.confidence })]),
      h('div', { class: 'why__body' }, [
        h('h3', { text: 'Evidence' }),
        h('ul', { class: 'evidence' }, evidence.length ? evidence : [h('li', {}, [h('span', { class: 'tag', text: '—' }), 'No evidence was found either way.'])]),
        h('h3', { text: 'Sources checked just now' }),
        h('ul', { class: 'sources' }, srcItems),
        h('h3', { text: 'Also checked for the age range' }),
        h('ul', { class: 'sources' }, extraItems),
        csmDown ? h('p', { class: 'why__note' }, ['Common Sense Media couldn’t be reached for this scan, so the result rests on the other sources. ',
          safeUrl(book.sources.csm.url) ? link('Check this title on Common Sense Media ↗', book.sources.csm.url) : null]) : null,
        h('p', { class: 'why__note' }, ['Grade 6–8 fit follows the age and maturity criteria of the ',
          link('DDSB Learning Resource Selection Policy', 'https://www.ddsb.ca/about-ddsb/policies-and-procedures/curriculum-instruction-assessment/p-cur-08/learning-resource-selection-policy/'),
          ' (s. 3.2.4, 3.3).'])
      ])
    ]);

    resultEl.appendChild(h('section', { class: 'card', 'aria-label': 'Result' }, [answer, cautions, bookBox, why]));
  }

  function renderIntro() {
    clear(resultEl);
    var item = function (code, cls, name, note) {
      return h('div', { class: 'legend__item' }, [
        h('span', { class: 'legend__code shelf--' + cls, text: code }),
        h('span', {}, [h('b', { text: name }), h('span', { text: note })])
      ]);
    };
    resultEl.appendChild(h('section', { class: 'card' }, [
      h('div', { class: 'intro' }, [
        h('h2', { text: 'Scan a book to sort it' }),
        h('p', { text: 'The answer appears as soon as the barcode is read — nothing to type or press.' })
      ]),
      h('div', { class: 'legend' }, [
        item('E', 'E', 'Picture book', 'Primary neighbourhood'),
        item('F', 'F', 'Fiction', 'General collection + genre'),
        item('YA', 'YA', 'Young Adult', 'Grades 6–8 + genre'),
        item('NF', 'NF', 'Non-fiction', 'Dewey number')
      ])
    ]));
  }

  /* ---------- scan history (kept in this browser only) ---------- */

  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 200))); } catch (e) { /* storage unavailable */ }
  }
  function remember(entry) {
    var b = entry.book, r = entry.result;
    var list = loadHistory().filter(function (x) { return x.isbn !== b.isbn; });
    list.unshift({ isbn: b.isbn, title: b.title, author: (b.authors || [])[0] || '', code: r.designation,
      genre: r.genre ? r.genre.name : (r.dewey ? 'Dewey ' + r.dewey : 'Dewey'), gn: !!r.graphicNovel });
    saveHistory(list);
    drawHistory();
  }
  function drawHistory() {
    var list = loadHistory();
    historyEl.hidden = !list.length;
    clear(historyList);
    list.forEach(function (x) {
      var row = h('button', { type: 'button', class: 'history__row', title: 'Show this book again' }, [
        h('span', { class: 'tag tag--' + x.code, text: x.code }),
        h('span', { class: 'history__title' }, [x.title, x.author ? h('small', { text: ' — ' + x.author }) : null]),
        h('span', { class: 'history__genre', text: x.genre + (x.gn ? ' · GN' : '') })
      ]);
      row.addEventListener('click', function () { input.value = x.isbn; start(x.isbn); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      historyList.appendChild(h('li', {}, [row]));
    });
  }
  document.getElementById('clear-history').addEventListener('click', function () {
    if (window.confirm('Clear the list of scanned books on this device?')) { saveHistory([]); drawHistory(); focusBox(); }
  });

  /* ---------- go ---------- */

  renderIntro();
  drawHistory();
  focusBox();
  var preset = new URLSearchParams(location.search).get('isbn');
  if (preset) { input.value = preset; changed(true); }
})();
