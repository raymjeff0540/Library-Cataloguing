/*
 * Heartwood LLC Book Sorter — sorting rules.
 *
 * Takes the facts gathered live from the web sources (sources.js) and decides:
 *   1. Picture book (E), fiction, or non-fiction (Dewey)
 *   2. For fiction: F (general collection) or YA (content/vocabulary suited to Grades 6–8)
 *   3. The genre, using the Heartwood PS LLC Resource Organization & Genrefication Guide
 *
 * These are the school's shelving rules, not a book database. To change how the
 * app sorts, edit the lists in this file.
 */
(function (root) {
  'use strict';

  /* =====================================================================
   * GENRES — from the Heartwood PS LLC Genrefication Guide
   * strong: words that name the genre outright in a subject heading
   * terms:  supporting subject words     desc: words in the publisher summary
   * ===================================================================== */

  // Part 2: Junior Fiction, Early Chapter Books & YA. Order = tie-break priority.
  var FICTION_GENRES = [
    {
      name: 'Horror, Thriller and Suspense',
      strong: /\b(horror|ghost stories|ghosts?|thrillers?|suspense|paranormal|haunted houses?|haunted|scary stories)\b/,
      terms: ['monsters?', 'zombies?|vampires?|werewolves|demons?|undead', 'supernatural|occult\\w*|curses?|possession|spirits',
        'nightmares?|fear|terror', 'creepy|spooky|scary', 'serial (killers?|murder\\w*)|stalk\\w+|psychological'],
      desc: ['haunt\\w+|ghost(ly|s)?', 'creepy|spooky|scary|chilling|spine[- ]tingling|terrifying|eerie|sinister',
        'horror|nightmar\\w+', 'thriller|suspense\\w*', 'monsters?']
    },
    {
      name: 'Mystery',
      strong: /\b(myster(y|ies)|detective( and mystery)? (stories|fiction)|detectives?|whodunits?|sleuths?)\b/,
      terms: ['clues?|puzzles?|ciphers?|codes?|riddles?', 'criminal investigation|investigat\\w+',
        'missing (persons|children)|disappear\\w+|kidnapping', 'theft|robber(y|ies)|thieves|stealing|heists?|burglar\\w*',
        'crime|criminals|murder', 'secrets?', 'spies|espionage'],
      desc: ['myster(y|ies|ious)', 'clues?|sleuth\\w*|detectives?', 'missing|disappear\\w+|vanish\\w+', 'secrets?',
        'whodunit|suspects?|solve[sd]?']
    },
    {
      name: 'Sci-Fi & Fantasy',
      strong: /\b(fantasy|fantasies|science fiction|sci-fi|dystopias?|dystopian|magic|magical|speculative fiction)\b/,
      terms: ['wizards?|witch(es|craft)?|sorcer\\w+|spells?|enchant\\w+',
        'dragons?|unicorns?|fair(y|ies)|elves|trolls|giants|mermaids?|mythical|imaginary (creatures|places|animals)|griffins?',
        'mythology|myths?|gods|goddesses|legends', 'outer space|space|planets?|aliens?|extraterrestrial\\w*|interplanetary|space ?ships?|astronauts?',
        'robots?|androids?|cyborgs?|artificial intelligence|genetic engineering|clon(es|ing)|virtual reality',
        'time travel|future|post-apocalyptic|apocalyptic|end of the world', 'superhero(es)?|supervillains?|superpowers',
        'kingdoms?|quests?|prophec(y|ies)|portals?|parallel (worlds|universes)', 'shapeshift\\w+'],
      desc: ['magic(al)?', 'kingdoms?|realms?', 'dragons?|wizards?|witch(es)?|spells?', 'aliens?|planets?|galax(y|ies)|spaceships?|robots?',
        'dystopian|futuristic|future', 'prophec(y|ies)|chosen']
    },
    {
      name: 'Historical & Real Stories',
      strong: /\b(historical fiction|historical|biograph(y|ies|ical)|autobiograph(y|ies|ical)|memoirs?|true stor(y|ies))\b/,
      terms: ['history', 'world war|war stories|wars?', 'holocaust', 'slavery|enslaved\\w*|underground railroad|fugitive slaves',
        'residential schools?', 'civil rights', 'great depression|depressions', '\\d{1,2}(st|nd|rd|th) century',
        '1[0-9]{3}\\s?-\\s?(1[0-9]{3}|20[0-9]{2})', 'pioneers?|frontier', 'middle ages|medieval|vikings?|ancient',
        'refugees', 'internment|evacuation and relocation', 'apartheid|partition|revolution'],
      desc: ['based on (a |the )?true|inspired by (a |the )?true|true story|real[- ]life events', '\\b1[5-9][0-9]{2}s?\\b',
        'historical', 'war']
    },
    {
      name: 'Humour',
      strong: /\b(humorous|humou?r|comedy|comedies|jokes?|satire)\b/,
      terms: ['pranks?|practical jokes', 'silly|silliness|nonsense', 'funny'],
      desc: ['hilarious\\w*', 'laugh[- ]out[- ]loud|laughs?', 'funny|funniest', 'hijinks|antics|shenanigans', 'wacky|zany|goofy',
        'comical|comedy|humou?r\\w*']
    },
    {
      name: 'Adventure & Sports',
      strong: /\b(adventure stories|adventure fiction|action & adventure|action and adventure|adventures?|sports stories|sports fiction|sports?|survival stories|survival)\b/,
      terms: ['basketball|hockey|soccer|baseball|softball|football|lacrosse|volleyball|tennis|golf|rugby|cricket',
        'swimming|gymnastics|skating|skateboarding|surfing|skiing|snowboarding|track and field|runners|wrestling|boxing|martial arts|karate|cheerleading|rowing|cycling',
        'athletes?|olympics?|championships?|tournaments?|teamwork|coaches|coaching', 'wilderness|outdoor life|camping|hiking|mountaineering',
        'pirates?|treasure|shipwrecks?|voyages|expeditions|explorers?', 'rescues?|escapes?|castaways|natural disasters|hurricanes?|earthquakes?|avalanches?',
        'contests?|competition', 'spies|espionage|secret agents?'],
      desc: ['surviv\\w+', 'adventures?', 'teammates?|coach|playoffs?|championship|tournament', 'wilderness|stranded|expedition',
        'quest|race against']
    },
    {
      name: 'People and Connections',
      soft: true,   // nearly every children's novel mentions friends/family/school, so these count for less
      strong: /\b(social themes|realistic fiction|friendship|families|family life|family|interpersonal relations|coming of age|romance|love stories)\b/,
      terms: ['schools?', 'emotions?|feelings|grief|loss|death|bereavement',
        'identity|self-acceptance|self-esteem|self-perception|individuality|belonging|self-confidence',
        'bull(y|ies|ying)|peer pressure|popularity', 'crush(es)?|dating|first love',
        'siblings?|brothers|sisters|mothers|fathers|grandparents|grandmothers|grandfathers|parents|divorce|stepfamilies|adoption|foster',
        'moving|immigra\\w+|emigration', 'disabilit\\w+|autis\\w+|neurodiver\\w+|adhd|dyslexia|deaf|stutter\\w+',
        'anxiety|depression|mental (health|illness)|body image', 'lgbtq?\\w*|gay|lesbian|transgender|gender identity|nonbinary',
        'racism|prejudices?|discrimination|race relations', 'neighbou?rs?|homeless\\w*|poverty'],
      desc: ['friends?|friendship', 'family|families', 'crush|first love', 'belong\\w*|fit(ting)? in', 'grief|grieving|loss']
    }
  ];

  // Part 1: Primary / Picture Book Neighbourhoods. Order = tie-break priority.
  var PICTURE_GENRES = [
    {
      name: 'Traditions and Celebrations',
      strong: /\b(holidays?|festivals?|celebrations?|christmas|hanukkah|chanukah|diwali|eid|ramadan|holi|lunar new year|chinese new year|kwanzaa|passover|easter|thanksgiving|halloween|valentine'?s day|birthdays?|nowruz|vaisakhi|day of the dead|rosh hashanah|new year|powwows?|potlatch|traditions?|manners and customs|social life and customs|customs)\b/,
      // weak terms count only when the book also names a holiday, a culture or a faith practice
      weak: ['food|cooking|baking|recipes|meals|dinners?|bread|dumplings|soups?'],
      terms: ['weddings?|parties|feasts?', 'food|cooking|baking|recipes|meals|dinners?|bread|dumplings|soups?',
        'heritage|culture|cultural|ancestors', 'clothing|dress|saris?|hijab|dupattas?|turbans?|costumes?',
        'religio\\w+|muslims?|islam\\w*|jews|jewish|judaism|hindu\\w*|sikh\\w*|buddhis\\w+|prayer|mosques?|temples?'],
      desc: ['celebrat\\w+', 'tradition\\w*', 'festivals?|holidays?|feasts?', 'culture|heritage']
    },
    {
      name: 'Real People & True Stories',
      strong: /\b(biograph(y|ies|ical)|autobiograph\w+|memoirs?|true stor(y|ies)|history|indigenous peoples?|first nations|inuit|m[eé]tis|native peoples?|indians of north america|residential schools?|civil rights|activists?|activism|social justice|black history|truth and reconciliation)\b/,
      // a summary that says outright that the story is true
      descStrong: /\b(true stor(y|ies)|based on (a |an |the )?(true|real|actual)|real[- ]life (story|events?|person|people))\b/,
      terms: ['world war|veterans?|soldiers?|remembrance day|war', 'refugees?|immigra\\w+|emigration',
        'holocaust|concentration camps?|nazis?|genocide|internment', 'historical',
        'scientists?|inventors?|artists?|musicians?|athletes?|explorers?|leaders?',
        'slavery|underground railroad|segregation|racism|discrimination|human rights|protest\\w*|suffrag\\w+',
        'anishinaabe\\w*|ojibw\\w+|cree|haudenosaunee|mohawk|mi\'?kmaq|dene|haida|treaties|elders'],
      desc: ['true story|real[- ]life|based on', 'born in|grew up|became the first|changed the world', 'history|historic\\w*',
        'indigenous|first nations|inuit|m[eé]tis']
    },
    {
      name: 'Animals and Science',
      factual: true, // counts fully for information books; animal *characters* in a story count for much less
      strong: /\b(science|nature|natural history|wildlife|zoology|ecology|habitats?|life cycles?|weather|seasons?|outer space|space|astronomy|planets?|solar system|dinosaurs?|oceans?|marine (animals|life)|insects?|plants?|trees?|forests?|environment\w*|conservation|climate|engineering|technology|inventions?|stem|mathematics|physics|chemistry|geology|rocks?|coral reefs?|rivers?|animals?)\b/,
      terms: ['bears?|dogs?|cats?|birds?|fish(es)?|whales?|sharks?|wolves|foxes|rabbits?|bees?|butterfl(y|ies)|frogs?|turtles?|owls?|elephants?|lions?|penguins?|horses?|pigs?|cows?|ducks?|mice|squirrels?|deer|moose|beavers?',
        'gardens?|gardening|flowers?|seeds?', 'moon|stars|sun|sky|rain|snow|wind|storms?|water|earth',
        'robots?|computers?|coding|machines|experiments?', 'recycling|pollution|endangered species|extinct\\w*'],
      desc: ['wildlife|creatures?', 'science|scientists?|discover\\w*', 'nature|habitats?|oceans?|forests?|planets?', 'facts?|learn about']
    },
    {
      name: 'Imagination and Fairy Tales',
      strong: /\b(fairy tales?|folklore|folk ?tales?|legends?|myths?|mythology|fables?|fantasy|magic|magical|imagination|imaginary|tall tales)\b/,
      terms: ['dragons?|unicorns?|fair(y|ies)|mermaids?|monsters?|giants?|trolls?|elves|gnomes|goblins?',
        'princess(es)?|princes?|kings?|queens?|knights?|castles?|wizards?|witch(es)?', 'quests?|dreams?|wishes|make-believe|pretend\\w*'],
      desc: ['magic(al)?', 'imagin\\w+', 'once upon a time|fairy ?tale|folktale|legend', 'dragons?|monsters?|unicorns?|kingdom']
    },
    {
      name: 'Fun & Laughter',
      strong: /\b(humorous|humou?r|jokes?|riddles?|nonsense verses?|comedy|silly|silliness)\b/,
      terms: ['stories in rhyme|rhyme|rhyming', 'pranks?|mischief|tricks?', 'underwear|farts?|poop|burps?',
        'word ?play|puns?|tongue twisters?'],
      desc: ['hilarious\\w*|laugh\\w*|giggl\\w+', 'silly|sillier|silliest|goofy|wacky|zany|ridiculous|absurd', 'funny|funniest|humou?r\\w*',
        'read[- ]aloud']
    },
    {
      name: 'Kid Life and My Community',
      strong: /\b(schools?|first day of school|kindergarten|classrooms?|teachers?|neighbou?rs?|neighbou?rhoods?|communit(y|ies)|community helpers|city and town life|cities and towns|occupations|life skills)\b/,
      terms: ['fire ?fighters?|police|doctors?|nurses?|dentists?|veterinarians?|mail carriers?|librar(y|ies|ians?)|farmers?|bus drivers?',
        'buses|trucks?|trains?|cars?|vehicles|transportation|airplanes?|boats?|bicycles?|construction',
        'bedtime|bath(s|time)?|teeth|toilet training|hygiene|sleep|manners|etiquette|safety|chores|routines',
        'how[- ]to|directions|maps?|shopping|stores?|markets?|money', 'soccer|hockey|baseball|basketball|swimming|play|playgrounds?|games|teamwork|teams?',
        'travel|vacations?|moving|apartment houses|homes?|houses?|farms?|villages',
        'potlucks?|block part(y|ies)|community gardens?|cooperat\\w+|helping|sharing'],
      desc: ['school|classroom|teacher', 'neighbou?rhood|community|town|city', 'bus|truck|train', 'how to',
        'neighbou?rs?|potluck|come together|work(ing)? together']
    },
    {
      name: 'Who I Am',
      soft: true, strongW: 5, termW: 1.5, termCap: 6,
      strong: /\b(emotions?|feelings|self-esteem|self-acceptance|self-confidence|self-perception|identity|individuality|social[- ]emotional|conduct of life|mindfulness)\b/,
      terms: ['anger|worry|anxiety|fear|sadness|shyness|jealousy|loneliness|embarrassment|courage|bravery|kindness|empathy|gratitude|patience|perseverance|honesty',
        'famil(y|ies)|family life|mothers?|fathers?|parents?|grandparents?|grandmothers?|grandfathers?|siblings?|brothers|sisters|bab(y|ies)|adoption|stepfamilies',
        'friendship|friends', 'belonging|names|hair|differences|disabilit\\w+|stutter\\w+|autis\\w+|deaf|blind',
        'love|grief|loss|death', 'gender|racially mixed|biracial|ethnic identity'],
      desc: ['feel(s|ing|ings)?', 'herself|himself|be yourself|unique', 'family|friends?', 'worr(y|ied|ies)|afraid|brave|angry|sad|shy']
    }
  ];

  /* =====================================================================
   * Titles the Genrefication Guide itself places. If one of these is scanned
   * the guide's own placement is used. (t = title, a = author surname where
   * the title alone could be another book, series = any book in that series.)
   * ===================================================================== */
  var P = 'picture', F = 'fiction';
  var GUIDE = [
    { part: P, genre: 'Who I Am', t: 'aarzu all around' }, { part: P, genre: 'Who I Am', t: 'way past embarrassed' },
    { part: P, genre: 'Who I Am', t: 'i talk like a river' }, { part: P, genre: 'Who I Am', t: 'cat dog dog' },
    { part: P, genre: 'Traditions and Celebrations', t: 'dupatta is' }, { part: P, genre: 'Traditions and Celebrations', t: 'gabi that girma wore' },
    { part: P, genre: 'Traditions and Celebrations', t: 'happy holi' }, { part: P, genre: 'Traditions and Celebrations', t: 'ramadan and eid al fitr' },
    { part: P, genre: 'Kid Life and My Community', series: 'directions in my world' }, { part: P, genre: 'Kid Life and My Community', t: 'little yellow bus' },
    { part: P, genre: 'Kid Life and My Community', t: 'how to surprise a dad' }, { part: P, genre: 'Kid Life and My Community', t: 'most magnificent team' },
    { part: P, genre: 'Real People & True Stories', t: 'canada we are the story' }, { part: P, genre: 'Real People & True Stories', t: 'i remember', a: 'ahmad' },
    { part: P, genre: 'Real People & True Stories', t: 'watercress', a: 'wang' },
    { part: P, genre: 'Animals and Science', t: 'coral reefs' }, { part: P, genre: 'Animals and Science', t: 'rivers' },
    { part: P, genre: 'Animals and Science', series: 'our planet earth' }, { part: P, genre: 'Animals and Science', t: 'rocket says look up' },
    { part: P, genre: 'Imagination and Fairy Tales', t: 'yumi and the monster' }, { part: P, genre: 'Imagination and Fairy Tales', t: 'where there be monsters' },
    { part: P, genre: 'Fun & Laughter', series: 'interrupting cow' }, { part: P, genre: 'Fun & Laughter', t: 'lumberjacks beard' },

    { part: F, genre: 'Humour', t: 'maizy chens last chance' }, { part: F, genre: 'Humour', t: 'crushing it' },
    { part: F, genre: 'Humour', series: 'jo jo makoons' }, { part: F, genre: 'Humour', t: 'insignificant events in the life of a cactus' },
    { part: F, genre: 'Humour', series: 'narwhal and jelly' },
    { part: F, genre: 'Historical & Real Stories', t: 'orange for the sunsets' }, { part: F, genre: 'Historical & Real Stories', t: 'samira surfs' },
    { part: F, genre: 'Historical & Real Stories', t: 'africville' }, { part: F, genre: 'Historical & Real Stories', t: 'one last shot' },
    { part: F, genre: 'Adventure & Sports', t: 'rebound', a: 'alexander' }, { part: F, genre: 'Adventure & Sports', t: 'booked', a: 'alexander' },
    { part: F, genre: 'Adventure & Sports', t: 'crossover', a: 'alexander' }, { part: F, genre: 'Adventure & Sports', t: 'shot clock' },
    { part: F, genre: 'Adventure & Sports', t: 'clutch time' }, { part: F, genre: 'Adventure & Sports', t: 'ace and the misfits' },
    { part: F, genre: 'Adventure & Sports', t: 'dragon hoops' },
    { part: F, genre: 'Sci-Fi & Fantasy', t: 'impossible creatures' }, { part: F, genre: 'Sci-Fi & Fantasy', t: 'where there be spies' },
    { part: F, genre: 'Sci-Fi & Fantasy', series: '5 worlds' }, { part: F, genre: 'Sci-Fi & Fantasy', t: 'sand warrior' },
    { part: F, genre: 'Sci-Fi & Fantasy', t: 'cobalt prince' },
    { part: F, genre: 'Mystery', t: 'super scary sleepover' }, { part: F, genre: 'Mystery', series: 'investigators', a: 'green' },
    { part: F, genre: 'Horror, Thriller and Suspense', t: 'small spaces' }, { part: F, genre: 'Horror, Thriller and Suspense', t: 'ghost squad' },
    { part: F, genre: 'Horror, Thriller and Suspense', t: 'second life of snap' },
    { part: F, genre: 'People and Connections', t: 'partly cloudy' }, { part: F, genre: 'People and Connections', t: 'front desk', a: 'yang' },
    { part: F, genre: 'People and Connections', t: 'starfish', a: 'fipps' }, { part: F, genre: 'People and Connections', t: 'kind of spark' }
  ];

  /* Themes that DDSB's Learning Resource Selection Policy (s. 3.2.4, 3.3) asks
   * staff to weigh for age appropriateness. Found in library subject headings. */
  var MATURE = [
    [/\b(rape|sexual abuse|sexually abused|sexual assault|sex crimes|incest|prostitution|human trafficking|dating violence|abortion|teenage pregnancy)\b/, 'sexual content or abuse'],
    [/\b(drug abuse|drug addict\w*|drug dealers?|drug traffic\w*|substance abuse|alcoholism|alcoholics|overdose|narcotics|heroin|methamphetamine|opioid\w*)\b/, 'substance use'],
    [/\b(suicide|suicidal|self[- ]harm|self[- ]mutilation|self-destructive behavior|eating disorders?|anorexia|bulimia)\b/, 'suicide, self-harm or eating disorders'],
    [/\b(serial murder\w*|serial killers?|genocide|torture|massacres?|school shootings?|child abuse|abused children|domestic violence|family violence|gang violence|war crimes)\b/, 'graphic violence or abuse']
  ];
  var TEEN_SUBJECTS = /\b(high schools?|high school students|dating \(social customs\)|love stories|teenagers|teenage (girls|boys)|romance)\b/;

  /* Heavier subject matter. Not a warning: these are themes that sit better with
   * Grades 6–8 than with younger readers, so they lean a book toward YA. */
  var HEAVIER = [
    [/\b(death & dying|death, grief, bereavement|bereavement|grief|terminally ill|cancer)\b/, 'death, grief or serious illness'],
    [/\b(homeless(ness)?|poverty|foster (home care|care|children|parents)|custody of children|child welfare|runaways?|refugees|prisoners|imprisonment|deportation)\b/, 'family upheaval or hardship'],
    [/\b(depression|mental illness|mentally ill|anxiety disorders?|post-traumatic stress|ptsd|addiction|alcoholi(sm|cs))\b/, 'mental health or addiction'],
    [/\b(dating & (sex|relationships)|first loves?|puberty|crushes)\b/, 'dating and growing up']
  ];

  /* ---------- helpers ---------- */

  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ').replace(/['’`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '');
  }
  function mainTitle(t) {
    var s = String(t || '').replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, ' ');
    return s.split(/\s*[:;]\s+|\s+[-–—]\s+/)[0].replace(/\s+/g, ' ').trim();
  }
  function lastName(name) {
    var n = String(name || '').replace(/\s+/g, ' ').trim();
    if (!n) return '';
    if (n.indexOf(',') > -1) return n.split(',')[0].trim();
    var parts = n.replace(/\s+(jr|sr|ii|iii|iv)\.?$/i, '').split(' ');
    return parts[parts.length - 1];
  }
  function rx(src) { return new RegExp('\\b(?:' + src + ')\\b'); }
  function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function hasWord(list, re) { return list.some(function (s) { return re.test(s); }); }
  function firstMatch(list, re) { for (var i = 0; i < list.length; i++) { var m = re.exec(list[i]); if (m) return m[0]; } return ''; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  var JUNK = /^(nyt:|serie:|series:|collectionid:|award:)|language materials|large type|translations into|reading level|accessible book|protected daisy|in library|long now|new york times|bestseller|open library|staff picks/;

  function context(book) {
    var raw = (book.subjects || []).map(function (s) { return String(s); });
    var subj = uniq(raw.map(function (s) { return s.toLowerCase().trim(); }).filter(function (s) { return s && !JUNK.test(s); }));
    var bisac = uniq((book.bisac || []).map(function (s) { return String(s).toLowerCase().trim(); }));
    var cat = uniq((book.catalogueSubjects || []).map(function (s) { return String(s).toLowerCase().trim(); }));
    var grades = [];
    raw.forEach(function (s) { var m = /reading level[- ]+grade (\d{1,2})/i.exec(s); if (m) grades.push(+m[1]); });
    var title = String(book.title || '');
    // Sources word titles differently ("Rodrick Rules" / "Diary of a Wimpy Kid: Rodrick Rules"),
    // so guide examples and series are matched against every form.
    var alts = (book.altTitles || []).map(String);
    return {
      book: book,
      subj: subj, bisac: bisac, cat: cat,
      heads: subj.concat(bisac),
      desc: (book.descriptions || []).join(' \n ').toLowerCase(),
      notes: (book.notes || []).map(String),
      audience: (book.audience || []).map(function (a) { return String(a).toLowerCase(); }),
      titleLc: (title + ' ' + (book.subtitle || '')).toLowerCase(),
      titleKeys: uniq([norm(title), norm(title + ' ' + (book.subtitle || '')), norm(mainTitle(title))]
        .concat(alts.map(norm), alts.map(function (t) { return norm(mainTitle(t)); }))),
      seriesText: norm((book.series || []).join(' ') + ' ' + title + ' ' + (book.subtitle || '') + ' ' + alts.join(' ')),
      authorLasts: (book.authors || []).map(function (a) { return norm(lastName(a)); }).filter(Boolean),
      grades: grades,
      pages: book.pages || null
    };
  }

  /* ---------- the guide's own examples ---------- */

  function matchGuide(c) {
    for (var i = 0; i < GUIDE.length; i++) {
      var g = GUIDE[i];
      if (g.a && c.authorLasts.length && c.authorLasts.indexOf(g.a) === -1) continue;
      if (g.t) {
        var hit = c.titleKeys.some(function (k) {
          return k === g.t || (g.t.indexOf(' ') > -1 && k.indexOf(g.t + ' ') === 0);
        });
        if (hit) return g;
      }
      if (g.series && (' ' + c.seriesText + ' ').indexOf(' ' + g.series + ' ') > -1) return g;
    }
    return null;
  }

  /* ---------- format facts ---------- */

  var GN_RE = /\b(graphic novels?|comics & graphic novels|comics and graphic novels|comic books, strips|comics \(graphic works\)|cartoons and comics|graphic memoirs?|manga)\b/;

  function isGraphicNovel(c) {
    if (hasWord(c.cat, GN_RE) || c.book.litForm === 'comics') return true;
    var ddc = (c.book.ddc || []).map(String);
    var comicsDewey = ddc.some(function (d) { return /^741\.5/.test(d.trim()); });
    var gnCats = c.bisac.filter(function (b) { return GN_RE.test(b); }).length;
    // The Library of Congress record for this exact edition does not call it a graphic
    // novel. Booksellers often file a novel under its graphic adaptation's category
    // as well, so here the publisher categories must mostly agree before it counts.
    var loc = c.book.sources && c.book.sources.loc;
    if (loc && loc.status === 'ok' && loc.match === 'isbn' && !comicsDewey) {
      if (gnCats && gnCats * 2 >= c.bisac.length) return true;
    } else if (gnCats) return true;
    var plainFic = ddc.some(function (d) { return /^\[?(fic|e)\]?$/i.test(d.trim()); });
    var said = uniq(c.subj.map(function (s) { var m = GN_RE.exec(s); return m ? m[0] : ''; })).length;
    return said >= 1 && (comicsDewey || (!plainFic && said >= 2) || (!ddc.length && said >= 1));
  }

  function fictionCheck(c) {
    var fic = 0, nf = 0, dewey = '';
    c.bisac.forEach(function (b) {
      if (/non-?fiction/.test(b)) nf += 3;
      else if (/\bfiction\b/.test(b)) fic += 3;
      else if (/^(biography & autobiography|history|science|nature|social science|religion|sports & recreation|cooking|art|music|poetry|reference|education|technology & engineering|mathematics|true crime|self-help|health & fitness|political science|philosophy|psychology|travel|crafts & hobbies|games & activities)\b/.test(b)) nf += 2;
    });
    var sawFicDdc = false, sawNfDdc = false;
    (c.book.ddc || []).forEach(function (d) {
      var s = String(d).trim();
      if (/^\[?(fic|e)\]?$/i.test(s)) { sawFicDdc = true; return; }
      var m = /^(\d{3})(\.\d+)?/.exec(s);
      if (!m) return;
      var n = +m[1];
      if (n >= 800 && n < 900 && m[1].charAt(2) === '3') sawFicDdc = true;
      else { sawNfDdc = true; if (!dewey) dewey = m[0]; }
    });
    if (sawFicDdc) fic += 3;
    if (sawNfDdc) nf += (sawFicDdc ? 0 : 2);
    // The Library of Congress record says outright whether the book is fiction.
    if (c.book.litForm === 'fiction' || c.book.litForm === 'comics') fic += 3;
    else if (c.book.litForm === 'nonfiction') nf += 2;
    if (hasWord(c.subj, /(^|[^-n])\bfiction\b/)) fic += 2;
    if (hasWord(c.subj, /\b(stories|novels?)\b/)) fic += 1;
    if (hasWord(c.subj, /juvenile literature/)) nf += 2;
    return { nonfiction: nf > fic && nf >= 2, dewey: dewey, fic: fic, nf: nf };
  }

  /* ---------- age and reading-level evidence ---------- */

  function parseAges(text) {
    var out = [], m, t = String(text || '');
    var push = function (min, max, raw) {
      if (max != null && max < min) { var x = min; min = max; max = x; }
      if (min < 0 || min > 18 || (max != null && max > 19)) return;
      out.push({ min: min, max: max, raw: raw.replace(/\s+/g, ' ').trim() });
    };
    var g2a = function (g) { return /k/i.test(g) ? (/pre/i.test(g) ? 4 : 5) : (+g + 5); };
    var re1 = /\bages?\s+(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/gi;
    while ((m = re1.exec(t))) push(+m[1], +m[2], m[0]);
    var re2 = /\bages?\s+(\d{1,2})\s*(?:\+|and up|& up|and older|and above|up\b)/gi;
    while ((m = re2.exec(t))) push(+m[1], null, m[0]);
    var re3 = /\bgrades?\s+(pre-?k|k|\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/gi;
    while ((m = re3.exec(t))) { if (/^\d+$/.test(m[1]) && +m[1] > 12) continue; push(g2a(m[1]), +m[2] + 6, m[0]); }
    var re4 = /\bgrades?\s+(\d{1,2})\s*(?:\+|and up|& up|and above)/gi;
    while ((m = re4.exec(t))) { if (+m[1] <= 12) push(+m[1] + 5, null, m[0]); }
    return out;
  }

  var NUMWORDS = { six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };

  function ageEvidence(c) {
    var b = c.book, votes = [], info = [], flags = { arLevel: '', statedMin: null, mature: [] };
    var vote = function (side, w, source, text) { votes.push({ side: side, w: w, source: source, text: text }); };

    // 1. Common Sense Media
    if (b.csm && b.csm.age) {
      // partial = the review shares only part of the title (perhaps another book in the
      // same series), so it counts for less.
      var a = b.csm.age, part = !!b.csm.partial;
      var label = 'Rated age ' + a + '+' + (b.csm.exact ? '' : (part ? ' (closest review: “' : ' (matched to “') + b.csm.title + '”)');
      // The rating is the youngest age the book suits, not who it was written for, so
      // in the middle band (9–10) it counts for little and the other evidence decides.
      var w = a >= 12 ? 6 : a === 11 ? 4 : a === 10 ? 1 : a === 9 ? 2 : a === 8 ? 4 : 6;
      if (part) w = Math.max(1, Math.round(w * 0.65));
      if (a >= 11) vote('YA', w, 'Common Sense Media', label);
      else if (a === 10) vote('YA', w, 'Common Sense Media', label + ' — Grade 5 and up, right on the line');
      else vote('F', w, 'Common Sense Media', label + (a === 9 ? ' — suitable from Grade 4' : ''));
    }

    // 2. Ages / grades stated by the publisher or cataloguer
    var seen = {};
    var statements = function (texts, source) {
      texts.forEach(function (t) {
        parseAges(t).forEach(function (s) {
          var k = s.min + '-' + s.max; if (seen[k]) return; seen[k] = 1;
          if (flags.statedMin == null || s.min > flags.statedMin) flags.statedMin = s.min;
          var txt = 'Stated audience: “' + cap(s.raw) + '”';
          // Grades 6–8 are ages 11–14. A range that starts at 10 ("ages 10 and up",
          // "Grades 5–7") is aimed mostly at that group; one that starts at 8 is not.
          if (s.min >= 11) vote('YA', 4, source, txt);
          else if (s.min === 10) vote('YA', s.max == null || s.max >= 13 ? 3 : 1, source, txt);
          else if (s.min === 9) { if (s.max != null && s.max >= 14) vote('YA', 1, source, txt); else vote('F', s.max == null ? 1 : 2, source, txt); }
          else if (s.max == null) vote('F', 3, source, txt);
          else vote('F', s.max >= 14 ? 1 : 4, source, txt);
          flags.statements = (flags.statements || []).concat([s]);
        });
      });
    };
    statements(c.notes.concat(b.audience || []), 'Library of Congress');
    statements(b.descriptions || [], 'Publisher description');

    // 2b. Secondary source. It backs up the four main sources, so it counts for a
    // little less than the same statement from a main source would.
    var lx = b.lexile;
    if (lx && lx.minAge) {
      var lmin = lx.minAge, lmax = lx.maxAge;
      var ltxt = 'Interest age ' + lmin + (lmax ? '–' + lmax : ' and up');
      if (flags.statedMin == null || lmin > flags.statedMin) flags.statedMin = lmin;
      if (lmin >= 16) vote('ADULT', 2, 'Lexile Find a Book', ltxt);
      else if (lmin >= 11) vote('YA', 3, 'Lexile Find a Book', ltxt);
      else if (lmin === 10) vote('YA', lmax == null || lmax >= 13 ? 2 : 1, 'Lexile Find a Book', ltxt);
      else if (lmin === 9) vote(lmax != null && lmax >= 14 ? 'YA' : 'F', 1, 'Lexile Find a Book', ltxt);
      else vote('F', lmax == null || lmax >= 14 ? 1 : 3, 'Lexile Find a Book', ltxt);
    }
    if (lx && lx.measure) {
      // Lexile measures vocabulary and sentence difficulty, not subject matter, so it only nudges.
      var plain = !/^(GN|AD|HL|BR|NP)$/.test(lx.code || '');
      var mtxt = 'Lexile measure ' + (lx.code || '') + lx.measure + 'L (vocabulary and sentence difficulty)';
      if (plain && lx.measure >= 950) vote('YA', 1, 'Lexile Find a Book', mtxt + ' — Grade 6+ reading level');
      else if (plain && lx.measure <= 450) vote('F', 1, 'Lexile Find a Book', mtxt + ' — early reading level');
      else info.push({ source: 'Lexile Find a Book', text: mtxt });
    }

    // 3. Publisher (BISAC) categories
    var ya = c.bisac.filter(function (x) { return /^young adult (fiction|nonfiction)/.test(x); });
    var juv = c.bisac.filter(function (x) { return /^juvenile (fiction|nonfiction)/.test(x); });
    if (ya.length) vote('YA', 4, 'Publisher category', titleCase(ya[0]));
    if (juv.length) vote('F', 2, 'Publisher category', titleCase(juv[0]) + ' (the children’s category runs to age 12)');
    if (!ya.length && !juv.length && c.bisac.length) {
      vote('ADULT', 3, 'Publisher category', titleCase(c.bisac[0]) + ' — an adult-market category');
    }

    // 4. Library of Congress target audience
    var aud = c.audience.join(' | ');
    if (/adolescent(?!.*pre)|young adult|teen/.test(aud.replace(/pre-adolescent/g, ''))) vote('YA', 3, 'Library of Congress', 'Audience: young adult / adolescent');
    else if (/preschool|primary/.test(aud)) vote('F', 3, 'Library of Congress', 'Audience: ' + (/preschool/.test(aud) ? 'preschool' : 'primary'));
    else if (/pre-adolescent/.test(aud)) {
      // Ages 9–13 straddles the F / YA line, so this is noted but does not count either way.
      flags.kidAudience = true;
      info.push({ source: 'Library of Congress', text: 'Audience: pre-adolescent (ages 9–13) — spans both shelves' });
    }
    else if (/juvenile/.test(aud)) vote('F', 1, 'Library of Congress', 'Audience: juvenile');
    else if (/^adult$|\| adult$|^adult \|/.test(aud)) vote('ADULT', 2, 'Library of Congress', 'Audience: adult');

    // 5. Subject headings
    // Open Library pools the headings of every edition, so popular children's books
    // often carry both labels. The Library of Congress record settles it; if it does
    // not and both labels are present, they cancel out.
    var YA_HEAD = /\byoung adult (fiction|works|literature)\b|\bteen fiction\b|roman pour jeunes adultes/;
    var JUV_HEAD = /\b(juvenile fiction|children's fiction|children's stories)\b/;
    var saysYA = hasWord(c.subj, YA_HEAD), saysJuv = hasWord(c.subj, JUV_HEAD);
    if (saysYA && saysJuv) { saysYA = hasWord(c.cat, YA_HEAD); saysJuv = hasWord(c.cat, JUV_HEAD); }
    if (saysYA) vote('YA', 2, 'Subject headings', 'Catalogued as young adult fiction');
    if (saysJuv) vote('F', 1, 'Subject headings', 'Catalogued as children’s / juvenile fiction');
    var teen = uniq(c.subj.map(function (s) { var m = TEEN_SUBJECTS.exec(s); return m ? m[0] : ''; })).slice(0, 3);
    if (teen.length) vote('YA', 2, 'Subject headings', 'Teen-focused topics: ' + teen.join(', '));

    // 6. Reading-level grades (Open Library)
    if (c.grades.length) {
      var g = c.grades.slice().sort(function (x, y) { return x - y; });
      var med = g[Math.floor((g.length - 1) / 2)];
      var gtxt = 'Reading level listed as Grade' + (g.length > 1 && g[0] !== g[g.length - 1] ? 's ' + g[0] + '–' + g[g.length - 1] : ' ' + g[0]);
      // (these tags are reader-contributed and uneven, so they only nudge)
      if (med >= 7) vote('YA', 1, 'Open Library', gtxt);
      else if (med <= 5) vote('F', 1, 'Open Library', gtxt);
      else info.push({ source: 'Open Library', text: gtxt });
    }

    // 7. School reading programmes recorded in the catalogue
    var notesStr = c.notes.join(' | ');
    var arNotes = c.notes.filter(function (n) { return /accelerated reader|\bAR\b/.test(n); }).join(' | ');
    if (arNotes) {
      var lvl = /\bUG\b/.test(arNotes) ? 'UG' : /\bMG\+/.test(arNotes) ? 'MG+' : /\bMG\b/.test(arNotes) ? 'MG' : /\bLG\b/.test(arNotes) ? 'LG' : '';
      flags.arLevel = lvl;
      if (lvl === 'UG') vote('YA', 4, 'Accelerated Reader', 'Interest level: Upper Grades (9–12)');
      if (lvl === 'MG+') vote('YA', 4, 'Accelerated Reader', 'Interest level: Middle Grades Plus (Grade 6 and up)');
      if (lvl === 'MG') vote('F', 2, 'Accelerated Reader', 'Interest level: Middle Grades (4–8)');
      if (lvl === 'LG') vote('F', 3, 'Accelerated Reader', 'Interest level: Lower Grades (K–3)');
    }
    var rc = /reading counts[^|]{0,40}?\b(K-2|3-5|6-8|9-12)\b/i.exec(notesStr);
    if (rc) vote(/6-8|9-12/.test(rc[1]) ? 'YA' : 'F', 3, 'Scholastic Reading Counts', 'Interest level: Grades ' + rc[1]);
    var lex = /lexile[^|0-9]{0,20}(\d{3,4})|\b(\d{3,4})\s?L\b/i.exec(notesStr);
    if (lex) info.push({ source: 'Lexile', text: 'Vocabulary measure ' + (lex[1] || lex[2]) + 'L' });

    // 8. Mature themes (DDSB policy s. 3.3: age appropriateness must be considered)
    MATURE.forEach(function (pair) { if (hasWord(c.subj, pair[0])) flags.mature.push(pair[1]); });
    if (flags.mature.length) vote('YA', Math.min(5, 2 + flags.mature.length), 'Subject headings', 'Mature themes: ' + flags.mature.join('; '));
    else {
      var inDesc = MATURE.filter(function (pair) { return pair[0].test(c.desc); }).map(function (p) { return p[1]; });
      if (inDesc.length) { flags.mature = inDesc; vote('YA', 2, 'Publisher description', 'Mentions mature themes: ' + inDesc.join('; ')); }
    }

    // 8b. Heavier themes: not a warning, but subject matter that suits Grades 6–8 better.
    var heavy = HEAVIER.filter(function (pair) { return hasWord(c.heads, pair[0]); }).map(function (p) { return p[1]; });
    if (heavy.length) vote('YA', heavy.length > 1 ? 3 : 2, 'Subject headings', 'Heavier themes: ' + heavy.join('; '));

    // 9. Who the story is about. Readers choose characters their own age or a little
    // older, so a 12–14-year-old lead (Grades 7–8) points to the Grade 6–8 shelf.
    var AGE = /\b(six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|\d{1,2})[- ]year[- ]old\b/;
    // the first age each summary gives is the main character's; if summaries differ, take the older
    var leadAges = (b.descriptions || []).map(function (d) {
      var m = AGE.exec(String(d).toLowerCase());
      return m ? (NUMWORDS[m[1]] || +m[1]) : 0;
    }).filter(function (n) { return n >= 6 && n <= 19; });
    var pa = leadAges.length ? Math.max.apply(null, leadAges) : 0;
    var setting = c.desc + ' | ' + c.subj.join(' | ');
    if (pa) {
      var who = 'Main character is about ' + pa;
      if (pa >= 13) vote('YA', 4, 'Book summary', who);
      else if (pa === 12) vote('YA', 3, 'Book summary', who + ' (Grade 7)');
      else if (pa === 11) vote('YA', 1, 'Book summary', who + ' (Grade 6)');
      else if (pa === 10) vote('F', 2, 'Book summary', who);
      else vote('F', 3, 'Book summary', who);
    } else if (/\b(ninth|tenth|eleventh|twelfth|9th|10th|11th|12th)[- ]grade|\bhigh[- ]school\b|\bfreshman\b|\bsophomore\b/.test(setting)) {
      vote('YA', 3, 'Book summary', 'Set in high school');
    } else if (/\b(seventh|eighth|7th|8th)[- ]grade|\bmiddle[- ]school|\bjunior high\b/.test(setting)) {
      vote('YA', 2, 'Book summary', 'Set in middle school (Grades 7–8)');
    } else if (/\b(sixth|6th)[- ]grade/.test(setting)) {
      vote('YA', 1, 'Book summary', 'Main character is in Grade 6');
    } else if (/\b(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th)[- ]grade|\belementary school\b/.test(setting)) {
      vote('F', 2, 'Book summary', 'Main character is in elementary school (Grade 5 or below)');
    }

    // Short chapter books are written for younger readers.
    if (c.pages && c.pages <= 120) vote('F', 2, 'Length', 'Short chapter book (' + c.pages + ' pages)');

    if (b.maturityRating === 'MATURE') vote('ADULT', 4, 'Google Books', 'Flagged as mature content');

    // 10. A well-described book with no children's or young-adult cataloguing at all is probably an adult title.
    var NOT_A_KIDS_MARK = /Mature themes|mature themes|Heavier themes|Main character|Set in |Short chapter book|Lexile measure/;
    var kidMarked = !!flags.kidAudience || votes.some(function (v) { return v.side !== 'ADULT' && !NOT_A_KIDS_MARK.test(v.text); });
    if (!kidMarked && c.subj.length >= 6 && !hasWord(c.subj, /juvenile|children|young adult|teen|picture books?/) && (c.pages || 0) >= 150) {
      vote('ADULT', 3, 'Subject headings', 'No children’s or young-adult cataloguing found');
    }
    var kidVotes = votes.filter(function (v) { return v.side !== 'ADULT' && !NOT_A_KIDS_MARK.test(v.text); }).length + (flags.kidAudience ? 1 : 0);

    var sum = function (side) { return votes.filter(function (v) { return v.side === side; }).reduce(function (t, v) { return t + v.w; }, 0); };
    return { votes: votes, info: info, flags: flags, ya: sum('YA'), f: sum('F'), adult: sum('ADULT'), kidVotes: kidVotes };
  }

  function titleCase(s) {
    return String(s).replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); }).replace(/\b(And|Of|The|In|For)\b/g, function (m, w, i) { return i ? m.toLowerCase() : m; });
  }

  /* ---------- picture book? ---------- */

  function pictureCheck(c, age, gn) {
    var b = c.book, score = 0, why = [];
    var add = function (n, text) { score += n; if (text) why.push({ n: n, text: text }); };
    var p = c.pages;
    if (p) {
      if (p <= 40) add(4, p + ' pages');
      else if (p <= 48) add(3, p + ' pages');
      else if (p <= 64) add(1, p + ' pages');
      else if (p >= 120) add(-6, p + ' pages');
      else if (p >= 80) add(-3, p + ' pages');
    }
    if (b.unpaged) add(4, 'Catalogued as “unpaged” (typical of picture books)');
    var ddc = (b.ddc || []).map(function (d) { return String(d).trim(); });
    if (ddc.some(function (d) { return /^\[?e\]?$/i.test(d); })) add(4, 'Library classification [E] (Easy / picture book)');
    else if (ddc.some(function (d) { return /^\[?fic\]?$/i.test(d); })) add(-2, 'Library classification [Fic]');
    var pb = firstMatch(c.heads, /\b(picture books?|board books?|toy and movable books|lift-the-flap|stories in rhyme|alphabet books?|counting books?|pop-up books|stories without words)\b/);
    if (pb) add(4, 'Subject heading: ' + pb);
    if (/board book/i.test(b.physicalFormat || '')) add(5, 'Format: board book');
    if (hasWord(c.bisac, /readers \/ beginner|bedtime & dreams|concepts \//)) add(2, 'Publisher category for beginning readers');
    if (hasWord(c.bisac, /chapter books?/)) add(-4, 'Publisher category: chapter book');
    if (hasWord(c.subj, /\bchapter books?\b|\bnovels?\b|novels in verse/)) add(-3, 'Catalogued as a novel / chapter book');
    if (/preschool|primary/.test(c.audience.join(' '))) add(3, 'Audience: preschool / primary');
    if (b.csm && b.csm.age) {
      var a = b.csm.age;
      if (a <= 5) add(3, 'Common Sense Media: age ' + a + '+');
      else if (a <= 7) add(1, 'Common Sense Media: age ' + a + '+');
      else if (a === 8) add(-1);
      else add(-4, 'Common Sense Media: age ' + a + '+');
    }
    (age.flags.statements || []).slice(0, 1).forEach(function (s) {
      if (s.min <= 5 && (s.max == null || s.max <= 9)) add(2, 'Stated audience: ' + s.raw);
      else if (s.min >= 8) add(-3, 'Stated audience: ' + s.raw);
    });
    if (age.flags.arLevel === 'LG') add(1);
    else if (age.flags.arLevel) add(-3, 'Accelerated Reader level ' + age.flags.arLevel);
    if (gn) add(-5, 'Graphic novel');
    if (age.ya >= 4) add(-5);
    return { isPicture: score >= 4, score: score, why: why };
  }

  /* ---------- genre ---------- */

  // Catch-all bookseller categories that say nothing about the book itself.
  function genreHeads(c) {
    return c.heads.map(function (h) {
      return h.replace(/holidays & celebrations \/ other(, non-religious)?/g, ' ')   // "no particular holiday"
        .replace(/non-religious/g, ' ')
        .replace(/fairy tales & folklore \/ adaptations/g, 'folklore adaptations');   // a modern retelling
    });
  }

  function scoreGenres(list, c, nonfiction) {
    var heads = genreHeads(c);
    var results = list.map(function (g, order) {
      var score = 0, matched = [];
      var strongW = g.soft ? 3 : 5, termW = g.soft ? 1 : 2, termCap = g.soft ? 5 : 6, descW = g.soft ? 0.5 : 1;
      if (g.strongW) { strongW = g.strongW; termW = g.termW; termCap = g.termCap; }
      if (g.factual && !nonfiction) { strongW = 2; termW = 0.5; termCap = 1.5; descW = 0.5; }
      if (g.factual && nonfiction) { strongW = 7; }
      var strongHits = uniq(heads.map(function (h) { var m = g.strong.exec(h); return m ? m[0] : ''; }));
      if (strongHits.length) { score += strongW + (g.soft ? 0 : Math.min(4, 2 * (strongHits.length - 1))); matched = matched.concat(strongHits); }
      // A Library of Congress heading says what the book is about; a bookseller's
      // category is looser. A strong match in the catalogue record counts for more.
      if (!g.factual && c.cat.some(function (h) { return g.strong.test(h); })) score += 2;
      var t = 0, weakHits = [], firm = strongHits.length > 0;
      g.terms.forEach(function (src) {
        var hit = firstMatch(heads, rx(src));
        if (!hit) return;
        if ((g.weak || []).indexOf(src) > -1) { weakHits.push(hit); return; }
        t += termW; matched.push(hit); firm = true;
      });
      if (firm) weakHits.forEach(function (hit) { t += termW; matched.push(hit); });
      score += Math.min(termCap, t);
      var inTitle = g.strong.exec(c.titleLc) || g.terms.some(function (src) { return rx(src).test(c.titleLc); });
      if (inTitle) score += 2;
      var d = 0;
      if (c.desc) {
        if (g.strong.test(c.desc)) d += descW;
        if (g.descStrong && g.descStrong.test(c.desc)) { score += 3; matched.push('summary says it is a true story'); }
        g.desc.forEach(function (src) { if (rx(src).test(c.desc)) d += descW; });
      }
      score += Math.min(g.soft ? 2 : 3, d);
      return { name: g.name, score: score, order: order, matched: uniq(matched).slice(0, 6) };
    });
    results.sort(function (a, b) { return b.score - a.score || a.order - b.order; });
    return results;
  }

  function pickGenre(list, c, nonfiction, guide, fallback) {
    var ranked = scoreGenres(list, c, nonfiction);
    if (guide) {
      return { name: guide.genre, confidence: 'High', fromGuide: true, alt: '', matched: [], ranked: ranked };
    }
    var top = ranked[0], second = ranked[1];
    if (!top || top.score < 2) {
      return { name: fallback, confidence: 'Low', fromGuide: false, alt: '', matched: [], ranked: ranked, defaulted: true };
    }
    var margin = top.score - (second ? second.score : 0);
    var confidence = top.score >= 7 && margin >= 3 ? 'High' : (top.score >= 4 ? 'Medium' : 'Low');
    var alt = second && second.score >= 4 && second.score >= top.score * 0.6 ? second.name : '';
    return { name: top.name, confidence: confidence, fromGuide: false, alt: alt, matched: top.matched, ranked: ranked };
  }

  /* ---------- main ---------- */

  var POLICY = 'DDSB Learning Resource Selection Policy';

  function classify(book) {
    var c = context(book);
    var guide = matchGuide(c);
    var gn = isGraphicNovel(c);
    var age = ageEvidence(c);
    var kind = fictionCheck(c);
    var pic = pictureCheck(c, age, gn);
    var isPicture = guide ? guide.part === 'picture' : pic.isPicture;

    var surname = lastName((book.authors || [])[0] || '');
    var letters = surname.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    var out = {
      isbn: book.isbn, graphicNovel: false, cautions: [], reasons: [], info: age.info, dewey: '',
      authorLetters: letters, authorSurname: surname, guide: guide
    };

    /* ---- Picture book: E + neighbourhood only ---- */
    if (isPicture) {
      out.format = 'picture';
      out.designation = 'E';
      out.label = 'Picture Book';
      out.sublabel = 'Primary collection · K–Grade 3';
      out.genre = pickGenre(PICTURE_GENRES, c, kind.nonfiction, guide && guide.part === 'picture' ? guide : null, 'Who I Am');
      out.reasons = (guide ? [{ source: 'Your genre guide', text: 'Listed as a picture book example', side: 'E' }] : [])
        .concat(pic.why.filter(function (w) { return w.n > 0; }).map(function (w) { return { source: 'Format', text: w.text, side: 'E' }; }));
      out.confidence = guide || pic.score >= 7 ? 'High' : (pic.score >= 5 ? 'Medium' : 'Low');
      return out;
    }

    /* ---- Non-fiction (not a picture book): Dewey ---- */
    var memoirGn = gn && hasWord(c.heads, /biograph|autobiograph|memoir|history/);
    if (kind.nonfiction && !guide && !memoirGn) {
      out.format = 'nonfiction';
      out.designation = 'NF';
      out.label = 'Non-Fiction';
      out.sublabel = 'Shelve by Dewey Decimal number';
      out.dewey = kind.dewey;
      out.genre = null;
      out.reasons = [{ source: 'Library catalogue', text: 'Catalogued as non-fiction' + (kind.dewey ? ' (Dewey ' + kind.dewey + ')' : ''), side: 'NF' }];
      out.confidence = kind.nf - kind.fic >= 3 ? 'High' : 'Medium';
      return out;
    }

    /* ---- Fiction: F or YA, plus genre ---- */
    out.format = 'fiction';
    out.graphicNovel = gn;
    var adultOnly = age.adult >= 3 && age.kidVotes === 0;
    // An even split goes to YA: the older shelf is the cautious place for a borderline book.
    var isYA = adultOnly || (age.ya > 0 && age.ya >= age.f);
    out.designation = isYA ? 'YA' : 'F';
    out.label = isYA ? 'Young Adult' : 'Fiction';
    out.sublabel = isYA ? 'YA section · best suited to Grades 6–8' : 'General collection';
    if (adultOnly) { out.label = 'Adult Title'; out.sublabel = 'Review before adding · YA if kept'; }
    out.genre = pickGenre(FICTION_GENRES, c, kind.nonfiction, guide && guide.part === 'fiction' ? guide : null, 'People and Connections');

    var win = isYA ? age.ya : age.f, lose = isYA ? age.f : age.ya;
    var ratio = win ? lose / win : 1;
    out.confidence = adultOnly ? 'Low' : (win >= 6 && ratio <= 0.35 ? 'High' : (win >= 3 && ratio <= 0.7 ? 'Medium' : 'Low'));
    out.reasons = age.votes.slice().sort(function (a, b) { return b.w - a.w; }).map(function (v) {
      return { source: v.source, text: v.text, side: v.side === 'ADULT' ? 'Adult' : v.side, weight: v.w };
    });
    if (guide) out.reasons.unshift({ source: 'Your genre guide', text: 'Listed as a ' + guide.genre + ' example', side: '' });

    var csmAge = book.csm && book.csm.age;
    if (adultOnly) {
      out.cautions.push('This looks like a title published for adults. Review it before adding it to a K–8 collection (' + POLICY + ', s. 3.2.4).');
    } else if ((csmAge && csmAge >= 15) || (age.flags.statedMin && age.flags.statedMin >= 15) || age.flags.arLevel === 'UG') {
      out.cautions.push('Aimed at high-school readers (about age 15+). It may be beyond a K–8 collection — review before adding (' + POLICY + ', s. 3.2.4).');
    }
    if (age.flags.mature.length) {
      out.cautions.push('Mature themes flagged: ' + age.flags.mature.join('; ') + '. Age appropriateness must be considered before use (' + POLICY + ', s. 3.3).');
    }
    if (!age.votes.length) {
      out.cautions.push('No age or reading-level information was found for this book, so it defaulted to F. Please check it by hand.');
    } else if (out.confidence === 'Low' && !adultOnly) {
      out.cautions.push(ratio > 0.5
        ? 'The sources disagree on the age range — this one is borderline between F and YA. Worth a quick look.'
        : 'Only a little age information was found for this book. Worth a quick look before labelling.');
    }
    return out;
  }

  root.HWClassify = { classify: classify, _parseAges: parseAges, FICTION_GENRES: FICTION_GENRES, PICTURE_GENRES: PICTURE_GENRES };
})(typeof window !== 'undefined' ? window : globalThis);
