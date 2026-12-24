/* =========================================================
   CONTACT FORM  (loaded as a module; independent of script.js)
   Validation -> confirm email -> lazy Firebase -> Firestore

   The cooldown and daily limit here are courtesy limits only.
   The real protection is firestore.rules.
   ========================================================= */

/* Firebase web config lives in firebase-config.js. */

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const COLLECTION = 'contactSubmissions';          // must match firestore.rules
const LIMITS = { name: 60, email: 254, subject: 150, message: 1200 };
const COOLDOWN_MS = 3 * 60 * 1000;
const DAILY_MAX = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const STORE_KEY = 'contactForm.sentAt.v1';         // timestamps only, no personal data
const TIMEOUT_MS = 15000;

const $ = (id) => document.getElementById(id);
const form = $('contactForm');
const submitBtn = $('cfSubmit');
const label = submitBtn.querySelector('.cf-label');
const note = $('cfNote');
const live = $('cfLive');
const confirmBox = $('cfConfirm');
const resultBox = $('cfResult');
const fields = Object.fromEntries(Object.keys(LIMITS).map((k) => [k, $(k)]));

let busy = false;
let showingSuccess = false;
let confirmTimer = 0;
let resultTimer = 0;
let tickTimer = 0;

/* ================= cooldown + daily limit ================= */
let memory = [];   // fallback when storage is blocked or full

function readSends() {
  let stored = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    if (Array.isArray(parsed)) stored = parsed;
  } catch { /* blocked or corrupt: use memory */ }

  const now = Date.now();
  const all = [...stored, ...memory].filter(Number.isFinite);
  const list = [...new Set(all.map((t) => Math.min(t, now)))]   // clock moved back: clamp
    .filter((t) => now - t < DAY_MS)
    .sort((a, b) => a - b);

  if (all.some((t) => t > now)) saveSends(list);
  else memory = list;
  return list;
}

function saveSends(list) {
  memory = list;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch { /* memory only */ }
}

const recordSend = () => saveSends([...readSends(), Date.now()].slice(-DAILY_MAX));

/* returns null when sending is allowed */
function blockedUntil() {
  const list = readSends();
  if (list.length >= DAILY_MAX) return { daily: true, until: list[list.length - DAILY_MAX] + DAY_MS };
  const last = list[list.length - 1];
  if (last && Date.now() - last < COOLDOWN_MS) return { daily: false, until: last + COOLDOWN_MS };
  return null;
}

/* ================= button state ================= */
const clock = (ms) => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${ss}`;
};

function setButton(state, text, disabled) {
  submitBtn.dataset.state = state;
  submitBtn.disabled = disabled;
  label.textContent = text;
}

function refresh() {
  clearTimeout(tickTimer);
  if (busy || showingSuccess) return;

  const block = blockedUntil();
  if (!block) {
    if (submitBtn.dataset.state === 'blocked') live.textContent = 'You can send a message again.';
    setButton('idle', 'Send Message', false);
    note.hidden = true;
    return;
  }
  closeConfirm();
  setButton('blocked', `Wait ${clock(block.until - Date.now())}`, true);
  note.hidden = false;
  note.textContent = block.daily
    ? 'Daily limit of 3 messages reached. LinkedIn is open if it is urgent.'
    : 'Message received. You can send another when the timer ends.';
  tickTimer = setTimeout(refresh, 1000);
}

/* ================= validation ================= */
// control characters and invisible direction overrides
const UNSAFE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const cleanLine = (v) => v.normalize('NFC').replace(UNSAFE, '').replace(/\s+/g, ' ').trim();
const cleanText = (v) => v.normalize('NFC').replace(/\r\n?/g, '\n').replace(UNSAFE, '').trim();

const EMAIL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

const tooLong = (v, max) => (v.length > max ? `Too long: ${v.length} of ${max} characters` : '');

const CHECKS = {
  name: (v) => (!v ? 'Please enter your name' : tooLong(v, LIMITS.name)),
  email: (v) => {
    if (!v) return 'Please enter your email';
    if (v.length > LIMITS.email) return tooLong(v, LIMITS.email);
    return EMAIL_RE.test(v) && v.indexOf('@') <= 64 ? '' : 'Enter an email like john@example.com';
  },
  subject: (v) => tooLong(v, LIMITS.subject),          // optional, as before
  message: (v) => (!v ? 'Please write a message' : tooLong(v, LIMITS.message))
};

function setError(key, msg) {
  const input = fields[key];
  const group = input.closest('.form-group');
  group.classList.toggle('error', !!msg);
  input.setAttribute('aria-invalid', String(!!msg));
  if (msg) group.querySelector('.err-msg').textContent = msg;
}

/* returns the clean data, or null after showing every error */
function validate() {
  const data = {
    name: cleanLine(fields.name.value),
    email: cleanLine(fields.email.value),
    subject: cleanLine(fields.subject.value),
    message: cleanText(fields.message.value)
  };
  let first = null;
  for (const key of Object.keys(CHECKS)) {
    const msg = CHECKS[key](data[key]);
    setError(key, msg);
    if (!msg) continue;
    first = first || fields[key];
    if (key === 'email') {
      fields.email.classList.remove('cf-shake');
      void fields.email.offsetWidth;                    // restart the animation
      fields.email.classList.add('cf-shake');
    }
  }
  if (first) { first.focus(); return null; }
  return data;
}

/* ================= panels ================= */
function closeConfirm() {
  clearTimeout(confirmTimer);
  confirmBox.hidden = true;
}

function openConfirm(email) {
  $('cfConfirmEmail').textContent = email;              // textContent: never parsed as HTML
  confirmBox.hidden = false;
  $('cfYes').focus();
  clearTimeout(confirmTimer);
  confirmTimer = setTimeout(() => {
    const hadFocus = confirmBox.contains(document.activeElement);
    closeConfirm();
    if (hadFocus) submitBtn.focus();
    live.textContent = 'Confirmation closed. Nothing was sent.';
  }, 20000);
}

function hideResult() {
  clearTimeout(resultTimer);
  resultBox.hidden = true;
}

function showResult(ok, text) {
  hideResult();
  resultBox.classList.toggle('is-error', !ok);
  $('cfResultText').textContent = text;
  resultBox.hidden = false;
  live.textContent = text;
}

/* ================= Firebase (loaded only on the first real send) ================= */
let loading = null;
let app = null;

const fail = (code) => Object.assign(new Error(code), { code });

function withTimeout(promise, code) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(fail(code)), TIMEOUT_MS); })
  ]).finally(() => clearTimeout(timer));
}

async function getConfig() {
  let file;
  try { file = await import('./firebase-config.js'); }
  catch { throw fail('config'); }
  const config = file.firebaseConfig || file.default;
  if (!config?.apiKey || !config.projectId || !config.appId ||
      config.apiKey.startsWith('PASTE_')) throw fail('config');
  return config;
}

async function initFirebase() {
  const [config, core, store] = await Promise.all([
    getConfig(),
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-firestore-lite.js')
  ]);

  app = app || core.initializeApp(config, 'contact-form');
  return { store, db: store.getFirestore(app) };
}

function loadFirebase() {
  if (!loading) {
    loading = withTimeout(initFirebase(), 'network').catch((err) => {
      loading = null;                                   // allow a retry
      throw err;
    });
  }
  return loading;
}

async function send(data) {
  const { store, db } = await loadFirebase();

  const write = store.addDoc(store.collection(db, COLLECTION), {
    name: data.name,
    email: data.email,
    subject: data.subject,
    message: data.message,
    createdAt: store.serverTimestamp(),
    status: 'unread'                                    // required by firestore.rules
  });
  write.then(recordSend, () => {});                     // counts even if it lands after the timeout
  await withTimeout(write, 'unconfirmed');
}

const ERRORS = {
  config: 'The form is not set up correctly yet. Please reach me on LinkedIn.',
  network: 'Could not load the sending service. Check your connection, then reload the page.',
  unconfirmed: 'Delivery could not be confirmed. Please wait a few minutes before resending.',
  'permission-denied': 'The message was rejected. Please reload and try again.',
  'resource-exhausted': 'The inbox is full for today. Please reach me on LinkedIn.',
  unavailable: 'No connection to the server. Your message is still here; try again.'
};

/* ================= submit flow ================= */
async function doSend() {
  if (busy) return;
  closeConfirm();
  if (blockedUntil()) { refresh(); return; }
  const data = validate();                              // re-read at the moment of sending
  if (!data) return;

  busy = true;
  hideResult();
  setButton('loading', 'Sending…', true);
  live.textContent = 'Sending your message.';
  Object.values(fields).forEach((f) => { f.readOnly = true; });
  form.setAttribute('aria-busy', 'true');

  try {
    if (!navigator.onLine) throw fail('unavailable');
    await send(data);
    form.reset();
    showingSuccess = true;
    setButton('success', 'Sent', true);
    showResult(true, 'Thanks! Your message has been sent successfully.');
    resultTimer = setTimeout(() => { hideResult(); showingSuccess = false; refresh(); }, 4000);
  } catch (err) {
    console.warn('[contact] send failed:', err.code || err.message);
    showResult(false, ERRORS[err.code] || 'Something went wrong. Please try again, or use LinkedIn.');
  } finally {
    busy = false;
    Object.values(fields).forEach((f) => { f.readOnly = false; });
    form.removeAttribute('aria-busy');
    refresh();
  }
}

/* one send at a time, across tabs too */
function sendOnce() {
  if (!navigator.locks) return doSend();
  return navigator.locks.request('contact-send', { ifAvailable: true }, (lock) => {
    if (lock) return doSend();
    closeConfirm();
    showResult(false, 'A message is already being sent from another tab.');
  });
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (busy || blockedUntil()) { refresh(); return; }
  hideResult();
  const data = validate();                              // invalid input: nothing loads, nothing counts
  if (data) openConfirm(data.email);
});

$('cfYes').addEventListener('click', sendOnce);
$('cfEdit').addEventListener('click', () => { closeConfirm(); fields.email.focus(); });
confirmBox.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeConfirm(); fields.email.focus(); }
});

Object.entries(fields).forEach(([key, input]) => {
  input.addEventListener('input', () => {
    setError(key, '');
    closeConfirm();
    if (!showingSuccess) hideResult();
  });
});
fields.email.addEventListener('animationend', () => fields.email.classList.remove('cf-shake'));

window.addEventListener('storage', (e) => {
  if (e.key === STORE_KEY || e.key === null) refresh();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

refresh();                                              // enables the button (or resumes a cooldown)
