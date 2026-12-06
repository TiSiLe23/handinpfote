// Vertragserkennung: liest ausgefüllte PDF-Formulare und PDF-Text (z. B. aus Word gespeichert)
// und ordnet die Angaben den Kundenfeldern zu. Scans ohne Text werden nur angezeigt.

// Handy-Version: Die Dateien kommen aus der Dropbox (Lader wird von der App gesetzt).
import * as pdfjsLib from './vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
let lader = async () => { throw new Error('kein Lader'); };
let bildUrl = async () => '';
export function setzeLader(datenFn, bildFn) { lader = datenFn; bildUrl = bildFn; }

const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');

// Beschriftung → Feld (Anmeldeformular Hand in Pfote und übliche Varianten)
const LABELS = [
  ['anrede', 'anrede'],
  ['vorname', 'vorname'], ['vornamen', 'vorname'],
  ['nachname', 'nachname'], ['familienname', 'nachname'], ['name', 'nachname'], ['nameder halterin', 'nachname'], ['namehalterin', 'nachname'], ['namehalter', 'nachname'],
  ['strassehausnummer', 'strasse'], ['strassehausnr', 'strasse'], ['strasseundhausnummer', 'strasse'], ['strasse', 'strasse'], ['anschrift', 'strasse'], ['adresse', 'strasse'],
  ['plzort', 'plzort'], ['postleitzahlort', 'plzort'], ['plzwohnort', 'plzort'], ['wohnort', 'ort'],
  ['plz', 'plz'], ['postleitzahl', 'plz'], ['ort', 'ort'], ['stadt', 'ort'],
  ['telefon', 'telefon'], ['tel', 'telefon'], ['telefonnummer', 'telefon'], ['festnetz', 'telefon'],
  ['mobil', 'mobil'], ['handy', 'mobil'], ['mobilnummer', 'mobil'], ['mobiltelefon', 'mobil'], ['handynummer', 'mobil'],
  ['email', 'email'], ['emailadresse', 'email'], ['mail', 'email'],
  ['beruf', 'beruf'], ['taetigkeit', 'beruf'],
  ['geburtsdatum', 'geburtsdatum'], ['geburtstag', 'geburtsdatum'],
  ['namedeshundes', 'hund.name'], ['hundename', 'hund.name'], ['nameshund', 'hund.name'], ['hund', 'hund.name'], ['rufname', 'hund.name'],
  ['rassemischung', 'hund.rasse'], ['rasse', 'hund.rasse'],
  ['geschlechtgroessegewicht', 'hund.merkmale'], ['geschlecht', 'hund.merkmale'],
  ['geburtsdatumdeshundes', 'hund.geburtsdatum'], ['wurfdatum', 'hund.geburtsdatum'], ['wurftag', 'hund.geburtsdatum'],
  ['herkunft', 'hund.herkunft'], ['kastriert', 'hund.kastriert'],
  ['krankheitenauffaelligkeiten', 'hund.krankheiten'], ['krankheiten', 'hund.krankheiten'],
  ['chipnummer', 'hund.chip'], ['chipnr', 'hund.chip'], ['transpondernummer', 'hund.chip'],
  ['alterbeierwerb', 'hund.alterErwerb'], ['ortdatum', '_'], ['datum', '_'], ['unterschrift', '_'], ['unterschriftteilnehmerin', '_'], ['halterinhalter', '_'], ['halterin', '_'],
].map(([k, f]) => [norm(k), f]).sort((a, b) => b[0].length - a[0].length);
const LABEL_MAP = new Map(LABELS);

// Feldnamen des ausfüllbaren Anmeldeformulars (ab 12/2026), die keine Kundenfelder sind
const FORMFELDER = new Map([
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => [`modul${n}`, `wunsch:Modul ${n}`]), ['pruefung', 'wunsch:Prüfung'],
  ['ratebetrag', 'anm.ratenBetrag'], ['ratenbetrag', 'anm.ratenBetrag'], ['ratenmonate', 'anm.ratenAnzahl'], ['ratenanzahl', 'anm.ratenAnzahl'], ['ratenab', 'anm.ratenAb'],
  ['einmalzahlungbetrag', '_'], ['terminorientierungsseminar', 'os.termin'], ['orientierungsseminar', 'os.termin'],
]);

const AUS = [
  ['therapie', /therapie(begleit)?hund/i],
  ['schul', /(schul|kindergarten|kita)[\s-]*(&|und|\/)?[\s-]*(kindergarten|kita)?[\s-]*(begleit)?hund/i],
  ['besuch', /besuchs?hund/i],
];

function fieldFor(label) {
  const n = norm(label.replace(/[:*]+\s*$/, ''));
  if (!n || n.length > 40) return null;
  return LABEL_MAP.get(n) || null;
}

function cleanValue(v) {
  let s = String(v || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[:\-–]\s*/, '').trim();
  if (/^[_.\s]*$/.test(s)) return '';
  if (/^☐\s*ja\s*☐\s*nein$/i.test(s)) return '';
  return s;
}

function datumIso(s) {
  const m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{2,4})/.exec(s || '');
  if (!m) return '';
  let y = +m[3];
  if (y < 100) y += y > 40 ? 1900 : 2000;
  return `${y}-${String(+m[2]).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
}

function betrag(s) {
  const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/.exec(String(s || '').replace(/\s/g, ''));
  if (!m) return 0;
  return parseFloat(m[1].replace(/\./g, '') + (m[2] ? '.' + m[2] : ''));
}

function put(res, feld, wert, quelle) {
  if (!feld || feld === '_') return;
  wert = cleanValue(wert);
  if (!wert) return;
  if (feld === 'plzort') {
    const m = /^(\d{4,5})\s+(.+)$/.exec(wert);
    if (m) { put(res, 'plz', m[1], quelle); put(res, 'ort', m[2], quelle); } else put(res, 'ort', wert, quelle);
    return;
  }
  if (feld === 'strasse') {
    const m = /^(.*?),?\s*(\d{5})\s+(.+)$/.exec(wert);
    if (m && m[1]) { put(res, 'plz', m[2], quelle); put(res, 'ort', m[3], quelle); wert = m[1]; }
  }
  if (feld === 'geburtsdatum' || feld === 'hund.geburtsdatum') { wert = datumIso(wert); if (!wert) return; }
  if (feld === 'email') { const m = /[^\s<>(),;:]+@[^\s<>(),;:]+\.[a-z]{2,}/i.exec(wert); if (!m) return; wert = m[0]; }
  if (feld === 'hund.kastriert') {
    if (/☒\s*ja|x\s*ja|^ja$/i.test(wert)) wert = 'ja'; else if (/☒\s*nein|x\s*nein|^nein$/i.test(wert)) wert = 'nein'; else if (/^(on|yes|true|1)$/i.test(wert)) wert = 'ja';
    else return;
  }
  if (feld === 'anrede') { if (/frau/i.test(wert)) wert = 'Frau'; else if (/herr/i.test(wert)) wert = 'Herr'; else return; }
  if (feld.startsWith('einwilligungen.') && feld !== 'einwilligungen.unkenntlich') { if (/nein|nicht/i.test(wert)) wert = 'nein'; else if (/ja|ein/i.test(wert)) wert = 'ja'; else return; }
  if (!res.felder[feld]) { res.felder[feld] = wert; res.quelle[feld] = quelle; }
}

// Zeilen aus dem PDF-Text bilden
function zeilen(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let r = rows.find((r) => Math.abs(r.y - y) < 3);
    if (!r) { r = { y, items: [] }; rows.push(r); }
    r.items.push({ x, w: it.width || 0, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    const toks = [];
    for (const t of r.items) {
      const last = toks.at(-1);
      if (last && t.x - (last.x + last.w) < 4) { last.s += (t.x - (last.x + last.w) > 1 ? ' ' : '') + t.s; last.w = t.x + t.w - last.x; }
      else toks.push({ ...t });
    }
    return toks;
  });
}

function ausLines(res, rows) {
  rows.forEach((toks, ri) => {
    let feld = null, wert = [];
    const flush = () => { if (feld && wert.length) put(res, feld, wert.join(' '), 'PDF-Text'); feld = null; wert = []; };
    for (const t of toks) {
      const s = t.s.trim();
      const colon = s.indexOf(':');
      let f = fieldFor(s);
      if (!f && colon > 0 && colon < 40) {
        const f2 = fieldFor(s.slice(0, colon));
        if (f2) { flush(); feld = f2; const rest = s.slice(colon + 1).trim(); if (rest) wert.push(rest); continue; }
      }
      if (f) {
        if (f === 'geburtsdatum' && feld && feld.startsWith('hund')) f = 'hund.geburtsdatum';
        flush(); feld = f; continue;
      }
      if (feld) wert.push(s);
    }
    if (feld && !wert.length && toks.length === 1) {
      // Wert steht in der Zeile darunter (z. B. Formular mit Beschriftung über dem Feld)
      const next = rows[ri + 1];
      const t0 = next?.[0]?.s?.trim() || '';
      if (next && next.length === 1 && t0 && !fieldFor(t0) && !/:$/.test(t0) && t0.length < 80) put(res, feld, t0, 'PDF-Text');
    }
    flush();
  });
}

// Formularfelder aus den Widgets aller Seiten: [{name, value, check}]
function ausFormular(res, felder) {
  const aus = [];
  for (const f of felder) {
    const name = f.name || '';
    const n = norm(name);
    if (f.check) {
      if (!f.on) continue;
      for (const [id, re] of AUS) if (re.test(name + ' ' + f.value) || n.includes(id)) aus.push(id);
      if (n.includes('kastriert')) put(res, 'hund.kastriert', /nein/i.test(name + ' ' + f.value) ? 'nein' : 'ja', 'Formular');
      if (n.startsWith('zahlungsart') || n.startsWith('zahlung')) {
        if (/raten/i.test(name)) res.anmeldung.zahlung = 'raten'; else if (/einmal/i.test(name)) res.anmeldung.zahlung = 'einmal';
      }
      const ew = /^einwilligung(info|email|mail|whatsapp|bilder|fotos)/.exec(n);
      if (ew) put(res, `einwilligungen.${{ info: 'info', email: 'info', mail: 'info', whatsapp: 'whatsapp', bilder: 'bilder', fotos: 'bilder' }[ew[1]]}`, /nein$/.test(n) ? 'nein' : 'ja', 'Formular');
      if (n.includes('unkenntlich')) put(res, 'einwilligungen.unkenntlich', 'ja', 'Formular');
      if (/\bfrau\b/i.test(name + ' ' + f.value)) put(res, 'anrede', 'Frau', 'Formular');
      if (/\bherr\b/i.test(name + ' ' + f.value)) put(res, 'anrede', 'Herr', 'Formular');
      continue;
    }
    const v = Array.isArray(f.value) ? f.value.join(', ') : String(f.value ?? '');
    const ff = FORMFELDER.get(n);
    if (ff === 'os.termin') res.formular = 'orientierung'; // Anmeldung zum Orientierungsseminar
    if (!v.trim()) continue;
    if (ff || /^ortdatum/.test(n)) {
      if (ff?.startsWith('wunsch:')) res.wunsch.push(`${ff.slice(7)}: ${v.trim()}`);
      else if (ff === 'anm.ratenBetrag') { const b = betrag(v); if (b > 0) res.anmeldung.ratenBetrag = b; }
      else if (ff === 'anm.ratenAnzahl') { const z = parseInt(v.replace(/\D/g, ''), 10); if (z > 0 && z < 100) res.anmeldung.ratenAnzahl = z; }
      else if (ff === 'anm.ratenAb') { const d = datumIso(v); if (d) res.anmeldung.ratenAb = d; else res.hinweise.push(`Beginn der Ratenzahlung „${v.trim()}“ bitte prüfen.`); }
      else if (ff === 'os.termin') { const d = datumIso(v); if (d) res.orientierung.termin = d; else res.hinweise.push(`Termin des Orientierungsseminars „${v.trim()}“ bitte prüfen.`); }
      continue;
    }
    let feld = fieldFor(name);
    if (!feld) {
      for (const [k, fl] of LABELS) if (fl !== '_' && k.length >= 4 && n.includes(k)) { feld = fl; break; }
    }
    if (feld === 'geburtsdatum' && /hund/.test(n)) feld = 'hund.geburtsdatum';
    if (feld === 'nachname' && /hund/.test(n)) feld = 'hund.name';
    if (feld) put(res, feld, v, 'Formular');
    if (/ausbildung|kurs/.test(n)) for (const [id, re] of AUS) if (re.test(v)) aus.push(id);
  }
  return aus;
}

async function widgets(doc) {
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
    const page = await doc.getPage(i);
    for (const a of await page.getAnnotations()) {
      if (a.subtype !== 'Widget' || !a.fieldName) continue;
      if (a.checkBox || a.radioButton) {
        const val = a.radioButton ? a.buttonValue : a.exportValue;
        const on = a.fieldValue != null && a.fieldValue !== 'Off' && a.fieldValue !== false && (a.radioButton ? a.fieldValue === a.buttonValue : true);
        out.push({ name: a.fieldName + (a.radioButton ? ' ' + (val || '') : ''), value: String(val || ''), check: true, on });
      } else out.push({ name: a.fieldName, value: a.fieldValue });
    }
  }
  return out;
}

const docCache = new Map();
function ladePdf(pfad) {
  if (!docCache.has(pfad)) {
    docCache.set(pfad, lader(pfad).then((buf) => pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, enableXfa: false,
      standardFontDataUrl: new URL('./vendor/standard_fonts/', import.meta.url).href }).promise).catch((e) => { docCache.delete(pfad); throw e; }));
  }
  return docCache.get(pfad);
}

export async function analysiere(item) {
  const res = { felder: {}, quelle: {}, ausbildung: '', ausbildungQuelle: '', hinweise: [], textGefunden: false, scan: false, anmeldung: {}, wunsch: [], formular: '', orientierung: {} };
  let alleTexte = `${item.betreff || ''}\n${item.text || ''}\n${(item.dateien || []).map((d) => d.name).join(' ')}`;
  const ausFormularIds = [];
  for (const d of item.dateien || []) {
    if ((d.typ || '').toLowerCase() !== '.pdf') continue;
    try {
      const doc = await ladePdf(d.pfad);
      let fields = [];
      try { fields = await widgets(doc); } catch { fields = []; }
      if (fields.length) ausFormularIds.push(...ausFormular(res, fields));
      let text = '';
      const n = Math.min(doc.numPages, 6);
      for (let i = 1; i <= n; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        const rows = zeilen(tc.items);
        ausLines(res, rows);
        text += rows.map((r) => r.map((t) => t.s).join(' ')).join('\n') + '\n';
      }
      if (text.replace(/\s/g, '').length > 40) res.textGefunden = true; else if (!fields.length) res.scan = true;
      alleTexte += '\n' + text;
    } catch (e) {
      res.hinweise.push(`${d.name} konnte nicht gelesen werden.`);
    }
  }
  // Absender der E-Mail
  if (item.quelle === 'email') {
    if (item.von) put(res, 'email', item.von, 'Absender');
    if (item.vonName && !res.felder.nachname) {
      let n = item.vonName.replace(/["']/g, '').trim();
      if (n.includes(',')) { const [a, b] = n.split(',').map((s) => s.trim()); put(res, 'nachname', a, 'Absender'); put(res, 'vorname', b, 'Absender'); }
      else if (/\s/.test(n)) { const p = n.split(/\s+/); put(res, 'nachname', p.pop(), 'Absender'); if (!res.felder.vorname) put(res, 'vorname', p.join(' '), 'Absender'); }
    }
  }
  // Ausbildung: Formular-Kreuz zählt, sonst nur wenn genau eine im Text vorkommt
  const uniq = [...new Set(ausFormularIds)];
  if (uniq.length === 1) { res.ausbildung = uniq[0]; res.ausbildungQuelle = 'Formular'; }
  else {
    const hits = AUS.filter(([, re]) => re.test(alleTexte)).map(([id]) => id);
    if (hits.length === 1) { res.ausbildung = hits[0]; res.ausbildungQuelle = 'Text'; }
    else if (hits.length > 1) res.hinweise.push('Im Dokument werden mehrere Ausbildungen genannt – bitte die gewählte Ausbildung prüfen.');
  }
  // Anmeldung zum Orientierungsseminar (auch ausgedruckt und eingescannt mit lesbarem Text)
  if (!res.formular && /termin\s+des\s+orien\S{0,3}erungsseminars/i.test(alleTexte.replace(/\s*Ɵ\s*/g, 'ti'))) res.formular = 'orientierung';
  if (res.formular === 'orientierung') {
    res.orientierung.ausbildung = res.ausbildung;
    if (!res.orientierung.termin) res.hinweise.push('Anmeldung zum Orientierungsseminar – bitte den Termin eintragen.');
  }
  if (res.wunsch.length) res.anmeldung.wunschtermine = res.wunsch.join(' · ');
  if (res.anmeldung.ratenAnzahl || res.anmeldung.ratenBetrag || res.anmeldung.ratenAb) res.anmeldung.zahlung = res.anmeldung.zahlung || 'raten';
  const km = /kurs\s*(\d)\s*\/\s*(20\d\d)/i.exec(alleTexte);
  if (km) res.kurs = `Kurs ${km[1]}/${km[2]}`;
  if (res.scan) res.hinweise.push('Die PDF enthält keinen lesbaren Text (Scan oder Foto). Bitte die Angaben aus der Vorschau übernehmen.');
  const bilder = (item.dateien || []).filter((d) => /\.(jpe?g|png|gif|webp|heic|heif|tiff?)$/i.test(d.name));
  if (bilder.length && !(item.dateien || []).some((d) => /\.pdf$/i.test(d.name))) res.hinweise.push('Foto oder Scan: Die Angaben bitte aus dem Bild oben abtippen.');
  return res;
}

// Vorschau (PDF-Seiten als Bilder, Fotos direkt)
export async function vorschau(datei, breite, maxSeiten = 8) {
  const box = document.createElement('div');
  box.className = 'prev';
  const typ = (datei.typ || '').toLowerCase();
  if (typ === '.pdf') {
    try {
      const doc = await ladePdf(datei.pfad);
      const n = Math.min(doc.numPages, maxSeiten);
      for (let i = 1; i <= n; i++) {
        const page = await doc.getPage(i);
        const v1 = page.getViewport({ scale: 1 });
        const scale = Math.min(2.2, Math.max(0.6, (breite - 24) / v1.width)) * (window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        c.style.width = vp.width / (window.devicePixelRatio || 1) + 'px';
        box.appendChild(c);
        await page.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise;
      }
      if (doc.numPages > n) box.insertAdjacentHTML('beforeend', `<div class="hint">… ${doc.numPages - n} weitere Seite(n) – „Öffnen“ zeigt alle.</div>`);
    } catch (e) {
      box.innerHTML = '<div class="leer">Die PDF kann hier nicht angezeigt werden. Bitte „Öffnen“ verwenden.</div>';
    }
  } else if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(typ)) {
    const img = document.createElement('img');
    img.alt = datei.name;
    img.src = await bildUrl(datei.pfad);
    box.appendChild(img);
  } else {
    box.innerHTML = `<div class="leer">Für ${typ.replace('.', '').toUpperCase()}-Dateien gibt es hier keine Vorschau. Bitte „Öffnen“ verwenden.</div>`;
  }
  return box;
}
