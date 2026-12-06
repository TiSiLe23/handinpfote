// Hand in Pfote – Handy-App
// Übersicht, Kalender, Kunden, Posteingang und alles Weitere – für kleine Bildschirme.
// Daten kommen aus der Dropbox (PC-Programm), Änderungen gehen als Aufträge an den PC.
import {
  esc, clone, ic, LOGO, WT, WTL, MON, MONK, pd, iso, heute, dd, ddKurz, ddWt, ddLang, addDays, addMonths, daysBetween, range, zeit, stamp, vorWann,
  eur, num, groesse, initialen, toast, sheet, sheetOffen, closeSheet, confirmDlg, fld, getPath, setPath, inp, sel, area, sw, readInput,
} from './lib.js';
import * as X from './dbx.js';

const VERSION = '1.4.0';
// Ausfüllbare Formulare (legt der PC im Ordner „Vorlagen“ ab)
const FORMULARE = {
  orientierung: { rel: 'Vorlagen/Anmeldung Orientierungsseminar Hand in Pfote.pdf', titel: 'Anmeldung zum Orientierungsseminar', kurz: 'Orientierungsseminar', ab: '1.5',
    info: 'Vor der Ausbildung besuchen die Teams das Orientierungsseminar. Kommt die Anmeldung ausgefüllt zurück, liest der Posteingang Termin, Halter- und Hundedaten, die geplante Ausbildung und die Einwilligungen aus.' },
  anmeldung: { rel: 'Vorlagen/Anmeldeformular Hand in Pfote.pdf', titel: 'Anmeldeformular (Ausbildungsvertrag)', kurz: 'Anmeldeformular', ab: '1.2',
    info: 'Die Interessentin füllt die PDF am Computer oder Handy aus und schickt sie zurück. Der Posteingang liest dann alle Angaben aus – auch Zahlungsart, Wunschtermine und Einwilligungen.' },
};
// Orientierungsseminar – Voraussetzung für die Ausbildung
const OS_STATUS = [['', '– keins –'], ['angemeldet', 'angemeldet'], ['teilgenommen', 'teilgenommen'], ['abgesagt', 'abgesagt']];
const osVon = (k) => k?.orientierung || {};
const osOk = (k) => osVon(k).status === 'teilgenommen';
const osReVon = (kid) => (kid ? (S.rechnungen || []).find((r) => r.kundeId === kid && r.art === 'orientierung' && r.status !== 'storniert') : null);
function osChip(k) {
  const o = osVon(k);
  if (o.status === 'teilgenommen') return `<span class="chip ok">teilgenommen${o.termin ? ` · ${dd(o.termin)}` : ''}</span>`;
  if (o.status === 'abgesagt') return '<span class="chip grau">abgesagt</span>';
  if (o.status === 'angemeldet') return `<span class="chip ${o.termin && o.termin < heute() ? 'warn' : 'lila'}">angemeldet${o.termin ? ` · ${dd(o.termin)}` : ''}</span>`;
  return '';
}
const AUS_FARBE = { besuch: '#46e0d0', schul: '#a98bff', therapie: '#ff9bd2' };
const STATUS_AN = { angemeldet: 'angemeldet', bestanden: 'bestanden', teilweise_zert: 'teilweise bestanden mit Zertifikat', teilweise: 'teilweise bestanden ohne Zertifikat', nicht_bestanden: 'nicht bestanden', abgemeldet: 'abgemeldet' };
const istTeilweise = (st) => st === 'teilweise_zert' || st === 'teilweise';
const mitDatum = (st) => st === 'bestanden' || istTeilweise(st);
const wdhBis = (an) => (istTeilweise(an.status) && an.bestanden ? addMonths(an.bestanden, 12) : '');
function dauerText(monate) {
  const m = monate || 24;
  if (m % 12) return `${m} Monate`;
  return { 1: 'ein Jahr', 2: 'zwei Jahre', 3: 'drei Jahre' }[m / 12] || `${m / 12} Jahre`;
}
const TERMINARTEN = ['Orientierungsseminar', 'Teameinschätzung', 'Videotag (Rezertifizierung)', 'Einzeltraining', 'Veranstaltung', 'Sonstiges'];

let S = null; // Ansicht: Daten vom PC + eigene Änderungen, die noch unterwegs sind
const ui = {
  kSuche: '', kFilter: 'alle', eFilter: 'neu', reFilter: 'offen', rzFilter: '90', vFilter: 'offen', kursJahr: 0,
  kalMonat: heute().slice(0, 7), kalTag: '', d: {}, pe: {}, analyse: {}, dateien: {}, foto: null, sheetFn: null, renderOffen: false, scroll: {},
};
const $ = (s, r = document) => r.querySelector(s);

// ---------- Datenzugriff ----------
const byId = (list, id) => (list || []).find((x) => x.id === id);
const kunde = (id) => byId(S?.kunden, id);
const kurs = (id) => byId(S?.kurse, id);
const aus = (id) => byId(S?.ausbildungen, id);
const rechnung = (id) => byId(S?.rechnungen, id);
const kName = (k) => k ? `${k.vorname || ''} ${k.nachname || ''}`.trim() || '(ohne Namen)' : '–';
const kNameSort = (k) => `${k.nachname || ''} ${k.vorname || ''}`.toLowerCase();
const anOf = (kid) => (S.anmeldungen || []).filter((a) => a.kundeId === kid);
const anIm = (kid) => (S.anmeldungen || []).filter((a) => a.kursId === kid);
const aktiv = (a) => a.status !== 'abgemeldet';
const wartet = (o) => o?._p ? `<span class="chip warte">${ic('hourglass', 12)}${o._p === 'ausgang' ? 'wird übertragen' : 'wartet auf PC'}</span>` : '';

function zeitraum(k, a) {
  const want = a ? new Set(a.module) : null;
  let von = '', bis = '';
  for (const m of k?.module || []) {
    if (want && !want.has(m.nr)) continue;
    if (m.von && (!von || m.von < von)) von = m.von;
    const e = m.bis || m.von;
    if (e && e > bis) bis = e;
  }
  if (k?.pruefung && k.pruefung > bis) bis = k.pruefung;
  return { von, bis };
}
function kursStatus(k) {
  const { von, bis } = zeitraum(k);
  const t = heute();
  if (!von) return 'offen';
  if (t < von) return 'geplant';
  if (bis && t > bis) return 'abgeschlossen';
  return 'läuft';
}
function belegung(k) {
  const out = {};
  for (const a of S.ausbildungen || []) out[a.id] = 0;
  for (const an of anIm(k.id)) if (aktiv(an)) out[an.ausbildungId] = (out[an.ausbildungId] || 0) + 1;
  return out;
}
function jahre() {
  const s = new Set((S.kurse || []).map((k) => +k.jahr));
  const y = new Date().getFullYear(); s.add(y); s.add(y + 1);
  return [...s].sort();
}
function vorschlagKurs(ausId) {
  const a = aus(ausId);
  const t = heute();
  const kand = (S.kurse || []).map((k) => ({ k, von: zeitraum(k, a).von })).filter((x) => x.von && x.von >= t).sort((x, y) => x.von.localeCompare(y.von));
  for (const { k } of kand) if (!a || (belegung(k)[ausId] || 0) < (a.maxTN || 99)) return k.id;
  return kand[0]?.k.id || '';
}
function preisFuer(a, jahr, zahlung = '') {
  let best = null, ab = -1;
  for (const p of a?.preise || []) if (p.ab <= jahr && p.ab > ab) { best = p; ab = p.ab; }
  if (ab < 0 && a?.preise?.length) best = a.preise[0];
  if (!best) return 0;
  return zahlung === 'raten' && best.raten > 0 ? best.raten : best.betrag;
}
const EW_OPTS = [['', '– keine Angabe –'], ['ja', 'willigt ein'], ['nein', 'willigt nicht ein']];
const ZAHL_OPTS = [['', '– keine Angabe –'], ['einmal', 'Einmalzahlung'], ['raten', 'Ratenzahlung']];
function zahlText(an) {
  if (an.zahlung === 'einmal') return 'Einmalzahlung';
  if (an.zahlung !== 'raten') return '';
  const t = [an.ratenAnzahl ? `${an.ratenAnzahl} × ${an.ratenBetrag ? eur(an.ratenBetrag) : 'Rate'}` : an.ratenBetrag ? `à ${eur(an.ratenBetrag)}` : '', an.ratenAb ? `ab ${dd(an.ratenAb)}` : ''].filter(Boolean).join(' ');
  return 'Ratenzahlung' + (t ? ` · ${t}` : '');
}
function ewChips(k) {
  const e = k.einwilligungen || {};
  if (!e.info && !e.whatsapp && !e.bilder && !e.unkenntlich) return '';
  const c = (l, v) => `<span class="chip ${v === 'ja' ? 'ok' : v === 'nein' ? 'bad' : ''}">${l} ${v === 'ja' ? '✓' : v === 'nein' ? '✗' : '?'}</span>`;
  return `<span class="chips">${c('E-Mail-Infos', e.info)}${c('WhatsApp', e.whatsapp)}${c('Bilder', e.bilder)}${e.unkenntlich ? '<span class="chip warte">unkenntlich</span>' : ''}</span>`;
}
// Anmeldungs-Angaben laut Formular (für Aufträge an den PC)
const zahlArgs = (d) => (d.zahlung ? { zahlung: d.zahlung, ratenAnzahl: d.zahlung === 'raten' ? +d.ratenAnzahl || 0 : 0, ratenBetrag: d.zahlung === 'raten' ? +d.ratenBetrag || 0 : 0, ratenAb: d.zahlung === 'raten' ? d.ratenAb || '' : '' } : {});
function rezertFaellig(an) {
  if (an.status !== 'bestanden' || !an.bestanden) return '';
  const a = aus(an.ausbildungId);
  let basis = an.bestanden;
  for (const r of S.rezerts || []) if (r.anmeldungId === an.id && r.datum > basis) basis = r.datum;
  return addMonths(basis, a?.rezertMonate > 0 ? a.rezertMonate : 24);
}
const rezertDue = (anId) => S.rezertFaellig?.[anId] || '';
const letzteRezert = (anId) => (S.rezerts || []).filter((r) => r.anmeldungId === anId).sort((a, b) => b.datum.localeCompare(a.datum))[0];
const offeneRe = () => (S.rechnungen || []).filter((r) => r.art !== 'storno' && r.nr && ['versendet', 'erstellt', 'freigabe', 'geplant'].includes(r.status));
const freigabeJobs = () => (S.mails || []).filter((j) => j.status === 'freigabe' || j.status === 'fehler');
const ohneRechnung = () => (S.anmeldungen || []).filter((a) => aktiv(a) && a.status !== 'nicht_bestanden' && !a._reP && !(rechnung(a.rechnungId) && rechnung(a.rechnungId).status !== 'storniert'));

function anStatusChip(an) {
  const k = kurs(an.kursId);
  if (an.status === 'bestanden') return `<span class="chip ok">zertifiziert</span>`;
  if (an.status === 'nicht_bestanden') return `<span class="chip bad">nicht bestanden</span>`;
  if (an.status === 'abgemeldet') return `<span class="chip grau">abgemeldet</span>`;
  if (istTeilweise(an.status)) return `<span class="chip ${wdhBis(an) && wdhBis(an) < heute() ? 'bad' : 'warn'}">teilweise · ${an.status === 'teilweise_zert' ? 'mit' : 'ohne'} Zertifikat</span>`;
  const st = k ? kursStatus(k) : '';
  if (st === 'läuft') return `<span class="chip lila"><i></i>in Ausbildung</span>`;
  if (st === 'abgeschlossen') return `<span class="chip warn">Ergebnis offen</span>`;
  return `<span class="chip">angemeldet</span>`;
}
function reChip(r) {
  if (!r) return '<span class="chip grau">keine Rechnung</span>';
  if (r._p) return wartet(r);
  if (r.art === 'storno') return `<span class="chip pink">Storno</span>`;
  switch (r.status) {
    case 'geplant': return r.nr ? `<span class="chip lila"><i></i>wird gesendet</span>` : `<span class="chip lila">vorgemerkt ${ddKurz(r.versandAm)}</span>`;
    case 'freigabe': return `<span class="chip warn">zur Freigabe</span>`;
    case 'erstellt': return `<span class="chip">erstellt</span>`;
    case 'versendet': return r.faellig && r.faellig < heute() ? `<span class="chip bad">überfällig</span>` : `<span class="chip lila">offen</span>`;
    case 'bezahlt': return `<span class="chip ok">bezahlt</span>`;
    case 'storniert': return `<span class="chip grau">storniert</span>`;
  }
  return `<span class="chip">${esc(r.status)}</span>`;
}
function jobChip(j) {
  if (!j) return '';
  if (j._p) return wartet(j);
  switch (j.status) {
    case 'geplant': return j.faellig > heute() ? `<span class="chip lila">geplant ${ddKurz(j.faellig)}</span>` : `<span class="chip lila"><i></i>wird gesendet</span>`;
    case 'senden': return `<span class="chip lila"><i></i>wird gesendet</span>`;
    case 'freigabe': return `<span class="chip warn">zur Freigabe</span>`;
    case 'gesendet': return `<span class="chip ok">gesendet ${ddKurz(j.gesendet?.slice(0, 10))}</span>`;
    case 'fehler': return `<span class="chip bad">Fehler</span>`;
    case 'verworfen': return `<span class="chip grau">verworfen</span>`;
  }
  return '';
}
const artLabel = (a) => ({ rechnung: 'Rechnung', rezert: 'Rezertifizierung', test: 'Test' }[a] || a);

function events() {
  const ev = [];
  for (const k of S.kurse || []) {
    for (const m of k.module || []) ev.push({ von: m.von, bis: m.bis || m.von, titel: `Modul ${m.nr} · ${k.name}`, art: 'modul', c: '#3de6d6', go: `#/kurs/${k.id}`, ort: k.ort });
    if (k.pruefung) ev.push({ von: k.pruefung, bis: k.pruefung, titel: `Prüfung · ${k.name}`, art: 'pruefung', c: '#b28eff', go: `#/kurs/${k.id}`, ort: k.ort });
  }
  for (const t of S.termine || []) ev.push({ von: t.datum, bis: t.bisDatum || t.datum, titel: t.titel, art: 'termin', c: '#ff9bd2', termin: t, ort: t.ort, zeit: t.von ? `${t.von}${t.bis ? '–' + t.bis : ''} Uhr` : '' });
  for (const an of S.anmeldungen || []) {
    const due = rezertDue(an.id);
    const k = kunde(an.kundeId);
    if (due && k) ev.push({ von: due, bis: due, titel: `Rezertifizierung ${kName(k)}${k.hund?.name ? ' mit ' + k.hund.name : ''}`, art: 'rezert', c: '#ffc861', go: `#/kunde/${k.id}` });
  }
  return ev.filter((e) => e.von).sort((a, b) => a.von.localeCompare(b.von) || a.titel.localeCompare(b.titel));
}

// ---------- Eigene Änderungen über die Daten legen, bis der PC sie ausgeführt hat ----------
function ansicht() {
  const basis = X.zustand.S;
  if (!basis) return null;
  const s = clone(basis);
  for (const k of ['ausbildungen', 'kurse', 'kunden', 'anmeldungen', 'rechnungen', 'rezerts', 'termine', 'eingang', 'mails']) s[k] = s[k] || [];
  S = s;
  const liste = [...X.pending().map((a) => [a, 'pc']), ...X.ausgang.map((a) => [a, 'ausgang'])];
  for (const [a, wo] of liste) { try { anwenden(s, a, wo); } catch { /* nicht darstellbar */ } }
  s.rezertFaellig = {};
  for (const an of s.anmeldungen) { const f = rezertFaellig(an); if (f) s.rezertFaellig[an.id] = f; }
  return s;
}
function anwenden(s, a, wo) {
  const P = { _p: wo };
  const g = a.args || {};
  const neuerKunde = (k) => { const nk = { hund: {}, ...clone(k), id: 'p:' + a.id, nr: 'neu', ...P }; s.kunden.push(nk); return nk; };
  const neueAnmeldung = (kid, x) => s.anmeldungen.push({ status: 'angemeldet', ...x, id: 'p:' + a.id, kundeId: kid, ...P, _reP: !!g.rechnung });
  switch (a.fn) {
    case 'handyKunde': {
      let k = g.kunde?.id ? byId(s.kunden, g.kunde.id) : null;
      if (k) Object.assign(k, clone(g.kunde), P); else k = neuerKunde(g.kunde);
      if (g.ausbildungId) neueAnmeldung(k.id, { ausbildungId: g.ausbildungId, kursId: g.kursId, zahlung: g.zahlung || '', ratenAnzahl: g.ratenAnzahl || 0, ratenBetrag: g.ratenBetrag || 0, ratenAb: g.ratenAb || '' });
      break;
    }
    case 'save':
      if (g.kind === 'kunde') { const k = byId(s.kunden, g.obj.id); if (k) Object.assign(k, clone(g.obj), P); }
      if (g.kind === 'termin') { const i = s.termine.findIndex((t) => t.id === g.obj.id); if (i >= 0) s.termine[i] = { ...clone(g.obj), ...P }; else s.termine.push({ ...clone(g.obj), id: 'p:' + a.id, ...P }); }
      break;
    case 'del': if (g.kind === 'termin') s.termine = s.termine.filter((t) => t.id !== g.id); break;
    case 'handyAnmeldung': {
      const x = g.anmeldung;
      const o = x.id ? byId(s.anmeldungen, x.id) : null;
      if (o) Object.assign(o, clone(x), P, g.rechnung ? { _reP: true } : {}); else neueAnmeldung(x.kundeId, x);
      break;
    }
    case 'handyPruefung':
      for (const id of g.anmeldungIds || []) { const o = byId(s.anmeldungen, id); if (o) Object.assign(o, { status: g.status, bestanden: mitDatum(g.status) ? g.datum : '' }, istTeilweise(g.status) && g.wdhNotiz ? { wdhNotiz: g.wdhNotiz } : {}, P); }
      break;
    case 'handyVertrag': {
      s.eingang.push({ id: 'p:' + a.id, quelle: 'handy', status: g.uebernehmen ? 'uebernommen' : 'neu', empfangen: a.zeit, betreff: g.betreff || 'Vertrag vom Handy', dateien: g.dateien || [], ...P });
      if (g.uebernehmen) {
        let k = g.kundeId ? byId(s.kunden, g.kundeId) : null;
        if (k) Object.assign(k, P); else k = neuerKunde(g.kunde);
        if (g.ausbildungId) neueAnmeldung(k.id, { ausbildungId: g.ausbildungId, kursId: g.kursId });
      }
      break;
    }
    case 'eingangUebernehmen': {
      const e = byId(s.eingang, g.id);
      if (e) Object.assign(e, { status: 'uebernommen' }, P);
      let k = g.kundeId ? byId(s.kunden, g.kundeId) : null;
      if (k) Object.assign(k, g.kunde?.vorname || g.kunde?.nachname ? clone(g.kunde) : {}, { id: k.id }, P); else k = neuerKunde(g.kunde);
      if (g.ausbildungId) neueAnmeldung(k.id, { ausbildungId: g.ausbildungId, kursId: g.kursId, zahlung: g.zahlung || '', ratenAnzahl: g.ratenAnzahl || 0, ratenBetrag: g.ratenBetrag || 0, ratenAb: g.ratenAb || '', wunschtermine: g.wunschtermine || '' });
      break;
    }
    case 'eingangIgnorieren': { const e = byId(s.eingang, g.id); if (e) Object.assign(e, { status: g.zurueck ? 'neu' : 'ignoriert' }, P); break; }
    case 'rechnungErstellen': { const o = byId(s.anmeldungen, g.anmeldungId); if (o) Object.assign(o, { _reP: true }); break; }
    case 'rechnungStatus': {
      const r = byId(s.rechnungen, g.id);
      if (r) Object.assign(r, g.status === 'bezahlt' ? { status: 'bezahlt', bezahlt: g.datum } : { status: r.versendet ? 'versendet' : 'erstellt', bezahlt: '' }, P);
      break;
    }
    case 'rechnungSenden': { const r = byId(s.rechnungen, g.id); if (r) Object.assign(r, P); break; }
    case 'rechnungStorno': { const r = byId(s.rechnungen, g.id); if (r) Object.assign(r, { status: 'storniert' }, P); break; }
    case 'rechnungVerwerfen': s.rechnungen = s.rechnungen.filter((r) => r.id !== g.id); break;
    case 'rezertErledigt': s.rezerts.push({ id: 'p:' + a.id, anmeldungId: g.anmeldungId, datum: g.datum, art: g.art, notiz: g.notiz, ...P }); break;
    case 'rezertErinnern': { const o = byId(s.anmeldungen, g.anmeldungId); if (o) o._erinnertP = wo; break; }
    case 'mailFreigeben': case 'mailErneut': { const j = byId(s.mails, g.id); if (j) Object.assign(j, { status: 'senden' }, P); break; }
    case 'mailVerwerfen': { const j = byId(s.mails, g.id); if (j) Object.assign(j, { status: 'verworfen' }, P); break; }
  }
}
const ohneMarken = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith('_') ? undefined : v)));

async function senden(fn, args, text, dateien = [], id) {
  await X.auftrag(fn, args, text, dateien, id);
  S = ansicht();
  render();
  for (const t of [25, 70, 130]) setTimeout(() => sync(false), t * 1000);
}

// ---------- Rahmen ----------
const NAV = [['start', 'Übersicht', 'home'], ['kalender', 'Kalender', 'cal'], ['kunden', 'Kunden', 'users'], ['eingang', 'Eingang', 'inbox'], ['mehr', 'Mehr', 'more']];
const GRUPPE = { kunde: 'kunden', foto: 'eingang', pe: 'eingang' };
const TITEL = { start: 'Übersicht', kalender: 'Kalender', kunden: 'Kunden', kunde: 'Kunde', eingang: 'Posteingang', pe: 'Vertrag', foto: 'Vertrag fotografieren', mehr: 'Mehr',
  rechnungen: 'Rechnungen', rechnung: 'Rechnung', rezert: 'Rezertifizierung', kurse: 'Kurse', kurs: 'Kurs', ausbildungen: 'Ausbildungen', versand: 'E-Mail-Versand',
  auftraege: 'Änderungen', verbindung: 'Verbindung', datei: 'Datei', einrichten: 'Einrichten', formular: 'Formulare', pruefung: 'Prüfung' };
const ZURUECK = { kunde: '#/kunden', pe: '#/eingang', foto: '#/eingang', rechnungen: '#/mehr', rechnung: '#/rechnungen', rezert: '#/mehr', kurse: '#/mehr', kurs: '#/kurse',
  ausbildungen: '#/mehr', versand: '#/mehr', auftraege: '#/mehr', verbindung: '#/mehr', formular: '#/mehr', pruefung: '#/mehr' };

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, ...rest] = h.split('/');
  return { p: p || 'start', id: decodeURIComponent(rest.join('/') || '') };
}

function kopf(r) {
  const z = X.zustand;
  const back = r.p === 'datei' || (r.p === 'formular' && r.id) ? 'javascript:history.back()' : ZURUECK[r.p];
  const syncTxt = z.laeuft ? 'gleicht ab …' : z.fehler ? 'nicht aktuell' : z.stand ? `Stand ${zeit(z.stand)}` : '';
  return `${back ? `<a class="ibtn zurueck" href="${back}" aria-label="Zurück">${ic('left', 22)}</a>` : `<a class="marke" href="#/" aria-label="Übersicht">${LOGO}</a>`}
    <div class="kopf-t"><b>${esc(TITEL[r.p] || 'Hand in Pfote')}</b><small>${r.p === 'start' ? 'Hand in Pfote · Kursverwaltung' : esc(syncTxt)}</small></div>
    ${X.verbunden() ? `<button class="ibtn sync ${z.laeuft ? 'dreht' : ''} ${z.fehler ? 'bad' : ''}" data-act="sync" aria-label="Jetzt abgleichen" title="${esc(z.fehler || syncTxt)}">${ic('refresh', 20)}</button>` : ''}`;
}

function nav(r) {
  const g = GRUPPE[r.p] || (NAV.some(([k]) => k === r.p) ? r.p : 'mehr');
  const neu = S ? S.eingang.filter((e) => e.status === 'neu').length : 0;
  const mehrBadge = S ? freigabeJobs().length + X.ausgang.length : 0;
  return NAV.map(([k, l, i]) => {
    const b = k === 'eingang' ? neu : k === 'mehr' ? mehrBadge : 0;
    return `<a href="#/${k === 'start' ? '' : k}" class="${g === k ? 'on' : ''}" ${g === k ? 'aria-current="page"' : ''}>${ic(i, 23)}${b ? `<em>${b}</em>` : ''}<span>${l}</span></a>`;
  }).join('');
}

const after = [];
function render() {
  const r = route();
  if (!X.verbunden() && r.p !== 'einrichten') { location.replace('#/einrichten'); return; }
  // Während getippt wird oder ein Blatt offen ist, nicht neu aufbauen
  const fokus = document.activeElement;
  if ((fokus && fokus.closest('#main') && /INPUT|TEXTAREA|SELECT/.test(fokus.tagName) && ui.letzteSeite === r.p + r.id)) { ui.renderOffen = true; renderKopf(r); return; }
  ui.renderOffen = false;
  renderKopf(r);
  const main = $('#main');
  const key = r.p + '/' + r.id;
  if (ui.letzteSeite && ui.letzteSeite !== key) ui.scroll[ui.letzteSeite] = window.scrollY;
  let html;
  try { html = seite(r); } catch (e) { console.error(e); html = `<div class="note bad"><p>Diese Seite konnte nicht angezeigt werden: ${esc(e.message)}</p></div>`; }
  main.innerHTML = html;
  const neu = ui.letzteSeite !== key;
  ui.letzteSeite = key;
  if (neu) window.scrollTo(0, ui.scroll[key] || 0);
  document.body.dataset.seite = r.p;
  document.body.classList.toggle('oben', window.scrollY < 8);
  while (after.length) { try { after.shift()(); } catch (e) { console.error(e); } }
}
function renderKopf(r = route()) {
  $('#top').innerHTML = kopf(r);
  $('#nav').innerHTML = X.verbunden() && r.p !== 'einrichten' ? nav(r) : '';
}

function seite(r) {
  if (r.p === 'einrichten') return pEinrichten();
  if (!S) {
    if (X.zustand.basisFehlt) return pKeineDaten();
    if (X.zustand.fehler) return `<div class="note bad"><p><b>Keine Daten.</b> ${esc(X.zustand.fehler)}</p></div>${btn('sync', 'Erneut versuchen', { icon: 'refresh', cls: 'primary block' })}`;
    return `<div class="laden"><div class="spinner"></div><p>Daten werden aus der Dropbox geladen …</p></div>`;
  }
  switch (r.p) {
    case 'start': return pStart();
    case 'kalender': return pKalender();
    case 'kunden': return pKunden();
    case 'kunde': return pKunde(r.id);
    case 'eingang': return pEingang();
    case 'pe': return pEingangDetail(r.id);
    case 'foto': return pFoto();
    case 'mehr': return pMehr();
    case 'rechnungen': if (r.id) { ui.reFilter = r.id; history.replaceState(null, '', '#/rechnungen'); } return pRechnungen();
    case 'rechnung': return pRechnung(r.id);
    case 'rezert': return pRezert();
    case 'kurse': return pKurse();
    case 'kurs': return pKurs(r.id);
    case 'ausbildungen': return pAusbildungen();
    case 'versand': return pVersand();
    case 'auftraege': return pAuftraege();
    case 'verbindung': return pVerbindung();
    case 'datei': return pDatei(r.id);
    case 'formular': return pFormular(r.id);
    case 'pruefung': return pPruefung();
  }
  return `<div class="leer">Seite nicht gefunden. <a href="#/">Zur Übersicht</a></div>`;
}

const btn = (act, label, { icon = '', cls = '', data = '', dis = false } = {}) => `<button class="btn ${cls}" data-act="${act}" ${data} ${dis ? 'disabled' : ''}>${icon ? ic(icon, 18) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const seg = (act, val, opts) => `<div class="seg" role="tablist">${opts.map(([k, l]) => `<button data-act="${act}" data-k="${k}" aria-selected="${String(val) === String(k)}">${l}</button>`).join('')}</div>`;
const fab = (href, icon, label) => `<a class="fab" href="${href}" aria-label="${esc(label)}">${ic(icon, 26)}</a>`;
const fabAct = (act, icon, label) => `<button class="fab" data-act="${act}" aria-label="${esc(label)}">${ic(icon, 26)}</button>`;
const zeile = ({ href = '', act = '', data = '', links = '', titel, sub = '', rechts = '', cls = '' }) => {
  const inner = `${links}<span class="z-m"><b>${titel}</b>${sub ? `<small>${sub}</small>` : ''}</span>${rechts ? `<span class="z-r">${rechts}</span>` : ''}`;
  return href ? `<a class="zeile ${cls}" href="${href}">${inner}${ic('right', 18)}</a>` : act ? `<button class="zeile ${cls}" data-act="${act}" ${data}>${inner}${ic('right', 18)}</button>` : `<div class="zeile ${cls}">${inner}</div>`;
};
const avatar = (k, an) => `<span class="av" style="--c:${AUS_FARBE[an?.ausbildungId] || '#8b6cf0'}">${esc(initialen(k).toUpperCase())}</span>`;
const datumBlock = (s) => { const d = pd(s); return d ? `<span class="dblock"><b>${d.getDate()}</b><small>${MONK[d.getMonth()]}</small></span>` : ''; };
const kv = (paare) => `<dl class="kv">${paare.filter(([, v]) => v !== '' && v != null && v !== false).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

// ================= Übersicht =================
function pStart() {
  const t = heute();
  const h = new Date().getHours();
  const name = (S.settings?.inhaber || '').trim().split(/\s+/)[0];
  const neu = S.eingang.filter((e) => e.status === 'neu').length;
  const offen = offeneRe();
  const summe = offen.reduce((s, r) => s + (+r.summe || 0), 0);
  const rz = Object.values(S.rezertFaellig).filter((d) => d <= addDays(t, 60)).length;
  const fj = freigabeJobs().length;
  const ev = events().filter((e) => e.bis >= t).slice(0, 6);
  // Zu erledigen
  const todo = [];
  for (const k of S.kurse) if (k.pruefung && k.pruefung < t && anIm(k.id).some((a) => a.status === 'angemeldet')) todo.push(zeile({ href: `#/kurs/${k.id}`, links: `<span class="zi warn">${ic('award')}</span>`, titel: `Prüfungsergebnisse eintragen`, sub: `${esc(k.name)} · Prüfung am ${dd(k.pruefung)}` }));
  const ueber = offen.filter((r) => r.status === 'versendet' && r.faellig && r.faellig < t);
  if (ueber.length) todo.push(zeile({ href: '#/rechnungen', links: `<span class="zi bad">${ic('euro')}</span>`, titel: `${ueber.length} Rechnung(en) überfällig`, sub: eur(ueber.reduce((s, r) => s + r.summe, 0)) }));
  if (fj) todo.push(zeile({ href: '#/versand', links: `<span class="zi warn">${ic('send')}</span>`, titel: `${fj} E-Mail(s) zur Freigabe`, sub: 'warten auf „Senden“ oder hatten einen Fehler' }));
  const ohne = ohneRechnung().filter((a) => !a._p);
  if (ohne.length) todo.push(zeile({ href: '#/rechnungen/ohne', links: `<span class="zi">${ic('receipt')}</span>`, titel: `${ohne.length} Anmeldung(en) ohne Rechnung`, sub: 'Rechnung erstellen' }));
  const gruss = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  const kachel = (href, farbe, icon, wert, label) => `<a class="kachel ${farbe}" href="${href}"><span class="k-ic">${ic(icon, 25)}</span>
    <span class="k-tx"><b class="${String(wert).length > 6 ? 'lang' : ''}">${wert}</b><small>${label}</small></span><span class="k-pf">${ic('right', 15)}</span></a>`;
  return `<section class="held">
      <img class="held-bild" src="icons/held-hund.webp" alt="" width="544" height="363" decoding="async">
      <div class="held-t"><h1 class="schrift">${gruss}${name ? `,<span class="name">${esc(name)}${HERZ}</span>` : HERZ}</h1>${SCHWUNG}</div>
    </section>
    ${statusKarte(true)}
    <div class="kpis kacheln">
      ${kachel('#/eingang', 'lila', 'inbox', neu, 'Posteingang')}
      ${kachel('#/rechnungen', 'gruen', 'rechner', eur(summe).replace(',00', ''), 'Offene Rechnungen')}
      ${kachel('#/rezert', 'orange', 'cal', rz, 'Rezerti&shy;fizierung in 60 Tagen')}
      ${kachel('#/versand', 'blau', 'send', fj, 'zur Freigabe')}
    </div>
    <a class="btn foto-btn" href="#/foto">${ic('camera', 26)}<span>Vertrag fotografieren</span></a>
    ${PFOTENLINIE}
    <div class="zwei start-zwei">${btn('kundeNeu', 'Neuer Kunde', { icon: 'plus' })}${btn('terminNeu', 'Termin', { icon: 'cal' })}</div>
    ${todo.length ? `<section class="karte"><h2>Zu erledigen</h2><div class="liste">${todo.join('')}</div></section>` : ''}
    <section class="karte"><div class="karte-h"><h2>Nächste Termine</h2><a class="link" href="#/kalender">Kalender</a></div>
      ${ev.length ? `<div class="liste">${ev.map(agendaZeile).join('')}</div>` : '<p class="leer">Keine Termine.</p>'}</section>`;
}

// Verzierungen der Übersicht (Herz, Schwung mit Pfote, Pfotenlinie)
const PFOTE = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${f}"><ellipse cx="12" cy="15.5" rx="4.6" ry="3.8"/><circle cx="6.2" cy="10.2" r="1.9"/><circle cx="9.6" cy="6.6" r="1.9"/><circle cx="14.4" cy="6.6" r="1.9"/><circle cx="17.8" cy="10.2" r="1.9"/></g>`;
const HERZ = `<svg class="herz" viewBox="0 0 40 36" aria-hidden="true"><path d="M20 33C9 24 3 18 3 11.5 3 6.5 7 3 11.5 3 15 3 18 5 20 8.5 22 5 25 3 28.5 3 33 3 37 6.5 37 11.5 37 18 31 24 20 33Z" fill="none" stroke="#f4eeff" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
const SCHWUNG = `<svg class="schwung" viewBox="0 0 240 34" aria-hidden="true"><defs><linearGradient id="sw-g" x1="0" x2="1"><stop offset="0" stop-color="#b28eff" stop-opacity="0"/><stop offset=".35" stop-color="#c9b3ff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff" stop-opacity=".9"/></linearGradient></defs>
  <path d="M2 30C60 16 120 12 168 18" fill="none" stroke="url(#sw-g)" stroke-width="1.8" stroke-linecap="round"/><path d="M196 14C210 10 222 6 236 2" fill="none" stroke="#e9e0ff" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round"/>${PFOTE(170, 6, 1.05, '#ffffff')}</svg>`;
const PFOTENLINIE = `<div class="pfotenlinie" aria-hidden="true"><svg viewBox="0 0 360 44"><defs><linearGradient id="pl-g" x1="0" x2="1"><stop offset="0" stop-color="#b28eff" stop-opacity=".15"/><stop offset=".5" stop-color="#c9b3ff" stop-opacity=".85"/><stop offset="1" stop-color="#b28eff" stop-opacity=".15"/></linearGradient></defs>
  <path d="M40 30C110 12 170 40 218 30M248 26C280 18 300 22 322 28" fill="none" stroke="url(#pl-g)" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M233 34C222 26 216 21 216 15.5 216 11.5 219 9 222.5 9 225.5 9 227.6 10.8 233 15 238.4 10.8 240.5 9 243.5 9 247 9 250 11.5 250 15.5 250 21 244 26 233 34Z" fill="none" stroke="#f4eeff" stroke-width="1.8" stroke-linejoin="round"/>
  ${PFOTE(4, 10, 1.25, '#9d7cf0')}${PFOTE(328, 8, 1.25, '#9d7cf0')}</svg></div>`;

function statusKarte(gross = false) {
  const z = X.zustand;
  const out = [];
  // gross = Übersicht: Kopfzeile fett, darunter eine kurze Zeile, Pfeil rechts
  const karte = (cls, icon, titel, text, kurz, href) => {
    const inner = gross ? `<span class="n-ic">${ic(icon, 30)}</span><p><b>${titel}</b><small>${kurz}</small></p>${href ? `<span class="n-pf">${ic('right', 18)}</span>` : ''}`
      : `${ic(icon)}<p><b>${titel}</b> ${text}</p>`;
    return href ? `<a class="note ${cls} ${gross ? 'gross' : ''}" href="${href}">${inner}</a>` : `<div class="note ${cls} ${gross ? 'gross' : ''}">${inner}</div>`;
  };
  if (z.fehler && /Keine Verbindung zum Internet/.test(z.fehler)) out.push(karte('', 'cloud', 'Kein Netz.', `Angezeigt wird der Stand ${z.stand ? `von ${vorWann(z.stand)}` : 'vom letzten Abgleich'}.`, `Stand ${z.stand ? vorWann(z.stand) : 'vom letzten Abgleich'}`));
  else if (z.fehler) out.push(karte('bad', 'alert', 'Abgleich fehlgeschlagen.', `${esc(z.fehler)} <span class="muted">Angezeigt wird der letzte Stand${z.stand ? ` (${vorWann(z.stand)})` : ''}.</span>`, esc(z.fehler)));
  if (X.ausgang.length) out.push(karte('warn', 'cloud', `${X.ausgang.length} Änderung(en) noch auf dem Handy.`, esc(z.ausgangFehler || 'Werden gerade übertragen …'), esc(z.ausgangFehler || 'Werden gerade übertragen …'), '#/auftraege'));
  const p = X.pending();
  const pc = z.pc;
  const pcAlt = pc?.zeit ? (Date.now() - new Date(pc.zeit)) / 36e5 : null;
  if (p.length) {
    out.push(karte('info', 'hourglass', `${p.length} Änderung(en) warten auf den PC${gross ? '' : '.'}`,
      `${pc?.zeit ? `PC zuletzt aktiv ${vorWann(pc.zeit)}.` : 'Der PC war noch nicht online.'} Sie werden ausgeführt, sobald „Hand in Pfote“ am PC läuft.`,
      pc?.zeit ? `Zuletzt aktiv: ${stamp(pc.zeit)}` : 'Der PC war noch nicht online.', '#/auftraege'));
  } else if (pcAlt !== null && pcAlt > 48) {
    out.push(karte('', 'pc', `PC zuletzt aktiv ${vorWann(pc.zeit)}`, 'Rechnungen und Erinnerungen gehen raus, sobald das Programm am PC läuft.', 'Rechnungen gehen raus, sobald das Programm läuft.'));
  }
  return out.join('');
}

function agendaZeile(e) {
  const sub = [e.von !== e.bis ? range(e.von, e.bis) : WTL[pd(e.von).getDay()], e.zeit, e.ort].filter(Boolean).join(' · ');
  const go = e.termin ? `data-act="terminBearbeiten" data-id="${e.termin.id}"` : '';
  const inner = `${datumBlock(e.von)}<span class="balken" style="--c:${e.c}"></span><span class="z-m"><b>${esc(e.titel)}</b><small>${esc(sub)}</small></span>${e.termin?._p ? wartet(e.termin) : ''}`;
  return e.termin ? `<button class="zeile agenda" ${go}>${inner}</button>` : `<a class="zeile agenda" href="${e.go}">${inner}${ic('right', 18)}</a>`;
}

// ================= Kalender =================
function pKalender() {
  const [y, m] = ui.kalMonat.split('-').map(Number);
  const erster = new Date(y, m - 1, 1);
  const start = new Date(erster); start.setDate(1 - ((erster.getDay() + 6) % 7));
  const ev = events();
  const t = heute();
  const tage = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const s = iso(d);
    if (i >= 35 && d.getMonth() !== m - 1) break;
    const dots = ev.filter((e) => e.von <= s && s <= e.bis).slice(0, 4).map((e) => `<i style="--c:${e.c}"></i>`).join('');
    tage.push(`<button class="tag ${d.getMonth() !== m - 1 ? 'fremd' : ''} ${s === t ? 'heute' : ''} ${s === ui.kalTag ? 'on' : ''}" data-act="kalTag" data-d="${s}"><span>${d.getDate()}</span><em>${dots}</em></button>`);
  }
  const monatS = `${y}-${String(m).padStart(2, '0')}`;
  const liste = ui.kalTag ? ev.filter((e) => e.von <= ui.kalTag && ui.kalTag <= e.bis) : ev.filter((e) => e.von.slice(0, 7) <= monatS && e.bis.slice(0, 7) >= monatS);
  return `<div class="kal-kopf">${btn('kalMonat', '', { icon: 'left', cls: 'rund', data: 'data-n="-1"' })}<h1>${MON[m - 1]} ${y}</h1>${btn('kalMonat', '', { icon: 'right', cls: 'rund', data: 'data-n="1"' })}</div>
    <div class="kal"><div class="kal-wt">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => `<span>${w}</span>`).join('')}</div><div class="kal-g">${tage.join('')}</div></div>
    <div class="legende"><span><i style="--c:#3de6d6"></i>Module</span><span><i style="--c:#b28eff"></i>Prüfung</span><span><i style="--c:#ff9bd2"></i>Termin</span><span><i style="--c:#ffc861"></i>Rezert.</span></div>
    <section class="karte"><div class="karte-h"><h2>${ui.kalTag ? ddWt(ui.kalTag) : `Alle Termine im ${MON[m - 1]}`}</h2>${ui.kalTag ? `<button class="link" data-act="kalTag" data-d="">ganzer Monat</button>` : monatS !== t.slice(0, 7) ? `<button class="link" data-act="kalHeute">Heute</button>` : ''}</div>
      ${liste.length ? `<div class="liste">${liste.map(agendaZeile).join('')}</div>` : '<p class="leer">Keine Termine.</p>'}</section>
    ${fabAct('terminNeu', 'plus', 'Neuer Termin')}`;
}

// ================= Kunden =================
function kundenListe() {
  const q = ui.kSuche.trim().toLowerCase();
  const t = heute();
  return [...S.kunden].sort((a, b) => kNameSort(a).localeCompare(kNameSort(b))).filter((k) => {
    const ans = anOf(k.id);
    if (ui.kFilter === 'ausbildung' && !ans.some((a) => a.status === 'angemeldet')) return false;
    if (ui.kFilter === 'zert' && !ans.some((a) => a.status === 'bestanden')) return false;
    if (ui.kFilter === 'rezert' && !ans.some((a) => rezertDue(a.id) && rezertDue(a.id) <= addDays(t, 90))) return false;
    if (!q) return true;
    return [k.nr, k.vorname, k.nachname, k.ort, k.email, k.telefon, k.mobil, k.hund?.name, k.hund?.rasse].join(' ').toLowerCase().includes(q);
  });
}
function pKunden() {
  const liste = kundenListe();
  const zeilen = liste.map((k) => {
    const ans = anOf(k.id).sort((a, b) => (zeitraum(kurs(b.kursId)).von || '').localeCompare(zeitraum(kurs(a.kursId)).von || ''));
    const an = ans[0];
    const sub = [k.hund?.name ? `🐾 ${k.hund.name}` : '', an ? `${aus(an.ausbildungId)?.kurz || ''} · ${kurs(an.kursId)?.name || ''}` : 'keine Anmeldung'].filter(Boolean).join(' · ');
    return zeile({ href: `#/kunde/${k.id}`, links: avatar(k, an), titel: esc(kName(k)), sub: esc(sub), rechts: k._p ? wartet(k) : an ? anStatusChip(an) : '' });
  });
  return `<div class="suche">${ic('search', 18)}<input type="search" placeholder="Name, Hund, Ort, Nr. …" value="${esc(ui.kSuche)}" data-live="kSuche" enterkeyhint="search"></div>
    ${seg('kFilter', ui.kFilter, [['alle', 'Alle'], ['ausbildung', 'In Ausbildung'], ['zert', 'Zertifiziert'], ['rezert', 'Rezert.']])}
    <div class="zaehler-z"><p class="zaehler">${liste.length} von ${S.kunden.length} Kunden</p><a class="link" href="#/formular">${ic('send', 16)} Formulare</a></div>
    <div class="liste karte flach" id="kliste">${zeilen.join('') || '<p class="leer">Keine Kunden gefunden.</p>'}</div>
    ${fabAct('kundeNeu', 'plus', 'Neuer Kunde')}`;
}

function pKunde(id) {
  const k = kunde(id);
  if (!k) return `<div class="leer">Kunde nicht gefunden.</div>`;
  const ans = anOf(k.id);
  const tel = k.mobil || k.telefon;
  const res = S.rechnungen.filter((r) => r.kundeId === k.id).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const h = k.hund || {};
  const anKarten = ans.map((an) => {
    const a = aus(an.ausbildungId), kk = kurs(an.kursId);
    const r = rechnung(an.rechnungId);
    const due = rezertDue(an.id);
    const z = kk ? zeitraum(kk, a) : {};
    const knoepfe = [];
    if (!an.id.startsWith('p:')) {
      if (an.status !== 'bestanden') knoepfe.push(btn('ergebnis', 'Ergebnis', { icon: 'award', cls: 'sm', data: `data-id="${an.id}"` }));
      if (!r || r.status === 'storniert') knoepfe.push(an._reP ? '<span class="chip warte">Rechnung wartet auf PC</span>' : btn('rechnungNeu', 'Rechnung', { icon: 'receipt', cls: 'sm', data: `data-id="${an.id}"` }));
      if (an.status === 'bestanden') knoepfe.push(btn('rzErledigt', 'Rezert. erledigt', { icon: 'check', cls: 'sm', data: `data-id="${an.id}"` }));
      knoepfe.push(btn('anBearbeiten', '', { icon: 'edit', cls: 'sm rund', data: `data-id="${an.id}" aria-label="Anmeldung bearbeiten"` }));
    }
    return `<div class="an-karte" style="--c:${AUS_FARBE[an.ausbildungId] || '#8b6cf0'}"><div class="an-k"><b>${esc(a?.name || '?')}</b>${an._p ? wartet(an) : anStatusChip(an)}</div>
      <small>${esc(kk?.name || '?')}${z.von ? ` · ${range(z.von, z.bis)}` : ''}${kk?.ort ? ` · ${esc(kk.ort)}` : ''}</small>
      ${zahlText(an) ? `<small>${esc(zahlText(an))}</small>` : ''}${an.wunschtermine ? `<small>Wunsch: ${esc(an.wunschtermine)}</small>` : ''}
      <div class="an-info">${an.bestanden ? `<span>${istTeilweise(an.status) ? 'Prüfung' : 'bestanden'} am ${dd(an.bestanden)}</span>` : ''}${istTeilweise(an.status) ? `<span class="${wdhBis(an) < heute() ? 'rot' : 'gelb'}">Wiederholung bis ${dd(wdhBis(an))}${an.wdhNotiz ? ` · ${esc(an.wdhNotiz)}` : ''}</span>` : ''}${due ? `<span class="${due < heute() ? 'rot' : due <= addDays(heute(), 60) ? 'gelb' : ''}">Rezertifizierung ${dd(due)}</span>` : ''}
        ${r ? `<a href="#/rechnung/${r.id}">${esc(r.nr || 'Rechnung')} · ${eur(r.summe)} ${reChip(r)}</a>` : ''}</div>
      ${knoepfe.length ? `<div class="an-btns">${knoepfe.join('')}</div>` : ''}</div>`;
  }).join('');
  if (!ui.dateien[k.id] && k.ordner && !k.id.startsWith('p:')) after.push(() => ladeDateien(k));
  const df = ui.dateien[k.id];
  const dateien = !k.ordner || k.id.startsWith('p:') ? '<p class="leer">Der Kundenordner entsteht am PC.</p>' : !df ? '<p class="leer"><span class="spinner klein"></span> Dateien werden geladen …</p>' : df.fehler ? `<p class="leer">${esc(df.fehler)}</p>` :
    df.liste.length ? `<div class="liste">${df.liste.map((f) => zeile({ href: `#/datei/${encodeURIComponent(f.rel)}`, links: `<span class="zi">${ic(/\.(jpe?g|png|gif|webp|heic)$/i.test(f.name) ? 'image' : 'file')}</span>`, titel: esc(f.name), sub: `${esc(f.ordner)} · ${groesse(f.size)}` })).join('')}</div>` : '<p class="leer">Noch keine Dateien.</p>';
  return `<section class="profil">${avatar(k, ans[0])}<div><h1>${esc(kName(k))}</h1><p>${esc(k.nr || '')}${h.name ? ` · 🐾 ${esc(h.name)}${h.rasse ? ` (${esc(h.rasse)})` : ''}` : ''}</p>${k._p ? wartet(k) : ''}</div></section>
    <div class="aktionen">
      ${tel ? `<a class="akt" href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">${ic('phone')}<span>Anrufen</span></a>` : `<span class="akt aus">${ic('phone')}<span>Anrufen</span></span>`}
      ${k.mobil ? `<a class="akt" href="sms:${esc(k.mobil.replace(/[^\d+]/g, ''))}">${ic('sms')}<span>SMS</span></a>` : ''}
      ${k.email ? `<a class="akt" href="mailto:${esc(k.email)}">${ic('mail')}<span>E-Mail</span></a>` : `<span class="akt aus">${ic('mail')}<span>E-Mail</span></span>`}
      ${k.id.startsWith('p:') ? '' : `<button class="akt" data-act="kundeBearbeiten" data-id="${k.id}">${ic('edit')}<span>Bearbeiten</span></button>`}
    </div>
    ${k.id.startsWith('p:') ? '' : osVon(k).status || !ans.length ? `<section class="karte"><div class="karte-h"><h2>Orientierungsseminar</h2>${!osVon(k).status ? `<a class="link" href="#/formular/${k.id}">${ic('send', 16)} Anmeldung senden</a>` : ''}</div>
      ${osVon(k).status ? `<div class="os-z">${osChip(k)}${osVon(k).ausbildungId ? `<small>geplant: ${esc(aus(osVon(k).ausbildungId)?.name || '')}</small>` : ''}</div>${osVon(k).status === 'angemeldet' ? btn('osTeilgenommen', 'Teilnahme bestätigen', { icon: 'check', cls: 'block', data: `data-id="${k.id}"` }) : ''}
        ${(() => { const r = osReVon(k.id); return r ? `<a class="os-re" href="#/rechnung/${r.id}">${ic('receipt', 16)} ${esc(r.nr || 'Rechnung vorgemerkt')} · ${eur(r.summe)} ${reChip(r)}</a>` : osVon(k).status !== 'abgesagt' ? btn('osRechnung', `Rechnung ${eur(S.settings?.orientierungPreis || 99)} senden`, { icon: 'receipt', cls: 'block', data: `data-id="${k.id}"` }) : ''; })()}`
        : '<p class="leer">Noch nicht angemeldet – Voraussetzung für die Ausbildung.</p>'}</section>` : ''}
    <section class="karte"><div class="karte-h"><h2>Anmeldungen</h2>${k.id.startsWith('p:') ? '' : `<span class="links-r"><a class="link" href="#/formular/${k.id}">${ic('send', 16)} Formular</a><button class="link" data-act="anNeu" data-id="${k.id}">${ic('plus', 16)} Anmeldung</button></span>`}</div>
      ${anKarten || '<p class="leer">Noch keine Anmeldung.</p>'}</section>
    <section class="karte"><h2>Kontakt</h2>${kv([
      ['Anschrift', esc([k.strasse, `${k.plz || ''} ${k.ort || ''}`.trim()].filter(Boolean).join(', '))],
      ['Telefon', k.telefon ? `<a href="tel:${esc(k.telefon.replace(/[^\d+]/g, ''))}">${esc(k.telefon)}</a>` : ''],
      ['Mobil', k.mobil ? `<a href="tel:${esc(k.mobil.replace(/[^\d+]/g, ''))}">${esc(k.mobil)}</a>` : ''],
      ['E-Mail', k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : '<span class="gelb">fehlt – keine Rechnung per E-Mail</span>'],
      ['E-Mail 2', esc(k.email2 || '')], ['Geburtsdatum', dd(k.geburtsdatum)], ['Beruf', esc(k.beruf || '')],
      ['Rechnung an', esc(k.rechnungsadresse || '').replace(/\n/g, '<br>')], ['Erinnerungen', k.keineErinnerung ? 'abbestellt' : ''],
      ['Einwilligungen', ewChips(k)],
    ])}</section>
    <section class="karte"><h2>Hund</h2>${kv([['Name', esc(h.name || '')], ['Rasse', esc(h.rasse || '')], ['Merkmale', esc(h.merkmale || '')], ['Geboren', dd(h.geburtsdatum)],
      ['Kastriert', esc(h.kastriert || '')], ['Chip', esc(h.chip || '')], ['Herkunft', esc(h.herkunft || '')], ['Alter bei Erwerb', esc(h.alterErwerb || '')], ['Gesundheit', esc(h.krankheiten || '')]]) || '<p class="leer">Keine Angaben.</p>'}</section>
    ${res.length ? `<section class="karte"><h2>Rechnungen</h2><div class="liste">${res.map((r) => zeile({ href: `#/rechnung/${r.id}`, links: `<span class="zi">${ic('receipt')}</span>`, titel: `${esc(r.nr || 'vorgemerkt')} · ${eur(r.summe)}`, sub: dd(r.datum), rechts: reChip(r) })).join('')}</div></section>` : ''}
    ${k.notizen ? `<section class="karte"><h2>Notizen</h2><p class="text">${esc(k.notizen).replace(/\n/g, '<br>')}</p></section>` : ''}
    <section class="karte"><div class="karte-h"><h2>Dateien im Kundenordner</h2>${df && !df.fehler ? `<button class="link" data-act="dateienNeu" data-id="${k.id}">${ic('refresh', 16)}</button>` : ''}</div>${dateien}</section>`;
}

async function ladeDateien(k) {
  try {
    const eintraege = await X.liste(X.voll(k.ordner), { rekursiv: true });
    const basisL = X.voll(k.ordner).toLowerCase();
    const liste = eintraege.filter((e) => e['.tag'] === 'file').map((e) => {
      const relZumKunden = e.path_display.slice(basisL.length + 1);
      const teile = relZumKunden.split('/');
      return { name: e.name, ordner: teile.length > 1 ? teile.slice(0, -1).join(' / ') : 'Kundenordner', rel: `${k.ordner}/${relZumKunden}`, size: e.size, zeit: e.server_modified };
    }).sort((a, b) => a.ordner.localeCompare(b.ordner) || (b.zeit || '').localeCompare(a.zeit || ''));
    ui.dateien[k.id] = { liste };
  } catch (e) {
    ui.dateien[k.id] = { fehler: e.tag === 'not_found' ? 'Der Kundenordner ist noch nicht in der Dropbox angekommen.' : e.message, liste: [] };
  }
  if (route().p === 'kunde') render();
}

// ---------- Kunde anlegen / bearbeiten ----------
const leerKunde = () => ({ id: '', anrede: '', vorname: '', nachname: '', strasse: '', plz: '', ort: '', email: '', email2: '', telefon: '', mobil: '', beruf: '', geburtsdatum: '', hund: {}, notizen: '', rechnungsadresse: '', keineErinnerung: false, einwilligungen: {} });
const KFELDER = [['anrede', 'Anrede'], ['vorname', 'Vorname'], ['nachname', 'Nachname'], ['strasse', 'Straße, Hausnummer'], ['plz', 'PLZ', 'halb', 'tel'], ['ort', 'Ort', 'halb'],
  ['email', 'E-Mail', '', 'email'], ['telefon', 'Telefon', 'halb', 'tel'], ['mobil', 'Mobil', 'halb', 'tel'], ['geburtsdatum', 'Geburtsdatum', 'halb', 'date'], ['beruf', 'Beruf', 'halb']];
const HFELDER = [['hund.name', 'Name des Hundes'], ['hund.rasse', 'Rasse / Mischung'], ['hund.merkmale', 'Geschlecht, Größe, Gewicht'], ['hund.geburtsdatum', 'Geburtsdatum', 'halb', 'date'],
  ['hund.kastriert', 'Kastriert', 'halb'], ['hund.chip', 'Chip-Nr.', 'halb'], ['hund.herkunft', 'Herkunft', 'halb'], ['hund.alterErwerb', 'Alter bei Erwerb', 'halb'], ['hund.krankheiten', 'Krankheiten / Auffälligkeiten']];
function kundenFelder(R, b, erkannt = {}) {
  const F = (arr) => arr.map(([f, l, cls = '', type = 'text']) => {
    const mark = erkannt[f] ? ' <i class="erk" title="erkannt">●</i>' : '';
    const w = f === 'anrede' ? sel(R, `${b}.${f}`, [['', '–'], ['Frau', 'Frau'], ['Herr', 'Herr']]) : f === 'hund.kastriert' ? sel(R, `${b}.${f}`, [['', '–'], ['ja', 'ja'], ['nein', 'nein']]) : inp(R, `${b}.${f}`, { type });
    return fld(l + mark, w, cls + (erkannt[f] ? ' erkannt' : ''));
  }).join('');
  const E = (f, l) => fld(l + (erkannt[f] ? ' <i class="erk" title="erkannt">●</i>' : ''), sel(R, `${b}.${f}`, EW_OPTS), 'halb' + (erkannt[f] ? ' erkannt' : ''));
  return `<h3>Halterin / Halter</h3><div class="form">${F(KFELDER)}</div><h3>Hund</h3><div class="form">${F(HFELDER)}</div>
    <h3>Einwilligungen</h3><div class="form">${E('einwilligungen.info', 'Infos per E-Mail')}${E('einwilligungen.whatsapp', 'WhatsApp')}${E('einwilligungen.bilder', 'Bilder')}</div>
    ${sw(R, `${b}.einwilligungen.unkenntlich`, 'Auf Bildern unkenntlich machen')}`;
}
function ausbildungKursFelder(R, b, { rechnung = true } = {}) {
  const d = getPath(R, b);
  const a = aus(d.ausbildungId);
  const kurse = [...S.kurse].filter((k) => (zeitraum(k).bis || '9999') >= heute() || k.id === d.kursId).sort((x, y) => (zeitraum(x).von || '9').localeCompare(zeitraum(y).von || '9'));
  const kursOpt = kurse.map((k) => { const z = zeitraum(k, a); const bel = a ? ` · ${belegung(k)[a.id] || 0}/${a.maxTN || '–'}` : ''; return [k.id, `${k.name}${z.von ? ' · ab ' + dd(z.von) : ''}${bel}`]; });
  const k = kurs(d.kursId);
  const preis = a && k ? preisFuer(a, +k.jahr, d.zahlung) : 0;
  return `<div class="form">${fld('Ausbildung', sel(R, `${b}.ausbildungId`, [['', '– keine Anmeldung –'], ...S.ausbildungen.map((x) => [x.id, x.name])], { attrs: 'data-r="ausbildung"' }))}
    ${d.ausbildungId ? fld('Kurs', sel(R, `${b}.kursId`, [['', '– bitte wählen –'], ...kursOpt], { attrs: 'data-r="1"' })) : ''}
    ${d.ausbildungId ? fld('Zahlung' + (d.zahlErkannt ? ' <i class="erk">●</i>' : ''), sel(R, `${b}.zahlung`, ZAHL_OPTS, { attrs: 'data-r="1"' }), d.zahlErkannt ? 'erkannt' : '') : ''}
    ${d.ausbildungId && d.zahlung === 'raten' ? `${fld('Anzahl Raten', inp(R, `${b}.ratenAnzahl`, { type: 'number', t: 'int' }), 'halb')}${fld('je Rate €', inp(R, `${b}.ratenBetrag`, { type: 'number' }), 'halb')}${fld('Erste Rate am', inp(R, `${b}.ratenAb`, { type: 'date' }), 'halb')}` : ''}
    ${d.ausbildungId && d.wunschtermine !== undefined ? fld('Wunschtermine laut Formular', inp(R, `${b}.wunschtermine`)) : ''}</div>
    ${d.ausbildungId && preis ? `<p class="hint">Preis laut Ausbildung: ${eur(preis)}${d.zahlung === 'raten' ? ' (Ratenzahlung)' : ''}</p>` : ''}
    ${d.ausbildungId && rechnung ? sw(R, `${b}.rechnung`, 'Rechnung gleich erstellen und senden', 'per E-Mail über GMX, sobald der PC den Auftrag ausführt') : ''}`;
}
function kundeSheet(k0) {
  const neu = !k0;
  ui.d.k = neu ? leerKunde() : ohneMarken(k0);
  ui.d.k.hund = ui.d.k.hund || {};
  ui.d.k.einwilligungen = ui.d.k.einwilligungen || {};
  ui.d.k.orientierung = ui.d.k.orientierung || {};
  ui.d.kan = { ausbildungId: '', kursId: '', rechnung: true, zahlung: '' };
  oeffneSheet(() => ({
    title: neu ? 'Neuer Kunde' : 'Kunde bearbeiten',
    body: `${kundenFelder(ui.d, 'k')}<h3>Orientierungsseminar</h3><div class="form">${fld('Termin', inp(ui.d, 'k.orientierung.termin', { type: 'date' }), 'halb')}${fld('Status', sel(ui.d, 'k.orientierung.status', OS_STATUS), 'halb')}${fld('Geplante Ausbildung', sel(ui.d, 'k.orientierung.ausbildungId', [['', '– offen –'], ...S.ausbildungen.map((a) => [a.id, a.name])]))}</div><h3>Weiteres</h3><div class="form">${fld('Abweichende Rechnungsanschrift (optional)', area(ui.d, 'k.rechnungsadresse', { rows: 3 }))}${fld('Notizen', area(ui.d, 'k.notizen', { rows: 3 }))}</div>
      ${sw(ui.d, 'k.keineErinnerung', 'Keine Erinnerungs-E-Mails', 'z. B. Rezertifizierung abbestellt')}
      ${neu ? `<h3>Anmeldung</h3>${ausbildungKursFelder(ui.d, 'kan')}` : ''}`,
    foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="kundeSpeichern">${ic('check', 18)}Speichern</button>`,
  }));
}
function kundePruefen(k) {
  if (!(k.vorname || '').trim() && !(k.nachname || '').trim()) return 'Bitte mindestens einen Namen angeben.';
  if (k.email && !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(k.email.trim())) return `Die E-Mail-Adresse „${k.email}“ ist ungültig.`;
  return '';
}

// ================= Posteingang =================
function pEingang() {
  const all = [...S.eingang].sort((a, b) => (b.empfangen || '').localeCompare(a.empfangen || ''));
  const list = all.filter((e) => (ui.eFilter === 'neu' ? e.status === 'neu' : e.status !== 'neu'));
  const neuN = all.filter((e) => e.status === 'neu').length;
  const zeilen = list.map((e) => {
    const k = kunde(e.kundeId);
    const icon = e.quelle === 'post' ? 'file' : e.quelle === 'handy' ? 'camera' : 'mail';
    const wer = e.quelle === 'post' ? 'Post-Scan' : e.quelle === 'handy' ? 'Foto vom Handy' : (e.vonName || e.von);
    const sub = `${vorWann(e.empfangen)} · ${(e.dateien || []).length} Datei(en)${e.status === 'uebernommen' ? ` · ${k ? esc(kName(k)) : 'übernommen'}` : e.status === 'ignoriert' ? ' · ignoriert' : ''}`;
    return zeile({ href: `#/pe/${e.id}`, links: `<span class="zi ${e.quelle}">${ic(icon)}</span>`, titel: `${esc(wer)}`, sub: `${esc(e.betreff || '')}<br>${sub}`, rechts: e._p ? wartet(e) : '' });
  });
  const ms = S.settings?.mail || {};
  return `${seg('eFilter', ui.eFilter, [['neu', `Neu (${neuN})`], ['erledigt', 'Erledigt']])}
    <a class="foto-kachel" href="#/foto">${ic('camera', 28)}<span><b>Vertrag fotografieren</b><small>Papiervertrag mit der Kamera aufnehmen</small></span></a>
    <div class="liste karte flach">${zeilen.join('') || `<p class="leer">${ui.eFilter === 'neu' ? 'Keine neuen Verträge.' : 'Noch nichts erledigt.'}</p>`}</div>
    <p class="hint mitte">Verträge per E-Mail ruft der PC${ms.abruf ? ` alle ${ms.abrufMin || 15} Minuten` : ''} aus dem GMX-Postfach ab.${S.letzterAbruf ? ` Letzter Abruf ${vorWann(S.letzterAbruf)}.` : ''}</p>`;
}

function findeKunde(f) {
  const em = (f.email || '').toLowerCase();
  if (em) { const k = S.kunden.find((k) => (k.email || '').toLowerCase() === em || (k.email2 || '').toLowerCase() === em); if (k) return k; }
  const n = `${f.vorname || ''} ${f.nachname || ''}`.trim().toLowerCase();
  if (n.length > 3) return S.kunden.find((k) => kName(k).toLowerCase() === n) || null;
  return null;
}
function peEntwurf(e) {
  if (!ui.pe[e.id]) ui.pe[e.id] = { modus: 'neu', kundeId: '', kunde: leerKunde(), ausbildungId: '', kursId: '', rechnung: true, beruehrt: {}, erkannt: {}, zahlung: '', wunschtermine: '' };
  const d = ui.pe[e.id];
  const vorbelegen = (felder, quelle) => {
    for (const [f, v] of Object.entries(felder || {})) {
      if (!v || d.beruehrt['kunde.' + f]) continue;
      if (!getPath(d.kunde, f)) { setPath(d.kunde, f, f === 'einwilligungen.unkenntlich' ? v === 'ja' || v === true : v); d.erkannt[f] = quelle; }
    }
  };
  if (!d.vorbelegt) {
    d.vorbelegt = true;
    vorbelegen(e.erkannt, 'PC');
    if (e.quelle === 'email' && e.von && !d.kunde.email) { d.kunde.email = e.von; d.erkannt.email = 'Absender'; }
  }
  const an = ui.analyse[e.id];
  if (an && an !== 'laeuft' && !d.analyseUebernommen) {
    d.analyseUebernommen = true;
    vorbelegen(an.felder, 'Dokument');
    if (Object.keys(an.felder || {}).some((f) => f.startsWith('einwilligungen.'))) d.kunde.einwilligungen.stand = (e.empfangen || '').slice(0, 10) || heute();
    const am = an.anmeldung || {};
    if (am.zahlung && !d.zahlung) { Object.assign(d, { zahlung: am.zahlung, ratenAnzahl: am.ratenAnzahl || 0, ratenBetrag: am.ratenBetrag || 0, ratenAb: am.ratenAb || '' }); d.zahlErkannt = true; }
    if (am.wunschtermine && !d.wunschtermine) d.wunschtermine = am.wunschtermine;
    if (an.formular === 'orientierung') {
      d.art = 'orientierung';
      d.os = { termin: an.orientierung?.termin || '', ausbildungId: an.orientierung?.ausbildung || '', status: 'angemeldet', eingang: (e.empfangen || '').slice(0, 10) || heute(), erkannt: !!an.orientierung?.termin };
      d.osRechnung = true;
    } else if (an.ausbildung && !d.ausbildungId) { d.ausbildungId = an.ausbildung; d.erkanntAus = true; }
    if (an.kurs && !d.kursId) d.kursId = S.kurse.find((k) => k.name === an.kurs)?.id || '';
    const tr = findeKunde(d.kunde);
    if (tr) { d.modus = 'bestand'; d.kundeId = tr.id; d.treffer = tr.id; }
  }
  if (d.ausbildungId && !d.kursId) d.kursId = vorschlagKurs(d.ausbildungId);
  return d;
}

function pEingangDetail(id) {
  const e = byId(S.eingang, id);
  if (!e) return `<div class="leer">Eintrag nicht gefunden.</div>`;
  const pdfs = (e.dateien || []).filter((d) => /\.pdf$/i.test(d.name || d.pfad));
  if (pdfs.length && !ui.analyse[e.id] && !e._p && e.status === 'neu') after.push(() => analysieren(e));
  after.push(() => vorschauen(e));
  const d = peEntwurf(e);
  const kopfInfo = e.quelle === 'post' ? 'Post-Scan' : e.quelle === 'handy' ? 'Foto vom Handy' : `${esc(e.vonName || '')} &lt;${esc(e.von)}&gt;`;
  const dateien = (e.dateien || []).map((f, i) => `<div class="datei-vs" data-i="${i}"><div class="vs-bild" id="vs-${i}"><span class="spinner klein"></span></div>
    <div class="vs-f"><span>${esc(f.name)}</span>${e._p ? '' : `<a class="btn sm" href="#/datei/${encodeURIComponent(f.pfad)}">${ic('ext', 16)}Öffnen</a>`}</div></div>`).join('');
  let formular = '';
  if (e._p) formular = `<div class="note info">${ic('hourglass')}<p>Dieser Eintrag ${e._p === 'ausgang' ? 'wird gerade übertragen' : 'wartet auf den PC'}.</p></div>`;
  else if (e.status !== 'neu') {
    const k = kunde(e.kundeId);
    formular = `<div class="note ${e.status === 'uebernommen' ? 'ok' : ''}">${ic(e.status === 'uebernommen' ? 'check' : 'x')}<p>${e.status === 'uebernommen' ? `Übernommen${k ? ` für <a href="#/kunde/${k.id}">${esc(kName(k))}</a>` : ''}` : 'Ignoriert'}${e.erledigt ? ` am ${stamp(e.erledigt)}` : ''}.</p></div>
      ${e.status === 'ignoriert' ? btn('peZurueck', 'Wieder öffnen', { icon: 'refresh', cls: 'block', data: `data-id="${e.id}"` }) : ''}`;
  } else {
    const an = ui.analyse[e.id];
    const nErk = Object.keys(d.erkannt).length;
    formular = `<section class="karte"><h2>Kunde übernehmen</h2>
      ${an === 'laeuft' ? '<p class="hint"><span class="spinner klein"></span> Dokument wird gelesen …</p>' : nErk ? `<p class="hint ok">${ic('check', 15)} ${nErk} Angaben aus dem Dokument übernommen (●) – bitte prüfen.</p>` : ''}
      ${(an?.hinweise || []).map((h) => `<p class="hint gelb">${ic('alert', 15)} ${esc(h)}</p>`).join('')}
      ${seg('peModus', d.modus, [['neu', 'Neuer Kunde'], ['bestand', 'Bestehender Kunde']])}
      ${d.modus === 'bestand' ? fld('Kunde', sel(ui.pe, `${e.id}.kundeId`, [['', '– bitte wählen –'], ...[...S.kunden].filter((k) => !k._p).sort((a, b) => kNameSort(a).localeCompare(kNameSort(b))).map((k) => [k.id, `${kName(k)}${k.hund?.name ? ' · ' + k.hund.name : ''} (${k.nr})`])])) + (d.treffer === d.kundeId && d.kundeId ? '<p class="hint ok">Passt zu einem vorhandenen Kunden.</p>' : '') : kundenFelder(ui.pe, `${e.id}.kunde`, d.erkannt)}
      <div class="seg" role="tablist">${[['vertrag', 'Ausbildungsvertrag'], ['orientierung', 'Orientierungsseminar']].map(([kk, l]) => `<button data-act="peArt" data-id="${e.id}" data-k="${kk}" aria-selected="${(d.art || 'vertrag') === kk}">${l}</button>`).join('')}</div>
      ${d.art === 'orientierung' ? `<h3>Orientierungsseminar${d.os?.erkannt ? ' <i class="erk">●</i>' : ''}</h3><div class="form">${fld('Termin des Seminars', inp(ui.pe, `${e.id}.os.termin`, { type: 'date' }))}${fld('Geplante Ausbildung', sel(ui.pe, `${e.id}.os.ausbildungId`, [['', '– offen –'], ...S.ausbildungen.map((a) => [a.id, a.name])]))}</div>
        ${osReVon(d.modus === 'bestand' ? d.kundeId : '') ? `<p class="hint">Rechnung zum Orientierungsseminar gibt es schon.</p>` : sw(ui.pe, `${e.id}.osRechnung`, `Rechnung über ${eur(S.settings?.orientierungPreis || 99)} senden`, 'sofort per E-Mail – direkt bei der Anmeldung fällig')}`
        : `<h3>Anmeldung${d.erkanntAus ? ' <i class="erk">●</i>' : ''}</h3>${ausbildungKursFelder(ui.pe, e.id)}`}
      <div class="knoepfe">${btn('peIgnorieren', 'Ignorieren', { data: `data-id="${e.id}"` })}${btn('peUebernehmen', 'Kunde übernehmen', { icon: 'check', cls: 'primary', data: `data-id="${e.id}"` })}</div>
      <p class="hint">Beim Übernehmen legt der PC den Kundenordner an und legt die Dateien in den Ordner „Vertrag“.</p></section>`;
  }
  return `<section class="karte"><h2 class="umbruch">${esc(e.betreff || '(ohne Betreff)')}</h2><p class="hint">${kopfInfo} · ${stamp(e.empfangen)}</p>
      ${e.text ? `<details class="mailtext"><summary>E-Mail-Text</summary><p>${esc(e.text.slice(0, 3000)).replace(/\n/g, '<br>')}</p></details>` : ''}</section>
    ${dateien ? `<div class="dateien-vs">${dateien}</div>` : ''}${formular}`;
}

let erkennungMod = null;
async function erkennung() {
  if (!erkennungMod) {
    erkennungMod = await import('./erkennung.js');
    erkennungMod.setzeLader(async (pfad) => (await X.herunterladen(X.voll(pfad))).arrayBuffer(), async (pfad) => X.tempLink(X.voll(pfad)));
  }
  return erkennungMod;
}
async function analysieren(e) {
  if (ui.analyse[e.id]) return;
  ui.analyse[e.id] = 'laeuft';
  try { ui.analyse[e.id] = await (await erkennung()).analysiere(e); } catch (err) { ui.analyse[e.id] = { felder: {}, hinweise: ['Das Dokument konnte nicht gelesen werden: ' + err.message] }; }
  if (route().p === 'pe' && route().id === e.id) { render(); }
}
const vsCache = new Map();
async function vorschauen(e) {
  for (const [i, f] of (e.dateien || []).entries()) {
    const box = document.getElementById(`vs-${i}`);
    if (!box) continue;
    if (e._p) { box.innerHTML = `<div class="leer klein">${ic('cloud')} noch nicht beim PC</div>`; continue; }
    const key = f.pfad;
    try {
      if (!vsCache.has(key)) {
        const typ = (f.typ || (f.name.match(/\.[^.]+$/) || [''])[0]).toLowerCase();
        vsCache.set(key, (async () => {
          if (/\.(jpe?g|png|gif|webp)$/.test(typ)) { const img = document.createElement('img'); img.alt = f.name; img.src = await X.tempLink(X.voll(f.pfad)); return img; }
          if (typ === '.pdf') return (await erkennung()).vorschau({ ...f, typ }, Math.min(560, box.clientWidth || 340), 1);
          const div = document.createElement('div'); div.className = 'leer klein'; div.textContent = `${typ.replace('.', '').toUpperCase()}-Datei`; return div;
        })());
      }
      const node = await vsCache.get(key);
      const ziel = document.getElementById(`vs-${i}`);
      if (ziel) { ziel.innerHTML = ''; ziel.appendChild(node); }
    } catch (err) {
      vsCache.delete(key);
      const ziel = document.getElementById(`vs-${i}`);
      if (ziel) ziel.innerHTML = `<div class="leer klein">${err.tag === 'not_found' ? 'Datei noch nicht in der Dropbox' : 'Keine Vorschau'}</div>`;
    }
  }
}

// ================= Vertrag fotografieren =================
function fotoNeu() { return { seiten: [], modus: 'eingang', d: { modus: 'neu', kundeId: '', kunde: leerKunde(), ausbildungId: '', kursId: '', rechnung: true }, laeuft: false }; }
function pFoto() {
  if (!ui.foto) ui.foto = fotoNeu();
  const f = ui.foto;
  const seiten = f.seiten.map((s, i) => `<div class="seite">${s.typ === 'pdf' ? `<div class="pdf-kachel">${ic('file', 30)}<small>${esc(s.name)}</small></div>` : `<img src="${s.url}" alt="Seite ${i + 1}">`}
    <span class="nr">${i + 1}</span><button class="weg" data-act="fotoWeg" data-i="${i}" aria-label="Seite entfernen">${ic('x', 16)}</button></div>`).join('');
  const d = f.d;
  return `<section class="karte"><h2>1 · Seiten aufnehmen</h2>
      <div class="seiten">${seiten}
        <label class="seite neu">${ic('camera', 30)}<span>${f.seiten.length ? 'Weitere Seite' : 'Foto aufnehmen'}</span><input type="file" accept="image/*" capture="environment" data-chg="fotoKamera" hidden></label></div>
      <label class="link block-link">${ic('image', 16)} Aus Galerie oder Datei (Foto, PDF)<input type="file" accept="image/*,application/pdf" multiple data-chg="fotoDatei" hidden></label>
      <p class="hint">Tipp: Vertrag flach auf einen dunklen Tisch legen, von oben fotografieren, keine Schatten.</p></section>
    ${f.seiten.length ? `<section class="karte"><h2>2 · Wie weiter?</h2>
      ${seg('fotoModus', f.modus, [['eingang', 'In den Posteingang'], ['kunde', 'Gleich Kunde anlegen']])}
      ${f.modus === 'eingang' ? '<p class="hint">Der Vertrag erscheint im Posteingang (am PC und hier) und kann später übernommen werden.</p>' : `
        ${seg('fotoKundeModus', d.modus, [['neu', 'Neuer Kunde'], ['bestand', 'Bestehender Kunde']])}
        ${d.modus === 'bestand' ? fld('Kunde', sel(ui.foto, 'd.kundeId', [['', '– bitte wählen –'], ...[...S.kunden].filter((k) => !k._p).sort((a, b) => kNameSort(a).localeCompare(kNameSort(b))).map((k) => [k.id, `${kName(k)} (${k.nr})`])])) : kundenFelder(ui.foto, 'd.kunde')}
        <h3>Anmeldung</h3>${ausbildungKursFelder(ui.foto, 'd')}`}
      </section>
      <div class="knoepfe">${btn('fotoVerwerfen', 'Verwerfen')}${btn('fotoSenden', f.laeuft ? 'Wird gespeichert …' : 'Senden', { icon: 'send', cls: 'primary', dis: f.laeuft })}</div>` : ''}`;
}

async function bildVerkleinern(file) {
  const max = 2200;
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    bmp = await new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = URL.createObjectURL(file); });
  }
  const w = bmp.width, h = bmp.height;
  const f = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * f); c.height = Math.round(h * f);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
  return blob || file;
}
async function fotosHinzu(files) {
  if (!ui.foto) ui.foto = fotoNeu();
  for (const file of files) {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (file.size > 25 << 20) { toast(`${file.name} ist zu groß (über 25 MB).`, 'bad'); continue; }
      ui.foto.seiten.push({ typ: 'pdf', blob: file, name: file.name });
    } else if (file.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) {
      try {
        const blob = await bildVerkleinern(file);
        ui.foto.seiten.push({ typ: 'jpg', blob, url: URL.createObjectURL(blob), name: file.name });
      } catch { toast(`${file.name} konnte nicht gelesen werden.`, 'bad'); }
    } else toast(`${file.name}: nur Fotos oder PDF.`, 'bad');
  }
  render();
}

// ================= Mehr =================
function pMehr() {
  const offen = offeneRe();
  const rz = Object.values(S.rezertFaellig).filter((d) => d <= addDays(heute(), 90)).length;
  const fj = freigabeJobs().length;
  const auf = X.ausgang.length + X.pending().length;
  const pc = X.zustand.pc;
  const p = (href, icon, titel, sub, badge = '') => zeile({ href, links: `<span class="zi">${ic(icon)}</span>`, titel, sub, rechts: badge });
  return `<div class="liste karte flach">
      ${p('#/rechnungen', 'receipt', 'Rechnungen', `${offen.length} offen · ${ohneRechnung().length} Anmeldung(en) ohne Rechnung`)}
      ${p('#/rezert', 'award', 'Rezertifizierung', `${rz} in den nächsten 90 Tagen`)}
      ${(() => { const l = pruefungListen(); const n = l.wdh.filter((x) => x.bis && x.bis <= addDays(heute(), 60)).length + l.offen.length; return p('#/pruefung', 'check', 'Prüfung', `${l.wdh.length} Wiederholer · ${l.lfd.length} in laufenden Kursen · ${l.offen.length} offen`, n ? `<em class="zahl">${n}</em>` : ''); })()}
      ${p('#/kurse', 'cap', 'Kurse', 'Termine, Teilnehmer, Prüfungsergebnisse')}
      ${p('#/ausbildungen', 'layers', 'Ausbildungen & Preise', `${S.ausbildungen.length} Ausbildungen`)}
      ${p('#/formular', 'file', 'Formulare', 'Orientierungsseminar und Anmeldeformular teilen oder senden')}
      ${p('#/versand', 'send', 'E-Mail-Versand', fj ? `${fj} zur Freigabe oder mit Fehler` : 'Versandplan und gesendete E-Mails', fj ? `<em class="zahl">${fj}</em>` : '')}
    </div>
    <div class="liste karte flach">
      ${p('#/auftraege', 'hourglass', 'Änderungen an den PC', auf ? `${auf} unterwegs` : 'alle ausgeführt', auf ? `<em class="zahl">${auf}</em>` : '')}
      ${p('#/verbindung', 'cloud', 'Verbindung & Daten', pc?.zeit ? `PC zuletzt aktiv ${vorWann(pc.zeit)}` : 'Dropbox, PC, App')}
    </div>
    <p class="hint mitte">Hand in Pfote · Handy-App ${VERSION}</p>`;
}

// ================= Prüfung =================
function pruefungListen() {
  const an = (S.anmeldungen || []).map((a) => ({ a, k: kunde(a.kundeId), ku: kurs(a.kursId) })).filter((x) => x.k);
  const wdh = an.filter((x) => istTeilweise(x.a.status)).map((x) => ({ ...x, bis: wdhBis(x.a) })).sort((x, y) => (x.bis || '9').localeCompare(y.bis || '9'));
  const pDat = (ku) => ku?.pruefung || zeitraum(ku || {}).bis || '9';
  const lfd = an.filter((x) => x.a.status === 'angemeldet' && x.ku && kursStatus(x.ku) === 'läuft').sort((x, y) => pDat(x.ku).localeCompare(pDat(y.ku)));
  const offen = an.filter((x) => x.a.status === 'angemeldet' && x.ku && kursStatus(x.ku) === 'abgeschlossen').sort((x, y) => pDat(x.ku).localeCompare(pDat(y.ku)));
  return { wdh, lfd, offen };
}
function pPruefung() {
  const { wdh, lfd, offen } = pruefungListen();
  const t = heute();
  const zl = ({ a, k, ku }, sub, rechts) => zeile({ href: `#/kunde/${k.id}`, links: avatar(k, a), titel: esc(kName(k)), sub, rechts });
  const pDat = (ku) => ku?.pruefung || zeitraum(ku || {}).bis || '';
  return `<section class="karte"><h2>Wiederholer (${wdh.length})</h2><p class="hint">Teilweise bestanden – Wiederholung innerhalb eines Jahres.</p>
      <div class="liste">${wdh.map((x) => {
        const wk = kurs(x.a.wdhKursId);
        return zl(x, `${esc(aus(x.a.ausbildungId)?.kurz || '')} · ${x.a.status === 'teilweise_zert' ? 'mit' : 'ohne'} Zertifikat${x.a.wdhNotiz ? ` · ${esc(x.a.wdhNotiz)}` : ''}${wk ? ` · geplant: ${esc(wk.name)}` : ''}`,
          `<span class="chip ${x.bis && x.bis < t ? 'bad' : x.bis && x.bis <= addDays(t, 60) ? 'warn' : ''}">bis ${dd(x.bis)}</span>`);
      }).join('') || '<p class="leer">Keine Wiederholer.</p>'}</div></section>
    <section class="karte"><h2>Laufende Kurse (${lfd.length})</h2><p class="hint">Prüfung steht noch an.</p>
      <div class="liste">${lfd.map((x) => zl(x, `${esc(aus(x.a.ausbildungId)?.kurz || '')} · ${esc(x.ku.name)}`, pDat(x.ku) ? `<span class="chip">${ddKurz(pDat(x.ku))}</span>` : '')).join('') || '<p class="leer">Kein laufender Kurs mit offenen Prüfungen.</p>'}</div></section>
    <section class="karte"><h2>Prüfung nicht abgelegt (${offen.length})</h2><p class="hint">Teams aus abgeschlossenen Kursen ohne Ergebnis.</p>
      <div class="liste">${offen.map((x) => zl(x, `${esc(aus(x.a.ausbildungId)?.kurz || '')} · ${esc(x.ku.name)}`, `<button class="btn sm" data-act="ergebnis" data-id="${x.a.id}">Ergebnis</button>`)).join('') || '<p class="leer">Alle Teams haben ein Ergebnis.</p>'}</div></section>`;
}

// ================= Formulare =================
function pFormular(kundeId) {
  const k = kundeId ? kunde(kundeId) : null;
  if (!ui.d.fo || ui.d.fo.fuer !== kundeId) ui.d.fo = { fuer: kundeId, kundeId: k?.id || '', an: k?.email || '', typ: k && (osOk(k) || anOf(k.id).length) ? 'anmeldung' : 'orientierung' };
  const typ = ui.d.fo.typ, F = FORMULARE[typ];
  ui.formulare = ui.formulare || {};
  const f = ui.formulare[typ] || {};
  if (!f.laedt && !f.datei && !f.fehler) after.push(() => formularLaden(typ));
  after.push(formularVorschau);
  const kOpts = [['', '– Interessent/in (noch kein Kunde) –'], ...[...S.kunden].filter((x) => !x._p).sort((a, b) => kNameSort(a).localeCompare(kNameSort(b))).map((x) => [x.id, `${kName(x)} (${x.nr})`])];
  const fehlt = f.fehler === 'not_found';
  const hinweisOs = typ === 'anmeldung' && k && !osOk(k) && !anOf(k.id).length ? `<div class="note">${ic('info')}<p>${esc(kName(k))} hat laut Unterlagen noch kein Orientierungsseminar besucht – es ist Voraussetzung für die Ausbildung.</p></div>` : '';
  return `${seg('foTyp', typ, [['orientierung', 'Orientierungsseminar'], ['anmeldung', 'Anmeldeformular']])}
    ${fehlt ? `<div class="note bad">${ic('alert')}<p>Das Formular liegt noch nicht in der Dropbox. Bitte am PC das Programm „Hand in Pfote“ ab Version ${F.ab} einmal starten – es legt das Formular im Ordner „Vorlagen“ ab.</p></div>` : f.fehler ? `<div class="note bad">${ic('alert')}<p>${esc(f.fehler)}</p></div>` : ''}${hinweisOs}
    <section class="karte"><h2>${esc(F.titel)}</h2>
      <p class="hint">${esc(F.info)}</p>
      <div id="fo-vs" class="fo-vs" data-typ="${typ}">${f.datei ? '' : fehlt ? '' : '<div class="laden"><div class="spinner"></div></div>'}</div>
      <div class="knoepfe senkrecht">${btn('formularTeilen', 'Teilen – WhatsApp, E-Mail …', { icon: 'send', cls: 'primary block', dis: fehlt })}
        <a class="btn block ${fehlt ? 'aus' : ''}" href="#/datei/${encodeURIComponent(F.rel)}">${ic('file', 18)}<span>Ansehen</span></a></div></section>
    <section class="karte"><h2>Per E-Mail über GMX senden</h2>
      <p class="hint">Der PC sendet die E-Mail mit der Vorlage aus „Einstellungen › Vorlagen“ – mit Absender ${esc(S.settings?.mail?.adresse || 'GMX')}.</p>
      <div class="form">${fld('Für Kunde (optional)', sel(ui.d, 'fo.kundeId', kOpts, { attrs: 'data-r="formularKunde"' }))}${fld('An (E-Mail)', inp(ui.d, 'fo.an', { type: 'email', ph: 'name@beispiel.de' }))}</div>
      ${btn('formularGmx', 'Über GMX senden', { icon: 'mail', cls: 'block' })}</section>`;
}
async function formularLaden(typ) {
  const F = FORMULARE[typ];
  ui.formulare[typ] = { laedt: true };
  try {
    const blob = await X.herunterladen(X.voll(F.rel));
    ui.formulare[typ] = { datei: new File([blob], F.rel.split('/').pop(), { type: 'application/pdf' }) };
  } catch (e) { ui.formulare[typ] = { fehler: e.tag === 'not_found' ? 'not_found' : e.message }; }
  if (route().p === 'formular') render();
}
async function formularVorschau() {
  const box = $('#fo-vs');
  const typ = box?.dataset.typ;
  if (!box || !ui.formulare?.[typ]?.datei || box.dataset.ok) return;
  box.dataset.ok = '1';
  try {
    const node = await (await erkennung()).vorschau({ name: 'Formular.pdf', pfad: FORMULARE[typ].rel, typ: '.pdf' }, Math.min(520, box.clientWidth || 320), 1);
    const z = $('#fo-vs'); if (z && z.dataset.typ === typ) { z.innerHTML = ''; z.appendChild(node); }
  } catch { box.innerHTML = ''; }
}

// ================= Rechnungen =================
function pRechnungen() {
  const t = heute();
  let liste, inhalt;
  if (ui.reFilter === 'ohne') {
    liste = ohneRechnung();
    inhalt = liste.map((an) => {
      const k = kunde(an.kundeId), a = aus(an.ausbildungId), kk = kurs(an.kursId);
      return `<div class="zeile">${avatar(k, an)}<span class="z-m"><b>${esc(kName(k))}</b><small>${esc(a?.kurz || '')} · ${esc(kk?.name || '')} · ${eur(an.preis || preisFuer(a, +kk?.jahr))}</small></span>
        ${an._p ? wartet(an) : btn('rechnungNeu', 'Erstellen', { cls: 'sm', data: `data-id="${an.id}"` })}</div>`;
    }).join('');
  } else {
    liste = S.rechnungen.filter((r) => ui.reFilter === 'alle' || (ui.reFilter === 'offen' ? r.art !== 'storno' && ['versendet', 'erstellt', 'freigabe', 'geplant'].includes(r.status) : r.status === 'bezahlt'))
      .sort((a, b) => (b.nr || 'ZZ').localeCompare(a.nr || 'ZZ'));
    inhalt = liste.map((r) => {
      const k = kunde(r.kundeId);
      return zeile({ href: `#/rechnung/${r.id}`, links: `<span class="zi ${r.art === 'storno' ? 'pink' : ''}">${ic('receipt')}</span>`, titel: `${esc(kName(k))}`, sub: `${esc(r.nr || 'vorgemerkt')} · ${dd(r.datum || r.versandAm)}${r.faellig && r.status === 'versendet' ? ` · fällig ${dd(r.faellig)}` : ''}`, rechts: `<b class="betrag">${eur(r.summe)}</b>${reChip(r)}` });
    }).join('');
  }
  const summe = ui.reFilter === 'offen' ? liste.reduce((s, r) => s + (+r.summe || 0), 0) : null;
  return `${seg('reFilter', ui.reFilter, [['offen', 'Offen'], ['ohne', `Ohne (${ohneRechnung().length})`], ['bezahlt', 'Bezahlt'], ['alle', 'Alle']])}
    ${summe !== null ? `<p class="zaehler">${liste.length} offene Rechnung(en) · zusammen <b>${eur(summe)}</b></p>` : ui.reFilter === 'ohne' ? '<p class="zaehler">Anmeldungen, für die noch keine Rechnung erstellt wurde</p>' : ''}
    <div class="liste karte flach">${inhalt || '<p class="leer">Keine Einträge.</p>'}</div>`;
}

function pRechnung(id) {
  const r = rechnung(id);
  if (!r) return `<div class="leer">Rechnung nicht gefunden.</div>`;
  const k = kunde(r.kundeId);
  const jobs = S.mails.filter((j) => j.bezug === r.id).sort((a, b) => (b.erstellt || '').localeCompare(a.erstellt || ''));
  const offen = r.art !== 'storno' && !['bezahlt', 'storniert'].includes(r.status);
  const k2 = [];
  if (r.datei && !r._p) k2.push(`<a class="btn block" href="#/datei/${encodeURIComponent(r.datei)}">${ic('file', 18)}<span>PDF ansehen</span></a>`);
  if (!r._p && offen && r.nr) k2.push(btn('reBezahlt', 'Als bezahlt markieren', { icon: 'check', cls: 'primary block', data: `data-id="${r.id}"` }));
  if (!r._p && offen && r.nr) k2.push(btn('reSenden', r.versendet ? 'Erneut senden' : 'Jetzt senden', { icon: 'send', cls: 'block', data: `data-id="${r.id}"` }));
  if (!r._p && r.status === 'bezahlt') k2.push(btn('reOffen', 'Zahlung zurücknehmen', { icon: 'refresh', cls: 'block', data: `data-id="${r.id}"` }));
  if (!r._p && r.art !== 'storno' && r.status !== 'storniert' && r.nr) k2.push(btn('reStorno', 'Stornieren', { icon: 'x', cls: 'danger block', data: `data-id="${r.id}"` }));
  if (!r._p && !r.nr) k2.push(btn('reVerwerfen', 'Vormerkung verwerfen', { icon: 'trash', cls: 'danger block', data: `data-id="${r.id}"` }));
  return `<section class="karte betrag-karte"><small>${r.art === 'storno' ? 'Stornorechnung' : 'Rechnung'} ${esc(r.nr || '(noch ohne Nummer)')}</small><b>${eur(r.summe)}</b>${reChip(r)}</section>
    <section class="karte">${kv([
      ['Kunde', k ? `<a href="#/kunde/${k.id}">${esc(kName(k))}</a>` : '–'], ['Datum', dd(r.datum)], ['Versand am', !r.nr ? dd(r.versandAm) : ''],
      ['Zahlbar bis', r.art !== 'storno' ? dd(r.faellig) : ''], ['Bezahlt am', dd(r.bezahlt)], ['Leistung', esc(r.positionen?.[0]?.text || '').replace(/\n/g, '<br>')],
      ['Zeitraum', range(r.leistungVon, r.leistungBis)], ['zu Rechnung', esc(r.bezug && r.art === 'storno' ? r.bezug : '')], ['Gesendet', r.versendet ? stamp(r.versendet) : ''],
      ['Fehler', r.fehler ? `<span class="rot">${esc(r.fehler)}</span>` : ''],
    ])}</section>
    <div class="knoepfe senkrecht">${k2.join('')}</div>
    ${jobs.length ? `<section class="karte"><h2>E-Mails</h2><div class="liste">${jobs.map((j) => zeile({ act: 'jobAnsehen', data: `data-id="${j.id}"`, links: `<span class="zi">${ic('mail')}</span>`, titel: esc(j.an), sub: esc(j.betreff), rechts: jobChip(j) })).join('')}</div></section>` : ''}`;
}

function rechnungNeuSheet(anId) {
  const an = byId(S.anmeldungen, anId);
  const k = kunde(an.kundeId), a = aus(an.ausbildungId), kk = kurs(an.kursId);
  const betrag = an.preis || preisFuer(a, +kk?.jahr);
  ui.d.re = { anmeldungId: an.id, senden: !!k?.email };
  const wann = { sofort: 'gleich, wenn der PC den Auftrag ausführt', vorkurs: `einige Tage vor Kursbeginn (Einstellung am PC)`, manuell: 'nicht automatisch (Einstellung am PC: nur erstellen)' }[S.settings?.auto?.rechnungBei || 'sofort'];
  oeffneSheet(() => ({
    title: 'Rechnung erstellen',
    body: `${kv([['Kunde', esc(kName(k))], ['Ausbildung', esc(a?.name || '')], ['Kurs', esc(kk?.name || '')], ['Betrag', `<b>${eur(betrag)}</b>`], ['E-Mail', k?.email ? esc(k.email) : '<span class="gelb">keine – Rechnung nur als PDF</span>']])}
      ${k?.email ? sw(ui.d, 're.senden', 'Per E-Mail senden', `Versand: ${wann}`) : ''}
      <p class="hint">Rechnungsnummer und PDF erstellt der PC. Den Betrag ändern: Anmeldung bearbeiten (Preis).</p>`,
    foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="rechnungAnlegen">${ic('receipt', 18)}Erstellen</button>`,
  }));
}

// ================= Rezertifizierung =================
function pRezert() {
  const t = heute();
  const lim = ui.rzFilter === 'alle' ? 1e6 : +ui.rzFilter;
  const rows = S.anmeldungen.map((an) => ({ an, due: rezertDue(an.id) })).filter((x) => x.due && daysBetween(t, x.due) <= lim).sort((a, b) => a.due.localeCompare(b.due));
  const auto = S.settings?.auto || {};
  return `${seg('rzFilter', ui.rzFilter, [['30', '30 Tage'], ['90', '90 Tage'], ['365', '1 Jahr'], ['alle', 'Alle']])}
    <p class="zaehler">${auto.rezertAktiv ? `Erinnerung geht automatisch ${auto.rezertVorlauf ? `${auto.rezertVorlauf} Tage vor` : 'am Tag'} der Fälligkeit raus.` : 'Automatische Erinnerungen sind am PC ausgeschaltet.'}</p>
    <div class="liste karte flach">${rows.map(({ an, due }) => {
      const k = kunde(an.kundeId);
      const diff = daysBetween(t, due);
      const job = S.mails.filter((j) => j.art === 'rezert' && j.bezug === an.id).sort((a, b) => (b.erstellt || '').localeCompare(a.erstellt || ''))[0];
      const lr = letzteRezert(an.id);
      return zeile({ act: 'rzAktionen', data: `data-id="${an.id}"`, links: datumBlock(due), titel: `${esc(kName(k))}${k?.hund?.name ? ` mit ${esc(k.hund.name)}` : ''}`,
        sub: `${esc(aus(an.ausbildungId)?.kurz || '')} · ${diff < 0 ? `<span class="rot">seit ${-diff} Tagen fällig</span>` : diff === 0 ? 'heute fällig' : `in ${diff} Tagen`}${lr ? ` · zuletzt ${dd(lr.datum)}` : ''}`,
        rechts: an._erinnertP ? '<span class="chip warte">Erinnerung unterwegs</span>' : job ? jobChip(job) : '' });
    }).join('') || '<p class="leer">Keine Rezertifizierungen in diesem Zeitraum.</p>'}</div>`;
}
function rzAktionen(anId) {
  const an = byId(S.anmeldungen, anId);
  const k = kunde(an.kundeId);
  oeffneSheet(() => ({
    title: `${kName(k)}`,
    body: `${kv([['Ausbildung', esc(aus(an.ausbildungId)?.name || '')], ['Bestanden', dd(an.bestanden)], ['Fällig', dd(rezertDue(an.id))], ['E-Mail', esc(k?.email || 'fehlt')]])}
      <div class="knoepfe senkrecht">${btn('rzErinnern', 'Erinnerung jetzt senden', { icon: 'send', cls: 'block', data: `data-id="${an.id}"`, dis: !k?.email })}
      ${btn('rzErledigt', 'Rezertifizierung erledigt …', { icon: 'check', cls: 'primary block', data: `data-id="${an.id}"` })}
      <a class="btn block" href="#/kunde/${k?.id}" data-act="sheetZu">${ic('users', 18)}<span>Zum Kunden</span></a></div>`,
  }));
}
function rzErledigtSheet(anId) {
  const preise = S.settings?.rezertPreise || [];
  ui.d.rz = { anmeldungId: anId, datum: heute(), art: preise[0]?.art || '', betrag: preise[0]?.betrag || 0, rechnung: true, notiz: '' };
  oeffneSheet(() => ({
    title: 'Rezertifizierung erledigt',
    body: `<div class="form">${fld('Datum', inp(ui.d, 'rz.datum', { type: 'date' }), 'halb')}${fld('Art', sel(ui.d, 'rz.art', [...preise.map((p) => [p.art, p.art]), ['Sonstiges', 'Sonstiges']], { attrs: 'data-r="rzArt"' }), 'halb')}
      ${fld('Notiz', inp(ui.d, 'rz.notiz'))}</div>
      ${sw(ui.d, 'rz.rechnung', 'Rechnung erstellen und senden', '')}${ui.d.rz.rechnung ? `<div class="form">${fld('Betrag €', inp(ui.d, 'rz.betrag', { type: 'number' }), 'halb')}</div>` : ''}
      <p class="hint">Die nächste Erinnerung folgt ${dauerText(aus(an.ausbildungId)?.rezertMonate)} nach diesem Datum.</p>`,
    foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="rzSpeichern">${ic('check', 18)}Eintragen</button>`,
  }));
}

// ================= Kurse =================
function pKurse() {
  if (!ui.kursJahr) {
    const y = new Date().getFullYear();
    ui.kursJahr = S.kurse.some((k) => +k.jahr === y && (zeitraum(k).bis || '') >= heute()) ? y : y + 1;
  }
  const kurse = S.kurse.filter((k) => +k.jahr === +ui.kursJahr).sort((a, b) => (zeitraum(a).von || '9').localeCompare(zeitraum(b).von || '9'));
  return `${seg('kursJahr', ui.kursJahr, jahre().map((j) => [j, j]))}
    ${kurse.map((k) => {
      const z = zeitraum(k), st = kursStatus(k), bel = belegung(k);
      return `<a class="karte kurs-karte" href="#/kurs/${k.id}"><div class="karte-h"><h2>${esc(k.name)}</h2><span class="chip ${st === 'läuft' ? 'lila' : st === 'abgeschlossen' ? 'grau' : ''}">${st}</span></div>
        <p class="hint">${range(z.von, z.bis)}${k.ort ? ` · ${esc(k.ort)}` : ''}${k.pruefung ? ` · Prüfung ${dd(k.pruefung)}` : ''}</p>
        <div class="belegung">${S.ausbildungen.map((a) => { const n = bel[a.id] || 0, m = a.maxTN || 0; return `<div><span>${esc(a.kurz || a.name)}</span><span class="bar"><i style="width:${m ? Math.min(100, n / m * 100) : 0}%;--c:${AUS_FARBE[a.id] || '#8b6cf0'}"></i></span><b>${n}/${m || '–'}</b></div>`; }).join('')}</div></a>`;
    }).join('') || '<p class="leer">Keine Kurse in diesem Jahr.</p>'}
    <p class="hint mitte">Kurse und Termine werden am PC angelegt.</p>`;
}
function pKurs(id) {
  const k = kurs(id);
  if (!k) return `<div class="leer">Kurs nicht gefunden.</div>`;
  const tn = anIm(k.id).sort((a, b) => kNameSort(kunde(a.kundeId) || {}).localeCompare(kNameSort(kunde(b.kundeId) || {})));
  const offen = tn.filter((a) => a.status === 'angemeldet');
  const zeigeErgebnis = k.pruefung ? k.pruefung <= addDays(heute(), 3) : kursStatus(k) === 'abgeschlossen';
  return `<section class="karte"><div class="karte-h"><h1 class="h-k">${esc(k.name)}</h1><span class="chip">${kursStatus(k)}</span></div><p class="hint">${esc(k.ort || '')}${k.notiz ? ` · ${esc(k.notiz)}` : ''}</p>
      <div class="liste">${(k.module || []).map((m) => {
        const wer = S.ausbildungen.filter((a) => a.module.includes(m.nr)).map((a) => a.kurz || a.name).join(', ');
        return `<div class="zeile agenda ${(m.bis || m.von) < heute() ? 'vorbei' : ''}">${datumBlock(m.von)}<span class="balken" style="--c:#3de6d6"></span><span class="z-m"><b>Modul ${m.nr}</b><small>${ddWt(m.von).split(',')[0]} ${range(m.von, m.bis)} · ${esc(wer)}</small></span></div>`;
      }).join('')}
      ${k.pruefung ? `<div class="zeile agenda">${datumBlock(k.pruefung)}<span class="balken" style="--c:#b28eff"></span><span class="z-m"><b>Prüfung</b><small>${ddWt(k.pruefung)}</small></span></div>` : ''}</div></section>
    ${zeigeErgebnis && offen.length ? `<div class="note warn">${ic('award')}<p><b>${offen.length} Prüfungsergebnis(se) offen.</b></p></div>${btn('pruefung', 'Prüfungsergebnisse eintragen', { icon: 'award', cls: 'primary block', data: `data-id="${k.id}"` })}` : ''}
    <section class="karte"><h2>Teilnehmer (${tn.filter(aktiv).length})</h2><div class="liste">${tn.map((an) => {
      const kd = kunde(an.kundeId);
      return zeile({ href: `#/kunde/${kd?.id}`, links: avatar(kd, an), titel: esc(kName(kd)), sub: `${esc(aus(an.ausbildungId)?.kurz || '')}${kd?.hund?.name ? ` · 🐾 ${esc(kd.hund.name)}` : ''}`, rechts: an._p ? wartet(an) : anStatusChip(an) });
    }).join('') || '<p class="leer">Noch keine Teilnehmer.</p>'}</div>
    ${tn.length && !(zeigeErgebnis && offen.length) ? btn('pruefung', 'Prüfungsergebnisse', { icon: 'award', cls: 'block', data: `data-id="${k.id}"` }) : ''}</section>`;
}
function pruefungSheet(kursId, nurId = '') {
  const k = kurs(kursId);
  const tn = anIm(kursId).filter((a) => aktiv(a) && !a.id.startsWith('p:')).filter((a) => !nurId || a.id === nurId);
  ui.d.pr = { kursId, status: 'bestanden', wdhNotiz: '', datum: k?.pruefung && k.pruefung <= heute() ? k.pruefung : heute(), wahl: Object.fromEntries(tn.map((a) => [a.id, nurId ? true : a.status === 'angemeldet'])) };
  oeffneSheet(() => ({
    title: nurId ? 'Prüfungsergebnis' : `Prüfung ${k?.name || ''}`,
    body: `<div class="form">${fld('Ergebnis', sel(ui.d, 'pr.status', [['bestanden', 'bestanden'], ['teilweise_zert', 'teilweise bestanden mit Zertifikat'], ['teilweise', 'teilweise bestanden ohne Zertifikat'], ['nicht_bestanden', 'nicht bestanden']], { attrs: 'data-r="1"' }))}
      ${mitDatum(ui.d.pr.status) ? fld('Prüfung am', inp(ui.d, 'pr.datum', { type: 'date' })) : ''}${istTeilweise(ui.d.pr.status) ? fld('Was muss wiederholt werden?', inp(ui.d, 'pr.wdhNotiz', { ph: 'z. B. Theorie' })) : ''}</div>
      <div class="auswahl">${tn.map((an) => { const kd = kunde(an.kundeId); return `<label class="check"><input type="checkbox" data-b="pr.wahl.${an.id}" data-t="bool" ${ui.d.pr.wahl[an.id] ? 'checked' : ''}><span><b>${esc(kName(kd))}</b><small>${esc(aus(an.ausbildungId)?.kurz || '')} · ${STATUS_AN[an.status] || ''}</small></span></label>`; }).join('')}</div>
      <p class="hint">${ui.d.pr.status === 'bestanden' ? `Die Erinnerung zur Rezertifizierung wird ${dauerText(S.ausbildungen[0]?.rezertMonate)} später automatisch vorgemerkt.` : istTeilweise(ui.d.pr.status) ? 'Die Prüfung muss innerhalb eines Jahres wiederholt werden. Das Team erscheint unter Mehr › Prüfung.' : ''}</p>`,
    foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="pruefungSetzen">${ic('check', 18)}Eintragen</button>`,
  }));
}

function pAusbildungen() {
  return S.ausbildungen.map((a) => `<section class="karte" style="--c:${AUS_FARBE[a.id] || '#8b6cf0'}"><div class="karte-h"><h2><span class="punkt"></span>${esc(a.name)}</h2></div>
    ${kv([['Module', a.module.join(', ')], ['max. Teilnehmer', a.maxTN || '–'], ['Preise', (a.preise || []).map((p) => `ab ${p.ab}: <b>${eur(p.betrag)}</b>`).join('<br>')], ['Rezertifizierung', `alle ${dauerText(a.rezertMonate)}`], ['Rechnungstext', esc(a.leistung || '')]])}</section>`).join('') +
    `<section class="karte"><h2>Rezertifizierung</h2>${kv((S.settings?.rezertPreise || []).map((p) => [esc(p.art), eur(p.betrag)]))}</section><p class="hint mitte">Preise werden am PC geändert.</p>`;
}

// ================= E-Mail-Versand =================
function pVersand() {
  const jobs = [...S.mails].filter((j) => (ui.vFilter === 'offen' ? ['geplant', 'freigabe', 'senden', 'fehler'].includes(j.status) : j.status === 'gesendet'))
    .sort((a, b) => (b.gesendet || b.faellig || '').localeCompare(a.gesendet || a.faellig || ''));
  const auto = S.settings?.auto?.aktiv;
  return `${seg('vFilter', ui.vFilter, [['offen', 'Geplant & offen'], ['gesendet', 'Gesendet']])}
    <p class="zaehler">${auto ? 'Automatik an: fällige E-Mails sendet der PC von selbst.' : 'Automatik aus: E-Mails warten auf Freigabe.'}</p>
    <div class="liste karte flach">${jobs.map((j) => { const k = kunde(j.kundeId); return zeile({ act: 'jobAnsehen', data: `data-id="${j.id}"`, links: `<span class="zi">${ic(j.art === 'rechnung' ? 'receipt' : 'award')}</span>`, titel: `${artLabel(j.art)} · ${esc(kName(k))}`, sub: `${esc(j.an)} · ${j.gesendet ? stamp(j.gesendet) : dd(j.faellig)}`, rechts: jobChip(j) }); }).join('') || '<p class="leer">Keine E-Mails.</p>'}</div>`;
}
function jobSheet(id) {
  const j = byId(S.mails, id);
  const kann = j && !j._p && !['gesendet', 'verworfen'].includes(j.status);
  oeffneSheet(() => ({
    title: artLabel(j.art),
    body: `${kv([['An', esc(j.an)], ['Betreff', esc(j.betreff)], ['Status', jobChip(j)], ['Fehler', j.fehler ? `<span class="rot">${esc(j.fehler)}</span>` : ''], ['Anhang', (j.anhaenge || []).map((a) => esc(a.split('/').pop())).join(', ')]])}
      <div class="mailtext offen"><p>${esc(j.text || '').replace(/\n/g, '<br>')}</p></div>`,
    foot: kann ? `<button class="btn danger" data-act="jobVerwerfen" data-id="${j.id}">Verwerfen</button><button class="btn primary" data-act="jobSenden" data-id="${j.id}">${ic('send', 18)}Jetzt senden</button>` : '',
  }));
}

// ================= Änderungen (Aufträge) =================
function pAuftraege() {
  const aus_ = X.ausgang, pen = X.pending(), ver = X.verlauf();
  const pc = X.zustand.pc;
  return `<div class="note info">${ic('info')}<p>Änderungen vom Handy führt das Programm am PC aus – meist innerhalb von 1–2 Minuten, wenn der PC läuft. ${pc?.zeit ? `PC zuletzt aktiv <b>${vorWann(pc.zeit)}</b>.` : 'Der PC hat sich noch nicht gemeldet.'}</p></div>
    ${aus_.length ? `<section class="karte"><div class="karte-h"><h2>Noch auf dem Handy</h2>${btn('ausgangSenden', 'Übertragen', { icon: 'refresh', cls: 'sm' })}</div>${X.zustand.ausgangFehler ? `<p class="hint gelb">${esc(X.zustand.ausgangFehler)}</p>` : ''}
      <div class="liste">${aus_.map((a) => `<div class="zeile"><span class="zi">${ic('cloud')}</span><span class="z-m"><b>${esc(a.text)}</b><small>${vorWann(a.zeit)}${a.dateien?.length ? ` · ${a.dateien.length} Foto(s)` : ''}</small></span><button class="ibtn" data-act="auftragWeg" data-id="${a.id}" aria-label="Verwerfen">${ic('trash', 18)}</button></div>`).join('')}</div></section>` : ''}
    <section class="karte"><h2>Wartet auf den PC</h2>${pen.length ? `<div class="liste">${pen.map((a) => `<div class="zeile"><span class="zi">${ic('hourglass')}</span><span class="z-m"><b>${esc(a.text)}</b><small>übertragen ${vorWann(a.gesendet || a.zeit)}</small></span><button class="ibtn" data-act="auftragWeg" data-id="${a.id}" aria-label="Zurückziehen">${ic('x', 18)}</button></div>`).join('')}</div>` : '<p class="leer">Nichts – alles ausgeführt.</p>'}</section>
    ${ver.length ? `<section class="karte"><h2>Zuletzt ausgeführt</h2><div class="liste">${ver.slice(0, 25).map((v) => `<div class="zeile"><span class="zi ${v.ok ? 'ok' : 'bad'}">${ic(v.ok ? 'check' : 'alert')}</span><span class="z-m"><b>${esc(v.text)}</b><small>${v.ok ? '' : `<span class="rot">${esc(v.fehler)}</span> · `}${vorWann(v.erledigt)}</small></span></div>`).join('')}</div></section>` : ''}`;
}

// ================= Verbindung =================
function pVerbindung() {
  const z = X.zustand, pc = z.pc;
  const b = X.basis();
  return `<section class="karte"><h2>Dropbox</h2>${kv([['Status', X.verbunden() ? '<span class="chip ok">verbunden</span>' : '<span class="chip bad">nicht verbunden</span>'], ['Datenordner', esc(b === '' ? 'App-Ordner (Dropbox › Apps › Name der Dropbox-App)' : b || '–')],
      ['Stand der Daten', z.stand ? vorWann(z.stand) : '–'], ['App-Schlüssel', esc(X.appKey())]])}
      <div class="knoepfe senkrecht">${btn('sync', 'Jetzt abgleichen', { icon: 'refresh', cls: 'block' })}${btn('ordnerSuchen', 'Datenordner neu suchen', { icon: 'search', cls: 'block' })}</div></section>
    <section class="karte"><h2>PC</h2>${pc ? kv([['Zuletzt aktiv', vorWann(pc.zeit)], ['Rechner', esc(pc.rechner || '')], ['Programm', esc(pc.version || '')]]) : '<p class="leer">Der PC hat sich noch nicht gemeldet. Das Programm „Hand in Pfote“ (ab Version 1.1) am PC starten – der Datenordner muss in der Dropbox liegen.</p>'}</section>
    <section class="karte"><h2>Auf diesem Handy</h2><p class="hint">Gespeichert sind nur der letzte Datenstand (für unterwegs ohne Netz) und die Anmeldung bei Dropbox. Kundendaten sind so sicher wie das Handy selbst – bitte mit Displaysperre schützen.</p>
      <div class="knoepfe senkrecht">${btn('cacheWeg', 'Gespeicherten Datenstand löschen', { icon: 'trash', cls: 'block' })}${btn('abmelden', 'Von Dropbox abmelden', { icon: 'logout', cls: 'danger block' })}</div></section>
    <p class="hint mitte">Handy-App ${VERSION}</p>`;
}

function pKeineDaten() {
  return `<section class="karte"><h2>Verbunden – aber noch keine Daten</h2>
    <p>Die Dropbox ist verbunden, die Daten des PC-Programms sind dort aber noch nicht zu finden.</p>
    <ol class="schritte"><li>Am PC in der Dropbox den Ordner <b>Apps › (Name der Dropbox-App)</b> öffnen, z. B. Apps › HandInPfote-Tine. Er entsteht durch die Anmeldung – evtl. ein paar Minuten warten.</li>
      <li>In „Hand in Pfote“ am PC: <b>Einstellungen › Ablage &amp; Sicherung › Anderen Ordner wählen …</b> und genau diesen Ordner wählen. Daten und Kundenordner werden mitkopiert.</li>
      <li>Kurz warten, bis die Dropbox abgeglichen hat, dann hier „Erneut suchen“.</li></ol>
    ${btn('ordnerSuchen', 'Erneut suchen', { icon: 'search', cls: 'primary block' })}</section>`;
}

function pEinrichten() {
  const key = X.appKey();
  return `<section class="hallo mitte"><div class="logo-gross">${LOGO}</div><h1>Hand in Pfote</h1><p>Kursverwaltung fürs Handy</p></section>
    ${ui.anmeldeFehler ? `<div class="note bad">${ic('alert')}<p>${esc(ui.anmeldeFehler)}</p></div>` : ''}
    <section class="karte"><h2>Mit der Dropbox verbinden</h2>
      <p class="hint">Die App liest die Daten, die das Programm am PC in die Dropbox legt. Dafür einmal den App-Schlüssel aus der Dropbox-App-Konsole eintragen (siehe Anleitung).</p>
      <div class="form">${fld('App-Schlüssel (App key)', `<input id="appKey" value="${esc(key)}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="z. B. a1b2c3d4e5f6g7h">`)}</div>
      <p class="hint">In der App-Konsole unter „Redirect URIs“ muss genau diese Adresse stehen:</p>
      <div class="kopierfeld"><code id="redir">${esc(X.redirectUri())}</code><button class="ibtn" data-act="kopieren" aria-label="Kopieren">${ic('copy', 18)}</button></div>
      ${btn('verbinden', 'Mit Dropbox verbinden', { icon: 'cloud', cls: 'primary block' })}</section>
    <p class="hint mitte">Kundendaten werden nur zwischen diesem Handy und Ihrer Dropbox übertragen.</p>`;
}

// ================= Datei ansehen =================
function pDatei(rel) {
  const name = rel.split('/').pop();
  after.push(async () => {
    const box = $('#datei-box');
    try {
      const link = await X.tempLink(X.voll(rel));
      const knopf = $('#datei-extern');
      if (knopf) { knopf.href = link; knopf.classList.remove('aus'); }
      if (/\.(jpe?g|png|gif|webp)$/i.test(name)) { box.innerHTML = `<img src="${esc(link)}" alt="${esc(name)}">`; return; }
      if (/\.pdf$/i.test(name)) {
        const node = await (await erkennung()).vorschau({ name, pfad: rel, typ: '.pdf' }, Math.min(900, box.clientWidth || 360), 30);
        if ($('#datei-box')) { box.innerHTML = ''; box.appendChild(node); }
        return;
      }
      box.innerHTML = `<div class="leer">Keine Vorschau für diesen Dateityp – „Im Browser öffnen“ verwenden.</div>`;
    } catch (e) {
      if (box) box.innerHTML = `<div class="note bad"><p>${e.tag === 'not_found' ? 'Die Datei ist noch nicht in der Dropbox angekommen.' : esc(e.message)}</p></div>`;
    }
  });
  return `<p class="dateiname">${esc(name)}</p><a id="datei-extern" class="btn block aus" target="_blank" rel="noopener">${ic('ext', 18)}<span>Im Browser öffnen / teilen</span></a>
    <div id="datei-box" class="datei-box"><div class="laden"><div class="spinner"></div></div></div>`;
}

// ================= Termin =================
function terminSheet(t) {
  ui.d.t = t ? ohneMarken(t) : { id: '', titel: '', art: TERMINARTEN[0], datum: ui.kalTag || heute(), bisDatum: '', von: '', bis: '', ort: '', notiz: '' };
  oeffneSheet(() => ({
    title: t ? 'Termin bearbeiten' : 'Neuer Termin',
    body: `<div class="form">${fld('Titel', inp(ui.d, 't.titel', { ph: 'z. B. Orientierungsseminar' }))}${fld('Art', sel(ui.d, 't.art', TERMINARTEN.map((a) => [a, a])))}
      ${fld('Datum', inp(ui.d, 't.datum', { type: 'date' }), 'halb')}${fld('bis (optional)', inp(ui.d, 't.bisDatum', { type: 'date' }), 'halb')}
      ${fld('von', inp(ui.d, 't.von', { type: 'time' }), 'halb')}${fld('bis', inp(ui.d, 't.bis', { type: 'time' }), 'halb')}
      ${fld('Ort', inp(ui.d, 't.ort'))}${fld('Notiz', area(ui.d, 't.notiz', { rows: 2 }))}</div>`,
    foot: `${t ? `<button class="btn danger" data-act="terminLoeschen">${ic('trash', 18)}</button>` : ''}<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="terminSpeichern">${ic('check', 18)}Speichern</button>`,
  }));
}

function anmeldungSheet(an0, kundeId) {
  ui.d.an = an0 ? { zahlung: '', wunschtermine: '', ...ohneMarken(an0), rechnung: false } : { id: '', kundeId, ausbildungId: '', kursId: '', status: 'angemeldet', bestanden: '', preis: 0, notiz: '', rechnung: true, zahlung: '', wunschtermine: '' };
  const kopf = () => {
    const d = ui.d.an;
    const a = aus(d.ausbildungId), k = kurs(d.kursId);
    const kk0 = kunde(d.kundeId);
    const osHinweis = !an0 && kk0 && !osOk(kk0) ? `<div class="note">${ic('info')}<p>Laut Unterlagen ${osVon(kk0).status === 'angemeldet' ? 'ist das Orientierungsseminar noch nicht abgeschlossen' : 'noch kein Orientierungsseminar besucht'} – es ist Voraussetzung für die Ausbildung.</p></div>` : '';
    return `${osHinweis}${an0 ? `<div class="form">${fld('Ausbildung', sel(ui.d, 'an.ausbildungId', S.ausbildungen.map((x) => [x.id, x.name]), { attrs: 'data-r="1"' }))}
      ${fld('Kurs', sel(ui.d, 'an.kursId', [...S.kurse].sort((x, y) => (zeitraum(x).von || '9').localeCompare(zeitraum(y).von || '9')).map((x) => [x.id, `${x.name} · ab ${dd(zeitraum(x).von)}`])))}</div>`
      : ausbildungKursFelder(ui.d, 'an')}
      <div class="form">${an0 ? fld('Status', sel(ui.d, 'an.status', Object.entries(STATUS_AN), { attrs: 'data-r="1"' }), 'halb') : ''}${mitDatum(d.status) ? fld(d.status === 'bestanden' ? 'Bestanden am' : 'Prüfung am', inp(ui.d, 'an.bestanden', { type: 'date' }), 'halb') : ''}
      ${an0 && istTeilweise(d.status) ? `${fld('Was muss wiederholt werden?', inp(ui.d, 'an.wdhNotiz', { ph: 'z. B. praktischer Teil' }))}${fld('Wiederholung im Kurs', sel(ui.d, 'an.wdhKursId', [['', '– noch offen –'], ...[...S.kurse].filter((x) => kursStatus(x) !== 'abgeschlossen').sort((x, y) => (zeitraum(x).von || '9').localeCompare(zeitraum(y).von || '9')).map((x) => [x.id, `${x.name}${x.pruefung ? ` · Prüfung ${dd(x.pruefung)}` : ''}`])]))}
        <p class="hint">Wiederholung innerhalb eines Jahres${d.bestanden ? `, also bis ${dd(addMonths(d.bestanden, 12))}` : ''}.</p>` : ''}
      ${an0 ? fld('Zahlung', sel(ui.d, 'an.zahlung', ZAHL_OPTS, { attrs: 'data-r="1"' }), 'halb') : ''}${fld(`Preis € (leer = ${a && k ? eur(preisFuer(a, +k.jahr, d.zahlung)) : 'laut Ausbildung'})`, inp(ui.d, 'an.preis', { type: 'number' }), 'halb')}
      ${an0 && d.zahlung === 'raten' ? `${fld('Anzahl Raten', inp(ui.d, 'an.ratenAnzahl', { type: 'number', t: 'int' }), 'halb')}${fld('je Rate €', inp(ui.d, 'an.ratenBetrag', { type: 'number' }), 'halb')}${fld('Erste Rate am', inp(ui.d, 'an.ratenAb', { type: 'date' }), 'halb')}` : ''}
      ${fld('Notiz', inp(ui.d, 'an.notiz'))}</div>`;
  };
  oeffneSheet(() => ({
    title: an0 ? 'Anmeldung bearbeiten' : 'Neue Anmeldung',
    body: kopf(),
    foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="anSpeichern">${ic('check', 18)}Speichern</button>`,
  }));
}

// ---------- Blätter ----------
function oeffneSheet(fn) { ui.sheetFn = fn; sheet(fn()); }
function sheetNeu() {
  if (!ui.sheetFn || !sheetOffen()) return;
  const b = $('#sheet-root .sheet-b');
  const y = b ? b.scrollTop : 0;
  const s = ui.sheetFn();
  $('#sheet-root .sheet-b').innerHTML = s.body;
  if (s.foot !== undefined && $('#sheet-root .sheet-f')) $('#sheet-root .sheet-f').innerHTML = s.foot;
  $('#sheet-root .sheet-b').scrollTop = y;
}
function sheetZu() { ui.sheetFn = null; closeSheet(); if (ui.renderOffen) render(); }

// ================= Aktionen =================
async function sync(manuell = false) {
  if (!X.verbunden()) return;
  try {
    const m = await X.abgleichen({ leise: !manuell });
    for (const e of m || []) toast(e.ok ? `Erledigt: ${e.text}` : `Nicht ausgeführt: ${e.text} – ${e.fehler}`, e.ok ? 'ok' : 'bad');
  } catch (e) { if (manuell) toast(e.message, 'bad'); }
}

const A = {
  sync: () => sync(true),
  sheetZu,
  kopieren: async () => { try { await navigator.clipboard.writeText(X.redirectUri()); toast('Adresse kopiert'); } catch { toast('Bitte die Adresse von Hand kopieren.'); } },
  verbinden: async () => { try { await X.anmelden($('#appKey').value); } catch (e) { toast(e.message, 'bad'); } },
  ordnerSuchen: async () => { X.LS.set('basis', null); X.zustand.basisFehlt = false; await sync(true); render(); },
  abmelden: async () => { if (await confirmDlg('Von der Dropbox abmelden? Der gespeicherte Datenstand auf diesem Handy wird gelöscht. Nicht übertragene Änderungen gehen verloren.', { ok: 'Abmelden', danger: true })) { await X.abmelden(); S = null; location.hash = '#/einrichten'; render(); } },
  cacheWeg: async () => { if (await confirmDlg('Gespeicherten Datenstand löschen? Er wird beim nächsten Abgleich neu geladen.', { ok: 'Löschen' })) { await X.lokaleDatenLoeschen(); S = null; render(); sync(true); } },
  ausgangSenden: async () => { await X.ausgangSenden(); render(); },
  auftragWeg: async (el) => {
    if (!(await confirmDlg('Diese Änderung zurückziehen? Sie wird dann nicht ausgeführt.', { ok: 'Zurückziehen', danger: true }))) return;
    try { const ok = await X.auftragZurueckziehen(el.dataset.id); toast(ok ? 'Zurückgezogen' : 'Zu spät – der PC hat die Änderung schon übernommen.', ok ? '' : 'bad'); } catch (e) { toast(e.message, 'bad'); }
    S = ansicht(); render();
  },
  // Filter
  kFilter: (el) => { ui.kFilter = el.dataset.k; render(); },
  eFilter: (el) => { ui.eFilter = el.dataset.k; render(); },
  reFilter: (el) => { ui.reFilter = el.dataset.k; render(); },
  rzFilter: (el) => { ui.rzFilter = el.dataset.k; render(); },
  vFilter: (el) => { ui.vFilter = el.dataset.k; render(); },
  kursJahr: (el) => { ui.kursJahr = +el.dataset.k; render(); },
  kalMonat: (el) => { const [y, m] = ui.kalMonat.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.n, 1); ui.kalMonat = iso(d).slice(0, 7); ui.kalTag = ''; render(); },
  kalHeute: () => { ui.kalMonat = heute().slice(0, 7); ui.kalTag = ''; render(); },
  kalTag: (el) => { ui.kalTag = el.dataset.d === ui.kalTag ? '' : el.dataset.d; render(); },
  // Anmeldeformular
  foTyp: (el) => { ui.d.fo.typ = el.dataset.k; render(); },
  formularTeilen: async () => {
    const typ = ui.d.fo?.typ || 'anmeldung';
    const f = ui.formulare?.[typ]?.datei;
    if (!f) { toast('Das Formular wird noch geladen – bitte gleich noch einmal tippen.'); if (!ui.formulare?.[typ]?.laedt) formularLaden(typ); return; }
    const daten = { files: [f], title: FORMULARE[typ].titel };
    if (navigator.canShare && navigator.canShare(daten)) {
      try { await navigator.share(daten); } catch (e) { if (e.name !== 'AbortError') toast('Teilen nicht möglich: ' + e.message, 'bad'); }
      return;
    }
    // ohne Teilen-Funktion: Datei herunterladen
    const url = URL.createObjectURL(f);
    const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast('Formular heruntergeladen – jetzt z. B. per WhatsApp anhängen.');
  },
  formularGmx: async () => {
    const d = ui.d.fo;
    const an = (d.an || '').trim();
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(an)) return toast('Bitte eine gültige E-Mail-Adresse eintragen.', 'bad');
    const F = FORMULARE[d.typ || 'anmeldung'];
    if (!(await confirmDlg(`${F.titel} an ${an} senden?`, { ok: 'Senden' }))) return;
    await senden('formularSenden', { an, kundeId: d.kundeId || '', typ: d.typ || 'anmeldung' }, `${F.kurz} an ${an}`);
    toast('Wird gesendet, sobald der PC den Auftrag ausführt', 'ok');
    d.an = d.kundeId ? d.an : '';
    render();
  },
  // Kunden
  kundeNeu: () => kundeSheet(null),
  kundeBearbeiten: (el) => kundeSheet(kunde(el.dataset.id)),
  kundeSpeichern: async () => {
    const k = ui.d.k, an = ui.d.kan;
    const f = kundePruefen(k);
    if (f) return toast(f, 'bad');
    if (!k.id && an.ausbildungId && !an.kursId) return toast('Bitte einen Kurs wählen.', 'bad');
    sheetZu();
    if (k.id) await senden('save', { kind: 'kunde', obj: k }, `Kunde ${kName(k)} geändert`);
    else await senden('handyKunde', { kunde: k, ausbildungId: an.ausbildungId, kursId: an.ausbildungId ? an.kursId : '', rechnung: !!(an.ausbildungId && an.rechnung), ...(an.ausbildungId ? zahlArgs(an) : {}) }, `Neuer Kunde ${kName(k)}${an.ausbildungId ? ` (${aus(an.ausbildungId)?.kurz})` : ''}`);
    toast('Gespeichert – wird an den PC übertragen', 'ok');
  },
  dateienNeu: (el) => { delete ui.dateien[el.dataset.id]; render(); },
  osRechnung: async (el) => {
    const k = kunde(el.dataset.id);
    if (!(await confirmDlg(`Rechnung über ${eur(S.settings?.orientierungPreis || 99)} für das Orientierungsseminar an ${k.email || '(keine E-Mail)'} senden?`, { ok: 'Senden' }))) return;
    await senden('rechnungOrientierung', { kundeId: k.id }, `Rechnung Orientierungsseminar: ${kName(k)}`);
    toast('Wird am PC erstellt und gesendet', 'ok');
  },
  osTeilgenommen: async (el) => {
    const k = ohneMarken(kunde(el.dataset.id));
    k.orientierung = { ...(k.orientierung || {}), status: 'teilgenommen' };
    await senden('save', { kind: 'kunde', obj: k }, `Orientierungsseminar: ${kName(k)} hat teilgenommen`);
    toast('Teilnahme eingetragen', 'ok');
  },
  anNeu: (el) => anmeldungSheet(null, el.dataset.id),
  anBearbeiten: (el) => anmeldungSheet(byId(S.anmeldungen, el.dataset.id)),
  anSpeichern: async () => {
    const d = ui.d.an;
    if (!d.ausbildungId || !d.kursId) return toast('Bitte Ausbildung und Kurs wählen.', 'bad');
    const { rechnung: re, ...x } = d;
    if (!mitDatum(x.status)) x.bestanden = '';
    else if (!x.bestanden) x.bestanden = kurs(x.kursId)?.pruefung || heute();
    sheetZu();
    const k = kunde(x.kundeId);
    await senden('handyAnmeldung', { anmeldung: x, rechnung: !x.id && !!re }, `${x.id ? 'Anmeldung geändert' : 'Neue Anmeldung'}: ${kName(k)} · ${aus(x.ausbildungId)?.kurz} ${kurs(x.kursId)?.name}`);
    toast('Gespeichert – wird an den PC übertragen', 'ok');
  },
  ergebnis: (el) => { const an = byId(S.anmeldungen, el.dataset.id); pruefungSheet(an.kursId, an.id); },
  pruefung: (el) => pruefungSheet(el.dataset.id),
  pruefungSetzen: async (el) => {
    const d = ui.d.pr;
    const ids = Object.entries(d.wahl).filter(([, v]) => v).map(([k]) => k);
    if (!ids.length) return toast('Bitte mindestens ein Team auswählen.', 'bad');
    const s = d.status || 'bestanden';
    if (mitDatum(s) && !d.datum) return toast('Bitte das Datum angeben.', 'bad');
    sheetZu();
    await senden('handyPruefung', { anmeldungIds: ids, status: s, datum: d.datum, wdhNotiz: istTeilweise(s) ? d.wdhNotiz || '' : '' }, `${ids.length} Team(s) ${STATUS_AN[s]}${mitDatum(s) ? ` am ${dd(d.datum)}` : ''} (${kurs(d.kursId)?.name || ''})`);
    toast(s === 'bestanden' ? `Eingetragen – Erinnerung in ${dauerText(S.ausbildungen[0]?.rezertMonate)} wird vorgemerkt` : istTeilweise(s) ? 'Eingetragen – Wiederholung innerhalb eines Jahres' : 'Eingetragen', 'ok');
  },
  // Rechnungen
  rechnungNeu: (el) => rechnungNeuSheet(el.dataset.id),
  rechnungAnlegen: async () => {
    const d = ui.d.re;
    const an = byId(S.anmeldungen, d.anmeldungId);
    sheetZu();
    await senden('rechnungErstellen', { anmeldungId: d.anmeldungId, senden: !!d.senden }, `Rechnung für ${kName(kunde(an.kundeId))}${d.senden ? ' (mit E-Mail)' : ''}`);
    toast('Rechnung wird am PC erstellt', 'ok');
  },
  reBezahlt: (el) => {
    ui.d.bz = { id: el.dataset.id, datum: heute() };
    oeffneSheet(() => ({ title: 'Zahlungseingang', body: `<div class="form">${fld('Bezahlt am', inp(ui.d, 'bz.datum', { type: 'date' }))}</div>`,
      foot: `<button class="btn" data-act="sheetZu">Abbrechen</button><button class="btn primary" data-act="bezahltSpeichern">${ic('check', 18)}Als bezahlt markieren</button>` }));
  },
  bezahltSpeichern: async () => { const d = ui.d.bz; const r = rechnung(d.id); sheetZu(); await senden('rechnungStatus', { id: d.id, status: 'bezahlt', datum: d.datum || heute() }, `Rechnung ${r?.nr} bezahlt am ${dd(d.datum)}`); toast('Als bezahlt markiert', 'ok'); },
  reOffen: async (el) => { const r = rechnung(el.dataset.id); if (await confirmDlg(`Zahlung für ${r.nr} zurücknehmen?`, { ok: 'Zurücknehmen' })) await senden('rechnungStatus', { id: r.id, status: 'offen' }, `Rechnung ${r.nr} wieder offen`); },
  reSenden: async (el) => { const r = rechnung(el.dataset.id); const k = kunde(r.kundeId); if (await confirmDlg(`Rechnung ${r.nr} an ${k?.email || '(keine E-Mail)'} senden?`, { ok: 'Senden' })) { await senden('rechnungSenden', { id: r.id }, `Rechnung ${r.nr} senden`); toast('Wird gesendet, sobald der PC den Auftrag ausführt', 'ok'); } },
  reStorno: async (el) => { const r = rechnung(el.dataset.id); if (await confirmDlg(`Rechnung ${r.nr} über ${eur(r.summe)} stornieren? Es entsteht eine Stornorechnung mit eigener Nummer.`, { ok: 'Stornieren', danger: true })) await senden('rechnungStorno', { id: r.id }, `Rechnung ${r.nr} stornieren`); },
  reVerwerfen: async (el) => { if (await confirmDlg('Die vorgemerkte Rechnung verwerfen?', { ok: 'Verwerfen', danger: true })) { await senden('rechnungVerwerfen', { id: el.dataset.id }, 'Vorgemerkte Rechnung verwerfen'); location.hash = '#/rechnungen'; } },
  jobAnsehen: (el) => jobSheet(el.dataset.id),
  jobSenden: async (el) => { const j = byId(S.mails, el.dataset.id); sheetZu(); await senden('mailFreigeben', { id: j.id }, `E-Mail an ${j.an} senden`); toast('Wird gesendet, sobald der PC den Auftrag ausführt', 'ok'); },
  jobVerwerfen: async (el) => { const j = byId(S.mails, el.dataset.id); if (!(await confirmDlg('Diese E-Mail verwerfen? Sie wird dann nicht gesendet.', { ok: 'Verwerfen', danger: true }))) return; sheetZu(); await senden('mailVerwerfen', { id: j.id }, `E-Mail an ${j.an} verwerfen`); },
  // Rezertifizierung
  rzAktionen: (el) => rzAktionen(el.dataset.id),
  rzErinnern: async (el) => { const an = byId(S.anmeldungen, el.dataset.id); const k = kunde(an.kundeId); if (!(await confirmDlg(`Erinnerung zur Rezertifizierung jetzt an ${k.email} senden?`, { ok: 'Senden' }))) return; sheetZu(); await senden('rezertErinnern', { anmeldungId: an.id }, `Rezert.-Erinnerung an ${kName(k)}`); toast('Wird gesendet, sobald der PC den Auftrag ausführt', 'ok'); },
  rzErledigt: (el) => rzErledigtSheet(el.dataset.id),
  rzSpeichern: async () => {
    const d = ui.d.rz;
    if (!d.datum) return toast('Bitte das Datum angeben.', 'bad');
    if (d.rechnung && !(+d.betrag > 0)) return toast('Bitte einen Betrag angeben oder „Rechnung“ ausschalten.', 'bad');
    const an = byId(S.anmeldungen, d.anmeldungId);
    sheetZu();
    await senden('rezertErledigt', { anmeldungId: d.anmeldungId, datum: d.datum, art: d.art, notiz: d.notiz, rechnung: !!d.rechnung, betrag: +d.betrag || 0 }, `Rezertifizierung ${kName(kunde(an.kundeId))} am ${dd(d.datum)}`);
    toast('Eingetragen', 'ok');
  },
  // Termine
  terminNeu: () => terminSheet(null),
  terminBearbeiten: (el) => terminSheet(byId(S.termine, el.dataset.id)),
  terminSpeichern: async () => {
    const t = ui.d.t;
    if (!t.titel.trim() || !t.datum) return toast('Bitte Titel und Datum angeben.', 'bad');
    if (t.id.startsWith('p:')) return toast('Dieser Termin wartet noch auf den PC.', 'bad');
    sheetZu();
    await senden('save', { kind: 'termin', obj: t }, `Termin ${t.titel} am ${dd(t.datum)}`);
    toast('Termin gespeichert', 'ok');
  },
  terminLoeschen: async () => {
    const t = ui.d.t;
    if (!(await confirmDlg(`Termin „${t.titel}“ löschen?`, { ok: 'Löschen', danger: true }))) return;
    sheetZu();
    await senden('del', { kind: 'termin', id: t.id }, `Termin ${t.titel} löschen`);
  },
  // Posteingang
  peModus: (el) => { const id = route().id; ui.pe[id].modus = el.dataset.k; render(); },
  peArt: (el) => {
    const d = ui.pe[el.dataset.id];
    d.art = el.dataset.k;
    if (d.art === 'orientierung') { d.ausbildungId = ''; d.kursId = ''; d.os = d.os || { termin: '', ausbildungId: '', status: 'angemeldet', eingang: heute() }; }
    render();
  },
  peIgnorieren: async (el) => { if (!(await confirmDlg('Diesen Eintrag ignorieren? Er verschwindet aus „Neu“.', { ok: 'Ignorieren' }))) return; await senden('eingangIgnorieren', { id: el.dataset.id }, 'Posteingang: Eintrag ignorieren'); location.hash = '#/eingang'; },
  peZurueck: async (el) => { await senden('eingangIgnorieren', { id: el.dataset.id, zurueck: true }, 'Posteingang: wieder öffnen'); },
  peUebernehmen: async (el) => {
    const id = el.dataset.id, d = ui.pe[id];
    if (d.modus === 'bestand' && !d.kundeId) return toast('Bitte einen Kunden wählen.', 'bad');
    if (d.modus === 'neu') { const f = kundePruefen(d.kunde); if (f) return toast(f, 'bad'); }
    if (d.ausbildungId && !d.kursId) return toast('Bitte einen Kurs wählen.', 'bad');
    const name = d.modus === 'bestand' ? kName(kunde(d.kundeId)) : kName(d.kunde);
    let kObj = d.kunde;
    if (d.modus === 'bestand') {
      // bestehender Kunde: vorhandene Angaben behalten, leere aus dem Dokument ergänzen, Einwilligungen aus dem neuen Formular übernehmen
      kObj = ohneMarken(kunde(d.kundeId));
      kObj.hund = kObj.hund || {};
      for (const f of Object.keys(d.erkannt)) { const v = getPath(d.kunde, f); if (v && !getPath(kObj, f)) setPath(kObj, f, v); }
      if (Object.keys(d.erkannt).some((f) => f.startsWith('einwilligungen.'))) kObj.einwilligungen = clone(d.kunde.einwilligungen);
    }
    if (d.art === 'orientierung') {
      const alt = d.modus === 'bestand' ? osVon(kunde(d.kundeId)) : {};
      kObj = { ...kObj, orientierung: { ...d.os, status: alt.status === 'teilgenommen' ? 'teilgenommen' : 'angemeldet' } };
      delete kObj.orientierung.erkannt;
      const mitRe = d.osRechnung !== false && !osReVon(d.modus === 'bestand' ? d.kundeId : '');
      await senden('eingangUebernehmen', { id, kundeId: d.modus === 'bestand' ? d.kundeId : '', kunde: kObj, ausbildungId: '', kursId: '', rechnung: mitRe, formular: 'orientierung' }, `Orientierungsseminar übernehmen: ${name}${mitRe ? ' (mit Rechnung)' : ''}`);
      toast('Wird am PC übernommen', 'ok');
      location.hash = '#/eingang';
      return;
    }
    await senden('eingangUebernehmen', { id, kundeId: d.modus === 'bestand' ? d.kundeId : '', kunde: kObj, ausbildungId: d.ausbildungId, kursId: d.ausbildungId ? d.kursId : '', rechnung: !!(d.ausbildungId && d.rechnung),
      ...(d.ausbildungId ? { ...zahlArgs(d), wunschtermine: d.wunschtermine || '' } : {}) },
      `Vertrag übernehmen: ${name}`);
    toast('Wird am PC übernommen', 'ok');
    location.hash = '#/eingang';
  },
  // Foto
  fotoWeg: (el) => { const s = ui.foto.seiten.splice(+el.dataset.i, 1)[0]; if (s?.url) URL.revokeObjectURL(s.url); render(); },
  fotoModus: (el) => { ui.foto.modus = el.dataset.k; render(); },
  fotoKundeModus: (el) => { ui.foto.d.modus = el.dataset.k; render(); },
  fotoVerwerfen: async () => { if (await confirmDlg('Fotos verwerfen?', { ok: 'Verwerfen', danger: true })) { for (const s of ui.foto.seiten) if (s.url) URL.revokeObjectURL(s.url); ui.foto = null; location.hash = '#/eingang'; } },
  fotoSenden: async () => {
    const f = ui.foto, d = f.d;
    if (!f.seiten.length) return toast('Bitte zuerst ein Foto aufnehmen.', 'bad');
    const uebernehmen = f.modus === 'kunde';
    if (uebernehmen) {
      if (d.modus === 'bestand' && !d.kundeId) return toast('Bitte einen Kunden wählen.', 'bad');
      if (d.modus === 'neu') { const fe = kundePruefen(d.kunde); if (fe) return toast(fe, 'bad'); }
      if (d.ausbildungId && !d.kursId) return toast('Bitte einen Kurs wählen.', 'bad');
    }
    f.laeuft = true; render();
    const id = X.neueAuftragsId();
    let nr = 0;
    const dateien = f.seiten.map((s) => { nr++; const endung = s.typ === 'pdf' ? '.pdf' : '.jpg'; const name = s.typ === 'pdf' ? s.name.replace(/[\\/:*?"<>|]/g, '_') : `Vertrag Seite ${nr}${endung}`; return { name, pfad: `_Daten/Handy/Dateien/${id}/${name}`, blob: s.blob }; });
    const name = !uebernehmen ? '' : d.modus === 'bestand' ? kName(kunde(d.kundeId)) : kName(d.kunde);
    const args = { dateien: dateien.map(({ name: n, pfad }) => ({ name: n, pfad })), betreff: uebernehmen ? `Vertrag ${name}` : `Vertrag vom Handy (${dd(heute())})`, uebernehmen,
      kundeId: uebernehmen && d.modus === 'bestand' ? d.kundeId : '', kunde: uebernehmen && d.modus === 'neu' ? d.kunde : leerKunde(), ausbildungId: uebernehmen ? d.ausbildungId : '', kursId: uebernehmen && d.ausbildungId ? d.kursId : '', rechnung: !!(uebernehmen && d.ausbildungId && d.rechnung) };
    try {
      await senden('handyVertrag', args, uebernehmen ? `Vertrag fotografiert: ${name}` : `Vertrag fotografiert (${dateien.length} Seite(n))`, dateien, id);
      for (const s of f.seiten) if (s.url) URL.revokeObjectURL(s.url);
      ui.foto = null;
      toast('Vertrag gespeichert – wird übertragen', 'ok');
      location.hash = uebernehmen ? '#/' : '#/eingang';
    } catch (e) { f.laeuft = false; toast(e.message, 'bad'); render(); }
  },
};
const CHG = {
  fotoKamera: (el) => { fotosHinzu([...el.files]); el.value = ''; },
  fotoDatei: (el) => { fotosHinzu([...el.files]); el.value = ''; },
};

// ---------- Ereignisse ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A' && el.dataset.act === 'sheetZu') { sheetZu(); return; }
  e.preventDefault();
  Promise.resolve(fn(el, e)).catch((err) => toast(err.message, 'bad'));
});
function eingabe(e) {
  const el = e.target;
  if (el.dataset.live === 'kSuche') {
    ui.kSuche = el.value;
    const box = $('#kliste');
    if (box) { const tmp = document.createElement('div'); tmp.innerHTML = pKunden(); box.innerHTML = tmp.querySelector('#kliste').innerHTML; $('.zaehler').textContent = tmp.querySelector('.zaehler').textContent; }
    return;
  }
  if (el.dataset.b) {
    const imPe = el.closest('#main') && route().p === 'pe';
    const root = el.closest('#sheet-root') ? ui.d : imPe ? ui.pe : route().p === 'foto' ? ui.foto : ui.d;
    setPath(root, el.dataset.b, readInput(el));
    if (imPe) { const [id, ...rest] = el.dataset.b.split('.'); if (ui.pe[id]) ui.pe[id].beruehrt[rest.join('.')] = true; }
    if (e.type === 'change' && el.dataset.r) {
      if (el.dataset.r === 'ausbildung') { const pfad = el.dataset.b.replace(/\.ausbildungId$/, ''); const d = getPath(root, pfad); if (d) d.kursId = d.ausbildungId ? vorschlagKurs(d.ausbildungId) : ''; }
      if (el.dataset.r === 'rzArt') { const p = (S.settings?.rezertPreise || []).find((x) => x.art === ui.d.rz.art); if (p) ui.d.rz.betrag = p.betrag; }
      if (el.dataset.r === 'formularKunde') { const k = kunde(ui.d.fo.kundeId); ui.d.fo.an = k?.email || ''; }
      if (el.closest('#sheet-root')) sheetNeu(); else { el.blur(); render(); }
    } else if (e.type === 'change' && el.type === 'checkbox' && el.closest('#sheet-root')) sheetNeu();
  }
  if (e.type === 'change' && el.dataset.chg && CHG[el.dataset.chg]) CHG[el.dataset.chg](el);
}
document.addEventListener('input', eingabe);
document.addEventListener('change', eingabe);
document.addEventListener('focusout', () => setTimeout(() => { if (ui.renderOffen && !document.activeElement?.closest?.('#main input, #main textarea, #main select')) render(); }, 150));
window.addEventListener('hashchange', () => { if (sheetOffen()) { ui.sheetFn = null; closeSheet(); } render(); });
// Kopfzeile der Übersicht ist ganz oben durchsichtig (Bild darunter), beim Scrollen wieder dunkel
const obenPruefen = () => document.body.classList.toggle('oben', window.scrollY < 8);
window.addEventListener('scroll', obenPruefen, { passive: true });
obenPruefen();
window.addEventListener('online', () => { X.ausgangSenden(); sync(false); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && X.verbunden() && X.seitAbgleich() > 20000) sync(false); });
X.beobachten(() => { S = ansicht(); if (!sheetOffen()) render(); else renderKopf(); });

// ---------- Neue Version der App ----------
function swRegistrieren() {
  if (!('serviceWorker' in navigator) || X.LS.get('test.nosw')) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) {
          const t = document.createElement('button');
          t.className = 'toast update'; t.textContent = 'Neue Version der App – tippen zum Aktualisieren';
          t.onclick = () => { w.postMessage('aktivieren'); };
          $('#toasts').appendChild(t);
        }
      });
    });
  }).catch(() => {});
  let neu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!neu) { neu = true; location.reload(); } });
}

// ---------- Start ----------
async function start() {
  swRegistrieren();
  const r = await X.rueckkehr().catch((e) => ({ fehler: e.message }));
  if (r?.fehler) ui.anmeldeFehler = r.fehler;
  if (r?.ok) { toast('Mit Dropbox verbunden', 'ok'); location.hash = '#/'; }
  X.ausCache();
  S = ansicht();
  render();
  if (X.verbunden()) await sync(!!r?.ok);
  setInterval(() => { if (document.visibilityState === 'visible' && X.verbunden() && X.seitAbgleich() > 55000 && !X.zustand.laeuft) sync(false); }, 15000);
}
start();
