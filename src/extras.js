/** Print e vídeo em tela cheia, e o formulário que abre o WhatsApp. */
import { WHATSAPP_NUMBER } from "./config.js";
import { track } from "./track.js";

export function initViewer() {
  const box = document.getElementById("viewer"), body = box.querySelector(".viewer-body");
  const open = (el) => { body.replaceChildren(el); box.showModal(); document.documentElement.classList.add("no-scroll"); };
  document.addEventListener("click", (e) => {
    const proof = e.target.closest("[data-proof]"), reel = e.target.closest("[data-ig]");
    if (proof) {
      const img = new Image();
      img.src = proof.dataset.proof;
      img.alt = proof.dataset.alt;
      open(img);
    } else if (reel) {
      const f = document.createElement("iframe");
      f.src = `https://www.instagram.com/reel/${reel.dataset.ig}/embed/`;
      f.title = reel.querySelector("b").textContent;
      f.allow = "autoplay; encrypted-media; picture-in-picture";
      open(f);
    } else if (e.target === box || e.target === body || e.target.closest(".viewer-close")) box.close();
  });
  box.addEventListener("close", () => { body.replaceChildren(); document.documentElement.classList.remove("no-scroll"); });
}

export function initForm() {
  const form = document.getElementById("leadForm"), error = form.querySelector(".form-error");
  form.addEventListener("input", (e) => { e.target.closest(".field")?.classList.remove("is-invalid"); error.hidden = true; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fields = [...form.elements].filter((f) => f.name), empty = fields.filter((f) => !f.value.trim());
    fields.forEach((f) => f.closest(".field").classList.toggle("is-invalid", empty.includes(f)));
    error.hidden = !empty.length;
    if (empty.length) return empty[0].focus();

    const d = Object.fromEntries(new FormData(form));
    track("Lead", { objetivo: d.objetivo }); // nunca manda nome nem telefone
    const msg = ["Olá, Grupo Alvo!", "Quero crescer meu negócio.", "", "*Meus dados:*", `• Nome: ${d.nome}`, `• WhatsApp: ${d.whatsapp}`, `• Objetivo: ${d.objetivo}`, "", "Aguardo o contato!"].join("\n");
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  });
}
