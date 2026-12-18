/**
 * Rastreamento para as campanhas (Meta Pixel + Google tag).
 *
 * Os IDs ficam em `config.js`. Sem ID, nada é carregado e `track()` não faz
 * nada — o site continua normal. Nenhum dado pessoal do formulário é enviado.
 *
 * Eventos:
 *  - PageView ........ ao abrir o site
 *  - Contact ......... clique em qualquer link do WhatsApp
 *  - Lead ............ formulário enviado (válido)
 *  - ViewContent ..... chegou na seção de resultados (interesse real)
 *  - Instagram ....... clique no perfil (evento personalizado)
 */
import { META_PIXEL_ID, GOOGLE_TAG_ID } from "./config.js";

function loadMeta(id) {
  if (window.fbq) return;
  const n = (window.fbq = function () {
    n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
  });
  if (!window._fbq) window._fbq = n;
  n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  window.fbq("init", id);
  window.fbq("track", "PageView");
}

function loadGoogle(id) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(s);
  window.gtag("js", new Date());
  window.gtag("config", id);
}

const META = { Contact: "Contact", Lead: "Lead", ViewContent: "ViewContent" };
const GOOGLE = { Contact: "contact", Lead: "generate_lead", ViewContent: "view_item" };

export function track(name, params = {}) {
  try {
    if (META_PIXEL_ID && window.fbq) {
      META[name] ? window.fbq("track", META[name], params) : window.fbq("trackCustom", name, params);
    }
    if (GOOGLE_TAG_ID && window.gtag) window.gtag("event", GOOGLE[name] || name.toLowerCase(), params);
  } catch { /* rastreamento nunca pode quebrar o site */ }
}

export function initTrack() {
  // só mede no domínio do cliente: prévia e testes não sujam os números
  if (!/(^|\.)alvomkt\.com$/.test(location.hostname)) return;
  if (META_PIXEL_ID) loadMeta(META_PIXEL_ID);
  if (GOOGLE_TAG_ID) loadGoogle(GOOGLE_TAG_ID);

  // cliques em WhatsApp / Instagram (delegação: pega botões atuais e futuros)
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (href.includes("wa.me/")) track("Contact", { origem: a.closest("section")?.id || "pagina" });
    else if (href.includes("instagram.com/")) track("Instagram");
  });
}

/** Versão parada do site: avisa quando a seção de resultados aparece (no filme, quem avisa é o film.js) */
export function watchResults() {
  const res = document.getElementById("resultados");
  if (!res || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((en) => {
    if (en.some((x) => x.isIntersecting)) { track("ViewContent", { content_name: "resultados" }); io.disconnect(); }
  }, { threshold: 0.15 });
  io.observe(res);
}
