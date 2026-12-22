/* Guida dell'assistente: esempi suddivisi per argomento e risposte rapide alle domande frequenti. */
const GUIDA = [
  {
    titolo: "Cercare dati",
    esempi: [
      "Ricavi di Bortolin nel 2025",
      "Utile dei clienti, i migliori 5",
      "ROE di Panificio",
      "Rating di Trattoria",
      "Clienti con rating B",
      "Clienti in perdita",
      "Quanti clienti ho?",
    ],
  },
  {
    titolo: "Cosa manca",
    esempi: [
      "Cosa manca a Panificio?",
      "Cosa manca ai clienti?",
      "Clienti senza partita IVA",
      "Clienti con SP che non quadra",
    ],
  },
  {
    titolo: "Aprire pagine",
    esempi: [
      "Apri Conto Economico di Bortolin 2024",
      "Apri Rating di Panificio",
      "Vai alla panoramica",
      "Apri il cestino",
      "Apri il manuale PDF",
    ],
  },
  {
    titolo: "Schede e riepiloghi",
    esempi: [
      "Scheda di Bortolin",
      "Cosa ha fatto Panificio nel 2025?",
      "Riepilogo dello studio",
    ],
  },
  {
    titolo: "Creare e modificare",
    esempi: [
      "Crea cliente «Alfa S.r.l.» partita iva 01234567890 anno 2025",
      "Aggiungi esercizio 2026 a Bortolin",
      "Elimina cliente Alfa",
      "Ripristina Alfa dal cestino",
    ],
  },
  {
    titolo: "Spiegazioni",
    esempi: [
      "Cosa significa EBITDA?",
      "Cos'è il rating?",
      "Cosa significa BEP?",
      "Differenza tra ROE e ROI",
    ],
  },
];
const guidaArgomenti = () => GUIDA;

const FAQ = [
  {
    chiavi: [/come (creo|aggiungo|inserisco) un cliente/, /nuovo cliente/],
    testo:
      "In Clienti scegli «Nuovo cliente», oppure scrivimi: «Crea cliente «Alfa S.r.l.» partita iva 01234567890 anno 2025». Se manca qualcosa te lo chiedo con dei pulsanti da toccare; poi confermi tu. Gli esercizi successivi all'anno base si creano da soli fino all'ultimo chiuso.",
  },
  {
    chiavi: [/come (stampo|stampare)/, /\bstampa\b/],
    testo:
      "Nelle pagine del cliente usa Stampa (o il Report, che raccoglie tutte le sezioni). Dai risultati dell'assistente c'è anche «Stampa risultati».",
  },
  {
    chiavi: [/backup/, /scarica\w* (il )?(db|database)/],
    testo:
      "Dal menu laterale scegli Scarica DB: ottieni una copia del database. Fallo con regolarità.",
  },
  {
    chiavi: [/come (elimino|cancello)/, /recuper\w+ (un )?(cliente|dato)/],
    testo:
      "Clienti, esercizi e righe eliminati vanno nel Cestino per 15 giorni. Per recuperarli scrivi «Ripristina Alfa» oppure apri il Cestino.",
  },
];
function rispostaGuida(t) {
  const f = FAQ.find((x) => x.chiavi.some((re) => re.test(t)));
  return f ? f.testo : null;
}
module.exports = { guidaArgomenti, rispostaGuida, GUIDA };
