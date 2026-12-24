/* Admin inbox. This file is NOT a security boundary: firestore.rules is.
   Never log message data, and only ever render it with textContent. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  initializeAuth, browserSessionPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const COLLECTION = 'contactSubmissions';
const PAGE = 15;
const SEARCH_BATCH = 150;                 // messages read per search step
const IDLE_MS = 20 * 60 * 1000;
const SESSION_MS = 12 * 60 * 60 * 1000;   // same limit as firestore.rules

const FOLDERS = [
  ['inbox', 'Inbox', ['unread', 'read', 'replied']],
  ['unread', 'Unread', ['unread']],
  ['read', 'Read', ['read']],
  ['replied', 'Replied', ['replied']],
  ['archived', 'Archived', ['archived']],
  ['all', 'All mail', null]
];

const $ = (id) => document.getElementById(id);
const app = $('app');

let auth, appCheck, db, fs, appCheckSdk, firebaseApp, siteKey;
let authTime = 0;
let lastActive = Date.now();
let endReason = '';

const fresh = () => ({
  folder: 'inbox', sort: 'desc', page: 0, cursors: [], items: [], counts: {},
  selected: null, term: '', found: [], scanCursor: null, scanDone: false, scanned: 0
});
let state = fresh();
let generation = 0;                       // drops responses that arrive too late
let writing = false;

/* ---------- small helpers ---------- */
const text = (id, value) => { $(id).textContent = value; };
let toastTimer;
function toast(message) {
  text('toast', message);
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3000);
}
function notice(message) {
  text('notice', message);
  $('notice').hidden = !message;
}

/* Legacy or hand-edited documents may lack fields or hold wrong types. */
function toMessage(snapshot) {
  const d = snapshot.data() || {};
  const clean = (v) => v.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
  const str = (v, fallback = '') => (typeof v === 'string' && clean(v).trim() ? clean(v) : fallback);
  return {
    id: snapshot.id,
    name: str(d.name, 'Unknown sender'),
    email: str(d.email),
    subject: str(d.subject, '(no subject)'),
    message: str(d.message),
    date: typeof d.createdAt?.toDate === 'function' ? d.createdAt.toDate() : null,
    status: ['unread', 'read', 'replied', 'archived'].includes(d.status) ? d.status : 'unread',
    rawStatus: d.status ?? null,
    priorStatus: ['unread', 'read', 'replied'].includes(d.priorStatus) ? d.priorStatus : 'read'
  };
}
const longDate = (d) => (d ? d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' }) : 'Unknown date');
function shortDate(d) {
  if (!d) return '';
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' });
}

/* ---------- queries ---------- */
function constraints() {
  const statuses = FOLDERS.find((f) => f[0] === state.folder)[2];
  const list = [];
  if (statuses) list.push(statuses.length === 1 ? fs.where('status', '==', statuses[0]) : fs.where('status', 'in', statuses));
  return list;
}
const ref = () => fs.collection(db, COLLECTION);
const pageQuery = (cursor, size) => fs.query(
  ref(), ...constraints(), fs.orderBy('createdAt', state.sort),
  ...(cursor ? [fs.startAfter(cursor)] : []), fs.limit(size)
);

async function loadCounts() {
  const count = async (...c) => (await fs.getCount(fs.query(ref(), ...c))).data().count;
  const [all, unread, read, replied, archived] = await Promise.all([
    count(),
    ...['unread', 'read', 'replied', 'archived'].map((s) => count(fs.where('status', '==', s)))
  ]);
  return { all, unread, read, replied, archived, inbox: unread + read + replied };
}

async function load() {
  const mine = ++generation;
  notice('');
  showSkeleton();
  try {
    const [counts, snap] = await Promise.all([loadCounts(), fs.getDocs(pageQuery(state.cursors[state.page - 1], PAGE))]);
    if (mine !== generation) return;
    if (!snap.docs.length && state.page > 0) { state.page -= 1; return load(); }
    state.counts = counts;
    state.items = snap.docs.map(toMessage);
    state.cursors[state.page] = snap.docs[snap.docs.length - 1];
    relink(state.items);
    render();
  } catch (err) {
    if (mine !== generation) return;
    state.items = [];
    render();
    handleError(err);
  }
}

async function search(more) {
  const mine = ++generation;
  if (!more) Object.assign(state, { found: [], scanCursor: null, scanDone: false, scanned: 0, page: 0 });
  notice('');
  showSkeleton();
  try {
    const snap = await fs.getDocs(pageQuery(state.scanCursor, SEARCH_BATCH));
    if (mine !== generation) return;
    const needle = state.term.toLocaleLowerCase();
    state.found.push(...snap.docs.map(toMessage).filter((m) =>
      [m.name, m.email, m.subject, m.message].some((v) => v.toLocaleLowerCase().includes(needle))));
    state.scanned += snap.docs.length;
    state.scanCursor = snap.docs[snap.docs.length - 1] || state.scanCursor;
    state.scanDone = snap.docs.length < SEARCH_BATCH;
    relink(state.found);
    render();
  } catch (err) {
    if (mine !== generation) return;
    render();
    handleError(err);
  }
}

function relink(list) {
  const fresh = list.find((m) => m.id === state.selected?.id);
  if (fresh) { state.selected = fresh; renderDetail(); }
}

/* Close the message only if it is still the one that was acted on. */
function closeIfOpen(m) {
  if (state.selected?.id !== m.id) return;
  state.selected = null;
  renderDetail();
}

const reload = () => (state.term ? search(false) : load());

function handleError(err) {
  const code = err?.code || '';
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return end('Access denied or session expired. Check that this account is an admin, then sign in again.');
  }
  notice(code === 'unavailable' ? 'You appear to be offline. Press Refresh to try again.'
    : code === 'failed-precondition' ? 'A database index is missing or still building. Deploy firestore.indexes.json, wait a few minutes, then Refresh.'
    : code === 'resource-exhausted' ? 'The database quota is used up for now. Try again later.'
    : 'Something went wrong. Press Refresh to try again.');
}

/* ---------- rendering ---------- */
function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function showSkeleton() {
  $('list').replaceChildren(...Array.from({ length: 6 }, () => el('li', 'skeleton')));
  $('list').setAttribute('aria-busy', 'true');
  $('empty').hidden = true;
  $('prev').disabled = $('next').disabled = true;
}

function renderFolders() {
  $('folders').replaceChildren(...FOLDERS.map(([key, label]) => {
    const b = el('button', 'folder');
    b.type = 'button';
    b.setAttribute('aria-current', String(key === state.folder));
    b.append(el('span', '', label), el('b', '', state.counts[key] ?? '–'));
    b.addEventListener('click', () => {
      Object.assign(state, { folder: key, page: 0, cursors: [], selected: null });
      renderDetail();
      reload();
      renderFolders();
    });
    return b;
  }));
  text('total', state.counts.all ?? '–');
}

const visible = () => (state.term ? state.found.slice(state.page * PAGE, (state.page + 1) * PAGE) : state.items);

function render() {
  renderFolders();
  const rows = visible();
  $('list').removeAttribute('aria-busy');
  $('list').replaceChildren(...rows.map((m) => {
    const b = el('button', m.status === 'unread' ? 'row unread' : 'row');
    b.type = 'button';
    b.dataset.id = m.id;
    b.setAttribute('aria-current', String(state.selected?.id === m.id));
    const dot = el('span', 'dot');
    dot.setAttribute('aria-hidden', 'true');
    b.append(dot, el('span', 'who', `${m.name}  <${m.email || 'no email'}>`), el('span', 'when', shortDate(m.date)),
      el('span', 'subject', m.subject), el('span', 'preview', m.message.slice(0, 140)));
    if (m.status === 'unread') b.append(el('span', 'sr', ' Unread'));
    b.addEventListener('click', () => open(m));
    const li = el('li');
    li.append(b);
    return li;
  }));

  const total = state.term ? state.found.length : state.counts[state.folder] ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const folder = FOLDERS.find((f) => f[0] === state.folder)[1];
  text('listTitle', state.term ? `${total} found in ${state.scanned} searched (${folder})` : folder);
  text('pageInfo', `Page ${state.page + 1} of ${pages}`);
  $('prev').disabled = state.page === 0;
  $('next').disabled = state.page + 1 >= pages || (!state.term && rows.length < PAGE);
  $('more').hidden = !state.term || state.scanDone;
  $('empty').hidden = rows.length > 0;
  text('empty', state.term ? 'No matches in the messages searched so far.' : 'No messages here.');
}

function renderDetail() {
  const m = state.selected;
  app.classList.toggle('reading', !!m);
  $('view').hidden = !m;
  $('placeholder').hidden = !!m;
  for (const id of ['vSubject', 'vName', 'vEmail', 'vDate', 'vStatus', 'vMessage']) text(id, '');
  $('reply').removeAttribute('href');
  if (!m) return;
  text('vSubject', m.subject);
  text('vName', m.name);
  text('vEmail', m.email || 'Not provided');
  text('vDate', longDate(m.date));
  text('vStatus', m.status[0].toUpperCase() + m.status.slice(1));
  text('vMessage', m.message || '(empty message)');
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.email);
  // encodeURIComponent stops a crafted address or subject adding mail headers
  if (valid) $('reply').href = `mailto:${encodeURIComponent(m.email).replace('%40', '@')}?subject=${encodeURIComponent('Re: ' + m.subject.replace(/[\r\n]+/g, ' '))}`;
  $('reply').hidden = !valid;
  $('copy').disabled = !m.email;
  text('toggleRead', m.status === 'unread' ? 'Mark read' : 'Mark unread');
  $('toggleRead').hidden = $('replied').hidden = m.status === 'archived';
  $('replied').disabled = m.status === 'replied';
  text('archive', m.status === 'archived' ? 'Restore' : 'Archive');
}

function open(m) {
  state.selected = m;
  renderDetail();
  render();
  $('detail').scrollTop = 0;
  $('detail').focus({ preventScroll: true });
  if (m.status === 'unread') setStatus(m, 'read', true);
}

function close() {
  const id = state.selected?.id;
  state.selected = null;
  renderDetail();
  render();
  [...document.querySelectorAll('.row')].find((r) => r.dataset.id === id)?.focus();
}

/* ---------- writes ---------- */
function setBusy(on) {
  writing = on;
  for (const id of ['toggleRead', 'replied', 'archive', 'delete']) $(id).disabled = on;
  if (!on && state.selected) renderDetail();
}

/* Transaction: refuses to act if another tab or device changed the message first. */
async function guarded(m, apply) {
  await fs.runTransaction(db, async (tx) => {
    const doc = fs.doc(db, COLLECTION, m.id);
    const snap = await tx.get(doc);
    if (!snap.exists()) throw Object.assign(new Error('gone'), { code: 'app/gone' });
    if ((snap.data().status ?? null) !== m.rawStatus) throw Object.assign(new Error('changed'), { code: 'app/changed' });
    apply(tx, doc);
  });
}

function writeFailed(err, m) {
  if (err?.code === 'app/gone' || err?.code === 'app/changed') {
    toast(err.code === 'app/gone' ? 'That message was already deleted.' : 'It changed elsewhere. List refreshed.');
    closeIfOpen(m);
    return reload();
  }
  handleError(err);
  if (auth.currentUser) toast('The change was not saved.');
}

async function setStatus(m, status, onOpen = false) {
  if (writing) return;
  setBusy(true);
  const session = generation;
  const change = { status, updatedAt: fs.serverTimestamp() };
  if (status === 'archived') change.priorStatus = m.status === 'archived' ? m.priorStatus : m.status;
  try {
    await guarded(m, (tx, doc) => tx.update(doc, change));
    if (!auth.currentUser) return;
    const leaving = status === 'archived' || m.status === 'archived';
    if (change.priorStatus) m.priorStatus = change.priorStatus;
    for (const copy of [m, ...state.items, ...state.found, state.selected]) {
      if (copy?.id !== m.id) continue;
      if (change.priorStatus) copy.priorStatus = change.priorStatus;
      copy.status = copy.rawStatus = status;
    }
    if (leaving) {                                   // it left this folder: refill the page
      closeIfOpen(m);
      toast(status === 'archived' ? 'Archived' : 'Restored');
      await reload();
    } else {
      if (!onOpen) toast(`Marked ${status}`);
      const shown = FOLDERS.find((f) => f[0] === state.folder)[2];
      if (!state.term && shown && !shown.includes(status)) {
        await reload();                              // keeps page numbers right; message stays open
      } else {
        state.counts = await loadCounts().catch(() => state.counts);   // the write already succeeded
        if (session === generation) render();
      }
    }
  } catch (err) {
    if (auth.currentUser) await writeFailed(err, m);
  } finally {
    setBusy(false);
  }
}

async function remove(m) {
  if (writing) return;
  setBusy(true);
  try {
    await guarded(m, (tx, doc) => tx.delete(doc));
    closeIfOpen(m);
    toast('Message deleted');
    await reload();
  } catch (err) {
    if (auth.currentUser) await writeFailed(err, m);
  } finally {
    setBusy(false);
  }
}

/* ---------- session ---------- */
function wipe() {
  generation += 1;
  state = fresh();
  writing = false;
  $('confirm').close();
  $('search').value = '';
  $('sort').value = 'desc';
  $('list').replaceChildren();
  renderDetail();
  notice('');
  app.hidden = true;
  $('login').hidden = false;
}

function end(reason) {
  if (!auth.currentUser) return;
  endReason = reason;
  wipe();
  signOut(auth).catch(() => location.reload());
}

function checkExpiry() {
  if (!auth?.currentUser || !authTime) return;
  if (Date.now() - lastActive > IDLE_MS) end('Signed out after 20 minutes of inactivity.');
  else if (Date.now() - authTime > SESSION_MS) end('Your session expired. Please sign in again.');
}

async function startInbox(user) {
  authTime = Date.parse((await user.getIdTokenResult()).authTime);
  if (Date.now() - authTime > SESSION_MS) return end('Your session expired. Please sign in again.');
  lastActive = Date.now();

  // App Check and Firestore load only now, after sign-in; App Check once per page.
  try {
    if (!db) {
      const [check, store] = await Promise.all([
        import(SDK + 'firebase-app-check.js'), import(SDK + 'firebase-firestore-lite.js')
      ]);
      if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      appCheckSdk = check;
      appCheck = appCheck || check.initializeAppCheck(firebaseApp, {
        provider: new check.ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: false
      });
      fs = store;
      db = store.getFirestore(firebaseApp);
    }
    await appCheckSdk.getToken(appCheck);
  } catch {
    return end('Security check failed. Disable script blockers for this page and try again.');
  }
  if (auth.currentUser !== user) return;
  $('login').hidden = true;
  app.hidden = false;
  renderDetail();
  await load();
}

async function boot() {
  try {
    const file = await import('../firebase-config.js');
    const config = file.firebaseConfig || file.default;
    siteKey = file.RECAPTCHA_V3_SITE_KEY;
    if (!config?.apiKey || !siteKey || config.apiKey.startsWith('PASTE_') || siteKey.startsWith('PASTE_')) throw new Error();
    firebaseApp = initializeApp(config, 'admin-inbox');
    auth = initializeAuth(firebaseApp, { persistence: browserSessionPersistence });
  } catch {
    text('loginError', 'Setup incomplete: check firebase-config.js (see the setup guide).');
    return;
  }
  onAuthStateChanged(auth, (user) => {
    $('loginPassword').value = '';
    if (user) {
      startInbox(user).catch(() => end('Could not open the inbox. Please sign in again.'));
    } else {
      wipe();
      text('loginError', endReason);
      endReason = '';
      $('loginBtn').disabled = false;
    }
  });
}

/* ---------- events ---------- */
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;
  if (!auth || !email || !password) return text('loginError', 'Enter your email and password.');
  $('loginBtn').disabled = true;
  text('loginError', '');
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    // one generic message: do not reveal whether an account exists
    text('loginError', err?.code === 'auth/too-many-requests' ? 'Too many attempts. Wait a while and try again.'
      : err?.code === 'auth/network-request-failed' ? 'No connection. Try again.' : 'Sign in failed.');
    $('loginBtn').disabled = false;
  }
});

$('logout').addEventListener('click', () => end('Signed out.'));
$('refresh').addEventListener('click', () => { state.page = 0; state.cursors = []; state.selected = null; renderDetail(); reload(); });
$('sort').addEventListener('change', (e) => { Object.assign(state, { sort: e.target.value, page: 0, cursors: [] }); reload(); });
$('prev').addEventListener('click', () => { state.page -= 1; state.term ? render() : load(); });
$('next').addEventListener('click', () => { state.page += 1; state.term ? render() : load(); });
$('more').addEventListener('click', () => search(true));

let searchTimer;
$('search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (!auth.currentUser) return;
    Object.assign(state, { term: e.target.value.trim(), page: 0, cursors: [] });
    reload();
  }, 450);
});

$('back').addEventListener('click', close);
$('toggleRead').addEventListener('click', () => setStatus(state.selected, state.selected.status === 'unread' ? 'read' : 'unread'));
$('replied').addEventListener('click', () => setStatus(state.selected, 'replied'));
$('archive').addEventListener('click', () => {
  const m = state.selected;
  setStatus(m, m.status === 'archived' ? m.priorStatus : 'archived');
});
let toDelete = null;
$('delete').addEventListener('click', () => { toDelete = state.selected; $('confirm').returnValue = ''; $('confirm').showModal(); });
$('confirm').addEventListener('close', () => {
  if ($('confirm').returnValue === 'delete' && toDelete && auth.currentUser) remove(toDelete);
  toDelete = null;
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(state.selected.email); toast('Email address copied'); }
  catch { toast('Could not copy. Select the address instead.'); }
});

document.addEventListener('keydown', (e) => {
  if ($('confirm').open) return;
  if (e.key === 'Escape' && state.selected) return close();
  const row = e.target.closest?.('.row');
  if (row && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const li = row.parentElement;
    (e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.firstElementChild.focus();
  }
});

for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
  addEventListener(type, () => { checkExpiry(); lastActive = Date.now(); }, { passive: true, capture: true });
}
setInterval(checkExpiry, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkExpiry(); });
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // no stale data from back/forward

boot();
