/* Modifiche proposte dall'assistente: prima una proposta da confermare (valida 2 minuti), poi l'esecuzione con gli stessi controlli delle schermate. */
const crypto = require("crypto");
const db = require("../../../core/db");
const { HttpError } = require("../../../core/http");
const { toDataChiusura } = require("../../../core/validators");
const {
  validaCliente,
  getCliente,
  eliminaCliente,
} = require("../../clienti/service");
const { seedCliente } = require("../../clienti/seed");
const { sincronizzaCliente } = require("../../anni/service");
const C = require("../../cestino/service");

const SCADENZA_MS = 2 * 60 * 1000;
const proposte = new Map();
const pulisci = () => {
  const ora = Date.now();
  for (const [k, v] of proposte) if (v.scade < ora) proposte.delete(k);
};

/* Controlla l'intent e prepara il testo della proposta; lancia HttpError se non è eseguibile. */
function prepara(intent) {
  pulisci();
  let testo;
  switch (intent.operation) {
    case "create_client": {
      const { ragione, piva } = validaCliente(
        { ragione_sociale: intent.nome, partita_iva: intent.piva },
        0,
      );
      intent.nome = ragione;
      intent.piva = piva;
      testo = `Creo il cliente «${ragione}»${piva ? " (P.IVA " + piva + ")" : ""} con anno base ${intent.anno}. Verrà creata la struttura del bilancio e gli esercizi fino all'ultimo anno chiuso.`;
      break;
    }
    case "delete_client": {
      const c = getCliente(intent.clienteId);
      testo = `Elimino il cliente «${c.ragione_sociale}» con tutti i suoi esercizi. Resta 15 giorni nel cestino e si può ripristinare.`;
      break;
    }
    case "add_year": {
      const c = getCliente(intent.clienteId);
      if (
        db.one(
          "SELECT 1 AS x FROM parametri_anno WHERE cliente_id=? AND anno=?",
          [c.id, intent.anno],
        )
      )
        throw new HttpError(409, `L'esercizio ${intent.anno} esiste già`);
      testo = `Aggiungo l'esercizio ${intent.anno} a «${c.ragione_sociale}» (chiusura 31/12/${intent.anno}).`;
      break;
    }
    case "restore": {
      testo = `Ripristino dal cestino: ${intent.nome}. I dati inseriti nel frattempo non vengono sovrascritti.`;
      break;
    }
    default:
      throw new HttpError(400, "Operazione non supportata");
  }
  const token = crypto.randomBytes(12).toString("hex");
  proposte.set(token, { intent, scade: Date.now() + SCADENZA_MS });
  return { token, testo, scade_in: SCADENZA_MS / 1000 };
}

function esegui(token) {
  pulisci();
  const p = proposte.get(token);
  if (!p)
    throw new HttpError(410, "La proposta è scaduta: ripeti la richiesta.");
  proposte.delete(token);
  const i = p.intent;
  switch (i.operation) {
    case "create_client": {
      const { ragione, piva } = validaCliente(
        { ragione_sociale: i.nome, partita_iva: i.piva },
        0,
      );
      const id = db.tx(() => {
        const cid = db.insert(
          "INSERT INTO clienti (ragione_sociale, partita_iva, note, anno_base) VALUES (?,?,?,?)",
          [ragione, piva, "", i.anno],
        );
        seedCliente(cid, i.anno);
        sincronizzaCliente({ id: cid, anno_base: i.anno, anno_sync: null });
        return cid;
      });
      return {
        messaggio: `Cliente «${ragione}» creato.`,
        apri: { page: "dashboard", clienteId: id, anno: null },
      };
    }
    case "delete_client": {
      const c = getCliente(i.clienteId);
      db.tx(() => eliminaCliente(c.id));
      return {
        messaggio: `Cliente «${c.ragione_sociale}» eliminato (15 giorni nel cestino).`,
        apri: { page: "cestino" },
      };
    }
    case "add_year": {
      const c = getCliente(i.clienteId);
      db.run(
        "INSERT OR IGNORE INTO parametri_anno (cliente_id, anno, data_chiusura) VALUES (?,?,?)",
        [c.id, i.anno, toDataChiusura(undefined, i.anno)],
      );
      return {
        messaggio: `Esercizio ${i.anno} aggiunto a «${c.ragione_sociale}».`,
        apri: { page: "sp", clienteId: c.id, anno: i.anno },
      };
    }
    case "restore": {
      const r = C.ripristina(i.ids);
      if (r.errori.length && !r.ripristinati.length)
        throw new HttpError(409, r.errori[0].error);
      const msg =
        `Ripristinati ${r.ripristinati.length} elementi.` +
        (r.errori.length
          ? ` Non ripristinati: ${r.errori.map((e) => e.error).join("; ")}`
          : "");
      return { messaggio: msg, apri: { page: "clienti" } };
    }
  }
  throw new HttpError(400, "Operazione non supportata");
}

const annulla = (token) => proposte.delete(token);
module.exports = { prepara, esegui, annulla };
