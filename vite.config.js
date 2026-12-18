import { defineConfig } from "vite";

// base "./": os caminhos relativos funcionam na raiz do domínio e em subpasta (prévia no GitHub Pages).
// VITE_SITE_URL muda o endereço da imagem de compartilhamento; fora do domínio do cliente, a página sai do Google (noindex).
const site = (process.env.VITE_SITE_URL ||= "https://alvomkt.com/");
export default defineConfig({
  base: "./",
  plugins: [{
    name: "previa-noindex",
    transformIndexHtml: () => (site.includes("alvomkt.com") ? [] : [{ tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" }, injectTo: "head" }]),
  }],
});
