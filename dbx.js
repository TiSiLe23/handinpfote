// Hand in Pfote – Handy-App: Verbindung zur Dropbox, Abgleich und Aufträge an den PC
//
// Die Handy-App liest die Datenbank, die das PC-Programm in die Dropbox schreibt.
// Sie ändert sie nie selbst: Jede Änderung wird als kleiner Auftrag in _Daten/Handy/Auftraege
// abgelegt. Das PC-Programm führt ihn aus und legt das Ergebnis in _Daten/Handy/Ergebnisse ab.

const LS = {
  get: (k, d = '') => { try { return localStorage.getItem('hip.' + k) ?? d; } catch { return d; } },
  set: (k, v) => { try { if (v === null || v === undefined) localStorage.removeItem('hip.' + k); else localStorage.setItem('hip.' + k, v); } catch { /* voll */ } },
  json: (k, d) => { try { return JSON.parse(localStorage.getItem('hip.' + k)) ?? d; } catch { return d; } },
  setJson: (k, v) => { try { localStorage.setItem('hip.' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
export { LS };

const API = () => LS.get('test.api') || 'https://api.dropboxapi.com';
const CONTENT = () => LS.get('test.content') || 'https://content.dropboxapi.com';
const AUTH = 'https://www.dropbox.com/oauth2/authorize';

export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
export const appKey = () => LS.get('appKey');
export const verbunden = () => !!(LS.get('refresh') || LS.get('access'));

export class DbxFehler extends Error {
  constructor(msg, tag = '', status = 0) { super(msg); this.tag = tag; this.status = status; }
}

// ---------- Anmeldung (OAuth mit PKCE, ohne Geheimnis im Programm) ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function zufall(n = 48) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a).slice(0, n); }

export async function anmelden(key) {
  key = (key || '').trim();
  if (!/^[a-z0-9]{8,30}$/i.test(key)) throw new Error('Der App-Schlüssel sieht nicht richtig aus (nur Buchstaben und Ziffern, z. B. „a1b2c3d4e5f6g7h“).');
  const verifier = zufall(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = zufall(16);
  LS.set('appKey', key); LS.set('pkce', verifier); LS.set('state', state);
  const q = new URLSearchParams({ client_id: key, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
    redirect_uri: redirectUri(), token_access_type: 'offline', state });
  location.href = `${AUTH}?${q}`;
}

// Rückkehr von Dropbox (…/?code=…&state=…)
export async function rueckkehr() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return null;
  history.replaceState(null, '', redirectUri() + (location.hash || ''));
  if (q.has('error')) {
    const t = q.get('error_description') || q.get('error');
    return { fehler: t === 'The user chose not to give your app access to their Dropbox account.' ? 'Der Zugriff wurde nicht erlaubt.' : `Dropbox meldet: ${t}` };
  }
  if (q.get('state') !== LS.get('state')) return { fehler: 'Die Anmeldung konnte nicht zugeordnet werden. Bitte noch einmal versuchen.' };
  const body = new URLSearchParams({ code: q.get('code'), grant_type: 'authorization_code', code_verifier: LS.get('pkce'), client_id: appKey(), redirect_uri: redirectUri() });
  const r = await fetch(`${API()}/oauth2/token`, { method: 'POST', body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { fehler: `Anmeldung fehlgeschlagen: ${j.error_description || j.error || r.status}` };
  speichereToken(j);
  if (j.refresh_token) LS.set('refresh', j.refresh_token);
  LS.set('pkce', null); LS.set('state', null);
  return { ok: true };
}

function speichereToken(j) {
  LS.set('access', j.access_token);
  LS.set('exp', String(Date.now() + ((j.expires_in || 14400) - 120) * 1000));
}

let erneuern = null;
async function token(neu = false) {
  if (!neu && LS.get('access') && +LS.get('exp', '0') > Date.now()) return LS.get('access');
  if (!LS.get('refresh')) {
    if (LS.get('access') && !neu) return LS.get('access');
    throw new DbxFehler('Die Verbindung zur Dropbox ist abgelaufen. Bitte unter „Mehr › Verbindung“ neu verbinden.', 'auth', 401);
  }
  if (!erneuern) {
    erneuern = (async () => {
      const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: LS.get('refresh'), client_id: appKey() });
      const r = await fetch(`${API()}/oauth2/token`, { method: 'POST', body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status === 400 || r.status === 401) { LS.set('refresh', null); LS.set('access', null); }
        throw new DbxFehler('Die Verbindung zur Dropbox ist abgelaufen. Bitte neu verbinden.', 'auth', r.status);
      }
      speichereToken(j);
      return j.access_token;
    })().finally(() => { erneuern = null; });
  }
  return erneuern;
}

export async function abmelden() {
  try { await rpc('auth/token/revoke', null); } catch { /* egal */ }
  for (const k of ['access', 'refresh', 'exp', 'cache', 'basis', 'pending', 'verlauf', 'handyMeldung']) LS.set(k, null);
}

// ---------- Aufrufe ----------
// Dropbox-API-Arg muss reines ASCII sein (Umlaute als \uXXXX)
const kopfJson = (o) => JSON.stringify(o).replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

async function fehlerAus(r) {
  let j = {};
  const t = await r.text().catch(() => '');
  try { j = JSON.parse(t); } catch { /* Text */ }
  const sum = j.error_summary || t || `Fehler ${r.status}`;
  if (r.status === 409) {
    if (/not_found/.test(sum)) return new DbxFehler('nicht gefunden', 'not_found', 409);
    if (/insufficient_space/.test(sum)) return new DbxFehler('In der Dropbox ist kein Platz mehr frei.', 'space', 409);
    return new DbxFehler(`Dropbox: ${sum}`, 'conflict', 409);
  }
  if (r.status === 401) return new DbxFehler('Die Verbindung zur Dropbox ist abgelaufen. Bitte neu verbinden.', 'auth', 401);
  if (r.status === 400 && /scope|missing_scope/.test(sum)) return new DbxFehler('In der Dropbox-App fehlen Berechtigungen (files.metadata.read, files.content.read, files.content.write). Bitte in der App-Konsole setzen und neu verbinden.', 'scope', 400);
  if (r.status === 429) return new DbxFehler('Die Dropbox bittet um eine kurze Pause. Gleich noch einmal versuchen.', 'rate', 429);
  return new DbxFehler(`Dropbox: ${sum}`.slice(0, 300), 'http', r.status);
}

async function mitToken(fn) {
  let tok = await token();
  let r;
  try { r = await fn(tok); } catch (e) { throw new DbxFehler('Keine Verbindung zum Internet.', 'offline', 0); }
  if (r.status === 401 && LS.get('refresh')) {
    tok = await token(true);
    try { r = await fn(tok); } catch (e) { throw new DbxFehler('Keine Verbindung zum Internet.', 'offline', 0); }
  }
  if (!r.ok) throw await fehlerAus(r);
  return r;
}

export async function rpc(endpoint, args) {
  const r = await mitToken((tok) => fetch(`${API()}/2/${endpoint}`, {
    method: 'POST', headers: { Authorization: `Bearer ${tok}`, ...(args === null ? {} : { 'Content-Type': 'application/json' }) },
    body: args === null ? undefined : JSON.stringify(args),
  }));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function herunterladen(pfad) {
  const r = await mitToken((tok) => fetch(`${CONTENT()}/2/files/download`, {
    method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Dropbox-API-Arg': kopfJson({ path: pfad }) },
  }));
  return r.blob();
}

export async function hochladen(pfad, daten, { ueberschreiben = false } = {}) {
  const r = await mitToken((tok) => fetch(`${CONTENT()}/2/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': kopfJson({ path: pfad, mode: ueberschreiben ? 'overwrite' : 'add', autorename: !ueberschreiben, mute: true }) },
    body: daten,
  }));
  return r.json();
}

export async function liste(pfad, { rekursiv = false } = {}) {
  let r = await rpc('files/list_folder', { path: pfad, recursive: rekursiv, include_deleted: false });
  const out = [...r.entries];
  while (r.has_more) { r = await rpc('files/list_folder/continue', { cursor: r.cursor }); out.push(...r.entries); }
  return out;
}

export async function metadaten(pfad) {
  try { return await rpc('files/get_metadata', { path: pfad }); } catch (e) { if (e.tag === 'not_found') return null; throw e; }
}

export async function loeschen(pfad) {
  try { await rpc('files/delete_v2', { path: pfad }); return true; } catch (e) { if (e.tag === 'not_found') return false; throw e; }
}

const linkCache = new Map();
export async function tempLink(pfad) {
  const c = linkCache.get(pfad);
  if (c && c.bis > Date.now()) return c.link;
  const r = await rpc('files/get_temporary_link', { path: pfad });
  linkCache.set(pfad, { link: r.link, bis: Date.now() + 3.5 * 3600 * 1000 });
  return r.link;
}

// ---------- Ablage in der Dropbox ----------
export const basis = () => LS.get('basis');
export const basisBekannt = () => LS.get('basis', null) !== null;
export const voll = (rel) => `${basis()}/${String(rel || '').replace(/^\/+/, '')}`.replace(/\/+$/, '');
const DB_REL = '_Daten/handinpfote.json';

// Datenordner suchen (App-Ordner direkt oder irgendwo in der Dropbox)
export async function basisSuchen() {
  for (const b of [basis(), '', '/Hand in Pfote']) {
    if (await metadaten(`${b}/${DB_REL}`)) { LS.set('basis', b); return b; }
  }
  try {
    const r = await rpc('files/search_v2', { query: 'handinpfote.json', options: { filename_only: true, max_results: 50 } });
    const treffer = (r.matches || []).map((m) => m.metadata?.metadata?.path_display || '').filter((p) => /\/_Daten\/handinpfote\.json$/i.test(p) && !/sicherung/i.test(p));
    treffer.sort((a, b) => a.length - b.length);
    if (treffer[0]) { const b = treffer[0].replace(/\/_Daten\/handinpfote\.json$/i, ''); LS.set('basis', b); return b; }
  } catch { /* Suche nicht möglich */ }
  return null;
}

// ---------- Aufträge ----------
const DBNAME = 'hip-handy';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DBNAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ausgang', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbAlle() {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction('ausgang').objectStore('ausgang').getAll(); t.onsuccess = () => res(t.result.sort((a, b) => a.id.localeCompare(b.id))); t.onerror = () => rej(t.error); });
}
async function idbPut(x) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('ausgang', 'readwrite'); t.objectStore('ausgang').put(x); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function idbDel(id) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('ausgang', 'readwrite'); t.objectStore('ausgang').delete(id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }

export function neueAuftragsId() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}-${zufall(6).replace(/[-_]/g, 'x').toLowerCase()}`;
}

// Auftrag annehmen: erst im Handy speichern (geht auch ohne Netz), dann übertragen
export async function auftrag(fn, args, text, dateien = [], id = neueAuftragsId()) {
  await idbPut({ id, fn, args, text, zeit: new Date().toISOString(), dateien });
  ausgangAnzahl = (await idbAlle()).length;
  melde();
  ausgangSenden();
  return id;
}

export let ausgang = [];
let ausgangAnzahl = 0;
let sendetGerade = null;
export const pending = () => LS.json('pending', []);
export const verlauf = () => LS.json('verlauf', []);

export function ausgangSenden() {
  if (!sendetGerade) sendetGerade = (async () => {
    try {
      for (const a of await idbAlle()) {
        if (!basisBekannt()) break;
        for (const d of a.dateien || []) {
          if (d.hoch) continue;
          await hochladen(voll(d.pfad), d.blob, { ueberschreiben: true });
          d.hoch = true; d.blob = null;
          await idbPut(a);
        }
        const json = JSON.stringify({ id: a.id, fn: a.fn, args: a.args, zeit: a.zeit, text: a.text, geraet: 'Handy' }, null, 1);
        await hochladen(voll(`_Daten/Handy/Auftraege/${a.id}.json`), new Blob([json], { type: 'application/json' }), { ueberschreiben: true });
        const p = pending();
        p.push({ id: a.id, fn: a.fn, args: a.args, text: a.text, zeit: a.zeit, gesendet: new Date().toISOString() });
        LS.setJson('pending', p);
        await idbDel(a.id);
        melde();
      }
      ausgang = await idbAlle();
      zustand.ausgangFehler = '';
    } catch (e) {
      ausgang = await idbAlle().catch(() => []);
      zustand.ausgangFehler = e.tag === 'offline' ? 'Kein Netz – wird übertragen, sobald das Handy wieder online ist.' : e.message;
    } finally {
      sendetGerade = null;
      ausgangAnzahl = ausgang.length;
      melde();
    }
  })();
  return sendetGerade;
}

export async function auftragZurueckziehen(id) {
  const imAusgang = (await idbAlle()).find((a) => a.id === id);
  if (imAusgang) { await idbDel(id); ausgang = await idbAlle(); melde(); return true; }
  const weg = await loeschen(voll(`_Daten/Handy/Auftraege/${id}.json`));
  if (!weg) return false; // PC hat ihn schon übernommen
  LS.setJson('pending', pending().filter((p) => p.id !== id));
  melde();
  return true;
}

// ---------- Abgleich ----------
export const zustand = { S: null, rev: '', stand: '', pc: null, laeuft: false, fehler: '', ausgangFehler: '', basisFehlt: false };
const hoerer = new Set();
export const beobachten = (fn) => hoerer.add(fn);
let meldeTimer = 0;
function melde(ereignis) { clearTimeout(meldeTimer); meldeTimer = setTimeout(() => hoerer.forEach((f) => f(ereignis)), 30); }

export function ausCache() {
  const c = LS.json('cache', null);
  if (c?.S) Object.assign(zustand, { S: c.S, rev: c.rev, stand: c.stand, pc: c.pc || null });
  idbAlle().then((a) => { ausgang = a; ausgangAnzahl = a.length; melde(); }).catch(() => {});
  return !!c?.S;
}

let letzterAbgleich = 0;
export async function abgleichen({ leise = false } = {}) {
  if (zustand.laeuft) return zustand.laeuftPromise;
  zustand.laeuft = true;
  melde();
  zustand.laeuftPromise = (async () => {
    const meldungen = [];
    try {
      if (!basisBekannt()) {
        const b = await basisSuchen();
        if (b === null) { zustand.basisFehlt = true; zustand.fehler = ''; return meldungen; }
      }
      zustand.basisFehlt = false;
      await ausgangSenden();
      const m = await metadaten(voll(DB_REL));
      if (!m) {
        const b = await basisSuchen();
        if (b === null) { zustand.basisFehlt = true; return meldungen; }
      } else if (m.rev !== zustand.rev || !zustand.S) {
        const blob = await herunterladen(voll(DB_REL));
        const S = JSON.parse(await blob.text());
        Object.assign(zustand, { S, rev: m.rev });
      }
      // Lebenszeichen des PCs
      try { zustand.pc = JSON.parse(await (await herunterladen(voll('_Daten/Handy/pc.json'))).text()); } catch (e) { if (e.tag !== 'not_found') throw e; zustand.pc = null; }
      // Ergebnisse der Aufträge
      meldungen.push(...await ergebnisseHolen());
      await handyMelden();
      zustand.stand = new Date().toISOString();
      zustand.fehler = '';
      if (!LS.setJson('cache', { S: zustand.S, rev: zustand.rev, stand: zustand.stand, pc: zustand.pc })) LS.set('cache', null);
      letzterAbgleich = Date.now();
    } catch (e) {
      zustand.fehler = e.message;
      if (!leise) throw e;
    } finally {
      zustand.laeuft = false;
      melde('abgleich');
    }
    return meldungen;
  })();
  return zustand.laeuftPromise;
}
export const seitAbgleich = () => Date.now() - letzterAbgleich;

async function ergebnisseHolen() {
  let eintraege;
  try { eintraege = await liste(voll('_Daten/Handy/Ergebnisse')); } catch (e) { if (e.tag === 'not_found') return []; throw e; }
  const offen = pending();
  const ids = new Set(offen.map((p) => p.id));
  const out = [];
  for (const f of eintraege.filter((x) => x['.tag'] === 'file' && /\.json$/i.test(x.name))) {
    const id = f.name.replace(/\.json$/i, '');
    let e;
    try { e = JSON.parse(await (await herunterladen(f.path_lower)).text()); } catch { continue; }
    if (ids.has(id) || !verlauf().some((v) => v.id === id)) {
      const v = verlauf();
      v.unshift({ id, text: e.text || offen.find((p) => p.id === id)?.text || '', ok: !!e.ok, fehler: e.fehler || '', info: e.info || '', erledigt: e.erledigt });
      LS.setJson('verlauf', v.slice(0, 40));
      out.push(e);
    }
    ids.delete(id);
    LS.setJson('pending', pending().filter((p) => p.id !== id));
    await loeschen(f.path_lower).catch(() => {});
  }
  return out;
}

// Das PC-Programm zeigt an, wann das Handy zuletzt verbunden war (höchstens einmal am Tag schreiben)
async function handyMelden() {
  const zuletzt = LS.get('handyMeldung');
  if (zuletzt && Date.now() - +zuletzt < 20 * 3600 * 1000) return;
  const json = JSON.stringify({ zeit: new Date().toISOString(), geraet: navigator.userAgent.replace(/^.*?\((.*?)\).*$/, '$1').slice(0, 80) });
  await hochladen(voll('_Daten/Handy/handy.json'), new Blob([json], { type: 'application/json' }), { ueberschreiben: true });
  LS.set('handyMeldung', String(Date.now()));
}

export async function lokaleDatenLoeschen() {
  for (const k of ['cache', 'verlauf']) LS.set(k, null);
  Object.assign(zustand, { S: null, rev: '', stand: '', pc: null });
  melde();
}
