/* Assistente del gestionale: chat locale (nessun servizio esterno) che cerca dati, apre le pagine già filtrate e prepara le modifiche. */
(function () {
  "use strict";
  const GB = window.GB;
  const { h } = GB;
  const S = GB.store;

  const storia = [];
  let posStoria = -1;
  let proposta = null;

  const launcher = h(
    "button",
    {
      class: "as-launcher no-print",
      type: "button",
      title: "Chiedi al gestionale",
      onclick: () => apri(true),
    },
    "💬 Chiedi al gestionale",
  );
  const msgs = h("div", { class: "as-msgs", "aria-live": "polite" });
  const input = h("textarea", {
    placeholder: "Scrivi cosa ti serve… (Invio per inviare)",
    rows: 1,
    "aria-label": "Messaggio",
  });
  const panel = h(
    "section",
    {
      class: "as-panel no-print",
      hidden: true,
      role: "dialog",
      "aria-label": "Assistente del gestionale",
    },
    h(
      "div",
      { class: "as-head" },
      h("h2", null, "💬 Assistente"),
      h("button", { type: "button", onclick: () => invia("Guida") }, "Guida"),
      h("button", { type: "button", onclick: nuova }, "Nuova"),
      h(
        "button",
        { type: "button", title: "Chiudi (Esc)", onclick: () => apri(false) },
        "✕",
      ),
    ),
    msgs,
    h(
      "form",
      {
        class: "as-form",
        onsubmit: (e) => {
          e.preventDefault();
          invia(input.value);
        },
      },
      input,
      h("button", { type: "submit" }, "Invia"),
    ),
  );

  function apri(on) {
    panel.hidden = !on;
    launcher.hidden = on;
    if (on) {
      if (!msgs.children.length) benvenuto();
      setTimeout(() => input.focus(), 0);
    }
  }
  function benvenuto() {
    bot(
      "Ciao! Cerco dati, apro le pagine già sul cliente e sull'esercizio giusti, ti dico cosa manca e preparo le modifiche (le confermi tu).",
    );
    chips([
      ["Riepilogo dello studio", "Riepilogo"],
      ["Clienti a rischio", "Clienti a rischio"],
      ["Cosa manca ai clienti?", "Cosa manca ai clienti?"],
      ["Guida", "Guida"],
    ]);
  }
  function nuova() {
    msgs.replaceChildren();
    proposta = null;
    benvenuto();
  }
  const scorri = () => (msgs.scrollTop = msgs.scrollHeight);
  const bot = (t) => {
    msgs.append(h("div", { class: "as-msg bot" }, t));
    scorri();
  };
  const utente = (t) => {
    msgs.append(h("div", { class: "as-msg user" }, t));
    scorri();
  };

  function chips(lista) {
    const box = h("div", { class: "as-chips" });
    lista.forEach(([et, frase]) =>
      box.append(
        h(
          "button",
          { class: "as-btn", type: "button", onclick: () => invia(frase) },
          et,
        ),
      ),
    );
    msgs.append(box);
    scorri();
  }

  /* ── apertura pagine: cliente e anno già selezionati ── */
  async function vai(d) {
    if (!d || !d.page) return;
    try {
      if (d.clienteId) {
        if (S.clienteId !== d.clienteId || (d.anno && S.anno !== d.anno))
          await S.select(d.clienteId, d.anno || undefined);
        if (d.anno && S.anno !== d.anno) S.setYear(d.anno);
      }
      const nuovo = "#/" + d.page;
      if (location.hash === nuovo) GB.app.render();
      else location.hash = nuovo;
      if (window.matchMedia("(max-width: 640px)").matches) apri(false);
    } catch (e) {
      GB.toast(e.message, "err");
    }
  }
  const btnApri = (d, et) =>
    h(
      "button",
      { class: "as-btn", type: "button", onclick: () => vai(d) },
      et || d.etichetta || "Apri",
    );

  /* ── tabella dei risultati ── */
  const etichetta = (k) => {
    const s = k.replace(/_/g, " ");
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const numerico = (v) =>
    typeof v === "number" || /^[\s\d.,€%+\-—·]+$/.test(String(v));
  function card(res, apriBtns) {
    const rows = res.rows || [];
    const cols = rows.length
      ? Object.keys(rows[0]).filter((k) => !k.startsWith("_"))
      : [];
    const tbl = h(
      "table",
      { class: "as-tbl" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          cols.map((c) =>
            h(
              "th",
              { class: rows.length && numerico(rows[0][c]) ? "n" : "" },
              etichetta(c),
            ),
          ),
        ),
      ),
      h(
        "tbody",
        null,
        rows.map((r) => {
          const tr = h(
            "tr",
            {
              class: r._clienteId ? "cli" : "",
              title: r._clienteId ? "Apri il cliente" : "",
            },
            cols.map((c) =>
              h("td", { class: numerico(r[c]) ? "n" : "" }, String(r[c] ?? "")),
            ),
          );
          if (r._clienteId)
            tr.addEventListener("click", () =>
              vai({
                page:
                  res.page && !["home", "clienti", "cestino"].includes(res.page)
                    ? res.page
                    : "dashboard",
                clienteId: r._clienteId,
                anno: r._anno || null,
              }),
            );
          return tr;
        }),
      ),
    );
    const azioni = h("div", { class: "as-actions" });
    (apriBtns || []).forEach((b) => azioni.append(btnApri(b)));
    azioni.append(
      h(
        "button",
        {
          class: "as-btn no",
          type: "button",
          onclick: () => stampa(res, cols),
        },
        "Stampa risultati",
      ),
    );
    msgs.append(
      h(
        "div",
        { class: "as-card" },
        h("div", { class: "t" }, res.label || "Risultati"),
        h("div", { class: "as-tbl-wrap" }, tbl),
        azioni,
      ),
    );
    scorri();
  }
  function stampa(res, cols) {
    const w = window.open("", "_blank");
    if (!w)
      return GB.toast("Il browser ha bloccato la finestra di stampa", "err");
    const esc = GB.esc;
    w.document.write(
      `<title>${esc(res.label)}</title><style>body{font:13px sans-serif;margin:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:5px 8px;text-align:left}th{background:#f1f4f7}</style><h2>${esc(res.label)}</h2><table><tr>${cols.map((c) => `<th>${esc(etichetta(c))}</th>`).join("")}</tr>${res.rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(r[c])}</td>`).join("")}</tr>`).join("")}</table>`,
    );
    w.document.close();
    w.focus();
    w.print();
  }

  function mostraGuida(g) {
    const box = h(
      "div",
      { class: "as-card as-guida" },
      h("div", { class: "t" }, "Esempi da toccare"),
    );
    const corpo = h("div", { style: { padding: "4px 12px 10px" } });
    g.forEach((a) => {
      corpo.append(h("h4", null, a.titolo));
      const riga = h("div", { class: "as-chips" });
      a.esempi.forEach((e) =>
        riga.append(
          h(
            "button",
            { class: "as-btn", type: "button", onclick: () => invia(e) },
            e,
          ),
        ),
      );
      corpo.append(riga);
    });
    box.append(corpo);
    msgs.append(box);
    scorri();
  }

  function mostraProposta(p) {
    proposta = p.token;
    const annulla = h(
      "button",
      { class: "as-btn no", type: "button" },
      "Annulla",
    );
    const ok = h(
      "button",
      { class: "as-btn pri", type: "button" },
      "Conferma e applica",
    );
    const box = h(
      "div",
      { class: "as-prop" },
      h("b", null, "Proposta da confermare"),
      p.testo,
      h(
        "div",
        { class: "as-actions", style: { padding: "8px 0 0" } },
        ok,
        annulla,
      ),
    );
    ok.addEventListener("click", async () => {
      ok.disabled = annulla.disabled = true;
      try {
        const r = await GB.api.post("/assistant/confirm", { token: p.token });
        box.replaceChildren(h("b", null, "✅ Fatto"), r.messaggio);
        await aggiornaDopoModifica();
        if (r.apri)
          msgs.append(
            h("div", { class: "as-actions" }, btnApri(r.apri, "Apri")),
          );
        GB.toast(r.messaggio);
      } catch (e) {
        box.replaceChildren(h("b", null, "Non eseguito"), e.message);
      }
    });
    annulla.addEventListener("click", async () => {
      ok.disabled = annulla.disabled = true;
      try {
        await GB.api.post("/assistant/cancel", { token: p.token });
      } catch (e) {
        /* già scaduta */
      }
      box.replaceChildren(h("b", null, "Annullato"), "Non è cambiato nulla.");
    });
    msgs.append(box);
    scorri();
  }

  async function aggiornaDopoModifica() {
    try {
      await S.loadClienti();
      if (S.clienteId && !S.clienti.find((c) => c.id === S.clienteId))
        await S.select(null);
      else if (S.clienteId) await S.reload();
      else GB.app.render();
    } catch (e) {
      /* il tempo reale riallinea comunque */
    }
  }

  async function invia(testo) {
    testo = String(testo || "").trim();
    if (!testo) return;
    input.value = "";
    storia.push(testo);
    posStoria = storia.length;
    utente(testo);
    const attesa = h("div", { class: "as-msg bot" }, "…");
    msgs.append(attesa);
    scorri();
    try {
      const r = await GB.api.post("/assistant/message", {
        message: testo,
        context: {
          clienteId: S.clienteId || null,
          anno: S.anno || null,
          page: GB.routeKey && GB.routeKey(),
        },
      });
      attesa.remove();
      if (r.reply) bot(r.reply);
      if (r.result) card(r.result, r.apri);
      else if (r.apri && r.apri.length)
        msgs.append(
          h(
            "div",
            { class: "as-actions" },
            r.apri.map((b) => btnApri(b)),
          ),
        );
      if (r.guida) mostraGuida(r.guida);
      if (r.proposta) mostraProposta(r.proposta);
      if (r.suggerimenti) chips(r.suggerimenti);
      if (r.apriManuale && window.apriGuida) window.apriGuida();
      if (r.navigate) vai(r.navigate);
    } catch (e) {
      attesa.remove();
      bot("⚠ " + e.message);
    }
    scorri();
  }

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      invia(input.value);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      apri(false);
    } else if (e.key === "ArrowUp" && !input.value && storia.length) {
      e.preventDefault();
      posStoria = Math.max(0, posStoria - 1);
      input.value = storia[posStoria] || "";
    } else if (e.key === "ArrowDown" && storia.length) {
      e.preventDefault();
      posStoria = Math.min(storia.length, posStoria + 1);
      input.value = storia[posStoria] || "";
    }
  });
  panel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") apri(false);
  });

  document.body.append(launcher, panel);
  GB.assistente = { apri, invia };
})();
