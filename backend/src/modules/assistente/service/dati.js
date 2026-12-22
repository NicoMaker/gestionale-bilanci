/* Lettura dei dati del gestionale per l'assistente: clienti, esercizi, indicatori, rating, dati mancanti, cestino. */
const db = require("../../../core/db");
const Calc = require("../../../../../shared/calc");
const { loadRaw } = require("../../dataset/service");
const { datiCliente } = require("../../clienti/service");
const C = require("../../cestino/service");
const { norm } = require("./testo");

const GENERICI = new Set([
  "srl",
  "srls",
  "spa",
  "snc",
  "sas",
  "sapa",
  "scarl",
  "soc",
  "societa",
  "di",
  "e",
  "ed",
  "del",
  "della",
  "dei",
  "delle",
  "il",
  "la",
  "lo",
  "le",
  "i",
  "gli",
  "da",
  "de",
  "al",
  "all",
  "alla",
  "dal",
  "cooperativa",
  "coop",
  "sociale",
  "studio",
  "azienda",
  "agricola",
  "ditta",
  "snc",
  "associazione",
  "s",
  "p",
  "a",
  "n",
  "c",
  "l",
  "r",
]);

function elencoClienti() {
  return db.all(
    "SELECT id, ragione_sociale, partita_iva, anno_base, note, created_at FROM clienti ORDER BY ragione_sociale COLLATE NOCASE",
  );
}

/* Tutto quello che serve di un cliente: righe per esercizio, anni con dati, date di chiusura. */
function profilo(cid) {
  const cliente = db.one("SELECT * FROM clienti WHERE id=?", [cid]);
  if (!cliente) return null;
  const raw = loadRaw(cid);
  const ds = Calc.buildDs(raw);
  const righe = Calc.riepilogo(ds);
  const conDati = new Set();
  datiCliente(cid).anni.forEach((a) => a.totale > 0 && conDati.add(a.anno));
  const chiusure = {};
  raw.parametri.forEach((p) => (chiusure[p.anno] = p.data_chiusura));
  const haDati = (r) => conDati.has(r.anno) || !r.vuoto || !!r.ricavi;
  const conDatiRighe = righe.filter(haDati);
  const ultimo = conDatiRighe.length
    ? conDatiRighe[conDatiRighe.length - 1]
    : righe[righe.length - 1] || null;
  return {
    cliente,
    ds,
    righe,
    conDati,
    chiusure,
    haDati,
    ultimo,
    anni: righe.map((r) => r.anno),
  };
}

/* Individua i clienti nominati nel testo. Restituisce { trovati: [{id,nome,punti}], ambiguo } */
function trovaClienti(testoOriginale) {
  const t = norm(testoOriginale);
  const tokens = new Set(t.split(" ").filter(Boolean));
  const tutti = elencoClienti();
  const citato = (testoOriginale.match(/[«“"]([^»”"]{2,120})[»”"]/) || [])[1];
  const cit = citato ? norm(citato) : null;
  const out = [];
  for (const c of tutti) {
    const nome = norm(c.ragione_sociale);
    if (cit && (nome === cit || nome.includes(cit))) {
      out.push({
        id: c.id,
        nome: c.ragione_sociale,
        punti: 100 + (nome === cit ? 50 : 0),
      });
      continue;
    }
    if (cit) continue;
    if (t.includes(nome)) {
      out.push({ id: c.id, nome: c.ragione_sociale, punti: 90 });
      continue;
    }
    const distintivi = nome
      .split(" ")
      .filter((w) => w.length >= 3 && !GENERICI.has(w));
    const hit = distintivi.filter((w) => tokens.has(w));
    if (hit.length)
      out.push({
        id: c.id,
        nome: c.ragione_sociale,
        punti: hit.length * 10 + (hit.length === distintivi.length ? 5 : 0),
      });
  }
  // nessun nome distintivo trovato: si prova con le parole generiche, ma solo se indicano un cliente solo
  if (!out.length && !cit) {
    const PAROLE_RICHIESTA = new Set([
      "cliente",
      "clienti",
      "ricavi",
      "utile",
      "rating",
      "apri",
      "scheda",
      "studio",
      "societa",
      "cooperativa",
      "cosa",
      "manca",
    ]);
    const candidati = tutti.filter((c) =>
      norm(c.ragione_sociale)
        .split(" ")
        .some(
          (w) =>
            w.length >= 5 &&
            GENERICI.has(w) &&
            !PAROLE_RICHIESTA.has(w) &&
            tokens.has(w),
        ),
    );
    if (candidati.length === 1)
      out.push({
        id: candidati[0].id,
        nome: candidati[0].ragione_sociale,
        punti: 5,
      });
  }
  out.sort((a, b) => b.punti - a.punti || a.nome.localeCompare(b.nome, "it"));
  if (!out.length) return { trovati: [], ambiguo: false };
  const migliori = out.filter((x) => x.punti === out[0].punti);
  return { trovati: out, migliori, ambiguo: migliori.length > 1 };
}

/* Quello che manca a un cliente, con la pagina dove completarlo. */
function mancanti(cid) {
  const p = profilo(cid);
  if (!p) return [];
  const out = [];
  const c = p.cliente;
  if (!c.partita_iva)
    out.push({ cosa: "Partita IVA non inserita", page: "clienti", anno: null });
  const ultimoAnno = p.ultimo ? p.ultimo.anno : null;
  if (!p.righe.length)
    out.push({
      cosa: "Nessun esercizio presente",
      page: "clienti",
      anno: null,
    });
  for (const r of p.righe) {
    if (!p.haDati(r)) {
      out.push({
        cosa: `Esercizio ${r.anno} senza dati`,
        page: "sp",
        anno: r.anno,
      });
      continue;
    }
    if (Math.abs(r.check || 0) >= 1)
      out.push({
        cosa: `Esercizio ${r.anno}: lo Stato Patrimoniale non quadra (differenza ${Math.round(r.check).toLocaleString("it-IT")} €)`,
        page: "sp",
        anno: r.anno,
      });
    const v = p.ds.vend[r.anno];
    if (!v || v.every((x) => !x))
      out.push({
        cosa: `Esercizio ${r.anno}: vendite mensili non inserite`,
        page: "vendite",
        anno: r.anno,
      });
    if (!r.ricavi)
      out.push({
        cosa: `Esercizio ${r.anno}: ricavi a zero nel Conto Economico`,
        page: "ce",
        anno: r.anno,
      });
  }
  void ultimoAnno;
  return out;
}

function righeCestino() {
  return C.elenco();
}

module.exports = {
  elencoClienti,
  profilo,
  trovaClienti,
  mancanti,
  righeCestino,
  Calc,
};
