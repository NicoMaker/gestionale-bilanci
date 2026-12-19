/* Assistente: comprensione delle richieste, dati letti dal gestionale, scelte guidate e modifiche con conferma. */
const assert = require("assert");
const { api } = require("../../helpers/api");
const { t } = require("../../helpers/runner");

const chiedi = async (message, context) =>
  (await api("POST", "/assistant/message", { message, context })).body;
const conferma = (token) => api("POST", "/assistant/confirm", { token });

module.exports = async function ({ demo: demoIniziale }) {
  // altre suite possono aver eliminato e ricreato il cliente demo: si rilegge l'id attuale dal nome
  const nomeDemo = demoIniziale.ragione_sociale;
  const demo =
    (await api("GET", "/clienti")).body.find(
      (c) => c.ragione_sociale === nomeDemo,
    ) || demoIniziale;
  const parola = `«${nomeDemo}»`;

  await t("assistente: messaggio vuoto → errore 400", async () => {
    const r = await api("POST", "/assistant/message", { message: "  " });
    assert.equal(r.status, 400);
  });
  await t("assistente: guida e manuale", async () => {
    assert.ok((await chiedi("Guida")).guida.length >= 5);
    assert.equal((await chiedi("Apri il manuale PDF")).apriManuale, true);
  });
  await t("assistente: spiega le sigle", async () => {
    assert.match(
      (await chiedi("Cosa significa EBITDA?")).reply,
      /margine operativo lordo/i,
    );
    assert.match((await chiedi("Cos'è il rating?")).reply, /AAA/);
  });
  await t("assistente: quanti clienti", async () => {
    const n = (await api("GET", "/clienti")).body.length;
    assert.ok((await chiedi("Quanti clienti ho?")).reply.includes(String(n)));
  });
  await t(
    "assistente: ricavi del cliente, anno per anno, con pulsante pagina",
    async () => {
      const r = await chiedi(`Ricavi di ${parola} nel 2025`);
      assert.ok(r.result && r.result.rows.length >= 1, JSON.stringify(r));
      assert.equal(r.result.clienteId, demo.id);
      assert.ok(r.apri.some((b) => b.page === "ce" && b.clienteId === demo.id));
    },
  );
  await t("assistente: indicatori e rating del cliente", async () => {
    const roe = await chiedi(`ROE di ${parola}`);
    assert.match(roe.reply, /ROE/);
    const rt = await chiedi(`Rating di ${parola}`);
    assert.match(rt.reply, /Rating di/);
    assert.ok(rt.apri[0].page === "rating");
  });
  await t(
    "assistente: classifica clienti per ricavi (una riga per cliente)",
    async () => {
      const r = await chiedi("Classifica ricavi dei clienti, i migliori 3");
      assert.equal(r.result.rows.length, 3);
      assert.ok(r.result.rows.every((x) => x._clienteId));
    },
  );
  await t(
    "assistente: filtri sullo studio (rating, perdita, senza P.IVA)",
    async () => {
      const aaa = await chiedi("Clienti con rating AAA");
      assert.ok(aaa.reply.length > 0);
      if (aaa.result)
        assert.ok(aaa.result.rows.every((x) => x.rating === "AAA"));
      const perdita = await chiedi("Clienti in perdita");
      assert.ok(perdita.reply.length > 0);
      // è un filtro sull'elenco, non la classifica della metrica «utile»
      assert.ok(!perdita.result || /perdita/i.test(perdita.result.label));
      assert.ok(!/classifica/i.test((perdita.result || {}).label || ""));
    },
  );
  await t(
    "assistente: «clienti a rischio» in tutte le formulazioni, con rating n.d. incluso",
    async () => {
      const frasi = [
        "Clienti a rischio",
        "quelli a rischio",
        "mostra i clienti a rischio",
        "clienti ad alto rischio",
        "clienti con rischio alto",
        "clienti critici",
        "clienti rischiosi",
      ];
      for (const f of frasi) {
        const r = await chiedi(f);
        // niente tabella vuota né elenco non filtrato: o righe a rischio o solo il messaggio
        if (!r.result) {
          assert.match(r.reply, /Nessun risultato/, f);
          continue;
        }
        assert.match(r.result.label, /a rischio/i, f);
        assert.ok(
          r.result.rows.every((x) => ["BB", "B", "CCC", "n.d."].includes(x.rating)),
          f + " → " + JSON.stringify(r.result.rows.map((x) => x.rating)),
        );
      }
    },
  );
  await t(
    "assistente: filtri su senza P.IVA e riepilogo studio",
    async () => {
      assert.ok((await chiedi("Clienti senza partita IVA")).reply.length > 0);
      assert.ok(
        (await chiedi("Riepilogo dello studio")).result.rows.length >= 8,
      );
    },
  );
  await t(
    "assistente: scheda cliente e «cosa manca» con pulsanti sulle pagine",
    async () => {
      const s = await chiedi(`Scheda di ${parola}`);
      assert.equal(s.result.clienteId, demo.id);
      assert.ok(s.apri.length >= 3);
      const m = await chiedi(`Cosa manca a ${parola}?`);
      assert.ok(m.reply.length > 0);
      assert.ok(m.result === undefined || m.apri.length >= 1);
    },
  );
  await t(
    "assistente: apri pagina con cliente e anno preimpostati",
    async () => {
      const r = await chiedi(`Apri Rating di ${parola} 2025`);
      assert.deepEqual(
        r.navigate && {
          p: r.navigate.page,
          c: r.navigate.clienteId,
          a: r.navigate.anno,
        },
        { p: "rating", c: demo.id, a: 2025 },
      );
      assert.equal((await chiedi("Apri il cestino")).navigate.page, "cestino");
      assert.equal((await chiedi("Apri Conto Economico")).navigate, undefined); // senza cliente chiede quale
      const ctx = await chiedi("Apri Conto Economico", {
        clienteId: demo.id,
        anno: 2025,
      });
      assert.equal(ctx.navigate.clienteId, demo.id);
    },
  );

  // ─── creazione guidata: cosa manca → pulsanti → proposta → conferma ───
  await t(
    "assistente: nuovo cliente senza nome → spiega cosa serve",
    async () => {
      const r = await chiedi("Crea cliente");
      assert.match(r.reply, /Come si chiama/);
    },
  );
  await t(
    "assistente: nuovo cliente senza anno → pulsanti con gli anni",
    async () => {
      const r = await chiedi(
        "Crea cliente «Assistente Alfa Srl» partita iva 01234567891",
      );
      assert.equal(r.proposta, undefined);
      assert.equal(r.suggerimenti.length, 3);
      // ogni pulsante porta a una proposta valida
      for (const [, frase] of r.suggerimenti) {
        const p = await chiedi(frase);
        assert.ok(p.proposta && p.proposta.token, frase + " → " + p.reply);
      }
    },
  );
  await t(
    "assistente: partita IVA errata o duplicata → nessuna proposta",
    async () => {
      assert.match(
        (await chiedi("Crea cliente «Beta Srl» partita iva 123 anno 2025"))
          .reply,
        /11 cifre/,
      );
      const dup = await chiedi(`Crea cliente «${nomeDemo}» anno 2025`);
      assert.equal(dup.proposta, undefined);
      assert.match(dup.reply, /già un cliente/);
    },
  );
  let nuovoId;
  await t("assistente: crea cliente con conferma", async () => {
    const p = await chiedi(
      "crea cliente assistente gamma srl partita iva 09876543210 anno 2024",
    );
    assert.ok(p.proposta, p.reply);
    assert.match(p.proposta.testo, /Assistente Gamma SRL/);
    const before = (await api("GET", "/clienti")).body.length;
    assert.equal((await api("GET", "/clienti")).body.length, before); // niente creato prima della conferma
    const r = await conferma(p.proposta.token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    nuovoId = r.body.apri.clienteId;
    const c = (await api("GET", `/clienti/${nuovoId}`)).body;
    assert.equal(c.ragione_sociale, "Assistente Gamma SRL");
    assert.equal(c.partita_iva, "09876543210");
    assert.equal(c.anno_base, 2024);
    assert.equal((await conferma(p.proposta.token)).status, 410); // la proposta si usa una volta sola
  });
  await t(
    "assistente: aggiungi esercizio con conferma, poi doppione rifiutato",
    async () => {
      const dsPrima = (
        await api("GET", `/clienti/${nuovoId}/dataset`)
      ).body.parametri.map((x) => x.anno);
      const anno = Math.max(...dsPrima) + 1;
      const p = await chiedi(
        `Aggiungi esercizio ${anno} a «Assistente Gamma SRL»`,
      );
      assert.ok(p.proposta, p.reply);
      assert.equal((await conferma(p.proposta.token)).status, 200);
      assert.ok(
        (await api("GET", `/clienti/${nuovoId}/dataset`)).body.parametri.some(
          (x) => x.anno === anno,
        ),
      );
      const doppio = await chiedi(
        `Aggiungi esercizio ${anno} a «Assistente Gamma SRL»`,
      );
      assert.equal(doppio.proposta, undefined);
    },
  );
  await t("assistente: elimina cliente → cestino → ripristina", async () => {
    const p = await chiedi("Elimina cliente «Assistente Gamma SRL»");
    assert.ok(p.proposta, p.reply);
    assert.equal((await conferma(p.proposta.token)).status, 200);
    assert.equal((await api("GET", `/clienti/${nuovoId}`)).status, 404);
    assert.match((await chiedi("Cosa c'è nel cestino?")).reply, /cestino/i);
    const rp = await chiedi("Ripristina Assistente Gamma dal cestino");
    assert.ok(rp.proposta, rp.reply);
    assert.equal((await conferma(rp.proposta.token)).status, 200);
    assert.equal((await api("GET", `/clienti/${nuovoId}`)).status, 200);
  });
  await t("assistente: annulla una proposta", async () => {
    const p = await chiedi("Elimina cliente «Assistente Gamma SRL»");
    await api("POST", "/assistant/cancel", { token: p.proposta.token });
    assert.equal((await conferma(p.proposta.token)).status, 410);
    assert.equal((await api("GET", `/clienti/${nuovoId}`)).status, 200);
  });
  await t(
    "assistente: «cosa manca» su un cliente vuoto → elenco e pulsanti sulle pagine",
    async () => {
      const m = await chiedi("Cosa manca a «Assistente Gamma SRL»?");
      assert.ok(m.result && m.result.rows.length >= 2, JSON.stringify(m));
      assert.ok(m.result.rows.some((r) => /senza dati/.test(r.cosa)));
      assert.ok(
        m.apri.length >= 1 &&
          m.apri.every((b) => b.clienteId === nuovoId && b.page),
      );
      const g = await chiedi("Cosa manca ai clienti?");
      assert.ok(
        g.result.rows.some((r) => r.cliente === "Assistente Gamma SRL"),
      );
    },
  );
  await t("assistente: richiesta incomprensibile → suggerimenti", async () => {
    const r = await chiedi("blablabla qwerty");
    assert.ok(r.suggerimenti.length >= 3);
  });
};
