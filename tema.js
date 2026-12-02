/* =====================================================================
   ATLAS TEMA — üç durumlu tema anahtarı (CRN Atlas app.js'ten birebir)
   sistem → açık → koyu → sistem ...
   - Seçim kökte data-tema="acik|koyu" ile taşınır; "sistem"de öznitelik yoktur.
   - localStorage anahtarını projeye göre değiştir (TEMA_ANAHTARI).
   - <head> içindeki küçük satır içi script de AYNI anahtarı okumalı
     (bkz. sablon.html), yoksa koyu temada beyaz çakma olur.
   - Tema düğmeleri: <button class="dugme tema-dugmesi" data-tema-dugmesi></button>
   ===================================================================== */
(function () {
  const TEMA_ANAHTARI = document.documentElement.dataset.temaAnahtari || "atlas_tema";
  const TEMA_SIRASI = ["sistem", "acik", "koyu"];
  const TEMA_GORUNUM = {
    sistem: { simge: "◐", ad: "Tema: sistem" },
    acik: { simge: "☀", ad: "Tema: açık" },
    koyu: { simge: "☾", ad: "Tema: koyu" },
  };

  function temaOku() {
    try {
      const secim = localStorage.getItem(TEMA_ANAHTARI);
      return TEMA_SIRASI.includes(secim) ? secim : "sistem";
    } catch {
      return "sistem";
    }
  }

  /** data-tema kökte yoksa sistem tercihi geçerlidir; varsa kullanıcı seçimi kazanır. */
  function temaUygula(tema) {
    const kok = document.documentElement;
    if (tema === "sistem") kok.removeAttribute("data-tema");
    else kok.setAttribute("data-tema", tema);
    const gorunum = TEMA_GORUNUM[tema];
    for (const dugme of document.querySelectorAll("[data-tema-dugmesi]")) {
      dugme.textContent = gorunum.simge;
      dugme.title = gorunum.ad + " — değiştirmek için tıkla";
      dugme.setAttribute("aria-label", gorunum.ad);
    }
    document.dispatchEvent(new CustomEvent("temadegisti", { detail: { tema } }));
  }

  function temaBaslat() {
    temaUygula(temaOku());
    for (const dugme of document.querySelectorAll("[data-tema-dugmesi]")) {
      dugme.addEventListener("click", () => {
        const sonraki = TEMA_SIRASI[(TEMA_SIRASI.indexOf(temaOku()) + 1) % TEMA_SIRASI.length];
        try {
          localStorage.setItem(TEMA_ANAHTARI, sonraki);
        } catch {}
        temaUygula(sonraki);
      });
    }
    // Sistem teması değişince (ör. gece moduna geçiş) grafikler yeniden çizilebilsin.
    try {
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (temaOku() === "sistem") temaUygula("sistem");
      });
    } catch {}
  }

  /** Canvas/SVG grafikler için o anki token değerini okur: tokenOku("--vurgu") */
  function tokenOku(ad) {
    return getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  }

  /* Sol menü: daralt/genişlet (masaüstü) ve mobil aç/kapat. Öğeler yoksa sessizce atlar. */
  function menuBaslat() {
    const kabuk = document.querySelector(".atlas-kabuk");
    if (!kabuk) return;
    const daralt = document.querySelector("[data-menu-daralt]");
    const mobilAc = document.querySelector("[data-menu-mobil-ac]");
    const perde = document.querySelector(".mobil-menu-perdesi");
    const MENU_ANAHTARI = TEMA_ANAHTARI + "_menu_dar";
    try {
      if (localStorage.getItem(MENU_ANAHTARI) === "1") kabuk.classList.add("menu-dar");
    } catch {}
    daralt?.addEventListener("click", () => {
      const dar = kabuk.classList.toggle("menu-dar");
      daralt.setAttribute("aria-expanded", String(!dar));
      try { localStorage.setItem(MENU_ANAHTARI, dar ? "1" : "0"); } catch {}
    });
    const mobilKapat = () => {
      kabuk.classList.remove("menu-mobil-acik");
      perde?.classList.add("gizli");
      mobilAc?.setAttribute("aria-expanded", "false");
    };
    mobilAc?.addEventListener("click", () => {
      kabuk.classList.add("menu-mobil-acik");
      perde?.classList.remove("gizli");
      mobilAc.setAttribute("aria-expanded", "true");
    });
    perde?.addEventListener("click", mobilKapat);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") mobilKapat(); });
  }

  window.AtlasTema = { temaOku, temaUygula, tokenOku };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { temaBaslat(); menuBaslat(); });
  } else {
    temaBaslat();
    menuBaslat();
  }
})();
