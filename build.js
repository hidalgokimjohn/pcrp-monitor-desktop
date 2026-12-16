// Builds "PCRP Encoding and Data Quality Assessment Tool.html": one offline file that runs the Encoding
// Monitor's own computation (Code.js, Store.js, WebApp.js) and Data Health page
// (JS_Health.html) in the browser, on KCIS exports the user drops in.
//
//   node build.js [path to the monitor workbook .xlsx]
//
// The built-in Baseline and Activities come from that workbook (default:
// ../PCRP-Stage-1-Encoding-Monitor/_PCRP Encoding Monitor.xlsx). Rebuild
// whenever the monitor's code or the baseline changes.
//
// The repo is self-contained: when the monitor project or the workbook is not
// next to it, the build uses vendor/monitor/ (a cleaned copy of the monitor
// files it needs) and data/reference.json (Baseline + Activities only; the
// workbook itself holds KCIS personal data and is never committed). Both are
// refreshed from the originals whenever those are present.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const HERE = __dirname;
// The monitor project: PCRP_MONITOR_SRC when set (e.g. the clasp folder), else the folder next to this one.
const MONITOR_SRC = process.env.PCRP_MONITOR_SRC || path.join(HERE, '..', 'PCRP-Stage-1-Encoding-Monitor');
const VENDOR = path.join(HERE, 'vendor', 'monitor');
const REFERENCE = path.join(HERE, 'data', 'reference.json');
const WORKBOOK = process.argv[2] || path.join(MONITOR_SRC, '_PCRP Encoding Monitor.xlsx');
const OUT = path.join(HERE, 'dist', 'PCRP Encoding and Data Quality Assessment Tool.html');
const VERSION_FEED = path.join(HERE, 'version.json');
// The vendored monitor files. JS_Core.html and Styles.html are no longer parsed by
// this build (their pieces live in src/core.js and src/data-health.css); they stay
// listed so the refresh copy and the secret scan below still cover them.
const MONITOR_FILES =['Code.js', 'Store.js', 'WebApp.js', 'JS_Health.html', 'JS_Core.html', 'JS_Modals.html', 'Styles.html'];

// Secrets of the web app that the desktop app does not need: the default editor
// passkey (the fallback in getEditorPasskey_) and the Google Sheet ID (the
// fallback in ss_). They are found by pattern, so their values are never
// written in this repo, removed from the vendored copy and the build, and the
// build fails if any survives.
const SECRET_PATTERNS = {
  'WebApp.js': /(function getEditorPasskey_\(\)[\s\S]*?return )'([^']+)'(;\s*\n\})/,
  'Store.js': /(getProperty\('SHEET_ID'\)\s*\|\|\s*)'([^']+)'/
};
const FORBIDDEN = [];
function scrub(file, text) {
  const re = SECRET_PATTERNS[file];
  if (!re) return text;
  const m = re.exec(text);
  if (m && m[2]) FORBIDDEN.push(m[2]);
  return text.replace(re, file === 'WebApp.js' ? "$1''$3" : "$1''");
}

// Refresh vendor/monitor from the monitor project when it is next to us.
if (process.env.PCRP_REFRESH_MONITOR === '1' && fs.existsSync(MONITOR_SRC)) {
  fs.mkdirSync(VENDOR, { recursive: true });
  MONITOR_FILES.forEach(f => fs.writeFileSync(path.join(VENDOR, f), scrub(f, fs.readFileSync(path.join(MONITOR_SRC, f), 'utf8'))));
}
if (!fs.existsSync(path.join(VENDOR, 'Code.js'))) throw new Error('Monitor code not found: neither ' + MONITOR_SRC + ' nor ' + VENDOR);
const MONITOR = VENDOR;

// ---- xlsx (zip + XML) reader, Node side --------------------------------
function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('Not a zip file: ' + WORKBOOK);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28);
    const data = buf.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    files[name] = () => (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    p += 46 + nlen + xlen + clen;
  }
  return files;
}
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
function readWorkbook(file, wanted) {
  const z = unzip(fs.readFileSync(file));
  const shared = [];
  if (z['xl/sharedStrings.xml']) {
    const x = z['xl/sharedStrings.xml'](); const re = /<si>([\s\S]*?)<\/si>/g; let m;
    while ((m = re.exec(x))) { let t = ''; const tr = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let q; while ((q = tr.exec(m[1]))) t += q[1]; shared.push(decode(t)); }
  }
  const rels = {}; z['xl/_rels/workbook.xml.rels']().replace(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g, (s, id, t) => { rels[id] = t; });
  z['xl/_rels/workbook.xml.rels']().replace(/<Relationship [^>]*Target="([^"]+)"[^>]*Id="([^"]+)"/g, (s, t, id) => { rels[id] = rels[id] || t; });
  const out = {};
  z['xl/workbook.xml']().replace(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g, (s, name, id) => {
    name = decode(name);
    if (wanted.indexOf(name) === -1) return;
    const target = rels[id].replace(/^\/?xl\//, '');
    const xml = z['xl/' + target]();
    const rows = []; const rr = /<row [^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g; let r;
    while ((r = rr.exec(xml))) {
      const row = []; const cr = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c;
      while ((c = cr.exec(r[1] || ''))) {
        let idx = 0; for (const ch of c[1]) idx = idx * 26 + ch.charCodeAt(0) - 64; idx--;
        const type = (/t="([^"]+)"/.exec(c[2]) || [])[1] || 'n'; const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] || '');
        let val = '';
        if (type === 's' && v) val = shared[+v[1]];
        else if (type === 'inlineStr') { const t = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(c[3] || ''); val = t ? decode(t[1]) : ''; }
        else if (type === 'b' && v) val = v[1] === '1';
        else if (type === 'str' && v) val = decode(v[1]);
        else if (v) val = Number(v[1]);
        while (row.length < idx) row.push(''); row[idx] = val;
      }
      rows.push(row);
    }
    const headers = rows[0] || [];
    out[name] = { headers, rows: rows.slice(1).filter(x => x.some(v => v !== '' && v !== null)).map(x => { while (x.length < headers.length) x.push(''); return x; }) };
  });
  return out;
}

// ---- pieces from the monitor --------------------------------------------
const read = (f) => scrub(f, fs.readFileSync(path.join(MONITOR, f), 'utf8'));
const script = (f) => read(f).replace(/^\s*<script>/, '').replace(/<\/script>\s*$/, '');

// ---- version: version.json is the one source of truth ---------------------
// It is also the update feed the app checks, so the shipped APP_VERSION and the
// version offered to other PCs can never drift apart. The monitor's changelog
// (JS_Modals.html) shows users the same number, so a mismatch stops the build
// instead of shipping a wrong version to the update checker.
const feed = JSON.parse(fs.readFileSync(VERSION_FEED, 'utf8'));
const version = feed.version || '';
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version.json: "version" must be MAJOR.MINOR.PATCH, got ' + JSON.stringify(version));
const changelogVersion = (/version:\s*'([^']+)'/.exec(read('JS_Modals.html')) || [])[1] || '';
if (changelogVersion !== version) {
  throw new Error('Version mismatch: version.json says ' + version + ', the newest changelog entry in JS_Modals.html says ' +
    (changelogVersion || '(none)') + '. Bump both.');
}
// The Updates window (src/changelog.js) shows these same release notes, so the
// CHANGELOG_DATA array is lifted out of JS_Modals.html and shipped as it is.
const changelogData = (() => {
  const src = read('JS_Modals.html'), start = src.indexOf('var CHANGELOG_DATA = [');
  const end = start === -1 ? -1 : src.indexOf('\n];', start);
  if (end === -1) throw new Error('JS_Modals.html: could not find the CHANGELOG_DATA array (var CHANGELOG_DATA = [ ... ];)');
  const code = src.slice(start, end + 3), box = {};
  require('vm').runInNewContext(code, box);
  if (!Array.isArray(box.CHANGELOG_DATA) || !box.CHANGELOG_DATA.length || box.CHANGELOG_DATA[0].version !== version) {
    throw new Error('JS_Modals.html: CHANGELOG_DATA did not read back as a release list starting at ' + version);
  }
  return code;
})();

// Baseline + Activities: from the workbook when it is here (and saved to
// data/reference.json), otherwise from data/reference.json.
let ref;
if (fs.existsSync(WORKBOOK) && (process.argv[2] || process.env.PCRP_REFRESH_MONITOR === '1')) {
  const wb = readWorkbook(WORKBOOK, ['Baseline', 'Activities']);
  if (!wb.Baseline || !wb.Activities) throw new Error('The workbook needs Baseline and Activities tabs');
  ref = { source: path.basename(WORKBOOK), extractedAt: new Date().toISOString(), Baseline: wb.Baseline, Activities: wb.Activities };
  fs.mkdirSync(path.dirname(REFERENCE), { recursive: true });
  fs.writeFileSync(REFERENCE, JSON.stringify(ref));
} else if (fs.existsSync(REFERENCE)) {
  ref = JSON.parse(fs.readFileSync(REFERENCE, 'utf8'));
} else {
  throw new Error('No baseline: pass the monitor workbook (node build.js "path/to/workbook.xlsx") or keep data/reference.json');
}
const builtIn = {
  source: ref.source,
  builtAt: new Date().toISOString(),
  monitorVersion: version,
  Baseline: ref.Baseline,
  Activities: ref.Activities
};

// "</" inside inline scripts must not close the <script> element
const safe = (js) => js.replace(/<\/(script)/gi, '<\\/$1');
const inlinedSrc = new Set();
const readSrc = (file) => { inlinedSrc.add(file); return safe(fs.readFileSync(path.join(HERE, 'src', file), 'utf8')); };
const tpl = fs.readFileSync(path.join(HERE, 'src', 'app.html'), 'utf8');
const html = tpl
  .replace('/*@@EDITORIAL_CSS@@*/', () => fs.readFileSync(path.join(HERE, 'src', 'bettergov-editorial.css'), 'utf8'))
  .replace('/*@@APP_CSS@@*/', () => fs.readFileSync(path.join(HERE, 'src', 'app.css'), 'utf8'))
  .replace('/*@@DH_CSS@@*/', () => fs.readFileSync(path.join(HERE, 'src', 'data-health.css'), 'utf8'))
  .replace('/*@@KIT_CSS@@*/', () => fs.readFileSync(path.join(HERE, 'src', 'ui-kit.css'), 'utf8'))
  .replace('/*@@BUILT_IN@@*/', () => 'var BUILT_IN = ' + safe(JSON.stringify(builtIn)) + ';')
  .replace('/*@@CRYPTO@@*/', () => readSrc('crypto.js'))
  .replace('/*@@DELTA@@*/', () => readSrc('delta.js'))
  .replace('/*@@MONITOR@@*/', () => safe(['Code.js', 'Store.js', 'WebApp.js'].map(read).join('\n;\n')))
  .replace('/*@@CORE@@*/', () => readSrc('core.js'))
  .replace('/*@@ROUTER@@*/', () => readSrc('router.js'))
  .replace('/*@@ACTIONS@@*/', () => readSrc('actions.js'))
  .replace('/*@@RUNTIME@@*/', () => readSrc('runtime.js'))
  .replace('/*@@MOV_CORE@@*/', () => readSrc('mov-core.js'))
  .replace('/*@@MOV_UI@@*/', () => readSrc('mov-ui.js'))
  .replace('/*@@PROFILE_CORE@@*/', () => readSrc('profile-core.js'))
  .replace('/*@@PROFILE_CHECKLISTS@@*/', () => readSrc('profile-checklists.js'))
  .replace('/*@@PROFILE_DIRECTORY@@*/', () => readSrc('profile-directory.js'))
  .replace('/*@@PROFILE_VIEWS@@*/', () => readSrc('profile-views.js'))
  .replace('/*@@PROFILE_PRINT@@*/', () => readSrc('profile-print.js'))
  .replace('/*@@PROFILE@@*/', () => readSrc('municipality-profile.js'))
  .replace('/*@@CLEARANCE@@*/', () => readSrc('clearance.js'))
  .replace('/*@@LOST@@*/', () => readSrc('lost.js'))
  .replace('/*@@KPIS@@*/', () => readSrc('kpis.js'))
  .replace('/*@@TOUR@@*/', () => readSrc('tour.js'))
  .replace('/*@@CHANGELOG@@*/', () => changelogData + '\n' + readSrc('changelog.js'))
  .replace('/*@@SFM@@*/', () => ['sfm.js', 'sfm-report.js'].map(readSrc).join('\n'))
  .replace('/*@@REPORTS@@*/', () => readSrc('reports.js'))
  .replace('/*@@SYNC@@*/', () => readSrc('sync.js'))
  .replace('/*@@PUBLISHED@@*/', () => readSrc('published.js'))
  .replace('/*@@TRENDS@@*/', () => readSrc('trends.js'))
  .replace('/*@@TRACKER@@*/', () => readSrc('activity-tracker.js'))
  .replace('/*@@HEALTH@@*/', () => safe(script('JS_Health.html')))
  .replace('/*@@MOTION@@*/', () => readSrc('motion.js'))
  .replace('/*@@APP@@*/', () => readSrc('app.js'))
  .replace('/*@@IMPORT@@*/', () => readSrc('import.js'))
  .replace('/*@@SETTINGS@@*/', () => readSrc('settings.js'))
  .replace('/*@@EXPORT_EXCEL@@*/', () => readSrc('export-excel.js'))
  .replace('/*@@PEOPLE_CORE@@*/', () => readSrc('people-core.js'))
  .replace('/*@@VOLUNTEERS@@*/', () => readSrc('volunteers.js'))
  .replace('/*@@BREST@@*/', () => readSrc('brest.js'))
  .replace('/*@@CSPMC@@*/', () => readSrc('cspmc.js'))
  .replace('/*@@MREST@@*/', () => readSrc('mrest.js'))
  .replace('/*@@PEOPLE@@*/', () => readSrc('people.js'))
  .replace('/*@@VERIFY@@*/', () => readSrc('verify.js'))
  .replace('/*@@GSAP@@*/', () => {
    const gsapPath = path.join(HERE, 'vendor', 'gsap.min.js');
    return fs.existsSync(gsapPath) ? safe(fs.readFileSync(gsapPath, 'utf8')) : '';
  })
  .replace('/*@@SAVED@@*/', () => readSrc('saved.js'))
  .replace(/@@VERSION@@/g, version);

// ---- guards: things the app cannot tell you about itself at runtime --------
// A duplicate top-level function silently wins over the one inlined before it,
// an uninlined src/*.js file silently disappears from the build, overlapping
// action patterns break dispatch, and a data-act nobody claims is a dead control.
{
  const srcFiles = fs.readdirSync(path.join(HERE, 'src')).filter(f => f.endsWith('.js'));
  const uninlined = srcFiles.filter(f => !inlinedSrc.has(f));
  if (uninlined.length) {
    throw new Error('Build stopped: src/*.js file(s) not inlined by build.js / app.html:\n  ' + uninlined.join(', '));
  }
  const sources = srcFiles.map(f => [f, fs.readFileSync(path.join(HERE, 'src', f), 'utf8')]);

  // 1. no two inlined files may declare the same top-level function
  const seen = new Map(), dupes = [];
  for (const [file, text] of sources) {
    for (const m of text.matchAll(/^function ([A-Za-z_$][\w$]*)\s*\(/gm)) {
      if (seen.has(m[1])) dupes.push(m[1] + ' (' + seen.get(m[1]) + ' and ' + file + ')');
      else seen.set(m[1], file);
    }
  }
  if (dupes.length) throw new Error('Build stopped: the same function is declared in two files, so the later one wins:\n  ' + dupes.join('\n  '));

  // 2. action claims must not overlap, and every data-act the app emits must be claimed
  // actions.js is the dispatcher, not a page module: its doc comment shows the
  // shape of an owns list and would otherwise count as a claim.
  const claimed = [];
  for (const [file, text] of sources) {
    if (file === 'actions.js') continue;
    for (const m of text.matchAll(/(?:owns|scoped):\s*\[([^\]]*)\]/g)) {
      for (const q of m[1].matchAll(/'([^']+)'/g)) claimed.push({ pattern: q[1], file });
    }
  }
  if (!claimed.length) throw new Error('Build stopped: no module claims any action; registerActions is not being used.');
  const clash = (a, b) => {
    const ap = a.endsWith('-'), bp = b.endsWith('-');
    if (ap && bp) return a.startsWith(b) || b.startsWith(a);
    if (ap) return b.startsWith(a);
    if (bp) return a.startsWith(b);
    return a === b;
  };
  const overlaps = [];
  for (let i = 0; i < claimed.length; i++) {
    for (let j = i + 1; j < claimed.length; j++) {
      if (clash(claimed[i].pattern, claimed[j].pattern)) {
        overlaps.push('"' + claimed[i].pattern + '" (' + claimed[i].file + ') overlaps "' + claimed[j].pattern + '" (' + claimed[j].file + ')');
      }
    }
  }
  if (overlaps.length) throw new Error('Build stopped: overlapping action claims in registerActions:\n  ' + overlaps.join('\n  '));

  const covers = (act) => claimed.some(c => (c.pattern.endsWith('-') ? act.startsWith(c.pattern) : act === c.pattern));
  const emitted = new Set();
  const emitterTexts = [
    ...sources.map(([, text]) => text),
    tpl,
    read('JS_Health.html')
  ];
  for (const text of emitterTexts) {
    for (const m of text.matchAll(/data-act="([a-z0-9-]+)"/gi)) emitted.add(m[1]);
  }
  const orphans = [...emitted].filter(a => !covers(a)).sort();
  if (orphans.length) {
    throw new Error('Build stopped: ' + orphans.length + ' data-act name(s) that no module claims in registerActions:\n  ' +
      orphans.join(', ') + '\nAdd them to an owns list, or correct the spelling.');
  }
  console.log('Guards: ' + inlinedSrc.size + ' src modules inlined · ' + seen.size + ' top-level functions, no duplicates · ' +
    emitted.size + ' data-act names, all claimed by ' + claimed.length + ' non-overlapping patterns');
}

const leaked = FORBIDDEN.filter(s => html.indexOf(s) !== -1 || MONITOR_FILES.some(f => fs.readFileSync(path.join(VENDOR, f), 'utf8').indexOf(s) !== -1));
if (leaked.length) throw new Error('Build stopped: a web app secret is still in the output (' + leaked.length + ' item). Update SCRUB in build.js.');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
fs.writeFileSync(path.join(HERE, 'dist', 'bettergov-editorial.css'), fs.readFileSync(path.join(HERE, 'src', 'bettergov-editorial.css'), 'utf8'));

// version.json's fileSize describes the build published at its downloadUrl, so it
// is only correct to rewrite it when that build is the one being released. Every
// other build just says so, rather than churning the feed on each source edit.
const builtKb = Math.round(fs.statSync(OUT).size / 1024) + ' KB';
let sizeNote = '';
if (feed.fileSize !== builtKb) {
  if (process.env.PCRP_RELEASE === '1') {
    feed.fileSize = builtKb;
    fs.writeFileSync(VERSION_FEED, JSON.stringify(feed, null, 2) + '\n');
    sizeNote = ' · version.json fileSize updated to ' + builtKb;
  } else {
    sizeNote = ' · NOTE: version.json says ' + JSON.stringify(feed.fileSize) + ', this build is ' + builtKb +
      ' (run with PCRP_RELEASE=1 when publishing this build)';
  }
}

console.log('Built', OUT, '(' + Math.round(html.length / 1024) + ' KB) · monitor v' + version +
  ' · baseline ' + ref.Baseline.rows.length + ' rows · activities ' + ref.Activities.rows.length + ' · secrets removed' + sizeNote);
