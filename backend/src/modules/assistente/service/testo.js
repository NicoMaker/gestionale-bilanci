/* Utilità di testo e formato per l'assistente (tutto in locale, nessun servizio esterno). */
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.’'`]/g, " ")
    .replace(/[^a-z0-9€%\s/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const fmtNum = (n, dec = 0) =>
  n === null || n === undefined || !Number.isFinite(Number(n))
    ? "—"
    : Number(n).toLocaleString("it-IT", {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
const euro = (n) =>
  n === null || n === undefined || !Number.isFinite(Number(n))
    ? "—"
    : fmtNum(n, 0) + " €";
const pct = (x, dec = 1) =>
  x === null || x === undefined || !Number.isFinite(Number(x))
    ? "—"
    : fmtNum(Number(x) * 100, dec) + " %";
const var_ = (a, b) =>
  !b || !Number.isFinite(a) || !Number.isFinite(b)
    ? "—"
    : (a - b >= 0 ? "+" : "") + fmtNum(((a - b) / Math.abs(b)) * 100, 1) + " %";
const maiuscole = (s) =>
  String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) =>
      /^(s\.?r\.?l\.?s?|s\.?p\.?a\.?|s\.?n\.?c\.?|s\.?a\.?s\.?|asd|aps|onlus)$/i.test(
        w.replace(/\./g, ""),
      )
        ? w.toUpperCase()
        : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");

module.exports = { norm, fmtNum, euro, pct, var_, maiuscole };
