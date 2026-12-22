/* Sigle e termini del programma, spiegati come sono usati nel gestionale (non è consulenza). */
const VOCI = [
  {
    chiavi: ["ebitda", "mol", "margine operativo lordo"],
    titolo: "EBITDA / MOL",
    testo:
      "Margine operativo lordo: ricavi meno i costi operativi, prima di ammortamenti, oneri finanziari e imposte. Nella pagina Indicatori è mostrato anche in percentuale sui ricavi (EBITDA-MOL).",
  },
  {
    chiavi: ["ebit", "risultato operativo"],
    titolo: "EBIT",
    testo:
      "Risultato operativo: l'EBITDA al netto degli ammortamenti. Si usa nel calcolo di ROI e ROS.",
  },
  {
    chiavi: ["roe"],
    titolo: "ROE",
    testo:
      "Return on equity: utile diviso patrimonio netto. Dice quanto rende il capitale dei soci.",
  },
  {
    chiavi: ["roi"],
    titolo: "ROI",
    testo:
      "Return on investment: EBIT diviso il capitale investito netto (attivo fisso più attivo circolante meno passività correnti).",
  },
  {
    chiavi: ["ros"],
    titolo: "ROS",
    testo: "Return on sales: EBIT diviso ricavi. La redditività delle vendite.",
  },
  {
    chiavi: ["current ratio", "indice di liquidita"],
    titolo: "Current ratio",
    testo:
      "Attivo circolante diviso passività correnti. Sopra 1 l'azienda copre i debiti a breve con le attività a breve.",
  },
  {
    chiavi: ["margine di tesoreria"],
    titolo: "Margine di tesoreria",
    testo: "Attivo circolante meno passività correnti, in euro.",
  },
  {
    chiavi: ["rotazione magazzino", "rotazione"],
    titolo: "Rotazione magazzino",
    testo:
      "Costo delle materie prime diviso la giacenza media (rimanenze iniziali e finali): quante volte il magazzino si rinnova in un anno.",
  },
  {
    chiavi: ["rating", "aaa", "ccc", "classe di rating"],
    titolo: "Rating",
    testo:
      "Punteggio da 4 indicatori (scoring 1-3) che produce la classe AAA, AA, A, BBB, BB, B o CCC: da «rischio molto basso» a «default». Se l'esercizio non ha dati compare n.d.",
  },
  {
    chiavi: ["bep", "punto di pareggio", "break even"],
    titolo: "BEP",
    testo:
      "Punto di pareggio: il fatturato oltre il quale i ricavi coprono tutti i costi. Si calcola dalle spese fisse e da quelle variabili del Conto Economico.",
  },
  {
    chiavi: ["ce", "conto economico"],
    titolo: "Conto Economico (CE)",
    testo:
      "Ricavi, costi e risultato dell'esercizio. Ogni riga ha un tipo (IP, I, P, O, Z, V, F) che ne decide il ruolo nei calcoli.",
  },
  {
    chiavi: ["sp", "stato patrimoniale"],
    titolo: "Stato Patrimoniale (SP)",
    testo:
      "Attivo e passivo a fine esercizio. Deve quadrare: la riga di quadratura mostra la differenza tra attivo e passivo.",
  },
  {
    chiavi: ["budget"],
    titolo: "Budget",
    testo:
      "Previsione dell'esercizio successivo, costruita dai dati storici e dai parametri dell'anno (inflazione, produttività, peso vendite…).",
  },
  {
    chiavi: ["cash flow", "cashflow"],
    titolo: "Cash flow",
    testo:
      "Previsione mensile della liquidità dell'anno successivo, a partire dal saldo iniziale.",
  },
  {
    chiavi: ["quadratura"],
    titolo: "Quadratura",
    testo: "Differenza tra totale attivo e totale passivo: deve essere zero.",
  },
  {
    chiavi: ["esercizio"],
    titolo: "Esercizio",
    testo:
      "L'anno di bilancio di un cliente. Si chiude alla data di chiusura indicata (di norma il 31/12).",
  },
  {
    chiavi: ["piva", "p iva", "partita iva"],
    titolo: "Partita IVA",
    testo:
      "Nel programma sono 11 cifre e non può essere già assegnata a un altro cliente.",
  },
  {
    chiavi: ["cestino"],
    titolo: "Cestino",
    testo:
      "Clienti, esercizi e righe eliminati restano 15 giorni e si possono ripristinare.",
  },
];
module.exports = { VOCI };
