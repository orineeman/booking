// דף קביעת הפגישות – רץ ישירות ב-GitHub Pages ומדבר עם ה-Apps Script כ-API (doPost).
// בלי iframe של script.google.com, ולכן אין תקלה כשבדפדפן מחוברים כמה חשבונות גוגל.
const API_URL = 'https://script.google.com/macros/s/AKfycbzWQH11suistHAiIAMqPcpddjmwBd8r24V5yEXMzt_CE6j-cDDRaX9dq0rqE_LnbE24/exec';
const PUBLIC_URL = 'https://orineeman.github.io/booking/';

const $ = id => document.getElementById(id);
let BOOT = {}, days = [], selDay = null, selSlot = null, moving = false;

/** קריאה ל-API. text/plain כדי שלא יהיה preflight, ובלי עוגיות – כך שחשבונות הגוגל של הגולש לא משנים כלום. */
async function api(action, payload) {
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action }, payload || {})),
      credentials: 'omit',
      redirect: 'follow',
    });
  } catch (err) {
    throw new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.');
  }
  let out;
  try { out = await res.json(); } catch (err) { throw new Error('שגיאה בשרת. נסו שוב בעוד רגע.'); }
  if (!out.ok) throw new Error(out.error || 'שגיאה.');
  return out.data;
}

function show(id) {
  ['chooser', 'picker', 'form', 'manage', 'move', 'done'].forEach(s => { $(s).hidden = s !== id; });
}
function showDone(icon, title, text, invite) {
  $('doneIcon').textContent = icon;
  $('doneTitle').textContent = title;
  $('doneText').textContent = text;
  $('doneInvite').textContent = invite || '';
  show('done');
}
function setStatus(msg, isErr) {
  $('status').textContent = msg || '';
  $('status').className = isErr ? 'err' : '';
}
function errText(err) {
  return String((err && err.message) || err).replace(/^(Error|Exception):\s*/, '');
}
function button(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

function renderChooser(buildings) {
  const box = $('buildingLinks');
  box.replaceChildren();
  buildings.forEach(b => {
    const a = document.createElement('a');
    a.className = 'btn'; a.href = PUBLIC_URL + encodeURIComponent(b.key) + '/'; a.textContent = b.name;
    box.append(a);
  });
  show('chooser');
}

async function loadSlots(message) {
  show(null);
  setStatus('טוען מועדים פנויים…');
  try {
    days = await api('slots', { b: BOOT.key });
    renderDays(); show('picker');
    setStatus(message || '', !!message);
  } catch (err) {
    setStatus(errText(err), true);
  }
}

function renderDays() {
  const box = $('days');
  box.replaceChildren(); $('slots').replaceChildren(); $('slotsTitle').hidden = true;
  if (!days.length) {
    box.textContent = 'אין כרגע מועדים פנויים. נסו שוב בהמשך.';
    return;
  }
  days.forEach(day => {
    const b = button(day.label, 'chip', () => selectDay(day, b));
    box.append(b);
  });
  selectDay(days[0], box.firstChild);
}

function selectDay(day, el) {
  selDay = day;
  [...$('days').children].forEach(c => c.classList.toggle('active', c === el));
  const box = $('slots');
  box.replaceChildren();
  $('slotsTitle').hidden = false;
  day.slots.forEach(slot => box.append(button(slot.time, 'slot', () => selectSlot(slot))));
}

function selectSlot(slot) {
  selSlot = slot;
  setStatus('');
  if (moving) {
    $('moveTo').textContent = 'יום ' + selDay.label + ' בשעה ' + slot.time;
    show('move');
    return;
  }
  $('chosen').textContent = 'יום ' + selDay.label + ' בשעה ' + slot.time;
  show('form');
  document.querySelector('#bookForm input[name=name]').focus();
}

$('changeBtn').addEventListener('click', () => { setStatus(''); show('picker'); });

$('bookForm').addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  if (BOOT.building.sites.length && !data.site) {
    setStatus('נא לבחור מיקום לפגישה.', true);
    return;
  }
  if (!data.name.trim() || !data.phone.trim() || !data.email.trim()) {
    setStatus('נא למלא שם, טלפון ומייל.', true);
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    setStatus('כתובת המייל אינה תקינה.', true);
    return;
  }
  $('submitBtn').disabled = true;
  setStatus('קובע את הפגישה…');
  try {
    const r = await api('book', { b: BOOT.key, start: selSlot.start, form: data });
    setStatus('');
    showDone('✓', 'הפגישה נקבעה!', 'יום ' + r.day + ' בשעה ' + r.time + ' · ' + r.location,
      r.emailed ? 'אישור עם לינק לשינוי או ביטול נשלח למייל שלך.' : 'מומלץ לרשום את המועד ביומן שלך.');
    $('doneLink').href = r.manageUrl;
    $('doneLink').textContent = r.manageUrl;
    $('doneManage').hidden = false;
  } catch (err) {
    $('submitBtn').disabled = false;
    const msg = errText(err);
    if (msg.indexOf('אינו זמין') !== -1) loadSlots(msg);
    else setStatus(msg, true);
  }
});

$('copyBtn').addEventListener('click', () => {
  navigator.clipboard.writeText($('doneLink').href)
    .then(() => { $('copyBtn').textContent = 'הלינק הועתק ✓'; })
    .catch(() => setStatus('לא הצלחנו להעתיק – אפשר לסמן את הלינק ולהעתיק ידנית.', true));
});

// ---------- ניהול פגישה קיימת (?m=token) ----------

function renderSites() {
  const sites = BOOT.building.sites;
  if (!sites.length) return;
  sites.forEach(site => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio'; input.name = 'site'; input.value = site; input.required = true;
    label.append(input, site);
    $('siteOptions').append(label);
  });
  $('siteField').hidden = false;
}

function renderManage(b) {
  $('subtitle').textContent = 'ניהול פגישה';
  if (b.status === 'cancelled') {
    showDone('ⓘ', 'הפגישה לא נמצאה', 'ייתכן שהיא כבר בוטלה. אפשר לקבוע פגישה חדשה דרך לינק הקביעה.');
    return;
  }
  if (b.status === 'past') {
    showDone('ⓘ', 'מועד הפגישה כבר עבר', 'יום ' + b.day + ' בשעה ' + b.time + ' · ' + b.location);
    return;
  }
  BOOT.key = b.key;
  $('manageName').textContent = b.name;
  $('manageWhen').textContent = 'יום ' + b.day + ' בשעה ' + b.time;
  $('manageWhere').textContent = b.location;
  $('moveFrom').textContent = 'יום ' + b.day + ' בשעה ' + b.time;
  show('manage');
}

$('moveBtn').addEventListener('click', () => loadSlots());
$('moveBackBtn').addEventListener('click', () => { setStatus(''); show('picker'); });

$('moveConfirmBtn').addEventListener('click', async () => {
  $('moveConfirmBtn').disabled = true;
  setStatus('מעביר את הפגישה…');
  try {
    const r = await api('reschedule', { m: BOOT.manageToken, start: selSlot.start });
    setStatus('');
    showDone('✓', 'המועד עודכן!', 'יום ' + r.day + ' בשעה ' + r.time + ' · ' + r.location,
      (r.emailed ? 'מייל עם המועד החדש נשלח אליך. ' : '') + 'הלינק לניהול הפגישה נשאר אותו לינק.');
  } catch (err) {
    $('moveConfirmBtn').disabled = false;
    const msg = errText(err);
    if (msg.indexOf('אינו זמין') !== -1) loadSlots(msg);
    else setStatus(msg, true);
  }
});

$('cancelBtn').addEventListener('click', async () => {
  if (!confirm('לבטל את הפגישה?')) return;
  $('cancelBtn').disabled = true;
  setStatus('מבטל את הפגישה…');
  try {
    const r = await api('cancel', { m: BOOT.manageToken });
    setStatus('');
    showDone('✓', 'הפגישה בוטלה', 'הפגישה ביום ' + r.day + ' בשעה ' + r.time + ' בוטלה.',
      (r.emailed ? 'מייל על הביטול נשלח אליך.' : ''));
  } catch (err) {
    $('cancelBtn').disabled = false;
    setStatus(errText(err), true);
  }
});

// ---------- עלייה ----------

(async function start() {
  const query = new URLSearchParams(location.search);
  const parts = location.pathname.split('/').filter(p => p && p !== 'index.html');
  const manageToken = query.get('m');
  const key = parts.length > 1 ? parts[parts.length - 1] : query.get('b');

  show(null);
  setStatus('טוען…');
  try {
    if (manageToken) {
      BOOT.manageToken = manageToken;
      moving = true;
      const booking = await api('booking', { m: manageToken });
      setStatus('');
      renderManage(booking);
    } else if (key) {
      BOOT.key = key;
      const init = await api('init', { b: key });
      BOOT.building = init.building;
      $('subtitle').textContent = init.building.name + ' · פגישה של ' + init.slotMinutes + ' דקות';
      renderSites();
      days = init.days;
      renderDays(); show('picker');
      setStatus('');
    } else {
      const list = await api('buildings');
      setStatus('');
      renderChooser(list);
    }
  } catch (err) {
    setStatus(errText(err), true);
  }
})();
