// Hand in Pfote – Handy-App: Hilfsfunktionen (Formatierung, Symbole, Dialoge, Formulare)

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clone = (o) => JSON.parse(JSON.stringify(o ?? null));

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  cap: '<path d="M21.4 10.9a1 1 0 0 0 0-1.8l-8.6-3.9a2 2 0 0 0-1.6 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0z"/><path d="M22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  layers: '<path d="m12 2 9.5 5-9.5 5-9.5-5z"/><path d="m2.5 12 9.5 5 9.5-5"/><path d="m2.5 17 9.5 5 9.5-5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 17.5v-11"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 12.9 17 22l-5-3-5 3 1.5-9.1"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.8 9.8 0 0 1 6.7 2.7L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.8 9.8 0 0 1-6.7-2.7L3 16"/><path d="M8 16H3v5"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-9 5.7a2 2 0 0 1-2 0L2 7"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  edit: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  euro: '<path d="M4 10h12M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  paw: '<ellipse cx="12" cy="15.5" rx="4.6" ry="3.8"/><circle cx="6.2" cy="10.2" r="1.9"/><circle cx="9.6" cy="6.6" r="1.9"/><circle cx="14.4" cy="6.6" r="1.9"/><circle cx="17.8" cy="10.2" r="1.9"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
  sms: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
  hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  rechner: '<rect x="4" y="2" width="16" height="20" rx="2.5"/><path d="M8 6.5h8M8 11h.01M12 11h.01M16 11h.01M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  pc: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  dog: '<path d="M11.3 4.1C10.9 2.4 9.4 2 8 2 6.4 2 5 3.6 4.4 5 3.7 6.5 2 7.3 2 9c0 1.3 1 2 2.3 2H6l-.6 2.8A3.2 3.2 0 0 0 8.5 18H9"/><path d="M14 5.3c.5-2.1 2-3.3 4-3.3 1.6 0 3 1.6 3.6 3 .7 1.5 2.4 2.3 2.4 4 0 1.3-1 2-2.3 2H18l.6 2.8a3.2 3.2 0 0 1-3.1 4.2H15"/><path d="M8 14v.5M16 14v.5M11.3 17.5 12 18l.7-.5"/><path d="M9 18c0 2 1.3 3.5 3 3.5s3-1.5 3-3.5"/>',
};
export const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

export const LOGO = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3de6d6"/><stop offset=".55" stop-color="#6d7cf2"/><stop offset="1" stop-color="#b28eff"/></linearGradient></defs>
<rect width="40" height="40" rx="11" fill="url(#lg)"/><g fill="#fff"><ellipse cx="20" cy="24.4" rx="7" ry="5.8"/><circle cx="12" cy="16.8" r="2.9"/><circle cx="17" cy="12" r="2.9"/><circle cx="23" cy="12" r="2.9"/><circle cx="28" cy="16.8" r="2.9"/></g></svg>`;

// ---------- Datum ----------
export const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WTL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONK = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const pd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const heute = () => iso(new Date());
export const dd = (s) => { const d = pd(s); return d ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}` : ''; };
export const ddKurz = (s) => { const d = pd(s); return d ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.` : ''; };
export const ddWt = (s) => { const d = pd(s); return d ? `${WT[d.getDay()]}, ${dd(s)}` : ''; };
export const ddLang = (s) => { const d = pd(s); return d ? `${WTL[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]} ${d.getFullYear()}` : ''; };
export const addDays = (s, n) => { const d = pd(s); if (!d) return ''; d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => { const x = pd(a), y = pd(b); return x && y ? Math.round((y - x) / 864e5) : null; };
// wie im PC-Programm: Monatsende wird nicht überschritten (31.01. + 1 Monat = 28./29.02.)
export function addMonths(s, n) {
  const d = pd(s);
  if (!d) return '';
  const y = d.getFullYear(), m = d.getMonth() + n, day = d.getDate();
  const last = new Date(y, m + 1, 0).getDate();
  return iso(new Date(y, m, Math.min(day, last)));
}
export const range = (von, bis) => {
  if (!von) return '';
  if (!bis || bis === von) return dd(von);
  const a = pd(von), b = pd(bis);
  if (a.getFullYear() === b.getFullYear()) {
    if (a.getMonth() === b.getMonth()) return `${String(a.getDate()).padStart(2, '0')}.–${dd(bis)}`;
    return `${ddKurz(von)}–${dd(bis)}`;
  }
  return `${dd(von)}–${dd(bis)}`;
};
export const zeit = (stamp) => { const d = new Date(stamp); return isNaN(d) ? '' : d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };
export const stamp = (s) => { const d = new Date(s); return isNaN(d) ? '' : `${dd(iso(d))} ${zeit(s)}`; };
export function vorWann(s) {
  const d = new Date(s);
  if (isNaN(d)) return '';
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  if (min < 24 * 60 && iso(d) === heute()) return `heute ${zeit(s)}`;
  if (iso(d) === addDays(heute(), -1)) return `gestern ${zeit(s)}`;
  return stamp(s);
}

const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const eur = (v) => EUR.format(+v || 0);
export const num = (s) => { if (typeof s === 'number') return s; const t = String(s || '').replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); const v = parseFloat(t); return isNaN(v) ? 0 : v; };
export const groesse = (b) => b > 1 << 20 ? (b / (1 << 20)).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
export const initialen = (k) => ((k?.vorname || '').trim()[0] || '') + ((k?.nachname || '').trim()[0] || '') || '?';

// ---------- Meldungen ----------
export function toast(msg, art = '') {
  const box = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + art;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('weg'), art === 'bad' ? 7000 : 3600);
  setTimeout(() => t.remove(), art === 'bad' ? 7600 : 4200);
}

// ---------- Blatt von unten (Dialog) ----------
export function sheet({ title, body, foot = '', cls = '' }) {
  const root = document.getElementById('sheet-root');
  root.innerHTML = `<div class="sheet-bg" data-act="sheetZu"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-griff"></div><div class="sheet-h"><h2>${esc(title)}</h2><button class="ibtn" data-act="sheetZu" aria-label="Schließen">${ic('x')}</button></div>
    <div class="sheet-b">${body}</div>${foot ? `<div class="sheet-f">${foot}</div>` : ''}</div>`;
  document.body.classList.add('sheet-offen');
  requestAnimationFrame(() => root.querySelector('.sheet')?.classList.add('auf'));
}
export const sheetOffen = () => !!document.querySelector('#sheet-root .sheet');
export function closeSheet() {
  document.getElementById('sheet-root').innerHTML = '';
  document.body.classList.remove('sheet-offen');
}

export function confirmDlg(text, { ok = 'OK', danger = false, title = 'Bitte bestätigen' } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('confirm-root');
    root.innerHTML = `<div class="confirm-bg"><div class="confirm" role="alertdialog"><h2>${esc(title)}</h2><p>${esc(text)}</p>
      <div class="confirm-f"><button class="btn" data-c="0">Abbrechen</button><button class="btn ${danger ? 'danger' : 'primary'}" data-c="1">${esc(ok)}</button></div></div></div>`;
    root.onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; root.innerHTML = ''; root.onclick = null; resolve(b.dataset.c === '1'); };
  });
}

// ---------- Formularfelder (an einen Entwurf gebunden: data-b="pfad") ----------
export const fld = (label, inner, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${inner}</label>`;
export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
export function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks.at(-1)] = val;
}
export function inp(root, path, { type = 'text', ph = '', attrs = '', t = '' } = {}) {
  const v = getPath(root, path);
  const tt = t || (type === 'number' ? 'num' : '');
  const val = type === 'number' ? (v === 0 || v ? String(v) : '') : (v ?? '');
  const mode = type === 'number' ? 'inputmode="decimal"' : type === 'email' ? 'inputmode="email" autocapitalize="off"' : type === 'tel' ? 'inputmode="tel"' : '';
  return `<input type="${type === 'number' ? 'text' : type}" ${mode} data-b="${esc(path)}" ${tt ? `data-t="${tt}"` : ''} value="${esc(val)}" placeholder="${esc(ph)}" ${attrs}>`;
}
export function sel(root, path, opts, { attrs = '' } = {}) {
  const v = getPath(root, path) ?? '';
  return `<select data-b="${esc(path)}" ${attrs}>${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
export function area(root, path, { rows = 3, attrs = '' } = {}) {
  return `<textarea data-b="${esc(path)}" rows="${rows}" ${attrs}>${esc(getPath(root, path) ?? '')}</textarea>`;
}
export function sw(root, path, label, sub = '') {
  return `<label class="sw"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-b="${esc(path)}" data-t="bool" ${getPath(root, path) ? 'checked' : ''}><i></i></label>`;
}
export function readInput(el) {
  const t = el.dataset.t;
  if (el.type === 'checkbox' || t === 'bool') return el.checked;
  if (t === 'num') return el.value === '' ? 0 : num(el.value);
  if (t === 'int') return el.value === '' ? 0 : parseInt(el.value, 10) || 0;
  return el.value;
}
