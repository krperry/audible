async function initAubibleLibraryMiner(){
    var reg = (o, n) => o ? o[n] : '';
    var cn = (o, s) => o ? o.getElementsByClassName(s) : '';
    var tn = (o, s) => o ? o.getElementsByTagName(s) : '';
    var gi = (o, s) => o ? o.getElementById(s) : '';
    var rando = (n) => Math.round(Math.random() * n);
    var delay = (ms) => new Promise(res => setTimeout(res, ms));
    var ele = (t) => document.createElement(t);
    var attr = (o, k, v) => o.setAttribute(k, v);
    const a = (l, r) => r.forEach(a => attr(l, a[0], a[1]));

    var ul_card_class = 'bc-list bc-list-nostyle';
    var title_class = 'bc-size-headline3';
    var narrator_class = 'narratorLabel';
    var author_class = 'authorLabel';
    var series_class = 'seriesLabel';

    var categories_class = 'bc-breadcrumb';
    var runtime_class = 'runtimeLabel';
    var release_date_class = 'releaseDateLabel';
    var publisher_class = 'publisherLabel';
    var summary = 'productPublisherSummary';
    var language = 'languageLabel';
    var cleanObject = (ob) => 
        Object.entries(ob).reduce((r, [k, v]) => {
        if(v != null && v != undefined && v !== "" && ( typeof v == 'boolean' || typeof v == 'string' || typeof v == 'symbol' || typeof v == 'number' || typeof v == 'function' || (typeof v == 'object'  && ((Array.isArray(v) && v.length) || (Array.isArray(v) != true)) ) ) ) { 
            r[k] = v; 
            return r;
        } else { 
        return r; 
        }
        }, {});
    // Use the Audible site the script is run on (audible.co.uk, .de, ...).
    const origin = /(^|\.)audible\./.test(location.hostname) ? location.origin : 'https://www.audible.com';
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    // Identify a title by its ASIN (the 10-character product ID in the URL),
    // so library and purchase rows match whatever URL format Audible links
    // with. Falls back to the URL, then title and author.
    const asinOf = (url) => /\/([A-Z0-9]{10})(?=[/?#]|$)/.exec(url || '')?.[1];
    const titleKey = (r) => asinOf(r.url) || r.url || `${r.title}|${r.author}`;

    // Readable column headers for the TSV, so spreadsheets read well with a
    // screen reader. Unknown keys fall back to "Title Case" of the key.
    const column_labels = {
        url: 'URL',
        title: 'Title',
        author: 'Author',
        narrator: 'Narrator',
        series: 'Series',
        book: 'Book Number',
        main_category: 'Main Category',
        sub_category: 'Sub Category',
        categories: 'Categories',
        category_type: 'Category Type',
        duration_minutes: 'Duration (minutes)',
        language: 'Language',
        release_date: 'Release Date',
        release_timestamp: 'Release Timestamp',
        publisher: 'Publisher',
        publisher_summary: 'Publisher Summary',
        critic_summary: 'Critic Summary',
        audible_original: 'Audible Original',
        rating: 'Rating',
        num_ratings: 'Number of Ratings',
        purchase_date: 'Purchase Date',
    };
    const columnLabel = (k) => column_labels[k] || k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

    function convert2TsvAndDownload(records, named_file){
        // Collapse tabs and line breaks to plain spaces (no "↵" or "<br>"
        // for screen readers to read out).
        const tsvReady = (s) => s ? s.replace(/\t/g, ' ').replace(/\s*[\r\n]+\s*/g, ' ').replace(/"/g, "'") : s;
        const unqHsh = (a, o) => a.filter(i => o.hasOwnProperty(i) ? false : (o[i] = true));
        const str = (v) => {
            if (v === null || v === undefined) return '';
            if (typeof v === 'boolean') return v ? 'Yes' : 'No';
            // Category names contain commas, so separate list items with "; ".
            if (Array.isArray(v)) return tsvReady(v.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join('; '));
            if (typeof v === 'object') return tsvReady(JSON.stringify(v));
            if (typeof v === 'string') return tsvReady(v);
            return v;
        };
        const header = unqHsh(records.map(r => Object.keys(r)).flat(), {});
        const table = [header.map(columnLabel), ...records.map(r => header.map(h => str(r[h])))];
        function downloadr(arr2D, filename) {
            // UTF-8 BOM so Excel decodes accented names correctly; CRLF rows
            // so every editor sees one record per line.
            var data = '﻿' + arr2D.map(row => row.join('\t')).join('\r\n');
            var file = new Blob([data], {
                type: 'text/tab-separated-values;charset=utf-8'
            });
            if (window.navigator.msSaveOrOpenBlob) {
                window.navigator.msSaveOrOpenBlob(file, filename);
            } else {
                var a = document.createElement('a'),
                url = URL.createObjectURL(file);
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                }, 10);
            }
        }
        downloadr(table, named_file);
    }

    function parseURIasJSON(url,obj) {
        if(url.match(/(?<=\?|\&)\S+?(?=\&|$)/g)) url.match(/(?<=\?|\&)\S+?(?=\&|$)/g).map(r=> r ? r.split(/\=/) : [[]]).forEach(r=> obj[r[0]] = r[1])
        return obj;
    }



    // Accessible progress overlay: a named region with a heading, visible
    // status text on a dark background, a real progressbar, a polite live
    // region that speaks phase changes and every 10%, and Cancel / Close
    // buttons. Sized in relative units so it reflows with zoom.
    const exportUI = (() => {
        let root, bar, track, text, live, actions, cancelBtn;
        let lastPhase = '';
        let lastStep = -1;
        let cancelled = false;
        let returnFocusTo = null;

        const css = `
#downloading_notifier { position: fixed; top: 1rem; left: 50%; transform: translateX(-50%);
  box-sizing: border-box; width: min(90vw, 40rem); max-height: calc(100vh - 2rem); overflow: auto;
  z-index: 2147483647; background: #121212; color: #fff; border: 2px solid #3de367;
  border-radius: .25rem; padding: 1rem; font: 1rem/1.4 system-ui, sans-serif; text-align: left; }
#downloading_notifier h2 { margin: 0 0 .5rem; font: bold 1.125rem/1.3 system-ui, sans-serif; color: #fff; }
#downloading_notifier p { margin: 0 0 .5rem; color: #fff; overflow-wrap: anywhere; }
#dl_track { height: .75rem; background: #333; border: 1px solid #bbb; border-radius: .25rem; overflow: hidden; }
#dl_bar { height: 100%; width: 0; background: #3de367; forced-color-adjust: none; transition: width .4s; }
#dl_actions { margin-top: .75rem; display: flex; flex-wrap: wrap; gap: .5rem; }
#dl_actions button { font: inherit; padding: .4em 1em; color: #121212; background: #fff;
  border: 2px solid #fff; border-radius: .25rem; cursor: pointer; }
#dl_actions button:hover { background: #3de367; border-color: #3de367; }
#dl_actions button:focus-visible { outline: 3px solid #3de367; outline-offset: 2px; }
#dl_live { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { #dl_bar { transition: none; } }
@media (forced-colors: active) { #dl_bar { background: Highlight; } #dl_track { border-color: CanvasText; } }
`;

        const el = (tag, attrs = {}, kids = []) => {
            const n = ele(tag);
            Object.entries(attrs).forEach(([k, v]) => k === 'text' ? (n.textContent = v) : attr(n, k, v));
            kids.forEach(k => n.appendChild(k));
            return n;
        };

        function speak(msg) {
            if (live) live.textContent = msg;
        }

        function setBar(pct) {
            bar.style.width = pct + '%';
            track.setAttribute('aria-valuenow', pct);
            track.setAttribute('aria-valuetext', `${lastPhase ? lastPhase + ', ' : ''}${pct}% complete`);
        }

        function close() {
            if (!root) return;
            root.remove();
            root = null;
            if (returnFocusTo && returnFocusTo.isConnected && typeof returnFocusTo.focus === 'function') {
                returnFocusTo.focus();
            }
        }

        function create() {
            document.getElementById('downloading_notifier')?.remove();
            cancelled = false;
            lastPhase = '';
            lastStep = -1;
            returnFocusTo = document.activeElement;

            bar = el('div', { id: 'dl_bar' });
            track = el('div', {
                id: 'dl_track', role: 'progressbar', 'aria-labelledby': 'dl_heading',
                'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
            }, [bar]);
            text = el('p', { id: 'dl_text', text: 'Starting export.' });
            live = el('p', { id: 'dl_live', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
            cancelBtn = el('button', { id: 'dl_cancel', type: 'button', text: 'Cancel export' });
            actions = el('div', { id: 'dl_actions' }, [cancelBtn]);
            const style = el('style', { text: css });
            root = el('section', {
                id: 'downloading_notifier', role: 'region', 'aria-labelledby': 'dl_heading',
            }, [style, el('h2', { id: 'dl_heading', text: 'Audible library export' }), text, track, live, actions]);
            document.body.appendChild(root);

            cancelBtn.addEventListener('click', () => {
                if (cancelled) return;
                cancelled = true;
                cancelBtn.textContent = 'Cancelling…';
                attr(cancelBtn, 'aria-disabled', 'true');
                text.textContent = 'Cancelling export. Finishing the current step.';
                speak(text.textContent);
            });
            root.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !root.contains(cancelBtn)) close();
            });
            // Give the live region a moment to register before first use.
            setTimeout(() => speak('Audible library export started.'), 150);
        }

        // Start a new phase: reset the bar and always announce it.
        function phase(name, message) {
            if (cancelled || !root) return;
            lastPhase = name;
            lastStep = 0;
            setBar(0);
            text.textContent = message || `${name}.`;
            speak(text.textContent);
        }

        // spoken: extra text included in 10% announcements (e.g. time left)
        // visual: extra text shown but not spoken (e.g. the current title)
        function progress(name, done, total, spoken = '', visual = '') {
            if (cancelled || !root) return;
            const pct = total ? Math.min(100, Math.floor((done / total) * 100)) : 0;
            const changedPhase = name !== lastPhase;
            lastPhase = name;
            setBar(pct);
            const base = `${name}: ${pct}% complete.${spoken ? ' ' + spoken : ''}`;
            text.textContent = base + (visual ? ' ' + visual : '');
            const step = Math.floor(pct / 10);
            if (changedPhase || step !== lastStep) {
                lastStep = step;
                speak(base);
            }
        }

        // Show text without speaking it (frequent minor updates).
        function show(message) {
            if (cancelled || !root) return;
            text.textContent = message;
        }

        // Final state: announce, swap Cancel for the given buttons + Close,
        // and move focus so the user knows the job has ended. Buttons are
        // described by the status text so focusing them reads the result.
        function end(message, buttons = []) {
            if (!root) return;
            text.textContent = message;
            speak(message);
            actions.textContent = '';
            const made = [...buttons, { label: 'Close', onClick: close }].map(({ label, onClick }) => {
                const b = el('button', { type: 'button', 'aria-describedby': 'dl_text', text: label });
                b.addEventListener('click', onClick);
                actions.appendChild(b);
                return b;
            });
            made[0].focus();
        }

        function finish(message, buttons) {
            if (!root) return;
            setBar(100);
            end(message, buttons);
        }

        function fail(message, buttons) {
            end(`Export failed. ${message}`, buttons);
        }

        return {
            create, phase, progress, show, end, finish, fail,
            get cancelled() { return cancelled; },
        };
    })();
    const all_cats = [{"category":"Architecture","type":"nonfiction"},{"category":"Art","type":"nonfiction"},{"category":"Arts & Entertainment"},{"category":"Audio Performances & Dramatizations"},{"category":"Entertainment & Performing Arts","type":"nonfiction"},{"category":"Music","type":"nonfiction"},{"category":"Photography","type":"nonfiction"},{"category":"Adventurers, Explorers & Survival","type":"nonfiction"},{"category":"Art & Literature","type":"nonfiction"},{"category":"Biographies & Memoirs"},{"category":"Cultural, Ethnic & Regional","type":"nonfiction"},{"category":"Diaries & Correspondence","type":"nonfiction"},{"category":"Entertainment & Celebrities","type":"nonfiction"},{"category":"Historical","type":"nonfiction"},{"category":"LGBT","type":"nonfiction"},{"category":"Military & War","type":"nonfiction"},{"category":"People with Disabilities","type":"nonfiction"},{"category":"Politics & Activism","type":"nonfiction"},{"category":"Professionals & Academics","type":"nonfiction"},{"category":"Religious","type":"nonfiction"},{"category":"Sports","type":"nonfiction"},{"category":"True Crime","type":"nonfiction"},{"category":"Women","type":"nonfiction"},{"category":"Business & Careers"},{"category":"Business Development & Entrepreneurship","type":"nonfiction"},{"category":"Career Success","type":"nonfiction"},{"category":"Management & Leadership","type":"nonfiction"},{"category":"Marketing & Sales","type":"nonfiction"},{"category":"Women in Business","type":"nonfiction"},{"category":"Workplace & Organizational Behavior","type":"nonfiction"},{"category":"Action & Adventure","type":"fiction"},{"category":"Animals & Nature","type":"fiction"},{"category":"Art","type":"fiction"},{"category":"Biographies","type":"nonfiction"},{"category":"Children's Audiobooks"},{"category":"Education & Learning","type":"nonfiction"},{"category":"Fairy Tales, Folk Tales & Myths","type":"fiction"},{"category":"History","type":"nonfiction"},{"category":"Holidays & Celebrations","type":"nonfiction"},{"category":"Literature & Fiction","type":"fiction"},{"category":"Music & Performing Arts","type":"fiction"},{"category":"Mystery & Suspense","type":"fiction"},{"category":"Religions"},{"category":"Science & Technology","type":"nonfiction"},{"category":"Science Fiction & Fantasy","type":"fiction"},{"category":"Vehicles & Transportation"},{"category":"Computer Science","type":"nonfiction"},{"category":"Computers & Technology"},{"category":"Content Creation & Social Media","type":"nonfiction"},{"category":"History & Culture","type":"nonfiction"},{"category":"Security & Encryption","type":"nonfiction"},{"category":"Education & Learning"},{"category":"Language Learning","type":"nonfiction"},{"category":"Study Guides & Test Preparation","type":"nonfiction"},{"category":"Words, Language & Grammar","type":"nonfiction"},{"category":"Writing & Publishing","type":"nonfiction"},{"category":"Erotica"},{"category":"Literature & Fiction","type":"fiction"},{"category":"Sex Instruction","type":"fiction"},{"category":"Addiction & Recovery","type":"nonfiction"},{"category":"Aging & Longevity","type":"nonfiction"},{"category":"Alternative & Complementary Medicine","type":"nonfiction"},{"category":"Beauty, Grooming & Style","type":"nonfiction"},{"category":"Children's Health","type":"nonfiction"},{"category":"Dentistry & Oral Health","type":"nonfiction"},{"category":"Fitness, Diet & Nutrition","type":"nonfiction"},{"category":"Health & Wellness"},{"category":"Medicine & Health Care Industry","type":"nonfiction"},{"category":"Psychology & Mental Health","type":"nonfiction"},{"category":"Safety & Emergency Preparedness","type":"nonfiction"},{"category":"Sexual & Reproductive Health","type":"nonfiction"},{"category":"Africa","type":"nonfiction"},{"category":"Americas","type":"nonfiction"},{"category":"Ancient History","type":"nonfiction"},{"category":"Arctic & Antarctica","type":"nonfiction"},{"category":"Asia","type":"nonfiction"},{"category":"Australia, New Zealand & Oceania","type":"nonfiction"},{"category":"Europe","type":"nonfiction"},{"category":"History"},{"category":"Middle East","type":"nonfiction"},{"category":"Military","type":"nonfiction"},{"category":"Religious","type":"nonfiction"},{"category":"Russia","type":"nonfiction"},{"category":"Women","type":"nonfiction"},{"category":"World","type":"nonfiction"},{"category":"Food & Wine","type":"nonfiction"},{"category":"Gardening & Horticulture","type":"nonfiction"},{"category":"Home & Garden"},{"category":"House & Home","type":"nonfiction"},{"category":"Pets & Animal Care","type":"nonfiction"},{"category":"Sustainable & Green Living","type":"nonfiction"},{"category":"Biographies & Memoirs","type":"nonfiction"},{"category":"LGBT"},{"category":"LGBT Studies","type":"nonfiction"},{"category":"Literature & Fiction","type":"fiction"},{"category":"Mystery, Thriller & Suspense","type":"fiction"},{"category":"Romance","type":"fiction"},{"category":"Science Fiction & Fantasy","type":"fiction"},{"category":"Action & Adventure","type":"fiction"},{"category":"African American","type":"fiction"},{"category":"Ancient, Classical & Medieval Literature","type":"fiction"},{"category":"Anthologies & Short Stories","type":"fiction"},{"category":"Classics","type":"fiction"},{"category":"Drama & Plays","type":"fiction"},{"category":"Erotica","type":"fiction"},{"category":"Essays","type":"fiction"},{"category":"Genre Fiction","type":"fiction"},{"category":"Historical Fiction","type":"fiction"},{"category":"Horror","type":"fiction"},{"category":"Humor & Satire","type":"fiction"},{"category":"LGBT","type":"fiction"},{"category":"Literary History & Criticism","type":"fiction"},{"category":"Literature & Fiction"},{"category":"Memoirs, Diaries & Correspondence","type":"fiction"},{"category":"Poetry","type":"fiction"},{"category":"Women's Fiction","type":"fiction"},{"category":"World Literature","type":"fiction"},{"category":"Banks & Banking","type":"nonfiction"},{"category":"Corporate & Public Finance","type":"nonfiction"},{"category":"E-Commerce","type":"nonfiction"},{"category":"Economics","type":"nonfiction"},{"category":"Insurance","type":"nonfiction"},{"category":"International","type":"nonfiction"},{"category":"Investing & Trading","type":"nonfiction"},{"category":"Money & Finance"},{"category":"Personal Finance","type":"nonfiction"},{"category":"Real Estate","type":"nonfiction"},{"category":"Crime Fiction","type":"fiction"},{"category":"Mystery","type":"fiction"},{"category":"Mystery, Thriller & Suspense"},{"category":"Thriller & Suspense","type":"fiction"},{"category":"True Crime","type":"nonfiction"},{"category":"Anthropology","type":"nonfiction"},{"category":"Archaeology","type":"nonfiction"},{"category":"Law","type":"nonfiction"},{"category":"Philosophy","type":"nonfiction"},{"category":"Politics & Government","type":"nonfiction"},{"category":"Politics & Social Sciences"},{"category":"Social Sciences","type":"nonfiction"},{"category":"Parenting & Families","type":"nonfiction"},{"category":"Personal Development","type":"nonfiction"},{"category":"Relationships","type":"nonfiction"},{"category":"Relationships, Parenting & Personal Development"},{"category":"Agnosticism","type":"nonfiction"},{"category":"Atheism","type":"nonfiction"},{"category":"Buddhism","type":"nonfiction"},{"category":"Christianity","type":"nonfiction"},{"category":"Hinduism","type":"nonfiction"},{"category":"Islam","type":"nonfiction"},{"category":"Judaism","type":"nonfiction"},{"category":"Occult","type":"nonfiction"},{"category":"Other Religions, Practices & Sacred Texts","type":"nonfiction"},{"category":"Religion & Spirituality"},{"category":"Religious Studies","type":"nonfiction"},{"category":"Spirituality","type":"nonfiction"},{"category":"Action & Adventure","type":"fiction"},{"category":"Anthologies & Short Stories","type":"fiction"},{"category":"Christian","type":"fiction"},{"category":"Clean & Wholesome","type":"fiction"},{"category":"Contemporary","type":"fiction"},{"category":"Fantasy","type":"fiction"},{"category":"Historical","type":"fiction"},{"category":"LGBT","type":"fiction"},{"category":"Military","type":"fiction"},{"category":"Multicultural","type":"fiction"},{"category":"Paranormal","type":"fiction"},{"category":"Romance"},{"category":"Romantic Comedy","type":"fiction"},{"category":"Romantic Suspense","type":"fiction"},{"category":"Royalty","type":"fiction"},{"category":"Science Fiction","type":"fiction"},{"category":"Sports","type":"fiction"},{"category":"Westerns","type":"fiction"},{"category":"Engineering","type":"nonfiction"},{"category":"Mathematics","type":"nonfiction"},{"category":"Science","type":"nonfiction"},{"category":"Science & Engineering"},{"category":"Fantasy","type":"nonfiction"},{"category":"Science Fiction","type":"nonfiction"},{"category":"Science Fiction & Fantasy","type":"nonfiction"},{"category":"Adventurers, Explorers & Survival","type":"nonfiction"},{"category":"Baseball & Softball","type":"nonfiction"},{"category":"Basketball","type":"nonfiction"},{"category":"Biographies & Memoirs","type":"nonfiction"},{"category":"Coaching","type":"nonfiction"},{"category":"Combat Sports & Self-Defense","type":"nonfiction"},{"category":"Cricket","type":"nonfiction"},{"category":"Cycling","type":"nonfiction"},{"category":"Equestrian Sports","type":"nonfiction"},{"category":"Extreme Sports","type":"nonfiction"},{"category":"Football","type":"nonfiction"},{"category":"Golf","type":"nonfiction"},{"category":"Hockey","type":"nonfiction"},{"category":"Motor Sports","type":"nonfiction"},{"category":"Olympics & Paralympics","type":"nonfiction"},{"category":"Outdoors & Nature","type":"nonfiction"},{"category":"Running & Jogging","type":"nonfiction"},{"category":"Soccer","type":"nonfiction"},{"category":"Sociology of Sports","type":"nonfiction"},{"category":"Sports & Outdoors"},{"category":"Sports History","type":"nonfiction"},{"category":"Sports Psychology","type":"nonfiction"},{"category":"Sports Writing","type":"nonfiction"},{"category":"Tennis","type":"nonfiction"},{"category":"Track & Field","type":"nonfiction"},{"category":"Triathlon","type":"nonfiction"},{"category":"Walking","type":"nonfiction"},{"category":"Water Sports","type":"nonfiction"},{"category":"Winter Sports","type":"nonfiction"},{"category":"Biographies","type":"nonfiction"},{"category":"Health, Lifestyle & Relationships","type":"nonfiction"},{"category":"History & Culture","type":"nonfiction"},{"category":"Literature & Fiction","type":"fiction"},{"category":"Mystery, Thriller & Suspense","type":"fiction"},{"category":"Politics, Society & Current Events","type":"nonfiction"},{"category":"Religion & Spirituality","type":"nonfiction"},{"category":"Romance","type":"fiction"},{"category":"Science & Technology","type":"nonfiction"},{"category":"Science Fiction & Fantasy","type":"fiction"},{"category":"Teen & Young Adult"},{"category":"Adventure Travel","type":"nonfiction"},{"category":"Africa","type":"nonfiction"},{"category":"Asia","type":"nonfiction"},{"category":"Australia & Oceania","type":"nonfiction"},{"category":"Caribbean","type":"nonfiction"},{"category":"Central & South America","type":"nonfiction"},{"category":"Europe","type":"nonfiction"},{"category":"Guided Tours","type":"nonfiction"},{"category":"Middle East","type":"nonfiction"},{"category":"North America","type":"nonfiction"},{"category":"Polar Regions","type":"nonfiction"},{"category":"Russia","type":"nonfiction"},{"category":"Travel & Tourism"},{"category":"Travel Writing & Commentary","type":"nonfiction"}];
    // undefined (left blank) when the category is unknown or has no type.
    const getCatType = (subcat) => all_cats.find(r=> r.category === subcat)?.type;

    async function fetchDoc(url){
        const res = await fetch(url);
        const text = await res.text();
        const doc = new DOMParser().parseFromString(text,'text/html');
        if (/\/ap\/signin|\/signin/i.test(res.url) || doc.querySelector('form[name="signIn"]')) {
            const err = new Error('You appear to be signed out of Audible.');
            err.signedOut = true;
            throw err;
        }
        if (!res.ok) {
            // Keep the URL out of the spoken message; it is logged with the error.
            const err = new Error(`Audible returned error ${res.status}.`);
            err.url = url;
            throw err;
        }
        return doc;
    }

    // Returns null if the details page could not be loaded, so the caller
    // can count and report failures instead of hiding them in the console.
    async function getBookDetails(url){
        if(!url) return {};
        try{
            const doc = await fetchDoc(url);
            return parseBookDetails(doc);
        }
        catch(err){
            if (err.signedOut) throw err;
            console.warn('Could not load details for', url, err);
            return null;
        }
    }
    function lengthOfBookInMinutes(s){
        var mins = reg(/\d+(?=\smin)/.exec(s),0) ? parseInt(reg(/\d+(?=\smin)/.exec(s),0)) : 0;
        var hours =  reg(/\d+(?=\shrs)/.exec(s),0) ? (parseInt(reg(/\d+(?=\shrs)/.exec(s),0)) * 60) : 0;
        return hours + mins;
    }

    // ISO dates (2023-01-05) sort correctly and read clearly.
    function dateString(d){
        var date = new Date(d);
        if (isNaN(date)) return d;
        var pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    // Paragraph breaks become " / " instead of a literal "<br>".
    function parseBookDetails(doc){
        let publisher_summary = cn(doc,summary)[0]?.innerText?.trim()?.replace(/Publisher's Summary\s*/,'')?.replace(/([\n\r\s]+|)©.+/,'')?.replace(/[\n\r]+(\s+|)/g,' / ')?.replace(/\t/g,' ')?.replace(/"/g,"'");
        let audible_og = Array.from(doc.querySelectorAll('h2')).filter(i=> /About This Audible Original/i.test(i.innerHTML))?.[0]?.parentElement.innerText?.trim()?.replace(/About This Audible Original\s*/,'')?.replace(/([\n\r\s]+|)©.+/,'')?.replace(/[\n\r]+(\s+|)/g,' / ')?.replace(/\t/g,' ')?.replace(/"/g,"'");
        var categories = cn(doc,categories_class)[0] && Array.from(tn(cn(doc,categories_class)[0],'a')).length ? Array.from(tn(cn(doc,categories_class)[0],'a')).map(a=> a.innerText.trim()) : [];
        var date = cn(doc,release_date_class)[0] ? dateString(cn(doc,release_date_class)[0].innerText.replace(/.+date:/i,'').trim()) : '';
        let extra_cats = Array.from(cn(doc,'bc-chip-text'))?.map(i=> i.getAttribute('data-text'));
        var audible_og_cats = Array.from(tn(cn(doc,'categoriesLabel')?.[0],'a')).map(i=> i.innerText);
        return cleanObject({
            main_category: categories?.[0] || audible_og_cats?.[0],
            sub_category: categories?.at(-1) || audible_og_cats?.at(-1),
            categories: [...categories,...extra_cats,...audible_og_cats],
            duration_minutes: cn(doc,runtime_class)[0] ? lengthOfBookInMinutes(cn(doc,runtime_class)[0].innerText.replace(/length:/i,'').trim()) : '',
            language: cn(doc,language)?.[0]?.innerText?.replace(/[\s\n\r]*language:[\s\n\r]+/gi,'')?.trim(),
            release_date: date,
            release_timestamp: date ? ((t) => isNaN(t) ? '' : t)(new Date(date + 'T00:00').getTime()) : '',
            publisher: cn(doc,publisher_class)[0] ? cn(doc,publisher_class)[0].innerText.replace(/Publisher:/i,'').trim() : '', 
            category_type: getCatType(categories[categories.length-1]),
            publisher_summary: publisher_summary || audible_og,
            audible_original: audible_og ? true : false,
            book: /, book (\d+)/i.exec(cn(doc,series_class)?.[0]?.innerText)?.[1],
            rating: tryFloat(/[\d\.]+/.exec(cn(cn(doc,'ratingsLabel')?.[0],'bc-pub-offscreen')?.[0]?.innerText)?.[0]),
            num_ratings: tryFloat(/[\d,]+/.exec(cn(cn(doc,'ratingsLabel')?.[0],'bc-color-link')?.[0]?.innerText)?.[0]?.replace(/\D+/g,'')),
            critic_summary: cn(doc,'productCriticsSummary')?.[0]?.innerText?.trim()?.replace(/Critic Reviews\s*/,'')?.replace(/([\n\r\s]+|)©.+/,'')?.replace(/[\n\r]+(\s+|)/g,' / ')?.replace(/\t/g,' ')?.replace(/"/g,"'"),
        })
    }
    // undefined (dropped by cleanObject) instead of NaN when there is no number.
    function tryFloat(d){ const n = parseFloat(d); return Number.isNaN(n) ? undefined : n; }

    async function getAudibleLibraryPage(page){
        const doc = await fetchDoc(`${origin}/library/titles?ref=a_library_t_c6_pageNum_${page}&pageSize=50&page=${page+1}`);
        return parseLibraryPage(doc);
    }
    
    function parseLibraryPage(doc){
        return cn(doc,'adbl-library-content-row').length ? Array.from(cn(doc,'adbl-library-content-row')).map(card=> {
            let ul = cn(card,ul_card_class)[0];
            let author = cn(ul,author_class)[0];
            let narrator = cn(ul,narrator_class)[0];
            let series = cn(ul, series_class)[0];
            return {
            url: cn(ul,title_class)[0] && cn(ul,title_class)[0].parentElement ? cn(ul,title_class)[0].parentElement.href?.replace(/\?.+/,'') : '',
            title: cn(ul,title_class)[0] ? cn(ul,title_class)[0].innerText.trim() : '',
            author: author && cn(author,'bc-size-callout')[0] ? cn(author,'bc-size-callout')[0].innerText.trim() : '',
            narrator: narrator && cn(narrator,'bc-size-callout')[0] ? cn(narrator,'bc-size-callout')[0].innerText.trim() : '',
            series: series && tn(series,'a')[0] ? tn(series,'a')[0].innerText.trim() : '',
            }
        }) : [];
    }

    async function loopThroughtAudibleLibrary(){
        exportUI.phase('Retrieving titles', 'Retrieving the list of titles in your library.');
        const doc = await fetchDoc(`${origin}/library/titles?ref=a_library_t_c6_pageNum_0&pageSize=50&page=1`)
        const page_size_select = doc.getElementsByName('pageSize')[0];
        if (!page_size_select) throw new Error('Could not find your library on the page. Audible may have changed its layout.');
        const page_size = parseInt(Array.from(page_size_select.getElementsByTagName('option')).filter(r=> r && r.selected)[0]?.value) || 50;
        // Math.max(1, ...) so a library with a single page (no page links) still loads.
        const num_pages = Math.max(1, ...Array.from(doc.getElementsByClassName('pageNumberElement')).map(p=> p.innerText.trim()).filter(r=> r && /^\d+$/.test(r)).map(n=> parseInt(n)));
        const num_titles = (page_size*num_pages);
        const total_results = Math.ceil(num_titles/50);
        const contain_arr = [];
        for(let i=0; i<total_results && !exportUI.cancelled; i++){
            const cards = await getAudibleLibraryPage(i);
            await delay(111);
            if(cards){
                cards.forEach(card=> {
                if( contain_arr.every(itm=> titleKey(itm) != titleKey(card)) ) contain_arr.push(card)
                });
                if(cards.some(card=> card.title == 'Your First Listen')) break;
            }
            exportUI.progress('Retrieving titles', i + 1, total_results, `${plural(contain_arr.length, 'title')} found so far.`);
        }
        return contain_arr;
    }

    async function enrichLibraryInformation(order_information){
        const library = exportUI.cancelled ? [] : await loopThroughtAudibleLibrary();
        const detailed = [];
        let failed = 0;
        const total_results = library.length;
        if (total_results) {
            const est = Math.max(1, Math.ceil((total_results * 1.9) / 60));
            exportUI.phase('Retrieving book details',
                `Retrieving details for ${plural(total_results, 'title')}. This takes about ${plural(est, 'minute')}.`);
        }
        for(let i=0; i<total_results && !exportUI.cancelled; i++){
            const details = await getBookDetails(library[i].url);
            if (details === null) failed++;
            const merge = cleanObject({...library[i], ...(details || {})});
            detailed.push(merge);
            await delay(rando(1111)+1111);
            const left = total_results - (i + 1);
            const mins = Math.max(1, Math.ceil((left * 1.9) / 60));
            exportUI.progress('Retrieving book details', i + 1, total_results,
                left ? `About ${plural(mins, 'minute')} left.` : '',
                merge.title ? `Just retrieved: ${merge.title}${merge.author ? ' by ' + merge.author : ''}.` : '');
        }

        // Titles not yet detailed (if cancelled) keep their basic info. If
        // nothing from the library was collected, fall back to purchases.
        const records = library.length ? library.map((item, i) => detailed[i] || item) : order_information;
        const merged_with_orders = library.length
            // Only add the purchase date; the library's title and author are cleaner.
            ? records.map(r => {
                const purchase_date = order_information.find(o => titleKey(o) == titleKey(r))?.purchase_date;
                return purchase_date ? { ...r, purchase_date } : r;
            })
            : records;
        const filename = 'audible_export_' + new Date().getTime() + '.tsv';
        const fail_note = failed
            ? ` Details for ${plural(failed, 'title')} could not be loaded, so ${failed === 1 ? 'it has' : 'they have'} basic information only.`
            : '';

        if (exportUI.cancelled) {
            if (!merged_with_orders.length) {
                exportUI.end('Export cancelled. Nothing had been collected, so no file was saved.');
                return;
            }
            const partial_note = library.length
                ? ` ${detailed.length} of ${total_results} have full details.`
                : ' Only purchase history had been collected.';
            exportUI.end(
                `Export cancelled. ${plural(merged_with_orders.length, 'title')} collected so far.${partial_note} Download them?`,
                [{ label: 'Download partial export', onClick: () => {
                    convert2TsvAndDownload(merged_with_orders, filename);
                    exportUI.finish(`Partial export saved. ${plural(merged_with_orders.length, 'title')} saved to ${filename}. Check your browser's downloads.${fail_note}`);
                } }]
            );
            return;
        }

        convert2TsvAndDownload(merged_with_orders, filename);
        exportUI.finish(`Export complete. ${plural(merged_with_orders.length, 'title')} saved to ${filename}. Check your browser's downloads.${fail_note}`);
    }

    async function getAllOrders(){
        exportUI.phase('Retrieving purchase history', `Retrieving last year's purchases.`);
        var unqHsh = (a,o) => a.filter(i=> o.hasOwnProperty(i) ? false : (o[i] = true));
        var rando = (n) => Math.round(Math.random() * n);
        var delay = (ms) => new Promise(res => setTimeout(res, ms));
        function unqKey(array,key){  var q = [];  var map = new Map();  for (const item of array) {    if(!map.has(item[key])){        map.set(item[key], true);        q.push(item);    }  }  return q;}
        async function getOrderPageByDate(df,p){
            var doc = await fetchDoc(`${origin}/account/purchase-history?ref=&tf=orders&df=${df}&ps=40&pn=${p}`);
            var order_date_sel = Array.from(tn(gi(doc,'ui-it-purchase-history-date-filter'),'option')).map(t=> t.value);
            var pages = Array.from(tn(cn(doc,'purchase-history-pagination-wrapper')?.[0],'a'))?.map(r=> /&pn=(\d+)/.exec(r.href)?.[1]);
            var titles = Array.from(tn(tn(doc,'tbody')?.[0],'tr')).map(tr=> {
                let purchase_date = cn(tr,'ui-it-purchasehistory-item-purchasedate')?.[0]?.innerText?.trim();
                return {
                    url: tn(tr,'a')?.[0]?.href?.replace(/[?#].*/,''),
                    title: /.+(?=[\s\n]+By:)/.exec(cn(tr,'ui-it-purchasehistory-item-title')?.[0]?.innerText)?.[0],
                    author: /(?<=[\s\n]+By: ).+/.exec(cn(tr,'ui-it-purchasehistory-item-title')?.[0]?.innerText)?.[0],
                    purchase_date: purchase_date ? dateString(purchase_date) : purchase_date,
                }
            }).filter(r=> r.title && r.author);
            // Page 1 is always fetched first, so leave it out of the page list.
            return {titles: titles,order_date_sel:order_date_sel,pages:unqHsh(pages.filter(n=> n && n !== '1'),{})};
        }
        var first_page = await getOrderPageByDate('last_365_days',1);
        var titles = first_page.titles
        for(let i=0; i<first_page.pages.length && !exportUI.cancelled; i++){
            await delay(rando(333)+666);
            let next_page = await getOrderPageByDate('last_365_days',first_page.pages[i]);
            next_page?.titles?.forEach(title=> titles.push(title));
        }
        let last_year = Math.min(...titles.map(t=> /^\d{4}/.exec(t.purchase_date)?.[0]).filter(t=> t).map(t=> parseInt(t)));

        // Year options from the date filter (skip "last_90_days" etc.). With no
        // purchases in the last 365 days, last_year is Infinity, so check every year.
        const year_opts = first_page.order_date_sel.filter(v=> /^\d{4}$/.test(v));
        let years_loop = Number.isFinite(last_year) ? year_opts.filter(v=> parseInt(v) <= last_year) : year_opts;
        await delay(rando(333)+666);

        for(let y=0; y<years_loop.length && !exportUI.cancelled; y++){
            exportUI.progress('Retrieving purchase history', y + 1, years_loop.length, '', `Now: ${years_loop[y]} purchases.`);
            let page = await getOrderPageByDate(years_loop[y],1);
            page?.titles?.forEach(title=> titles.push(title));
            for(let i=0; i<page.pages.length && !exportUI.cancelled; i++){
                exportUI.show(`Retrieving purchase history. Now: ${years_loop[y]} purchases, page ${page.pages[i]}.`);
                await delay(rando(333)+666);
                let next_page = await getOrderPageByDate(years_loop[y],page.pages[i]);
                next_page?.titles?.forEach(title=> titles.push(title));
            }
            await delay(rando(333)+666);
        }
        return unqKey(titles.map(t=> ({...t, key: titleKey(t)})),'key').map(({key, ...t})=> t);
    }

    exportUI.create();
    try{
        const order_information = await getAllOrders();
        await enrichLibraryInformation(order_information);
    }
    catch(err){
        console.error(err, err.url || '');
        if (err.signedOut) {
            // Ask before leaving the page instead of navigating away.
            exportUI.fail('You appear to be signed out of Audible. Sign in, then run the script again.', [{
                label: 'Open sign-in page',
                onClick: () => window.open(`${origin}/account/purchase-history`, '_self'),
            }]);
        } else {
            exportUI.fail(`Something went wrong: ${err.message}`);
        }
    }
}
initAubibleLibraryMiner()
