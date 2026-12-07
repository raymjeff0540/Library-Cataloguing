# Heartwood PS Library Learning Commons — Book Sorter

Scan a book's ISBN barcode and the page tells you:

- **E**, **F** or **YA** for the spine label (or **NF** with the Dewey number for non-fiction)
- the **genre** from the Heartwood PS Resource Organization & Genrefication Guide
- whether it is a **graphic novel** (add the GN spine symbol)
- anything worth a second look before it goes on the shelf

Nothing to type or press: the lookup starts the moment the scanner finishes. The next scan replaces the last one.

For a book with no barcode, type its title (adding the author helps) or its ISBN in the box under the scan box and press Enter. A title search lists the closest matches; choose one and it is sorted exactly like a scanned book.

## Putting it on GitHub Pages

1. Create a repository on GitHub and upload everything in this folder (keep the folder layout as it is).
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick the `main` branch and the `/ (root)` folder, and save.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

There is nothing to install or build. It is plain HTML, CSS and JavaScript.

## Where the information comes from

Every scan is looked up live. The app holds no list of books.

| Source | What it gives | Works out of the box? |
| --- | --- | --- |
| Open Library | Subjects, page count, Dewey class, reading-level grades | Yes |
| Library of Congress | Catalogue record: audience (preschool, primary, pre-adolescent, adolescent), subject headings, summary, fiction or non-fiction, Dewey class, stated ages and grades, reading-programme notes | Yes |
| Google Books | Publisher categories (Juvenile vs Young Adult), description | Sometimes — see "Google Books key" below |
| Common Sense Media | Age rating | **Needs the relay below** |

**Second opinion on the age range.** After the four sources above, the app also checks [Lexile Find a Book](https://hub.lexile.com/find-a-book/search) (MetaMetrics, the company behind the Lexile measure schools use). It gives the interest-age range for the book and its Lexile measure. It works out of the box and is weighted a little below the same statement from a main source, so the four main sources decide and Lexile tips the close calls. The Lexile measure itself only nudges, because it measures vocabulary and sentence difficulty, not subject matter.

Other sources were tried and left out: Kirkus, Scholastic and publisher websites cannot be read from a web page, and Apple Books' Kids / Young Adult sections proved unreliable (it files *Captain Underpants* under Young Adult).

The DDSB Learning Resource Selection Policy and Procedure are not per-book sources. Their criteria (age and maturity, s. 3.2.4; profanity, slurs and explicit content, s. 3.3) are built into the rules, and the app flags books that need a review under them.

### Common Sense Media relay (recommended, about 10 minutes, free)

Common Sense Media does not let another website read it from inside a browser, and it has no public data feed. Without a relay the app tries free public relay services, which are often down. When that happens the result still appears, based on the other sources, with a link to check Common Sense Media yourself.

To make Common Sense Media dependable, set up your own relay:

1. Create a free account at <https://dash.cloudflare.com>.
2. Go to **Workers & Pages → Create → Worker**, give it a name (for example `heartwood-csm`) and deploy the starter.
3. Click **Edit code**, delete what is there, paste in the contents of `relay/csm-relay-worker.js`, and **Deploy**.
4. Copy the worker's address (it looks like `https://heartwood-csm.YOURNAME.workers.dev`).
5. Open `js/config.js` and paste it in: `csmRelayUrl: "https://heartwood-csm.YOURNAME.workers.dev"`.
6. Optional but sensible: in the worker, put your GitHub Pages address in `ALLOWED_SITES` so only your site can use it.

The relay only fetches Common Sense Media's book search and nothing else.

### Google Books key (optional, free)

Without a key, Google Books shares one small public allowance with everyone, and it is often used up for the day. To avoid that:

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Books API**.
2. Create an **API key**. Under *Application restrictions* choose **Websites** and add your GitHub Pages address, so the key only works on your site.
3. Paste it into `js/config.js` as `googleBooksApiKey`.

## How it decides

**Picture book (E)?** Page count (48 or fewer), a library class of `[E]`, "picture book" subject headings, a preschool/primary audience, or a Common Sense Media age of 5 or under. Graphic novels and chapter books are never E. A picture book shows only **E** and its neighbourhood.

**Non-fiction?** If the catalogue treats the book as non-fiction and it is not a picture book, the app shows **NF** and the Dewey number instead of a genre. Graphic memoirs and biographies stay in fiction under *Historical & Real Stories*, as the guide sets out.

**F or YA?** YA means the book suits Grades 6–8 (ages 11–14) better than younger readers. Each piece of evidence counts for F or for YA:

| Evidence | Counts as YA when… | Weight |
| --- | --- | --- |
| Common Sense Media age | 11 or older. Ages 9 and 10 count for little, because the rating is the youngest age a book suits, not who it was written for | strong at 8 and under or 11 and up |
| Ages or grades stated by the publisher or cataloguer | the range starts at age 10 / Grade 5 or later ("ages 10 and up", "Grades 5–7") | strong |
| Main character's age or grade in the summary | 12 or older, or set in middle school / high school | strong |
| Lexile Find a Book interest age (second opinion) | the range starts at age 10 or later | medium |
| Publisher category | "Young Adult Fiction" rather than "Juvenile Fiction" | medium |
| Accelerated Reader / Reading Counts interest level | MG+ or UG / Grades 6–8 or 9–12 | medium |
| Library of Congress audience and subject headings | adolescent, young adult, high-school topics | medium |
| Heavier themes | death and grief, homelessness or foster care, mental health, dating | light |
| Mature themes | sexual content or abuse, substance use, self-harm, graphic violence (these also raise a review warning) | medium to strong |

The side with more weight wins, and an even split goes to YA. If the evidence is thin or split, the result says "borderline" so you can decide. Books aimed at 15+ and adult titles are flagged for review.

Upper-middle-grade novels (written for about ages 10–14) are the judgement calls. If the app is putting too many or too few of them in YA for your collection, the weights are in `ageEvidence` in `js/classify.js`.

**Genre.** Subject headings, publisher categories and the summary are matched against the scope of each genre in the guide. Titles the guide itself lists as examples always go where the guide puts them.

## Changing the rules

All of the sorting rules are in `js/classify.js`:

- the genre word lists are at the top (`FICTION_GENRES`, `PICTURE_GENRES`)
- the guide's own example titles are in `GUIDE` — add titles there to pin them to a genre
- the F / YA evidence and its weights are in `ageEvidence`

## Good to know

- The result is a recommendation. Very new, self-published or small-press books may have little data, and the app will say when it is unsure.
- Common Sense Media is matched by title and author, so an abridged or young-readers' edition can pick up the rating of a different edition. The matched title is shown under "Why this result". The sources often word a title differently (booksellers add series names and slogans), so every form is searched. If nothing matches, "Why this result" lists what was searched and links to the search so you can check by hand.
- The Library of Congress usually catalogues one edition of a book, often the hardcover. When the scanned ISBN is not in its catalogue, the app uses the record for the same title by the same author and says so ("record for another edition of this title"). Page count and format are never taken from another edition.
- The list of scanned books is kept only in the browser on that device.
- Scanners that add Enter or Tab after the number work too, as does typing or pasting an ISBN-10 or ISBN-13 with or without hyphens.
