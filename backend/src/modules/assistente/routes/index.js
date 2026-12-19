/* POST /assistant/message · /assistant/confirm · /assistant/cancel — assistente locale (nessun servizio esterno). */
const express = require("express");
const { HttpError, wrap } = require("../../../core/http");
const { analizza } = require("../service/nlu");
const A = require("../service/azioni");

const router = express.Router();

router.post(
  "/assistant/message",
  wrap((req, res) => {
    const msg = String((req.body && req.body.message) || "").slice(0, 600);
    if (!msg.trim()) throw new HttpError(400, "Scrivi un messaggio");
    const c = (req.body && req.body.context) || {};
    const ctx = {
      clienteId: Number.isInteger(c.clienteId) ? c.clienteId : null,
      anno: Number.isInteger(c.anno) ? c.anno : null,
      page: typeof c.page === "string" ? c.page.slice(0, 30) : null,
    };
    const out = analizza(msg, ctx);
    const risposta = { reply: out.reply || "" };
    for (const k of [
      "result",
      "navigate",
      "apri",
      "suggerimenti",
      "guida",
      "apriManuale",
    ])
      if (out[k] !== undefined) risposta[k] = out[k];
    if (out.intent) {
      try {
        const p = A.prepara(out.intent);
        risposta.reply =
          out.reply || "Ecco la proposta: controllala e conferma.";
        risposta.proposta = p;
      } catch (e) {
        risposta.reply = e.status
          ? e.message + "."
          : "Non posso preparare questa modifica.";
      }
    }
    res.json(risposta);
  }),
);

router.post(
  "/assistant/confirm",
  wrap((req, res) =>
    res.json(A.esegui(String((req.body && req.body.token) || ""))),
  ),
);
router.post(
  "/assistant/cancel",
  wrap((req, res) => {
    A.annulla(String((req.body && req.body.token) || ""));
    res.json({ ok: true });
  }),
);

module.exports = router;
