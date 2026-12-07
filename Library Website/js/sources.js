/*
 * Heartwood LLC Book Sorter — live data sources.
 *
 * Every scan is looked up on the web at the moment it is scanned. Nothing about
 * individual books is stored in this app.
 *
 *   Open Library            openlibrary.org        subjects, page count, Dewey
 *   Library of Congress     id.loc.gov             catalogue record: audience, subject headings,
 *                                                  summary, class numbers, reading-programme notes
 *   Google Books            googleapis.com/books   publisher categories, description, page count
 *   Common Sense Media      commonsensemedia.org   age rating (through a relay)
 */
(function (root) {
  'use strict';

  var IN_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';
  var cfg = function () { return (root.HW_CONFIG || {}); };

  /* ---------- small helpers ---------- */

  function arr(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]); }

  function txt(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return String(v);
    if (typeof v === 'object') {
      if (typeof v['#text'] === 'string') return v['#text'];
      if (typeof v.value === 'string') return v.value;
    }
    return '';
  }

  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function stripTags(s) {
    return clean(String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  }

  function uniq(list) {
    var seen = {}, out = [];
    list.forEach(function (x) {
      var k = String(x).toLowerCase();
      if (x && !seen[k]) { seen[k] = 1; out.push(x); }
    });
    return out;
  }

  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ')
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/^(the|a|an) /, '');
  }

  function mainTitle(t) {
    var s = String(t || '').replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, ' ');
    s = s.split(/\s*[:;]\s+|\s+[-–—]\s+/)[0];
    return clean(s);
  }

  function lastName(name) {
    var n = clean(name);
    if (!n) return '';
    if (n.indexOf(',') > -1) return n.split(',')[0].trim();
    var parts = n.replace(/\s+(jr|sr|ii|iii|iv)\.?$/i, '').split(' ');
    return parts[parts.length - 1];
  }

  /*
   * Booksellers pad titles: "Dog Man: A Graphic Novel (Dog Man #1): From the Creator
   * of Captain Underpants". titleParts() breaks a title into its meaningful pieces
   * ("Dog Man") and drops the padding, so each piece can be searched and compared.
   */
  var NUM_WORD = '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|i{1,3}|iv|vi{0,3}|ix|x)';
  var BOOKNO_RAW = new RegExp(',?\\s*\\b(?:book|bk\\.?|volume|vol\\.?|part)\\s+' + NUM_WORD + '\\b[.,]?', 'gi');
  var BOOKNO_KEY = new RegExp('\\b(?:book|bk|volume|vol|part)\\s+' + NUM_WORD + '\\b', 'g');
  var PADDING = new RegExp([
    '^((a|an|the) )?(graphic novel|novel|novel in verse|memoir|graphic memoir|picture book|board book|chapter book|book and charm)$',
    '\\bedition$',
    '^from the (creator|author|bestselling|new york times)\\b',
    '^from the \\d',
    '^((a|the) )?(1 )?(new york times |international |national )?best ?sell',
    '^scholastic (gold|reader)',
    '^\\d+$'
  ].join('|'));

  // keepEditions: for the title shown on screen, "Young Readers Edition" is worth keeping.
  function titleParts(t, keepEditions) {
    var raw = String(t || '').replace(/#\s*\d+(\.\d+)?/g, ' ').replace(/[\(\)\[\]]/g, ' : ');
    var out = [], seen = {};
    raw.split(/\s*[:;]\s+|\s+[-–—]\s+|\s*[:;]\s*$/).forEach(function (piece) {
      piece.replace(BOOKNO_RAW, ' | ').split('|').forEach(function (bit) {
        var text = clean(bit).replace(/^[\s,.:;\/-]+|[\s,:;\/-]+$/g, '');
        var key = norm(text);
        var padding = PADDING.test(key) && !(keepEditions && /\bedition$/.test(key));
        if (key.length < 2 || padding || seen[key]) return;
        seen[key] = 1;
        out.push({ raw: text, key: key });
      });
    });
    return out;
  }

  // The number of a book within its series, when a title states it: "(Dog Man #6)", "Book 2".
  var WORD_NUMS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
  function volumeOf(text) {
    var t = String(text || '');
    var m = /#\s*(\d{1,3})\b/.exec(t) ||
      /\b(?:book|bk\.?|volume|vol\.?)\s+(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b/i.exec(t);
    if (!m) return 0;
    return /^\d+$/.test(m[1]) ? +m[1] : WORD_NUMS.indexOf(m[1].toLowerCase());
  }

  // Do two titles name the same book, allowing for padding and series names?
  function titleKeys(t) {
    return titleParts(t).map(function (p) { return p.key; }).concat([norm(mainTitle(t)), norm(t)]).filter(Boolean);
  }
  function sameWork(title, others) {
    var mine = titleKeys(title);
    var starts = function (a, b) { return a.length > 5 && b.indexOf(a + ' ') === 0; };
    return others.some(function (o) {
      var theirs = titleKeys(o);
      return mine.some(function (x) {
        return theirs.some(function (y) { return x === y || starts(x, y) || starts(y, x); });
      });
    });
  }

  function HttpError(status) { this.status = status; this.message = 'HTTP ' + status; }

  function getText(url, timeoutMs, accept) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 9000);
    return fetch(url, { signal: ctrl.signal, headers: { 'Accept': accept || 'application/json, text/plain, */*' } })
      .then(function (r) {
        if (!r.ok) throw new HttpError(r.status);
        return r.text();
      })
      .finally(function () { clearTimeout(timer); });
  }

  function getJSON(url, timeoutMs) {
    return getText(url, timeoutMs).then(function (t) { return JSON.parse(t); });
  }

  function failStatus(e) {
    if (e && e.status === 404) return 'notfound';
    if (e && e.status === 429) return 'limited';
    return 'error';
  }

  /* ---------- Open Library ---------- */

  function openLibrary(isbn) {
    var fields = 'key,title,subtitle,author_name,subject,number_of_pages_median,ddc,first_publish_year';
    return Promise.allSettled([
      getJSON('https://openlibrary.org/search.json?isbn=' + isbn + '&fields=' + fields + '&limit=1'),
      getJSON('https://openlibrary.org/isbn/' + isbn + '.json')
    ]).then(function (res) {
      var doc = res[0].status === 'fulfilled' && res[0].value && res[0].value.docs ? res[0].value.docs[0] : null;
      var ed = res[1].status === 'fulfilled' ? res[1].value : null;
      if (!doc && !ed) {
        var bothFailed = res[0].status === 'rejected' && res[1].status === 'rejected' &&
          !(res[1].reason && res[1].reason.status === 404);
        return { status: bothFailed ? failStatus(res[0].reason) : 'notfound' };
      }
      var workKey = (doc && doc.key) || (ed && ed.works && ed.works[0] && ed.works[0].key) || '';
      var workP = workKey ? getJSON('https://openlibrary.org' + workKey + '.json', 6000).catch(function () { return null; })
        : Promise.resolve(null);
      return workP.then(function (work) {
        var pages = null;
        if (ed && ed.number_of_pages) pages = +ed.number_of_pages;
        else if (ed && ed.pagination) { var m = /(\d{1,4})/.exec(ed.pagination); if (m) pages = +m[1]; }
        var subjects = [].concat(
          arr(doc && doc.subject), arr(work && work.subjects), arr(ed && ed.subjects)
        ).map(txt).filter(Boolean);
        var desc = [txt(work && work.description), txt(ed && ed.description)].filter(Boolean).map(stripTags);
        // Edition titles sometimes carry extras ("… by Maurice Sendak (Special Edition) Hardcover");
        // when the edition title simply starts with the work title, the work title is the clean one.
        var edTitle = clean(ed && ed.title), workTitle = clean((doc && doc.title) || (work && work.title));
        var title = edTitle || workTitle;
        if (edTitle && workTitle && norm(edTitle).indexOf(norm(workTitle)) === 0) title = workTitle;
        return {
          status: title ? 'ok' : 'notfound',
          title: title,
          workTitle: workTitle,
          subtitle: clean((ed && ed.subtitle) || (doc && doc.subtitle)),
          authors: uniq(arr(doc && doc.author_name).map(clean)),
          byStatement: clean(ed && ed.by_statement),
          subjects: uniq(subjects),
          descriptions: desc,
          pages: pages,
          pagesMedian: doc && doc.number_of_pages_median ? +doc.number_of_pages_median : null,
          ddc: uniq([].concat(arr(doc && doc.ddc), arr(ed && ed.dewey_decimal_class)).map(txt)),
          series: arr(ed && ed.series).map(txt),
          physicalFormat: clean(ed && ed.physical_format),
          publisher: arr(ed && ed.publishers).map(txt)[0] || '',
          year: (ed && ed.publish_date) || (doc && doc.first_publish_year) || '',
          url: 'https://openlibrary.org/isbn/' + isbn
        };
      });
    }).catch(function (e) { return { status: failStatus(e) }; });
  }

  /* ---------- Google Books ---------- */

  function googleBooks(isbn) {
    var key = cfg().googleBooksApiKey ? '&key=' + encodeURIComponent(cfg().googleBooksApiKey) : '';
    return getJSON('https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn + '&maxResults=1' + key)
      .then(function (res) {
        var item = res && res.items && res.items[0];
        if (!item) return { status: 'notfound' };
        // The full volume record carries the detailed publisher categories.
        var fullP = item.selfLink
          ? getJSON(item.selfLink + (key ? '?' + key.slice(1) : ''), 6000).catch(function () { return null; })
          : Promise.resolve(null);
        return fullP.then(function (full) {
          var v = Object.assign({}, item.volumeInfo || {}, (full && full.volumeInfo) || {});
          var img = (v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || '';
          return {
            status: v.title ? 'ok' : 'notfound',
            title: clean(v.title),
            subtitle: clean(v.subtitle),
            authors: arr(v.authors).map(clean),
            categories: uniq(arr(v.categories).map(clean)),
            descriptions: v.description ? [stripTags(v.description)] : [],
            pages: v.printedPageCount || v.pageCount || null,
            maturityRating: v.maturityRating || '',
            publisher: clean(v.publisher),
            year: clean(v.publishedDate),
            cover: img.replace(/^http:/, 'https:'),
            url: v.infoLink ? String(v.infoLink).replace(/^http:/, 'https:') : ''
          };
        });
      }).catch(function (e) { return { status: failStatus(e) }; });
  }

  /* ---------- Library of Congress (id.loc.gov) ---------- */

  var LOC = 'https://id.loc.gov';

  function toIsbn10(isbn13) {
    if (!/^978\d{10}$/.test(isbn13)) return '';
    var core = isbn13.slice(3, 12), sum = 0;
    for (var i = 0; i < 9; i++) sum += (10 - i) * +core.charAt(i);
    var check = (11 - (sum % 11)) % 11;
    return core + (check === 10 ? 'X' : String(check));
  }

  function codePoint(n) { try { return String.fromCodePoint(n); } catch (e) { return ''; } }

  function xmlText(s) {
    return String(s || '').replace(/<[^>]*>/g, '')
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) { return codePoint(parseInt(hex, 16)); })
      .replace(/&#(\d+);/g, function (_, dec) { return codePoint(+dec); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }

  // The catalogue record arrives as MARCXML, which is regular enough to read
  // without an XML parser (so the same code runs in the browser and in tests).
  function parseMarc(xml) {
    var rec = { leader: '', control: {}, fields: [] }, m;
    var ld = /<(?:\w+:)?leader>([^<]*)</.exec(xml);
    if (ld) rec.leader = ld[1];
    var cf = /<(?:\w+:)?controlfield\b[^>]*\btag="(\w{3})"[^>]*>([^<]*)</g;
    while ((m = cf.exec(xml))) rec.control[m[1]] = xmlText(m[2]);
    var df = /<(?:\w+:)?datafield\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?datafield>/g;
    while ((m = df.exec(xml))) {
      var tag = /\btag="(\w{3})"/.exec(m[1]);
      if (!tag) continue;
      var i1 = /\bind1="([^"]*)"/.exec(m[1]), i2 = /\bind2="([^"]*)"/.exec(m[1]);
      var subs = [], sm, sf = /<(?:\w+:)?subfield\b[^>]*\bcode="(.)"[^>]*>([\s\S]*?)<\/(?:\w+:)?subfield>/g;
      while ((sm = sf.exec(m[2]))) subs.push({ code: sm[1], value: clean(xmlText(sm[2])) });
      rec.fields.push({ tag: tag[1], ind1: i1 ? i1[1] : ' ', ind2: i2 ? i2[1] : ' ', subs: subs });
    }
    return rec;
  }

  function fieldsOf(rec, tag) { return rec.fields.filter(function (f) { return f.tag === tag; }); }
  function subsOf(f, codes) {
    return f.subs.filter(function (s) { return codes.indexOf(s.code) > -1 && s.value; }).map(function (s) { return s.value; });
  }
  function sub(f, code) { return subsOf(f, code)[0] || ''; }
  function firstSub(rec, tag, code) { var f = fieldsOf(rec, tag)[0]; return f ? sub(f, code) : ''; }
  function trimEnd(s) { return clean(String(s || '').replace(/[\s\/:;,]+$/, '').replace(/([^A-Z .]{2})\.$/, '$1')); }

  function locSearch(q) {
    var url = LOC + '/search/?q=' + encodeURIComponent(q) +
      '&q=' + encodeURIComponent('cs:http://id.loc.gov/resources/instances') + '&format=json';
    return getJSON(url, 9000).then(function (feed) {
      return arr(feed).filter(function (x) { return Array.isArray(x) && x[0] === 'atom:entry'; }).map(function (e) {
        var label = '', id = '';
        e.forEach(function (x) {
          if (!Array.isArray(x)) return;
          if (x[0] === 'atom:title') label = txt(x[2]);
          if (x[0] === 'atom:link' && x[1] && !id) {
            var m = /\/resources\/instances\/([A-Za-z0-9]+)$/.exec(String(x[1].href || ''));
            if (m) id = m[1];
          }
        });
        return { id: id, label: label };
      }).filter(function (e) { return e.id; });
    });
  }

  function locRecord(id) {
    return getText(LOC + '/resources/instances/' + id + '.marcxml.xml', 9000).then(function (xml) {
      var rec = parseMarc(xml);
      rec.id = id;
      return rec;
    });
  }

  function marcHasIsbn(rec, isbn, isbn10) {
    var want = [isbn, isbn10].filter(Boolean);
    return rec.fields.some(function (f) {
      if (f.tag !== '020' && f.tag !== '776') return false;
      return f.subs.some(function (s) {
        var digits = s.value.replace(/[^0-9Xx]/g, '').toUpperCase();
        return want.some(function (w) { return digits.indexOf(w) === 0; });
      });
    });
  }

  var AUDIENCE = { a: 'preschool', b: 'primary', c: 'pre-adolescent', d: 'adolescent', e: 'adult', j: 'juvenile' };
  var FORMAT_TERM = /graphic novel|comics|cartoons|picture books?|board books?|large (type|print)/i;

  function marcIsComics(rec) {
    var f008 = rec.control['008'] || '';
    return f008.charAt(33) === 'c' ||
      fieldsOf(rec, '655').some(function (f) { return /graphic novel|comics/i.test(sub(f, 'a')); }) ||
      fieldsOf(rec, '082').some(function (f) { return /^741\.5/.test(sub(f, 'a')); }) ||
      fieldsOf(rec, '050').some(function (f) { return /^PZ7\.7/i.test(sub(f, 'a')); }) ||
      fieldsOf(rec, '250').some(function (f) { return /graphic/i.test(sub(f, 'a')); });
  }

  /*
   * Turn a catalogue record into the facts the sorter uses. match is 'isbn' when
   * the record lists the scanned ISBN, or 'title' when it is another edition of the
   * same title; in that case details that belong to one edition only (page count,
   * format) are left out.
   */
  function readMarc(rec, match) {
    var sameEdition = match === 'isbn';
    var isBook = /[at]/.test(rec.leader.charAt(6) || 'a');
    var f008 = rec.control['008'] || '';
    var out = {
      status: 'ok', match: match, title: '', subtitle: '', authors: [], subjects: [], genres: [], bisac: [],
      audience: [], notes: [], descriptions: [], ddc: [], series: [], pages: null, unpaged: false,
      litForm: '', publisher: '', url: LOC + '/resources/instances/' + rec.id
    };

    out.title = trimEnd(firstSub(rec, '245', 'a'));
    out.subtitle = trimEnd(firstSub(rec, '245', 'b'));
    if (/^(by|written by|story by|words by)\b/i.test(out.subtitle)) out.subtitle = '';

    var names = fieldsOf(rec, '100');
    if (!names.length) names = fieldsOf(rec, '700').slice(0, 2);
    names.forEach(function (f) {
      var bits = trimEnd(sub(f, 'a')).split(',');
      var name = bits.length > 1 ? clean(bits.slice(1).join(' ') + ' ' + bits[0]) : clean(bits[0]);
      if (name) out.authors.push(name);
    });

    rec.fields.forEach(function (f) {
      var n = +f.tag;
      if (!(n >= 600 && n <= 655)) return;
      var scheme = sub(f, '2').toLowerCase();
      var head = trimEnd(sub(f, 'a'));
      if (!head) return;
      // publisher (BISAC) categories read "JUVENILE FICTION / Animals / Dogs"
      if (scheme === 'bisacsh' && (head.indexOf(' / ') > -1 || /^(juvenile|young adult) (non)?fiction$/i.test(head))) { out.bisac.push(head); return; }
      if (f.tag === '655') { out.genres.push(head); return; }
      out.subjects.push(head);
      if (n >= 648) subsOf(f, 'vxyz').forEach(function (t) { out.subjects.push(trimEnd(t)); });
      else subsOf(f, 'vx').forEach(function (t) { out.subjects.push(trimEnd(t)); });
    });
    if (!sameEdition) {
      out.subjects = out.subjects.filter(function (s) { return !FORMAT_TERM.test(s); });
      out.genres = out.genres.filter(function (s) { return !FORMAT_TERM.test(s); });
    }

    if (isBook) {
      var aud = AUDIENCE[f008.charAt(22)];
      if (aud) out.audience.push(aud);
      var form = f008.charAt(33);
      // Older records leave this code at "0" even for novels, so a fiction class number wins.
      var classedFiction = fieldsOf(rec, '082').some(function (f) { return /^\[?(fic|e)\]?$/i.test(sub(f, 'a').trim()); }) ||
        fieldsOf(rec, '050').some(function (f) { return /^PZ/i.test(sub(f, 'a')); });
      if (/[1fj]/.test(form) || (form === '0' && classedFiction)) out.litForm = 'fiction';
      else if (form === '0') out.litForm = 'nonfiction';
      else if (form === 'c' && sameEdition) out.litForm = 'comics';
    }
    fieldsOf(rec, '385').forEach(function (f) {
      var a = sub(f, 'a').toLowerCase();
      if (/teen|young adult|adolescent/.test(a)) out.audience.push('adolescent');
      else if (/preschool/.test(a)) out.audience.push('preschool');
      else if (/child/.test(a)) out.audience.push('juvenile');
    });

    // 521 = who the book is for. The first indicator says how to read a bare number.
    fieldsOf(rec, '521').forEach(function (f) {
      var a = subsOf(f, 'a').join('; ').replace(/\b0+(\d)/g, '$1');
      if (!a) return;
      if (f.ind1 === '1' && !/age/i.test(a)) a = 'Ages ' + a;
      else if (f.ind1 === '2' && !/grade/i.test(a)) a = 'Grades ' + a;
      else if (f.ind1 === '0' && !/grade|level/i.test(a)) a = 'Reading grade level ' + a;
      var by = sub(f, 'b');
      out.notes.push(by ? by + ': ' + a : a);
      if (/young adult|\bteen/i.test(a)) out.audience.push('young adult');
    });
    fieldsOf(rec, '526').forEach(function (f) {          // reading programmes, e.g. Accelerated Reader
      var t = subsOf(f, 'abcd').join(' ');
      if (t) out.notes.push(t);
    });
    fieldsOf(rec, '520').forEach(function (f) { var t = sub(f, 'a'); if (t) out.descriptions.push(t); });
    fieldsOf(rec, '082').forEach(function (f) { var t = sub(f, 'a'); if (t) out.ddc.push(t); });
    ['490', '800', '830'].forEach(function (tag) {
      fieldsOf(rec, tag).forEach(function (f) {
        var t = trimEnd(sub(f, tag === '800' ? 't' : 'a'));
        if (t) out.series.push(t);
      });
    });
    out.publisher = trimEnd(firstSub(rec, '264', 'b') || firstSub(rec, '260', 'b'));

    if (sameEdition) {
      fieldsOf(rec, '300').forEach(function (f) {
        var t = sub(f, 'a');
        // "1 volume (unpaged)" or "32 unnumbered pages", but not "344 pages, 4 unnumbered pages"
        if (/unpaged/i.test(t) || /^\D*\d+\s+unnumbered/i.test(t.replace(/^\s*1\s+(volume|v\.)\s*\(?/i, ''))) out.unpaged = true;
        var pm = /(\d{1,4})\s*(?:unnumbered\s+)?(?:pages|p\b)/i.exec(t);
        if (pm && !out.pages) out.pages = +pm[1];
      });
    }

    ['authors', 'subjects', 'genres', 'bisac', 'audience', 'notes', 'descriptions', 'ddc', 'series'].forEach(function (k) {
      out[k] = uniq(out[k]);
    });
    return out;
  }

  var ok = function (s) { return !!s && s.status === 'ok'; };
  var done = function (r) { return r.status === 'fulfilled'; };

  // First choice: the record that lists this exact ISBN.
  function locByIsbn(isbn) {
    var isbn10 = toIsbn10(isbn);
    var searches = [locSearch(isbn)].concat(isbn10 ? [locSearch(isbn10)] : []);
    return Promise.allSettled(searches).then(function (res) {
      if (!res.some(done)) return { status: failStatus(res[0].reason) };
      var ids = [];
      res.forEach(function (r) { if (done(r)) r.value.forEach(function (e) { ids.push(e.id); }); });
      ids = uniq(ids).slice(0, 2);
      if (!ids.length) return { status: 'notfound' };
      return Promise.allSettled(ids.map(locRecord)).then(function (recs) {
        if (!recs.some(done)) return { status: failStatus(recs[0].reason) };
        var good = recs.filter(done).map(function (r) { return r.value; })
          .filter(function (rec) { return marcHasIsbn(rec, isbn, isbn10); });
        return good.length ? readMarc(good[0], 'isbn') : { status: 'notfound' };
      });
    }).catch(function (e) { return { status: failStatus(e) }; });
  }

  // Second choice: the Library usually catalogues one edition of a book (often the
  // hardcover). If this ISBN is not listed, find the same title by the same author.
  function marcPages(rec) {
    var n = null;
    fieldsOf(rec, '300').forEach(function (f) {
      var pm = /(\d{1,4})\s*(?:unnumbered\s+)?(?:pages|p\b)/i.exec(sub(f, 'a'));
      if (pm && !n) n = +pm[1];
    });
    return n;
  }

  // pages = this book's page count from the other sources, used to tell the book
  // itself from a picture-book adaptation or abridgement with the same title.
  function locByTitle(titles, authors, pages) {
    var lasts = uniq((authors || []).map(function (a) { return norm(lastName(a)); }).filter(Boolean));
    var keys = [], query = '';
    (titles || []).forEach(function (t) {
      keys.push(norm(mainTitle(t)));
      var parts = titleParts(t);
      if (parts.length === 1) keys.push(parts[0].key);
      if (!query) query = parts.length === 1 ? parts[0].raw : mainTitle(t);
    });
    keys = uniq(keys.filter(Boolean));
    if (!lasts.length || !keys.length || !query) return Promise.resolve({ status: 'notfound' });

    var has = function (hay, needle) { return (' ' + hay + ' ').indexOf(' ' + needle + ' ') > -1; };
    return locSearch(query + ' ' + lastName(authors[0])).then(function (entries) {
      var cands = entries.filter(function (e) {
        var label = norm(e.label);
        return lasts.some(function (l) { return has(label, l); }) && keys.some(function (k) { return has(label, k); });
      }).slice(0, 3);
      if (!cands.length) return { status: 'notfound' };
      return Promise.allSettled(cands.map(function (c) { return locRecord(c.id); })).then(function (recs) {
        if (!recs.some(done)) return { status: failStatus(recs[0].reason) };
        var best = null;
        recs.filter(done).forEach(function (r) {
          var rec = r.value, f008 = rec.control['008'] || '';
          if (!/[at]/.test(rec.leader.charAt(6))) return;                        // printed text only
          var lang = f008.substr(35, 3).trim();
          if (lang && lang !== 'eng') return;
          var a = trimEnd(firstSub(rec, '245', 'a'));
          if (keys.indexOf(norm(a)) === -1 && keys.indexOf(norm(mainTitle(a))) === -1) return;
          var rest = norm(firstSub(rec, '245', 'b') + ' ' + firstSub(rec, '245', 'p'));
          if (/\b(guide|companion|instructional|teachers?|lessons?|workbook|screenplay|coloring|activity book)\b/.test(rest)) return;
          var who = fieldsOf(rec, '100').concat(fieldsOf(rec, '700')).map(function (f) { return norm(lastName(trimEnd(sub(f, 'a')))); });
          if (!who.some(function (w) { return lasts.indexOf(w) > -1; })) return;
          if (marcIsComics(rec)) return;        // a graphic adaptation is a different book
          var RETOLD = /\b(adapt|abridg|retold|based on|board book|picture book|young readers)/i;
          var retold = rec.fields.some(function (f) {
            if (f.tag === '250') return RETOLD.test(sub(f, 'a'));
            if (f.tag === '245') return RETOLD.test(sub(f, 'c'));
            if (+f.tag >= 600 && +f.tag <= 655) return subsOf(f, 'avx').some(function (x) { return /^adaptations\b/i.test(x); });
            return false;
          });
          if (retold) return;
          var theirs = marcPages(rec);
          if (pages && theirs && Math.abs(theirs - pages) > Math.max(24, pages * 0.35)) return;
          var rich = (AUDIENCE[f008.charAt(22)] ? 3 : 0) + (fieldsOf(rec, '521').length ? 2 : 0) +
            (fieldsOf(rec, '520').length ? 2 : 0) + Math.min(4, fieldsOf(rec, '650').length);
          if (!best || rich > best.rich) best = { rich: rich, rec: rec };
        });
        return best ? readMarc(best.rec, 'title') : { status: 'notfound' };
      });
    }).catch(function (e) { return { status: failStatus(e) }; });
  }

  /* ---------- Common Sense Media ---------- */

  var CSM_BASE = 'https://www.commonsensemedia.org';
  var csmDownUntil = 0;

  function relayList() {
    var c = cfg(), list = [];
    if (c.csmRelayUrl) {
      var base = String(c.csmRelayUrl).replace(/\/+$/, '');
      list.push({ own: true, make: function (u) { return base + '/?url=' + encodeURIComponent(u); } });
    }
    if (c.usePublicRelays !== false) {
      list.push({ make: function (u) { return 'https://corsproxy.io/?url=' + encodeURIComponent(u); } });
      list.push({ make: function (u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); } });
      list.push({ make: function (u) { return 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(u); } });
    }
    return list;
  }

  function csmJSON(url) {
    var check = function (d) {
      if (!d || !Array.isArray(d.items)) throw new Error('unexpected reply');
      return d;
    };
    if (!IN_BROWSER) return getJSON(url, 9000).then(check);
    var relays = relayList();
    if (!relays.length) return Promise.reject(new Error('norelay'));
    var own = relays.filter(function (r) { return r.own; });
    var pub = relays.filter(function (r) { return !r.own; });
    var race = function (group, ms) {
      if (!group.length) return Promise.reject(new Error('none'));
      return Promise.any(group.map(function (r) { return getJSON(r.make(url), ms).then(check); }));
    };
    return race(own, 8000).catch(function () { return race(pub, 5000); });
  }

  // The pieces of a Common Sense Media title: "The Lightning Thief: Percy Jackson and
  // the Olympians, Book 1" -> ["lightning thief", "percy jackson and the olympians"].
  function csmParts(title) {
    var out = [];
    String(title || '').split(/\s*[:,]\s+|\s+[-–—]\s+/).forEach(function (seg) {
      norm(seg).replace(BOOKNO_KEY, '|').split('|').forEach(function (bit) {
        var key = bit.trim().replace(/^(the|a|an) /, '');
        if (key.length >= 2 && !/^\d+$/.test(key)) out.push(key);
      });
    });
    return out;
  }

  /*
   * Choose the review that is this book. titles holds every form of the title the
   * other sources gave (they often differ), so a padded bookseller title cannot hide
   * a match that the plain title would find.
   */
  function pickCsm(items, book) {
    var titles = arr(book.titles).filter(Boolean), authors = book.authors, subtitle = book.subtitle, volume = book.volume;
    var whole = arr(book.whole).filter(Boolean);
    if (!whole.length) whole = titles;
    var mains = uniq(titles.map(function (t) { return norm(mainTitle(t)); }).filter(Boolean));
    var fulls = uniq(titles.map(norm).concat(subtitle ? titles.map(function (t) { return norm(t + ' ' + subtitle); }) : []).filter(Boolean));
    var pieces = uniq([].concat.apply([], titles.map(function (t) { return titleParts(t).map(function (p) { return p.key; }); })));
    var wants = uniq(mains.concat(pieces));
    if (!wants.length) return null;
    var lasts = (authors || []).map(function (a) { return norm(lastName(a)); }).filter(Boolean);
    var best = null;
    (items || []).forEach(function (it) {
      if (!it || !/^\/book-reviews\//.test(it.url || '')) return;
      var full = norm(it.title);
      var segs = csmParts(it.title);
      var score = 0;
      if (fulls.indexOf(full) > -1 || mains.indexOf(full) > -1) score = 110;
      else if (segs.length && wants.indexOf(segs[0]) > -1) score = 100;
      else if (mains.some(function (m) { return full.indexOf(m + ' ') === 0; })) score = 80;
      else if (segs.some(function (s, i) { return i > 0 && wants.indexOf(s) > -1; })) score = 60;
      else {
        mains.forEach(function (m) {
          var a = m.split(' '), b = (segs[0] || '').split(' ');
          var inter = a.filter(function (w) { return b.indexOf(w) > -1; }).length;
          var j = inter / (a.length + b.length - inter);
          if (j >= 0.75) score = Math.max(score, Math.round(70 * j));
        });
      }
      if (!score) return;
      var exact = score >= 110;
      // A review that carries more of the title's pieces (the book's own name as well
      // as its series) is the better match than one that shares the series name only.
      var shared = pieces.filter(function (p) { return segs.indexOf(p) > -1; }).length;
      if (shared > 1) score += 8 * (shared - 1);
      // partial: no full form of the title is wholly present in the review's title, so this
      // may be a different book in the same series ("Dog Man" for "Dog Man: Brawl of the Wild").
      var partial = !exact && !whole.some(function (t) {
        var parts = titleParts(t);
        return parts.length && parts.every(function (p) { return (' ' + full + ' ').indexOf(' ' + p.key + ' ') > -1; });
      });
      // Both say which book of the series they are: that settles it either way.
      var theirVolume = volumeOf(it.title);
      if (volume && theirVolume) {
        if (volume === theirVolume) score += 6;
        else { score -= 15; partial = true; exact = false; }
      }
      var by = [];
      arr(it.product && it.product.summary).forEach(function (s) {
        if (s && /^by$/i.test(s.label || '')) arr(s.values).forEach(function (v) { by.push(norm(lastName(v && v.value))); });
      });
      if (lasts.length && by.length) {
        var same = lasts.some(function (l) { return by.indexOf(l) > -1; });
        if (!same) return;            // different author: not the same book
        score += 5;
      }
      var age = parseInt(it.recommendedAge, 10);
      if (!(age >= 2 && age <= 18)) return;
      // Equal matches: the shorter title is the book itself rather than a sequel or special edition.
      var len = String(it.title || '').length;
      if (!best || score > best.score || (score === best.score && len < best.len)) {
        best = { score: score, item: it, len: len, exact: exact, partial: partial, age: age };
      }
    });
    if (!best) return null;
    return {
      status: 'ok',
      age: best.age,
      title: clean(best.item.title),
      exact: best.exact,
      partial: best.partial,
      oneLiner: stripTags(best.item.oneLiner),
      parentsNeedToKnow: stripTags(best.item.parentsNeedToKnow),
      url: CSM_BASE + best.item.url
    };
  }

  // book = { titles: every form of the title, whole: the fullest form from each source,
  //          subtitle, authors, volume: number in its series if stated }
  function commonSense(book) {
    var titles = arr(book.titles).filter(Boolean);
    if (!titles.length) return Promise.resolve({ status: 'notfound', tried: [] });
    // Search for each distinct piece of each form of the title (at most four searches).
    var queries = [], seen = {};
    var add = function (raw) {
      var key = norm(raw);
      if (!key || seen[key] || queries.length >= 4) return;
      seen[key] = 1; queries.push(raw);
    };
    titles.forEach(function (t) { var p = titleParts(t); add(p.length ? p[0].raw : mainTitle(t)); });
    titles.forEach(function (t) { titleParts(t).slice(1).forEach(function (p) { add(p.raw); }); });
    if (!queries.length) add(mainTitle(titles[0]));
    var searchUrl = CSM_BASE + '/search/category/book/' + encodeURIComponent(queries[0]);
    var miss = function (status) { return { status: status, searchUrl: searchUrl, tried: queries }; };
    // If the relays were down a moment ago, don't make every scan wait for them again.
    if (IN_BROWSER && Date.now() < csmDownUntil) return Promise.resolve(miss('unreachable'));
    if (IN_BROWSER && !relayList().length) return Promise.resolve(miss('unreachable'));

    return Promise.allSettled(queries.map(function (q) {
      return csmJSON(CSM_BASE + '/ajax/search/category/book/sort/score-desc/' + encodeURIComponent(q));
    })).then(function (res) {
      if (!res.some(done)) {
        if (IN_BROWSER) csmDownUntil = Date.now() + 10 * 60 * 1000;
        return miss('unreachable');
      }
      var pool = [], have = {};
      res.forEach(function (r) {
        if (!done(r)) return;
        r.value.items.forEach(function (it) {
          if (it && it.url && !have[it.url]) { have[it.url] = 1; pool.push(it); }
        });
      });
      var hit = pickCsm(pool, book);
      if (!hit) return miss('notfound');
      hit.searchUrl = searchUrl;
      hit.tried = queries;
      return hit;
    });
  }

  /* ---------- secondary source (age range only) ---------- */

  /*
   * Lexile "Find a Book" (MetaMetrics): the interest-age range the publisher gives
   * for the book, and its Lexile measure (vocabulary and sentence difficulty).
   */
  function lexile(isbn) {
    return getText('https://atlas-fab.lexile.com/free/books/' + isbn, 6000, 'application/json; version=1.0')
      .then(function (t) {
        var d = JSON.parse(t), w = d && d.data && d.data.work;
        if (!w) return { status: 'notfound' };
        var m = (w.measurements && w.measurements.english) || {};
        var min = +w.min_age || 0, max = +w.max_age || 0;
        if (min <= 1 && (!max || max >= 18)) { min = 0; max = 0; }      // "ages 1–99" says nothing
        return {
          status: 'ok',
          title: clean(w.title),
          minAge: min || null,
          maxAge: max && max < 18 ? max : null,                        // 18 and over = "and up"
          measure: m.measurable !== false && +m.lexile > 0 ? +m.lexile : null,
          code: clean(m.lexile_code),
          url: 'https://hub.lexile.com/find-a-book/book-details/' + isbn
        };
      }).catch(function (e) { return { status: failStatus(e) }; });
  }

  /* ---------- combine ---------- */

  function median(nums) {
    var a = nums.filter(function (n) { return n > 0; }).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    return a[Math.floor((a.length - 1) / 2)];
  }

  // Some catalogue records store titles in lower case ("charlotte's web").
  function tidyTitle(t) {
    var words = clean(t).replace(/\s*[\/:]$/, '').split(' ');
    var big = words.filter(function (w) { return w.length > 3; });
    var capped = big.filter(function (w) { return /^[^a-z]*[A-Z]/.test(w); });
    if (big.length && capped.length >= Math.ceil(big.length / 2)) return words.join(' ');
    var small = /^(a|an|and|as|at|but|by|for|in|of|on|or|the|to|with)$/;
    return words.map(function (w, i) {
      if (i > 0 && small.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  /*
   * Which title to show. The Library of Congress record for this exact ISBN is the
   * most careful; otherwise Open Library's plain title is used when Google's is the
   * same title with extras added, and Google's (with the padding removed) if not.
   */
  function chooseTitle(ol, gb, lc) {
    var lcSame = ok(lc) && lc.match === 'isbn' && lc.title ? lc : null;
    var olK = ok(ol) ? norm(ol.title) : '', gbK = ok(gb) ? norm(gb.title) : '';
    var gbParts = ok(gb) ? titleParts(gb.title) : [];
    var key = '';
    if (lcSame) key = norm(lcSame.title);
    else if (olK && gbK) {
      var run = '', olInGoogle = olK === gbK;
      gbParts.forEach(function (p) {
        run = (run ? run + ' ' : '') + p.key;
        if (p.key === olK || run === olK) olInGoogle = true;
      });
      key = olInGoogle ? olK : gbK;
    } else key = gbK || olK || (ok(lc) ? norm(lc.title) : '');
    if (!key) return { title: '', subtitle: '' };

    // Same title from several sources: Google capitalises best, then Open Library.
    var from = [gb, ol, lc].filter(function (s) { return ok(s) && norm(s.title) === key; });
    var title = from.length ? from[0].title : '';
    if (from[0] === gb && !lcSame && olK !== gbK) {
      var shown = titleParts(gb.title, true);
      if (shown.length && shown.length < 4) title = shown.map(function (p) { return p.raw; }).join(': ');
    }
    var subtitle = '';
    [lcSame, ok(ol) ? ol : null, ok(gb) ? gb : null].forEach(function (s) {
      if (subtitle || !s || norm(s.title) !== key || !s.subtitle) return;
      var sk = norm(s.subtitle);
      // skip padding and subtitles that only repeat the title ("The First Book of The Hunger Games")
      if (sk && !PADDING.test(sk) && key.indexOf(sk) === -1 && sk.indexOf(key) === -1) subtitle = s.subtitle;
    });
    return { title: tidyTitle(title), subtitle: subtitle ? tidyTitle(subtitle) : '' };
  }

  function merge(isbn, ol, gb, lc, csm, lx) {
    lx = lx || { status: 'notfound' };
    // the same safeguard as for the catalogue record: same ISBN, different book -> not used
    var named = [ok(ol) && ol.title, ok(gb) && gb.title].filter(Boolean);
    if (ok(lx) && lx.title && named.length && !sameWork(lx.title, named)) lx = { status: 'notfound' };
    var pick = function (lists) { for (var i = 0; i < lists.length; i++) if (lists[i] && lists[i].length) return lists[i]; return []; };
    var name = chooseTitle(ol, gb, lc);
    var authors = pick([ok(gb) && gb.authors, ok(ol) && ol.authors, ok(lc) && lc.authors]);
    if (!authors.length && ok(ol) && ol.byStatement) authors = [ol.byStatement.replace(/^(written )?by\s+/i, '').replace(/\.$/, '')];
    // (a count under 6 is a data-entry slip such as "1 volume", not a page count)
    var pages = median([ok(ol) && ol.pages, ok(gb) && gb.pages, ok(lc) && lc.pages].map(function (n) { return +n >= 6 ? +n : 0; }));
    if (!pages && ok(ol) && ol.pagesMedian) pages = ol.pagesMedian;
    var lcHeads = ok(lc) ? lc.subjects.concat(lc.genres) : [];
    return {
      isbn: isbn,
      found: !!name.title,
      title: name.title,
      subtitle: name.subtitle,
      // every form of the title the sources gave, for matching series and guide examples
      altTitles: uniq([ok(ol) && ol.title, ok(ol) && ol.workTitle, ok(gb) && gb.title, ok(lc) && lc.title].filter(Boolean)),
      authors: authors,
      pages: pages || null,
      unpaged: !!(ok(lc) && lc.unpaged),
      cover: (ok(gb) && gb.cover) || '',
      olCover: 'https://covers.openlibrary.org/b/isbn/' + isbn + '-M.jpg?default=false',
      publisher: (ok(gb) && gb.publisher) || (ok(ol) && ol.publisher) || (ok(lc) && lc.publisher) || '',
      subjects: uniq([].concat(ok(ol) ? ol.subjects : [], lcHeads)),
      catalogueSubjects: uniq(lcHeads),
      bisac: uniq([].concat(ok(gb) ? gb.categories : [], ok(lc) ? lc.bisac : [])),
      googleCategories: ok(gb) ? gb.categories : [],
      audience: ok(lc) ? lc.audience : [],
      notes: ok(lc) ? lc.notes : [],
      descriptions: [].concat(ok(gb) ? gb.descriptions : [], ok(ol) ? ol.descriptions : [], ok(lc) ? lc.descriptions : []),
      lexile: ok(lx) ? { minAge: lx.minAge, maxAge: lx.maxAge, measure: lx.measure, code: lx.code } : null,
      ddc: uniq([].concat(ok(lc) ? lc.ddc : [], ok(ol) ? ol.ddc : [])),
      litForm: ok(lc) ? lc.litForm : '',
      series: uniq([].concat(ok(ol) ? ol.series : [], ok(lc) ? lc.series : [])),
      physicalFormat: ok(ol) ? ol.physicalFormat : '',
      maturityRating: ok(gb) ? gb.maturityRating : '',
      csm: ok(csm) ? csm : null,
      sources: {
        openLibrary: { name: 'Open Library', status: ol.status, url: ol.url || '' },
        loc: { name: 'Library of Congress', status: lc.status, url: ok(lc) ? lc.url : '', match: ok(lc) ? lc.match : '' },
        google: { name: 'Google Books', status: gb.status, url: gb.url || '' },
        csm: { name: 'Common Sense Media', status: csm.status, url: csm.url || csm.searchUrl || '', tried: csm.tried || [] },
        // secondary source: consulted for the age range only, and weighted below the four above
        lexile: { name: 'Lexile Find a Book', status: lx.status, url: ok(lx) ? lx.url : '' }
      }
    };
  }

  /**
   * Look a book up on every source. onProgress(key, status) is called as each
   * source answers so the page can show progress.
   */
  function lookup(isbn, onProgress) {
    var tell = function (key) {
      return function (r) { try { if (onProgress) onProgress(key, r.status); } catch (e) { /* ignore */ } return r; };
    };
    var got = {};
    var keep = function (k) { return function (r) { got[k] = r; return r; }; };
    var olP = openLibrary(isbn).then(keep('ol')).then(tell('openLibrary'));
    var gbP = googleBooks(isbn).then(keep('gb')).then(tell('google'));
    var lcIsbnP = locByIsbn(isbn).then(keep('lcIsbn'));

    // Publishers occasionally reuse an ISBN, so a catalogue record that lists this
    // ISBN but names a different book from the other sources is not trusted.
    var lcAgrees = function (r) {
      if (!ok(r) || !r.title) return false;
      var others = [got.ol, got.gb].filter(function (s) { return ok(s) && s.title; })
        .reduce(function (list, s) { return list.concat([s.title], s.workTitle ? [s.workTitle] : []); }, []);
      return !others.length || sameWork(r.title, others);
    };

    // What the sources have said so far about what this book is called and who wrote it.
    var known = function () {
      var have = [got.ol, got.gb].filter(function (r) { return ok(r) && r.title; });
      if (lcAgrees(got.lcIsbn)) have.unshift(got.lcIsbn);
      var titles = [], withSub = [], whole = [], volume = 0;
      have.forEach(function (r) {
        titles.push(tidyTitle(r.title));
        if (r.workTitle) titles.push(tidyTitle(r.workTitle));
        // A series book often keeps its own name in the subtitle ("Dog Man" / "Brawl of the Wild").
        var full = r.subtitle && titleParts(r.subtitle).length ? tidyTitle(r.title) + ': ' + r.subtitle : '';
        if (full) withSub.push(full);
        whole.push(full || tidyTitle(r.title));
        if (!volume) volume = volumeOf(r.title + ' ' + (r.subtitle || ''));
      });
      var subs = have.map(function (r) { return r.subtitle; }).filter(Boolean);
      return {
        titles: uniq(titles.concat(withSub)),
        whole: uniq(whole),
        volume: volume,
        subtitle: subs[0] || '',
        authors: uniq([].concat.apply([], have.map(function (r) { return r.authors || []; })))
      };
    };

    // No Library of Congress record for this ISBN: look for the same title by the
    // same author, once the other sources have said what the book is.
    var lcP = lcIsbnP.then(function (r) {
      if (r.status !== 'notfound' && r.status !== 'ok') return r;
      return Promise.all([olP, gbP]).then(function () {
        if (r.status === 'ok' && lcAgrees(r)) return r;
        var k = known();
        var counts = [got.ol, got.gb].map(function (s) { return ok(s) && +s.pages >= 6 ? +s.pages : 0; });
        var pages = median(counts) || (ok(got.ol) && got.ol.pagesMedian) || null;
        return k.titles.length ? locByTitle(k.titles, k.authors, pages) : { status: 'notfound' };
      });
    }).catch(function (e) { return { status: failStatus(e) }; }).then(keep('lc')).then(tell('loc'));

    // Common Sense Media is searched by title, so it starts once the sources have
    // said what the book is called. Open Library and Google often word the title
    // differently, so both are given a moment to answer and every form is tried.
    var titled = function (p) {
      return p.then(function (r) { if (ok(r) && r.title) return r; throw new Error('no title'); });
    };
    var pause = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
    var search = function () {
      var k = known();
      return commonSense(k).then(function (r) { return { r: r, forms: k.titles.length }; });
    };
    var csmP = Promise.any([titled(gbP), titled(olP), titled(lcIsbnP)])
      .then(function () {
        return Promise.race([Promise.all([olP, gbP]), pause(2500)]).then(search).then(function (first) {
          if (first.r.status === 'ok' && !first.r.partial) return first.r;
          // No firm match yet. If a slow source has since given another form of the
          // title, search once more with it.
          return Promise.all([olP, gbP]).then(function () {
            if (known().titles.length === first.forms) return first.r;
            return search().then(function (second) { return second.r.status === 'ok' || first.r.status !== 'ok' ? second.r : first.r; });
          });
        });
      }, function () { return { status: 'notfound', tried: [] }; })
      .catch(function () { return { status: 'error' }; })
      .then(tell('csm'));

    // Secondary source for the age range. It never holds the answer up for long.
    var lxP = lexile(isbn).then(tell('lexile'));

    return Promise.all([olP, gbP, lcP, csmP, lxP]).then(function (r) {
      return merge(isbn, r[0], r[1], r[2], r[3], r[4]);
    });
  }

  /* ---------- find a book by its title (for books typed in by hand) ---------- */

  var NOT_THE_BOOK = /\b(study guide|summary (of|and|&)|sparknotes|cliffs ?notes|teacher'?s'? (guide|edition)|literature guide|novel[- ]ties|lesson plans?|discussion guide|workbook|coloring book)\b/i;

  /**
   * Search Google Books and Open Library for what was typed ("crossover kwame
   * alexander"). Resolves with { status, items: [{ isbn, title, subtitle, authors,
   * year, publisher, cover }] }, best match first, one entry per book.
   */
  function search(query) {
    var q = clean(query);
    if (!q) return Promise.resolve({ status: 'notfound', items: [] });
    var key = cfg().googleBooksApiKey ? '&key=' + encodeURIComponent(cfg().googleBooksApiKey) : '';
    var googleP = getJSON('https://www.googleapis.com/books/v1/volumes?q=' + encodeURIComponent(q) +
      '&printType=books&maxResults=15' + key, 9000).then(function (res) {
      return arr(res && res.items).map(function (it) {
        var v = (it && it.volumeInfo) || {}, ids = arr(v.industryIdentifiers);
        var pick = function (type) { var hit = ids.filter(function (i) { return i && i.type === type; })[0]; return hit ? String(hit.identifier || '') : ''; };
        var img = (v.imageLinks && (v.imageLinks.smallThumbnail || v.imageLinks.thumbnail)) || '';
        return {
          isbn: pick('ISBN_13') || pick('ISBN_10'), title: clean(v.title), subtitle: clean(v.subtitle),
          authors: arr(v.authors).map(clean), year: String(v.publishedDate || '').slice(0, 4),
          publisher: clean(v.publisher), cover: img.replace(/^http:/, 'https:')
        };
      });
    });
    var olP = getJSON('https://openlibrary.org/search.json?q=' + encodeURIComponent(q) +
      '&fields=title,subtitle,author_name,first_publish_year,isbn,cover_i&limit=8', 9000).then(function (res) {
      return arr(res && res.docs).map(function (d) {
        var isbns = arr(d.isbn).map(String).filter(function (i) { return /^97[89]\d{10}$/.test(i); });
        var english = isbns.filter(function (i) { return /^978[01]/.test(i); });   // English-language publishers
        return {
          isbn: english[0] || isbns[0] || '', title: clean(d.title), subtitle: clean(d.subtitle),
          authors: arr(d.author_name).map(clean), year: d.first_publish_year ? String(d.first_publish_year) : '',
          publisher: '', cover: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-S.jpg' : ''
        };
      });
    });
    return Promise.allSettled([googleP, olP]).then(function (res) {
      if (!res.some(done)) return { status: failStatus(res[0].reason), items: [] };
      var qk = ' ' + norm(q) + ' ', wantsGuide = NOT_THE_BOOK.test(q);
      var seen = {}, items = [];
      res.forEach(function (r, sourceRank) {
        if (!done(r)) return;
        r.value.forEach(function (c, i) {
          if (!c.isbn || !c.title) return;
          if (!wantsGuide && NOT_THE_BOOK.test(c.title + ' ' + c.subtitle)) return;
          var tk = norm(mainTitle(c.title)), last = norm(lastName(c.authors[0] || ''));
          var id = tk + '|' + last;
          if (!tk || seen[id]) return;
          seen[id] = 1;
          // how well the title fits what was typed, then whether the author was typed too
          var fit = qk.trim() === tk ? 4 : qk.indexOf(' ' + tk + ' ') > -1 ? 3 : (' ' + tk + ' ').indexOf(qk) > -1 ? 2 : 0;
          if (last && qk.indexOf(' ' + last + ' ') > -1) fit += 2;
          c.rank = fit * 100 - sourceRank * 20 - i;
          items.push(c);
        });
      });
      items.sort(function (a, b) { return b.rank - a.rank; });
      items = items.slice(0, 6);
      return { status: items.length ? 'ok' : 'notfound', items: items };
    });
  }

  root.HWSources = {
    lookup: lookup,
    search: search,
    _norm: norm, _mainTitle: mainTitle, _lastName: lastName, _pickCsm: pickCsm,
    _titleParts: titleParts, _parseMarc: parseMarc, _readMarc: readMarc
  };
})(typeof window !== 'undefined' ? window : globalThis);
