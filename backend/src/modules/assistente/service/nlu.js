/* Motore locale dell'assistente: capisce la richiesta in italiano e restituisce risposta, tabella, pagina da aprire o proposta da confermare. */
const { norm, fmtNum, euro, pct, var_, maiuscole } = require("./testo");
const { VOCI } = require("./glossario");
const D = require("./dati");
const { guidaArgomenti, rispostaGuida } = require("./guida");

const PAGINE = {
  home: "Panoramica studio",
  clienti: "Clienti",
  dashboard: "Dashboard cliente",
  sp: "Stato Patrimoniale",
  ce: "Conto Economico",
  rating: "Rating",
  indicatori: "Indicatori",
  vendite: "Vendite",
  budget: "Budget",
  bep: "Punto di pareggio (BEP)",
  investimenti: "Investimenti",
  cashflow: "Cash flow",
  report: "Report",
  cestino: "Cestino",
};
const PAGINE_RE = [
  ["sp", /\b(stato patrimoniale|sp)\b/],
  ["ce", /\b(conto economico|ce)\b/],
  ["rating", /\brating\b/],
  ["indicatori", /\b(indicatori|indici)\b/],
  ["vendite", /\bvendite\b/],
  ["budget", /\bbudget\b/],
  ["bep", /\b(bep|pareggio|break even)\b/],
  ["investimenti", /\binvestiment\w*\b/],
  ["cashflow", /\b(cash ?flow|flussi di cassa)\b/],
  ["report", /\b(report|relazione)\b/],
  ["cestino", /\bcestino\b/],
  ["dashboard", /\b(dashboard|cruscotto)\b/],
  ["home", /\b(panoramica|home|pagina iniziale)\b/],
  ["clienti", /\b(pagina clienti|elenco clienti|anagrafica)\b/],
];
const RICHIEDE_CLIENTE = new Set([
  "sp",
  "ce",
  "rating",
  "indicatori",
  "vendite",
  "budget",
  "bep",
  "investimenti",
  "cashflow",
  "report",
  "dashboard",
]);

const METRICHE = [
  {
    re: /\bebitda\b|\bmol\b|margine operativo lordo/,
    nome: "EBITDA",
    get: (d) => d.ce.ebitda,
    f: euro,
  },
  {
    re: /\bebit\b|risultato operativo/,
    nome: "EBIT",
    get: (d) => d.ce.ebit,
    f: euro,
  },
  {
    re: /\b(ricavi|fatturato|vendite totali)\b/,
    nome: "Ricavi",
    get: (d) => d.ce.ricavi,
    f: euro,
  },
  {
    re: /\b(utile|perdita|risultato (d esercizio|netto))\b/,
    nome: "Utile",
    get: (d) => d.ce.utile,
    f: euro,
  },
  {
    re: /costo del personale|\bpersonale\b/,
    nome: "Costo del personale",
    get: (d) => d.ce.personale,
    f: euro,
  },
  {
    re: /\bammortamenti\b/,
    nome: "Ammortamenti",
    get: (d) => d.ce.ammortamenti,
    f: euro,
  },
  {
    re: /oneri finanziari/,
    nome: "Oneri finanziari",
    get: (d) => d.ce.oneri_fin,
    f: euro,
  },
  { re: /\bimposte\b/, nome: "Imposte", get: (d) => d.ce.imposte, f: euro },
  {
    re: /totale attivo|\battivo\b/,
    nome: "Totale attivo",
    get: (d) => d.sp.totale_attivo,
    f: euro,
  },
  {
    re: /patrimonio netto|mezzi propri|\bpn\b/,
    nome: "Patrimonio netto",
    get: (d) => d.sp.pn,
    f: euro,
  },
  {
    re: /\bliquidita\b|\bcassa\b/,
    nome: "Liquidità",
    get: (d) => d.sp.liquidita,
    f: euro,
  },
  {
    re: /debiti verso (le )?banche|\bbanche\b/,
    nome: "Debiti verso banche",
    get: (d) => d.sp.banche,
    f: euro,
  },
  {
    re: /\brimanenze\b|\bmagazzino\b(?! rotazione)/,
    nome: "Rimanenze",
    get: (d) => d.sp.rimanenze,
    f: euro,
  },
  { re: /\bcrediti\b/, nome: "Crediti", get: (d) => d.sp.tot_crediti, f: euro },
  {
    re: /passivita correnti/,
    nome: "Passività correnti",
    get: (d) => d.sp.tot_pass_correnti,
    f: euro,
  },
  { re: /\broe\b/, nome: "ROE", get: (d) => d.ind.roe, f: (x) => pct(x) },
  { re: /\broi\b/, nome: "ROI", get: (d) => d.ind.roi, f: (x) => pct(x) },
  { re: /\bros\b/, nome: "ROS", get: (d) => d.ind.ros, f: (x) => pct(x) },
  {
    re: /current ratio|indice di liquidita/,
    nome: "Current ratio",
    get: (d) => d.ind.current_ratio,
    f: (x) => fmtNum(x, 2),
  },
  {
    re: /margine di tesoreria/,
    nome: "Margine di tesoreria",
    get: (d) => d.ind.margine_tesoreria,
    f: euro,
  },
  {
    re: /rotazione (del )?magazzino/,
    nome: "Rotazione magazzino",
    get: (d) => d.ind.rotazione_magazzino,
    f: (x) => fmtNum(x, 2),
  },
  {
    re: /\b(punto di pareggio|bep)\b.*\b(fatturato|euro|valore)\b|\bbep\b/,
    nome: "Fatturato di pareggio (BEP)",
    get: (d) => d.ce.bep_fatturato,
    f: euro,
  },
];
// i più specifici prima (ebitda prima di ebit, margine di tesoreria prima di altri)
METRICHE.sort((a, b) => 0);

/* «clienti a rischio» in tutte le formulazioni usuali (il testo è già normalizzato: minuscolo, senza accenti) */
const A_RISCHIO_RE =
  /\b(a rischio|rischios\w*|(?:ad )?alto rischio|rischio (?:alto|elevato)|critic\w+|in difficolta|rating (?:basso|bassi|peggior\w+|scadent\w*)|peggiori rating)\b/;
/* rating da considerare a rischio; null = punteggio sotto 6, cioè peggio di CCC (mostrato «n.d.») */
const RATING_RISCHIO = new Set(["BB", "B", "CCC", null]);

const nCli = (n) => (n === 1 ? "1 cliente" : `${n} clienti`);
const annoCorrente = () => new Date().getFullYear();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const out = (o) => o;
const errore = (reply, extra) => ({ reply, ...(extra || {}) });

function leggiAnno(t) {
  const m = t.match(/\b(19\d{2}|20\d{2})\b/);
  if (m) return Number(m[1]);
  if (/\banno scorso\b|\bscorso anno\b/.test(t)) return annoCorrente() - 1;
  if (/\bquest anno\b|\banno corrente\b/.test(t)) return annoCorrente();
  return null;
}
const pagina = (t) => (PAGINE_RE.find(([, re]) => re.test(t)) || [])[0] || null;
const bottone = (page, clienteId, anno, etichetta) => ({
  page,
  clienteId: clienteId || null,
  anno: anno || null,
  etichetta: etichetta || `Apri ${PAGINE[page]}`,
});

function datiAnno(p, anno) {
  const a = anno || (p.ultimo && p.ultimo.anno);
  if (!a || !p.anni.includes(a)) return null;
  return { anno: a, ...D.Calc.yearData(p.ds, a) };
}
const nomeCorto = (c) => c.ragione_sociale;

function sceltaCliente(trovati, reply, frase) {
  return errore(reply, {
    suggerimenti: trovati.slice(0, 6).map((c) => [c.nome, frase(c)]),
  });
}

/* ─── schede e risultati ─────────────────────────────────────────── */
function schedaCliente(id, annoRichiesto) {
  const p = D.profilo(id);
  if (!p) return null;
  const u = p.ultimo;
  const mancano = D.mancanti(id);
  const rows = [
    { voce: "Cliente", valore: p.cliente.ragione_sociale },
    { voce: "Partita IVA", valore: p.cliente.partita_iva || "— non inserita" },
    {
      voce: "Esercizi",
      valore: p.anni.length
        ? `${p.anni.length} (${p.anni[0]}–${p.anni[p.anni.length - 1]})`
        : "nessuno",
    },
  ];
  const r = annoRichiesto ? p.righe.find((x) => x.anno === annoRichiesto) : u;
  if (r) {
    rows.push(
      { voce: `Esercizio ${r.anno} · Ricavi`, valore: euro(r.ricavi) },
      { voce: "EBITDA", valore: euro(r.ebitda) },
      { voce: "Utile", valore: euro(r.utile) },
      { voce: "Totale attivo", valore: euro(r.attivo) },
      { voce: "Patrimonio netto", valore: euro(r.pn) },
      { voce: "ROE", valore: pct(r.roe) },
      { voce: "Current ratio", valore: fmtNum(r.current_ratio, 2) },
      {
        voce: "Rating",
        valore: p.haDati(r)
          ? `${r.rating} (punteggio ${r.punteggio})`
          : "n.d. (esercizio senza dati)",
      },
      {
        voce: "Quadratura SP",
        valore:
          Math.abs(r.check || 0) < 1
            ? "Quadra"
            : `⚠ non quadra (${euro(r.check)})`,
      },
    );
  }
  rows.push({
    voce: "Dati mancanti",
    valore: mancano.length ? `${mancano.length} da completare` : "Nessuno",
  });
  for (const x of p.righe) {
    rows.push({
      voce: `Esercizio ${x.anno}`,
      valore: p.haDati(x)
        ? `Ricavi ${euro(x.ricavi)} · Utile ${euro(x.utile)} · Rating ${x.rating}`
        : "senza dati",
    });
  }
  rows.forEach((x) => (x._clienteId = id));
  const anno = (r && r.anno) || null;
  return {
    result: {
      label: `Scheda cliente · ${p.cliente.ragione_sociale}`,
      rows,
      clienteId: id,
      anno,
    },
    apri: [
      bottone("ce", id, anno),
      bottone("sp", id, anno),
      bottone("rating", id, anno),
      bottone("indicatori", id, anno),
    ],
    nome: p.cliente.ragione_sociale,
  };
}

function cosaManca(id) {
  const p = D.profilo(id);
  const lista = D.mancanti(id);
  const rows = lista.map((m) => ({
    cosa: m.cosa,
    dove: PAGINE[m.page],
    _clienteId: id,
    _anno: m.anno,
  }));
  // un pulsante per ogni pagina+anno diversi (max 4)
  const visti = new Set();
  const apri = [];
  for (const m of lista) {
    const k = `${m.page}|${m.anno}`;
    if (visti.has(k) || apri.length >= 4) continue;
    visti.add(k);
    apri.push(
      bottone(
        m.page,
        id,
        m.anno,
        `Apri ${PAGINE[m.page]}${m.anno ? " " + m.anno : ""}`,
      ),
    );
  }
  return {
    reply: lista.length
      ? `A ${p.cliente.ragione_sociale} mancano ${lista.length} cose. Tocca un pulsante per aprire la pagina giusta già sul cliente e sull'esercizio.`
      : `A ${p.cliente.ragione_sociale} non manca nulla: dati, quadratura e vendite sono a posto.`,
    result: lista.length
      ? {
          label: `Cosa manca · ${p.cliente.ragione_sociale}`,
          rows,
          clienteId: id,
        }
      : undefined,
    apri,
  };
}

/* una riga per cliente, sull'ultimo esercizio con dati (o su quello richiesto) */
function righeStudio(anno) {
  return D.elencoClienti().map((c) => {
    const p = D.profilo(c.id);
    const r = anno ? p.righe.find((x) => x.anno === anno) : p.ultimo;
    return { c, p, r, vuoto: !r || !p.haDati(r) };
  });
}

function rispostaMetrica(m, clienteIds, anno, t) {
  const classifica =
    /\b(classifica|migliori|peggiori|maggiori|minori|top|piu alt\w+|piu bass\w+|ordina\w*)\b/.test(
      t,
    );
  if (clienteIds.length === 1 && !classifica) {
    const id = clienteIds[0];
    const p = D.profilo(id);
    const righe = p.righe.filter(
      (r) => p.haDati(r) && (!anno || r.anno === anno),
    );
    if (!righe.length)
      return errore(
        `Per ${p.cliente.ragione_sociale} non ci sono dati${anno ? " nel " + anno : ""}.`,
        {
          apri: [
            bottone(
              "sp",
              id,
              anno || (p.ultimo && p.ultimo.anno),
              "Apri Stato Patrimoniale",
            ),
          ],
        },
      );
    let prec = null;
    const rows = righe.map((r) => {
      const d = datiAnno(p, r.anno);
      const val = m.get(d);
      const riga = {
        esercizio: r.anno,
        [m.nome.toLowerCase()]: m.f(val),
        variazione:
          prec === null || /ROE|ROI|ROS|ratio|Rotazione/.test(m.nome)
            ? "—"
            : var_(val, prec),
        _clienteId: id,
        _anno: r.anno,
      };
      prec = val;
      return riga;
    });
    const ultima = righe[righe.length - 1].anno;
    const pg = /ROE|ROI|ROS|ratio|tesoreria|Rotazione/.test(m.nome)
      ? "indicatori"
      : /Totale attivo|Patrimonio|Liquidità|banche|Rimanenze|Crediti|Passività/.test(
            m.nome,
          )
        ? "sp"
        : /BEP/.test(m.nome)
          ? "bep"
          : "ce";
    return {
      reply:
        righe.length === 1
          ? `${m.nome} di ${p.cliente.ragione_sociale} nel ${ultima}: ${rows[0][m.nome.toLowerCase()]}.`
          : `${m.nome} di ${p.cliente.ragione_sociale}: ${rows[rows.length - 1][m.nome.toLowerCase()]} nel ${ultima}.`,
      result: {
        label: `${m.nome} · ${p.cliente.ragione_sociale}`,
        rows,
        clienteId: id,
        anno: ultima,
      },
      apri: [bottone(pg, id, ultima)],
    };
  }
  // più clienti o classifica: una riga per cliente
  const base = righeStudio(anno).filter(
    (x) => !x.vuoto && (!clienteIds.length || clienteIds.includes(x.c.id)),
  );
  let rows = base.map((x) => {
    const d = datiAnno(x.p, x.r.anno);
    return {
      cliente: x.c.ragione_sociale,
      esercizio: x.r.anno,
      [m.nome.toLowerCase()]: m.f(m.get(d)),
      _v: m.get(d),
      _clienteId: x.c.id,
      _anno: x.r.anno,
    };
  });
  const peggiori = /\b(peggiori|minori|piu bass\w+)\b/.test(t);
  rows.sort(
    (a, b) => (peggiori ? 1 : -1) * ((a._v ?? -Infinity) - (b._v ?? -Infinity)),
  );
  const n =
    Number(
      (t.match(/\b(?:top|primi|prime|migliori|peggiori)\s+(\d{1,2})\b/) ||
        [])[1],
    ) || 0;
  if (n) rows = rows.slice(0, n);
  rows.forEach((r) => delete r._v);
  if (!rows.length) return errore("Non ci sono esercizi con dati da mostrare.");
  return {
    reply: `${m.nome} per cliente${anno ? " nel " + anno : " (ultimo esercizio con dati)"}: ${nCli(rows.length)}.`,
    result: {
      label: `${m.nome} · classifica clienti`,
      rows: rows.slice(0, 100),
      page: "home",
    },
    apri: [bottone("home", null, null, "Apri Panoramica studio")],
  };
}

function riepilogoStudio() {
  const base = righeStudio(null);
  const conDati = base.filter((x) => !x.vuoto);
  const somma = (f) => conDati.reduce((s, x) => s + (f(x.r) || 0), 0);
  const rating = {};
  conDati.forEach((x) => (rating[x.r.rating] = (rating[x.r.rating] || 0) + 1));
  const perdita = conDati.filter((x) => x.r.utile < 0).length;
  const noQuadra = conDati.filter((x) => Math.abs(x.r.check || 0) >= 1).length;
  const rows = [
    { voce: "Clienti", valore: base.length },
    { voce: "Clienti con dati", valore: conDati.length },
    { voce: "Ricavi complessivi", valore: euro(somma((r) => r.ricavi)) },
    { voce: "EBITDA complessivo", valore: euro(somma((r) => r.ebitda)) },
    { voce: "Utile complessivo", valore: euro(somma((r) => r.utile)) },
    { voce: "Clienti in perdita", valore: perdita },
    { voce: "SP che non quadra", valore: noQuadra },
    {
      voce: "Senza partita IVA",
      valore: base.filter((x) => !x.c.partita_iva).length,
    },
    {
      voce: "Distribuzione rating",
      valore:
        Object.keys(rating)
          .sort()
          .map((k) => `${k}: ${rating[k]}`)
          .join(" · ") || "—",
    },
  ];
  return {
    reply: `Hai ${nCli(base.length)}, ${conDati.length} con dati. Ecco il riepilogo dell'ultimo esercizio di ciascuno.`,
    result: { label: "Riepilogo studio", rows, page: "home" },
    apri: [bottone("home", null, null, "Apri Panoramica studio")],
  };
}

function elencoFiltrato(t, anno) {
  const base = righeStudio(anno);
  let sel = base,
    desc = "clienti";
  const rating = (t.match(/\brating\s+(aaa|aa|a|bbb|bb|b|ccc)\b/) || [])[1];
  if (rating) {
    sel = sel.filter((x) => !x.vuoto && x.r.rating === rating.toUpperCase());
    desc = `clienti con rating ${rating.toUpperCase()}`;
  } else if (A_RISCHIO_RE.test(t)) {
    sel = sel.filter(
      (x) => !x.vuoto && RATING_RISCHIO.has(x.r.rating ?? null),
    );
    desc = "clienti a rischio (rating BB, B, CCC o n.d. sotto CCC)";
  }
  if (/\b(in perdita|con perdita|perdita)\b/.test(t)) {
    sel = sel.filter((x) => !x.vuoto && x.r.utile < 0);
    desc = "clienti in perdita";
  }
  if (/\b(non quadra\w*|sbilanciat\w*|senza quadratura)\b/.test(t)) {
    sel = sel.filter((x) => !x.vuoto && Math.abs(x.r.check || 0) >= 1);
    desc = "clienti con lo Stato Patrimoniale che non quadra";
  }
  if (/senza (la )?(partita iva|p iva|piva)/.test(t)) {
    sel = sel.filter((x) => !x.c.partita_iva);
    desc = "clienti senza partita IVA";
  }
  if (/\b(senza dati|vuoti|da compilare)\b/.test(t)) {
    sel = sel.filter((x) => x.vuoto);
    desc = "clienti con l'ultimo esercizio senza dati";
  }
  const rows = sel.map((x) => ({
    cliente: x.c.ragione_sociale,
    partita_iva: x.c.partita_iva || "—",
    esercizio: x.r ? x.r.anno : "—",
    ricavi: x.vuoto ? "—" : euro(x.r.ricavi),
    utile: x.vuoto ? "—" : euro(x.r.utile),
    rating: x.vuoto ? "n.d." : x.r.rating || "n.d.",
    _clienteId: x.c.id,
    _anno: x.r ? x.r.anno : null,
  }));
  // nessuna riga: solo il messaggio e il pulsante, senza una tabella vuota
  return {
    reply: rows.length
      ? `${cap(desc)}: ${rows.length} trovati.`
      : `Nessun risultato per «${desc}».`,
    result: rows.length
      ? { label: cap(desc), rows: rows.slice(0, 100), page: "clienti" }
      : undefined,
    apri: [bottone("clienti", null, null, "Apri Clienti")],
  };
}

/* ─── azioni con conferma ────────────────────────────────────────── */
function creaCliente(orig, t) {
  const citato = (orig.match(/[«“"]([^»”"]{2,120})[»”"]/) || [])[1];
  let nome = citato;
  if (!nome) {
    const m = orig.match(
      /\bcliente\s+(?:chiamato\s+|di nome\s+|denominato\s+)?(.+?)(?=\s+(?:partita iva|p\.? ?iva|piva|anno|dal|con note|note)\b|[,;]|$)/i,
    );
    nome = m ? m[1].trim() : null;
  }
  const mancano = [];
  if (!nome || nome.length < 2)
    return errore(
      "Come si chiama il nuovo cliente? Esempio: «Crea cliente «Alfa S.r.l.» partita iva 01234567890 anno 2025».",
      { apri: [bottone("clienti", null, null, "Apri Clienti")] },
    );
  nome = maiuscole(nome);
  const pivaGrezza = (orig.match(
    /(?:partita iva|p\.? ?iva|piva)\s*:?\s*([\d ]{3,16})/i,
  ) || [])[1];
  const piva = pivaGrezza ? pivaGrezza.replace(/\s/g, "") : "";
  if (piva && !/^\d{11}$/.test(piva))
    return errore(
      `La partita IVA deve avere 11 cifre: «${piva}» ne ha ${piva.length}. Riscrivila e riprova.`,
    );
  const annoM =
    orig.match(/\b(?:anno(?: base)?|dal)\s*(\d{4})\b/i) ||
    orig.match(/\b(19\d{2}|20\d{2})\b/);
  const anno = annoM ? Number(annoM[1]) : null;
  if (!anno) {
    const y = annoCorrente();
    const base = `Crea cliente «${nome}»${piva ? " partita iva " + piva : ""}`;
    return errore(
      `Da che anno parte l'analisi di «${nome}»? È l'anno del primo bilancio: gli esercizi successivi si creano da soli fino all'ultimo chiuso.`,
      {
        suggerimenti: [y - 1, y - 2, y - 3].map((a) => [
          String(a),
          `${base} anno ${a}`,
        ]),
        apri: [bottone("clienti", null, null, "Apri Clienti")],
      },
    );
  }
  if (anno < 1990 || anno > 2100)
    return errore("L'anno deve essere tra il 1990 e il 2100.");
  void mancano;
  return { intent: { operation: "create_client", nome, piva, anno } };
}

function eliminaCliente(orig, t) {
  const r = D.trovaClienti(orig);
  if (!r.trovati.length)
    return errore(
      "Quale cliente vuoi eliminare? Scrivi il nome, ad esempio «Elimina cliente Bortolin».",
    );
  if (r.ambiguo)
    return sceltaCliente(
      r.migliori,
      "Ho trovato più clienti: quale elimino?",
      (c) => `Elimina cliente «${c.nome}»`,
    );
  return {
    intent: {
      operation: "delete_client",
      clienteId: r.trovati[0].id,
      nome: r.trovati[0].nome,
    },
  };
}

function aggiungiAnno(orig, t) {
  const r = D.trovaClienti(orig);
  if (!r.trovati.length)
    return errore(
      "A quale cliente aggiungo l'esercizio? Esempio: «Aggiungi esercizio 2026 a Bortolin».",
    );
  if (r.ambiguo)
    return sceltaCliente(
      r.migliori,
      "A quale cliente lo aggiungo?",
      (c) =>
        `Aggiungi esercizio${leggiAnno(t) ? " " + leggiAnno(t) : ""} a «${c.nome}»`,
    );
  const p = D.profilo(r.trovati[0].id);
  const anno =
    leggiAnno(t) ||
    (p.anni.length ? p.anni[p.anni.length - 1] + 1 : annoCorrente());
  if (p.anni.includes(anno))
    return errore(
      `L'esercizio ${anno} di ${p.cliente.ragione_sociale} esiste già.`,
      {
        apri: [
          bottone("sp", p.cliente.id, anno, `Apri Stato Patrimoniale ${anno}`),
        ],
      },
    );
  return {
    intent: {
      operation: "add_year",
      clienteId: p.cliente.id,
      nome: p.cliente.ragione_sociale,
      anno,
    },
  };
}

function ripristina(orig, t) {
  const el = D.righeCestino();
  if (!el.length)
    return errore("Il cestino è vuoto: non c'è nulla da ripristinare.", {
      apri: [bottone("cestino", null, null, "Apri Cestino")],
    });
  if (/\b(tutto|tutti|ogni cosa)\b/.test(t))
    return {
      intent: {
        operation: "restore",
        ids: el.map((e) => e.id),
        nome: `tutti i ${el.length} elementi del cestino`,
      },
    };
  const n = norm(orig.replace(/ripristin\w*|recuper\w*|riporta\w*/gi, " "));
  const parole = n
    .split(" ")
    .filter(
      (w) =>
        w.length >= 3 &&
        !["cliente", "dal", "cestino", "esercizio", "anno"].includes(w),
    );
  const trovati = el.filter((e) =>
    parole.some((w) =>
      norm(`${e.cliente_nome || ""} ${e.etichetta}`)
        .split(" ")
        .includes(w),
    ),
  );
  if (!trovati.length)
    return errore(
      "Nel cestino non trovo niente con quel nome. Vuoi vedere cosa c'è?",
      { suggerimenti: [["Cosa c'è nel cestino?", "Cosa c'è nel cestino?"]] },
    );
  if (trovati.length > 1 && !/\b(tutti|tutto)\b/.test(t))
    return errore(
      "Nel cestino ci sono più elementi che corrispondono: quale ripristino?",
      {
        suggerimenti: trovati
          .slice(0, 6)
          .map((e) => [
            `${e.etichetta}${e.cliente_nome && e.tipo !== "cliente" ? " · " + e.cliente_nome : ""}`,
            `Ripristina dal cestino «${e.etichetta}» ${e.cliente_nome || ""}`,
          ]),
      },
    );
  return {
    intent: {
      operation: "restore",
      ids: trovati.map((e) => e.id),
      nome: trovati.map((e) => e.etichetta).join(", "),
    },
  };
}

/* ─── ingresso principale ────────────────────────────────────────── */
function analizza(testo, ctx = {}) {
  const orig = String(testo || "").trim();
  const t = norm(orig);
  if (!t)
    return errore(
      "Scrivi cosa ti serve, ad esempio «ricavi di Bortolin nel 2025» o «cosa manca a Panificio».",
    );

  // guida e manuale
  if (/\b(manuale|pdf)\b/.test(t))
    return {
      reply: "Apro il manuale PDF in una nuova scheda.",
      apriManuale: true,
    };
  if (
    /^(guida|aiuto|help|cosa sai fare|come funzion\w+|cosa puoi fare)\b/.test(
      t,
    ) ||
    t === "?"
  )
    return {
      reply: "Ecco cosa posso fare. Tocca un esempio per provarlo.",
      guida: guidaArgomenti(),
    };
  const g = rispostaGuida(t);
  if (g) return { reply: g };

  // spiegazioni di sigle
  if (
    /\b(cosa significa|che cosa significa|cosa vuol dire|cos e|che cos e|cosa sono|che cosa sono|spiega\w*|definizione)\b/.test(
      t,
    ) ||
    /^differenza tra\b/.test(t)
  ) {
    const trovate = VOCI.filter((v) =>
      v.chiavi.some((k) => new RegExp(`(^|\\s)${k}(\\s|$)`).test(t)),
    );
    if (trovate.length)
      return {
        reply: trovate
          .slice(0, 3)
          .map((v) => `${v.titolo}: ${v.testo}`)
          .join("\n\n"),
      };
    return errore(
      "Questa sigla non la conosco. Provo con: EBITDA, ROE, ROI, ROS, current ratio, rating, BEP, CE, SP, budget, cash flow, quadratura.",
      {
        suggerimenti: [
          ["Cosa significa ROE?", "Cosa significa ROE?"],
          ["Cos'è il rating?", "Cos'è il rating?"],
        ],
      },
    );
  }

  const anno = leggiAnno(t);
  const verboCrea =
    /\b(crea\w*|nuovo|nuova|inserisci|inserire|registra\w*)\b/.test(t);
  const parlaCliente = /\bcliente\b/.test(t);

  // azioni
  if (/\b(ripristin\w+|recuper\w+|riporta\w*)\b/.test(t))
    return ripristina(orig, t);
  if (/\b(elimina\w*|cancella\w*|rimuovi\w*|togli)\b/.test(t) && parlaCliente)
    return eliminaCliente(orig, t);
  if (
    /\b(aggiung\w+|crea\w*|nuov\w+|inserisci)\b/.test(t) &&
    /\besercizio\b/.test(t)
  )
    return aggiungiAnno(orig, t);
  if (/\b(aggiung\w+|nuov\w+)\b/.test(t) && /\banno\b/.test(t) && !parlaCliente)
    return aggiungiAnno(orig, t);
  if ((verboCrea || /\baggiung\w+\b/.test(t)) && parlaCliente)
    return creaCliente(orig, t);

  // cestino
  if (
    /\b(cosa c e|contenuto|elenco|mostra|vedi|apri)\b.*\bcestino\b|\bcestino\b.*\b(contenuto|elenco)\b/.test(
      t,
    ) &&
    !/\bapri\b/.test(t)
  ) {
    const el = D.righeCestino();
    if (!el.length)
      return {
        reply: "Il cestino è vuoto.",
        apri: [bottone("cestino", null, null, "Apri Cestino")],
      };
    return {
      reply: `Nel cestino ci sono ${el.length} elementi (restano 15 giorni).`,
      result: {
        label: "Cestino",
        rows: el
          .slice(0, 50)
          .map((e) => ({
            elemento: e.etichetta,
            tipo: e.tipo,
            cliente: e.cliente_nome || "—",
            scade: String(e.scade_il || "").slice(0, 10),
          })),
        page: "cestino",
      },
      apri: [bottone("cestino", null, null, "Apri Cestino")],
    };
  }

  // clienti nominati
  const nominati = D.trovaClienti(orig);
  const pag = pagina(t);
  // «clienti in perdita» è un filtro sull'elenco, non la metrica «utile»
  const tMetrica = t.replace(/\b(in|con) perdit\w+\b/g, " ");
  const metrica = METRICHE.find((m) => m.re.test(tMetrica));
  const verboApri =
    /^(apri|vai|mostra|portami|visualizza|fammi vedere|fai vedere)\b|\b(apri|vai a|vai alla|vai al|portami)\b/.test(
      t,
    );

  // cosa manca
  if (
    /\b(cosa manca|che cosa manca|mancano|manca|mancanti|incomplet\w+|da completare|da compilare)\b/.test(
      t,
    ) &&
    !/senza (la )?(partita iva|p iva)/.test(t)
  ) {
    if (nominati.trovati.length) {
      if (nominati.ambiguo)
        return sceltaCliente(
          nominati.migliori,
          "Di quale cliente?",
          (c) => `Cosa manca a «${c.nome}»?`,
        );
      return cosaManca(nominati.trovati[0].id);
    }
    if (ctx.clienteId && /\b(questo|a lui|a lei|qui|cliente aperto)\b/.test(t))
      return cosaManca(ctx.clienteId);
    // studio intero: chi ha più mancanze
    const rows = D.elencoClienti()
      .map((c) => ({ c, m: D.mancanti(c.id) }))
      .filter((x) => x.m.length)
      .sort((a, b) => b.m.length - a.m.length);
    if (!rows.length) return { reply: "Nessun cliente ha dati mancanti." };
    return {
      reply: `${nCli(rows.length)} con qualcosa da completare. Tocca una riga per vedere cosa.`,
      result: {
        label: "Clienti con dati mancanti",
        rows: rows
          .slice(0, 100)
          .map((x) => ({
            cliente: x.c.ragione_sociale,
            da_completare: x.m.length,
            primo: x.m[0].cosa,
            _clienteId: x.c.id,
            _anno: x.m[0].anno,
          })),
        page: "clienti",
      },
      apri: [bottone("clienti", null, null, "Apri Clienti")],
    };
  }

  // apertura pagine / cliente
  if ((verboApri && !metrica) || (verboApri && pag)) {
    if (pag && !RICHIEDE_CLIENTE.has(pag))
      return { reply: `Apro «${PAGINE[pag]}».`, navigate: { page: pag } };
    if (nominati.trovati.length) {
      if (nominati.ambiguo)
        return sceltaCliente(
          nominati.migliori,
          "Quale cliente intendi?",
          (c) =>
            `Apri ${pag ? PAGINE[pag] : "il cliente"} «${c.nome}»${anno ? " " + anno : ""}`,
        );
      const c = nominati.trovati[0];
      const p = D.profilo(c.id);
      const a =
        anno && p.anni.includes(anno) ? anno : p.ultimo ? p.ultimo.anno : null;
      const dest = pag || "dashboard";
      return {
        reply: `Apro «${PAGINE[dest]}» di ${c.nome}${a ? " (esercizio " + a + ")" : ""}.`,
        navigate: { page: dest, clienteId: c.id, anno: a },
      };
    }
    if (pag && ctx.clienteId)
      return {
        reply: `Apro «${PAGINE[pag]}» del cliente aperto.`,
        navigate: {
          page: pag,
          clienteId: ctx.clienteId,
          anno: anno || ctx.anno || null,
        },
      };
    if (pag)
      return errore(
        `Di quale cliente apro «${PAGINE[pag]}»? Scrivi il nome, ad esempio «Apri ${PAGINE[pag]} di Bortolin».`,
      );
  }

  // scheda cliente
  if (
    /\b(scheda|cosa ha fatto|situazione di|come sta|riepilogo di|dettaglio)\b/.test(
      t,
    ) &&
    nominati.trovati.length
  ) {
    if (nominati.ambiguo)
      return sceltaCliente(
        nominati.migliori,
        "Di quale cliente?",
        (c) => `Scheda di «${c.nome}»`,
      );
    const s = schedaCliente(nominati.trovati[0].id, anno);
    return {
      reply: `Ecco la scheda di ${s.nome}.`,
      result: s.result,
      apri: s.apri,
    };
  }

  // rating di un cliente
  if (
    /\brating\b/.test(t) &&
    !/\brating\s+(aaa|aa|a|bbb|bb|b|ccc)\b/.test(t) &&
    nominati.trovati.length &&
    !nominati.ambiguo &&
    !metrica
  ) {
    const id = nominati.trovati[0].id;
    const p = D.profilo(id);
    const righe = p.righe.filter(
      (r) => p.haDati(r) && (!anno || r.anno === anno),
    );
    if (!righe.length)
      return errore(
        `Per ${p.cliente.ragione_sociale} il rating non è calcolabile: nessun esercizio con dati.`,
        { apri: [bottone("sp", id, null, "Apri Stato Patrimoniale")] },
      );
    const ult = righe[righe.length - 1];
    const lab = D.Calc.RATING_LABEL[ult.rating] || "";
    return {
      reply: `Rating di ${p.cliente.ragione_sociale} nel ${ult.anno}: ${ult.rating}${lab ? " (" + lab.toLowerCase() + ")" : ""}.`,
      result: {
        label: `Rating · ${p.cliente.ragione_sociale}`,
        rows: righe.map((r) => ({
          esercizio: r.anno,
          rating: r.rating,
          punteggio: r.punteggio,
          rischio: D.Calc.RATING_LABEL[r.rating] || "—",
          _clienteId: id,
          _anno: r.anno,
        })),
        clienteId: id,
        anno: ult.anno,
      },
      apri: [bottone("rating", id, ult.anno)],
    };
  }

  // metriche
  if (metrica) {
    if (nominati.ambiguo)
      return sceltaCliente(nominati.migliori, "Di quale cliente?", (c) =>
        `${cap(metrica.nome)} di «${c.nome}"${anno ? " nel " + anno : ""}`.replace(
          '"',
          "»",
        ),
      );
    let ids = nominati.trovati.length ? [nominati.trovati[0].id] : [];
    if (
      !ids.length &&
      ctx.clienteId &&
      !/\b(clienti|tutti|studio|classifica|migliori|peggiori|top)\b/.test(t) &&
      !/^(tutti|studio)/.test(t)
    )
      ids = [ctx.clienteId];
    return rispostaMetrica(metrica, ids, anno, t);
  }

  // riepiloghi e filtri sullo studio
  if (
    /\b(riepilogo|panoramica|situazione generale|come va lo studio|statistiche|resoconto)\b/.test(
      t,
    )
  )
    return riepilogoStudio();
  if (/\bquant\w+ client\w*\b|\bnumero (di )?client\w*\b/.test(t)) {
    const n = D.elencoClienti().length;
    return {
      reply: n === 1 ? "Hai 1 cliente." : `Hai ${n} clienti.`,
      apri: [bottone("clienti", null, null, "Apri Clienti")],
    };
  }
  if (
    /\bclient\w*\b/.test(t) ||
    /\brating\s+(aaa|aa|a|bbb|bb|b|ccc)\b/.test(t) ||
    A_RISCHIO_RE.test(t) ||
    /\b(in perdita|non quadra)\b/.test(t)
  )
    return elencoFiltrato(t, anno);

  if (nominati.trovati.length && !nominati.ambiguo) {
    const s = schedaCliente(nominati.trovati[0].id, anno);
    return {
      reply: `Ecco la scheda di ${s.nome}.`,
      result: s.result,
      apri: s.apri,
    };
  }
  if (nominati.ambiguo)
    return sceltaCliente(
      nominati.migliori,
      "Quale cliente intendi?",
      (c) => `Scheda di «${c.nome}»`,
    );

  return errore(
    "Non ho capito la richiesta. Prova con una frase come «ricavi di Bortolin nel 2025», «clienti con rating B», «cosa manca a Panificio» o apri la Guida.",
    {
      suggerimenti: [
        ["Riepilogo dello studio", "Riepilogo"],
        ["Clienti a rischio", "Clienti a rischio"],
        ["Cosa manca ai clienti?", "Cosa manca ai clienti?"],
        ["Guida", "Guida"],
      ],
    },
  );
}

module.exports = { analizza, PAGINE };
