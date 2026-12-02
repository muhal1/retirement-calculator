/* Emeklilik Hesaplayıcı — arayüz. Hesap: hesap.js (window.Hesap). */
(function () {
  "use strict";

  const H = window.Hesap;
  const $ = (s, k = document) => k.querySelector(s);
  const $$ = (s, k = document) => Array.from(k.querySelectorAll(s));
  const DEPO = "emeklilik_girdiler";
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* ------------------------------------------------------------ biçimleme */
  const tamFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
  const kisaFmt = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });
  const para = (x) => tamFmt.format(Math.round(x)) + " ₺";
  const kisaPara = (x) => (Math.abs(x) < 1e6 ? tamFmt.format(Math.round(x)) : kisaFmt.format(x)) + " ₺";
  const yuzde = (x) => "%" + new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(x);
  const yasYazi = (y) => Math.floor(y) + " yaş";
  const oranYazi = (x) => "%" + x.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  // Gereken oran yukarı yuvarlanır: aşağı yuvarlanan oran hedefin hemen altında kalır.
  const yukariOran = (x) => Math.ceil(x * 10 - 1e-9) / 10;

  function paraCoz(metin) {
    const temiz = String(metin).replace(/[^\d,]/g, "").replace(",", ".");
    return temiz === "" ? 0 : Number(temiz);
  }
  function sayiCoz(metin) {
    const t = String(metin).trim().replace(",", ".");
    return t === "" ? NaN : Number(t);
  }

  /* ------------------------------------------------------------ durum */
  let girdiler = { ...H.VARSAYILAN, harcamalar: [] };
  let reel = true;
  // Her kişi için gelir, oran ve katkı alanı. Oran yalnızca arayüz durumudur; motor katkıyı kullanır.
  const KISILER = [
    { gelir: "gelir", oran: "birikimOrani", katki: "aylikKatki" },
    { gelir: "esGelir", oran: "esBirikimOrani", katki: "esKatki" },
  ];
  const oranlar = { birikimOrani: 20, esBirikimOrani: 20 }; // gelirin biriktirilen yüzdesi
  let sonuc = null;
  let imlecIndeks = null;

  function durumYukle() {
    const url = new URLSearchParams(location.search);
    let kaynak = null;
    if ([...url.keys()].some((k) => k in H.VARSAYILAN || k === "h")) {
      kaynak = {};
      for (const k of Object.keys(H.VARSAYILAN)) if (url.has(k)) kaynak[k] = Number(url.get(k));
      kaynak.harcamalar = harcamaCoz(url.get("h"));
    } else {
      try { kaynak = JSON.parse(localStorage.getItem(DEPO) || "null"); } catch { kaynak = null; }
    }
    if (kaynak && typeof kaynak === "object") {
      for (const k of Object.keys(H.VARSAYILAN)) {
        if (Number.isFinite(Number(kaynak[k]))) girdiler[k] = Number(kaynak[k]);
      }
      if (Array.isArray(kaynak.harcamalar)) girdiler.harcamalar = H.dogrula({ harcamalar: kaynak.harcamalar }).p.harcamalar;
      if (url.get("reel") === "0" || kaynak.reel === false) reel = false;
    }
    oranHesapla();
  }

  /* Harcamalar adres çubuğunda kısa dizi olarak tutulur: [ad, tutar, yaş, kredi?1:0, peşinat, vade, faiz] */
  function harcamaKodla(liste) {
    return JSON.stringify(liste.map((h) => [h.ad, h.tutar, h.yas, h.odeme === "kredi" ? 1 : 0, h.pesinat, h.vade, h.faiz]));
  }
  function harcamaCoz(metin) {
    if (!metin) return [];
    try {
      const dizi = JSON.parse(metin);
      if (!Array.isArray(dizi)) return [];
      return dizi.filter(Array.isArray).map(([ad, tutar, yas, kredi, pesinat, vade, faiz]) => ({
        ad, tutar, yas, odeme: kredi === 1 ? "kredi" : "pesin", pesinat, vade, faiz,
      }));
    } catch {
      return [];
    }
  }

  /** Oranları mevcut gelir ve katkıdan türetir (gelir yoksa son oran korunur). */
  function oranHesapla() {
    for (const k of KISILER) {
      if (girdiler[k.gelir] > 0) oranlar[k.oran] = Math.round((girdiler[k.katki] / girdiler[k.gelir]) * 1000) / 10;
    }
  }

  function esGorunum() {
    $("#gelirKutusu").classList.toggle("es-acik", girdiler.esVar === 1);
  }

  /** Odaktaki alana dokunmadan bir alanın görünen değerini günceller. */
  function alanYaz(ad, deger) {
    const alan = $(`#girdiFormu [name="${ad}"]`);
    if (!alan || alan === document.activeElement) return;
    alan.value = alan.hasAttribute("data-para") ? tamFmt.format(deger) : String(deger);
  }

  function durumKaydet() {
    try { localStorage.setItem(DEPO, JSON.stringify({ ...girdiler, reel })); } catch {}
    const url = new URLSearchParams();
    for (const k of Object.keys(H.VARSAYILAN)) if (girdiler[k] !== H.VARSAYILAN[k]) url.set(k, String(girdiler[k]));
    if (girdiler.harcamalar.length) url.set("h", harcamaKodla(girdiler.harcamalar));
    if (!reel) url.set("reel", "0");
    const sorgu = url.toString();
    history.replaceState(null, "", location.pathname + (sorgu ? "?" + sorgu : "") + location.hash);
  }

  /* ------------------------------------------------------------ form */
  function formuDoldur() {
    for (const alan of $$("#girdiFormu [name]")) {
      if (alan.type === "checkbox") { alan.checked = girdiler[alan.name] === 1; continue; }
      const d = alan.name in oranlar ? oranlar[alan.name] : girdiler[alan.name];
      alan.value = alan.hasAttribute("data-para") ? tamFmt.format(d) : String(d);
    }
    $("#reelKip").checked = reel;
    esGorunum();
  }

  function formuBagla() {
    const form = $("#girdiFormu");
    form.addEventListener("input", (e) => {
      const alan = e.target;
      if (!alan.name) return;
      if (alan.type === "checkbox") {
        girdiler[alan.name] = alan.checked ? 1 : 0;
        esGorunum();
        hesaplaVeCiz();
        return;
      }
      const deger = alan.hasAttribute("data-para") ? paraCoz(alan.value) : sayiCoz(alan.value);
      if (!Number.isFinite(deger)) return;
      const kisi = KISILER.find((k) => [k.gelir, k.oran, k.katki].includes(alan.name));
      if (kisi && alan.name === kisi.oran) {
        // Oran değişti → katkı = gelir × oran
        oranlar[kisi.oran] = Math.max(0, deger);
        if (girdiler[kisi.gelir] > 0) {
          girdiler[kisi.katki] = Math.round((girdiler[kisi.gelir] * oranlar[kisi.oran]) / 100);
          alanYaz(kisi.katki, girdiler[kisi.katki]);
        }
      } else {
        girdiler[alan.name] = deger;
        if (kisi && alan.name === kisi.gelir && deger > 0) {
          // Gelir değişti → oran sabit, katkı yeniden hesaplanır
          girdiler[kisi.katki] = Math.round((deger * oranlar[kisi.oran]) / 100);
          alanYaz(kisi.katki, girdiler[kisi.katki]);
        } else if (kisi && alan.name === kisi.katki) {
          // Katkı değişti → oran yeniden hesaplanır
          oranHesapla();
          alanYaz(kisi.oran, oranlar[kisi.oran]);
        }
      }
      hesaplaVeCiz();
    });
    form.addEventListener("focusout", (e) => {
      const alan = e.target;
      if (alan.hasAttribute?.("data-para")) alan.value = tamFmt.format(paraCoz(alan.value));
    });
    $("#reelKip").addEventListener("change", (e) => { reel = e.target.checked; hesaplaVeCiz(); });
    $("#sifirla").addEventListener("click", () => {
      girdiler = { ...H.VARSAYILAN, harcamalar: [] };
      harcamaListesiCiz();
      reel = true;
      oranHesapla();
      formuDoldur();
      hesaplaVeCiz();
    });
    $("#baglantiKopyala").addEventListener("click", async (e) => {
      const dugme = e.currentTarget;
      const eski = dugme.textContent;
      try {
        await navigator.clipboard.writeText(location.href);
        dugme.textContent = "✓ Kopyalandı";
      } catch {
        dugme.textContent = "Kopyalanamadı";
      }
      setTimeout(() => { dugme.textContent = eski; }, 1600);
    });
  }

  /* ------------------------------------------------------------ planlı harcamalar */
  // Hızlı ekleme şablonları. Tutar bilerek boş: tutarı kullanıcı girer, uydurma rakam yok.
  const SABLONLAR = {
    ev: { ad: "Ev", yasFark: 5, odeme: "kredi", pesinat: 20, vade: 120, faiz: 0 },
    araba: { ad: "Araba", yasFark: 2, odeme: "pesin", pesinat: 30, vade: 36, faiz: 0 },
    dugun: { ad: "Düğün", yasFark: 1, odeme: "pesin", pesinat: 20, vade: 12, faiz: 0 },
    esya: { ad: "Ev eşyası", yasFark: 1, odeme: "pesin", pesinat: 20, vade: 12, faiz: 0 },
    bedelli: { ad: "Bedelli askerlik", yasFark: 0, odeme: "pesin", pesinat: 20, vade: 12, faiz: 0 },
    diger: { ad: "", yasFark: 1, odeme: "pesin", pesinat: 20, vade: 12, faiz: 0 },
  };

  function harcamaEkle(anahtar) {
    const s = SABLONLAR[anahtar] || SABLONLAR.diger;
    const yas = Math.min(Math.round(girdiler.yas) + s.yasFark, Math.round(girdiler.ufukYas) - 1);
    girdiler.harcamalar.push({ ad: s.ad, tutar: 0, yas, odeme: s.odeme, pesinat: s.pesinat, vade: s.vade, faiz: s.faiz });
    harcamaListesiCiz();
    hesaplaVeCiz();
    const satirlar = $$("#harcamaListesi .harcama");
    satirlar[satirlar.length - 1]?.querySelector('[data-alan="tutar"]')?.focus();
  }

  /** Listeyi baştan kurar (yalnızca ekleme/silmede; yazarken odak kaybolmasın diye). */
  function harcamaListesiCiz() {
    const liste = $("#harcamaListesi");
    const parca = document.createDocumentFragment();
    girdiler.harcamalar.forEach((h, i) => {
      const satir = document.createElement("div");
      satir.className = "harcama" + (h.odeme === "kredi" ? " kredi" : "");
      satir.dataset.i = String(i);
      const alan = (etiket, girdi, sinif = "") => {
        const l = document.createElement("label");
        l.className = "alan " + sinif;
        const s = document.createElement("span");
        s.textContent = etiket;
        l.append(s, girdi);
        return l;
      };
      const girdi = (ad, deger, { paraMi = false, ...ozellik } = {}) => {
        const g = document.createElement("input");
        g.dataset.alan = ad;
        g.autocomplete = "off";
        Object.assign(g, ozellik);
        if (paraMi) { g.setAttribute("data-para", ""); g.type = "text"; g.inputMode = "decimal"; }
        g.value = paraMi ? (deger ? tamFmt.format(deger) : "") : String(deger);
        return g;
      };

      const ust = document.createElement("div");
      ust.className = "harcama-ust";
      const ad = girdi("ad", h.ad, { type: "text", placeholder: "Harcama adı", maxLength: 40 });
      ad.setAttribute("aria-label", "Harcama adı");
      const sil = document.createElement("button");
      sil.type = "button";
      sil.className = "dugme minik";
      sil.dataset.sil = "";
      sil.textContent = "×";
      sil.title = "Harcamayı sil";
      sil.setAttribute("aria-label", "Harcamayı sil");
      ust.append(ad, sil);

      const izgara = document.createElement("div");
      izgara.className = "alan-izgara";
      const odeme = document.createElement("select");
      odeme.dataset.alan = "odeme";
      for (const [deger, metin] of [["pesin", "Peşin (birikimden)"], ["kredi", "Kredi / taksit"]]) {
        const o = document.createElement("option");
        o.value = deger;
        o.textContent = metin;
        odeme.appendChild(o);
      }
      odeme.value = h.odeme;
      izgara.append(
        alan("Tutar (bugünün ₺'si)", girdi("tutar", h.tutar, { paraMi: true, placeholder: "Tutarı gir" })),
        alan("Yaş", girdi("yas", h.yas, { type: "number", step: 1, min: 0, max: 120, inputMode: "numeric" })),
        alan("Ödeme", odeme),
        alan("Peşinat (%)", girdi("pesinat", h.pesinat, { type: "number", step: 1, min: 0, max: 100 }), "kredi-ile"),
        alan("Vade (ay)", girdi("vade", h.vade, { type: "number", step: 1, min: 1, max: 600 }), "kredi-ile"),
        alan("Aylık faiz (%)", girdi("faiz", h.faiz, { type: "number", step: 0.01, min: 0, max: 20 }), "kredi-ile"),
      );

      const ozet = document.createElement("p");
      ozet.className = "harcama-ozet soluk kucuk-yazi";
      satir.append(ust, izgara, ozet);
      parca.appendChild(satir);
    });
    liste.replaceChildren(parca);
  }

  /** Her satırın altındaki özeti ve başlıktaki toplamı günceller. */
  function harcamaOzetCiz() {
    const ozetler = sonuc.harcamaOzet || [];
    let toplamBugun = 0;
    let toplamOdemeBugun = 0;
    $$("#harcamaListesi .harcama").forEach((satir, i) => {
      const o = ozetler[i];
      const h = girdiler.harcamalar[i];
      const kutu = satir.querySelector(".harcama-ozet");
      satir.classList.toggle("kredi", h.odeme === "kredi");
      satir.classList.toggle("gecersiz", !o || !o.gecerli);
      if (!o || !(h.tutar > 0)) { kutu.textContent = "Tutarı girince hesaba katılır."; return; }
      if (!o.gecerli) { kutu.textContent = "Yaş plan aralığının dışında; hesaba katılmadı."; return; }
      toplamBugun += o.tutar;
      toplamOdemeBugun += o.reelOdeme;
      const yas = Math.floor(o.yas);
      if (o.odeme === "pesin") {
        kutu.innerHTML = `${yas} yaşında o günün fiyatıyla <b>${kisaPara(o.nominal)}</b>, birikimden peşin ödenir.`;
      } else {
        const faizNotu = o.faiz === 0 ? " Faiz 0 girildi: faizsiz taksit varsayılıyor; kredinin faizini girmeyi unutma." : "";
        kutu.innerHTML =
          `${yas} yaşında peşinat <b>${kisaPara(o.pesinatTutar)}</b>, sonra ${o.vade} ay boyunca aylık <b>${para(o.taksit)}</b> taksit ` +
          `(ilk taksit bugünün parasıyla ≈ ${para(o.taksitBugun)}). Toplam ödeme ${kisaPara(o.toplamOdeme)}; ` +
          `bugünün parasıyla ≈ <b>${kisaPara(o.reelOdeme)}</b>.${faizNotu}`;
      }
    });
    const varMi = toplamBugun > 0;
    $("#harcamaToplam").textContent = !varMi ? ""
      : Math.abs(toplamOdemeBugun - toplamBugun) < 1 ? "toplam " + kisaPara(toplamBugun)
      : `toplam ${kisaPara(toplamBugun)} · ödemeler ≈ ${kisaPara(toplamOdemeBugun)}`;
    $("#harcamaToplam").title = varMi ? "Bugünün parasıyla. İkinci rakam, kredi taksitleri dahil tüm ödemelerin bugünkü karşılığı." : "";
  }

  function harcamaBagla() {
    $(".hizli-ekle").addEventListener("click", (e) => {
      const d = e.target.closest("[data-sablon]");
      if (d) harcamaEkle(d.dataset.sablon);
    });
    const liste = $("#harcamaListesi");
    liste.addEventListener("click", (e) => {
      if (!e.target.closest("[data-sil]")) return;
      const i = Number(e.target.closest(".harcama").dataset.i);
      girdiler.harcamalar.splice(i, 1);
      harcamaListesiCiz();
      hesaplaVeCiz();
    });
    liste.addEventListener("input", (e) => {
      const g = e.target;
      const alan = g.dataset.alan;
      if (!alan) return;
      const h = girdiler.harcamalar[Number(g.closest(".harcama").dataset.i)];
      if (alan === "ad") h.ad = g.value;
      else if (alan === "odeme") h.odeme = g.value;
      else {
        const deger = g.hasAttribute("data-para") ? paraCoz(g.value) : sayiCoz(g.value);
        if (!Number.isFinite(deger)) return;
        h[alan] = deger;
      }
      hesaplaVeCiz();
    });
  }

  /* ------------------------------------------------------------ hesap */
  const goster = (nominal, fiyat) => (reel ? nominal / fiyat : nominal);

  function hesaplaVeCiz() {
    sonuc = H.hesapla(girdiler);
    durumKaydet();
    uyariCiz();
    harcamaOzetCiz();
    sonucCiz();
    oranCiz();
    grafikCiz();
    kaynakCiz();
    tabloCiz();
  }

  function uyariCiz() {
    const kutu = $("#uyari");
    kutu.textContent = sonuc.uyarilar.join(" ");
    kutu.classList.toggle("gizli", sonuc.uyarilar.length === 0);
  }

  function sonucCiz() {
    const { p, baz, hedef, fark, gerekenKatki, surdurulebilirHarcama, hedefteMi } = sonuc;
    const F = baz.emekliFiyat;
    const birim = reel ? "bugünün parasıyla" : "nominal";
    const reelYuzde = ((1 + p.getiriBirikim / 100) / (1 + p.enflasyon / 100) - 1) * 100;
    $("#paraKipiRozet").textContent = "Reel getiri ≈ %" + reelYuzde.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
    $("#paraKipiRozet").title = "Birikim dönemi getirisinin enflasyondan arındırılmış hâli";

    const rozet = $("#durumRozet");
    rozet.className = "rozet " + (hedefteMi ? "yesil" : "kirmizi");
    rozet.textContent = hedefteMi ? "Plan tutuyor" : "Açık var";

    $("#sBirikim").textContent = kisaPara(goster(baz.emekliBakiye, F));
    $("#sBirikim").title = para(goster(baz.emekliBakiye, F));
    $("#sHedef").textContent = kisaPara(goster(hedef, F));
    $("#sHedef").title = para(goster(hedef, F));
    const farkDeger = goster(fark, F);
    $("#sFarkEtiket").textContent = farkDeger >= 0 ? "Fazla" : "Eksik";
    $("#sFark").textContent = (farkDeger >= 0 ? "+" : "−") + kisaPara(Math.abs(farkDeger));
    $("#sFark").className = farkDeger >= 0 ? "iyi" : "kotu";
    $("#sGerekenKatki").textContent = gerekenKatki === null ? "—" : kisaPara(gerekenKatki);
    if (sonuc.gerekenOran !== null) {
      const alt = document.createElement("span");
      alt.className = "istatistik-alt";
      alt.textContent = (p.esVar ? "hane gelirinin " : "gelirin ") + oranYazi(yukariOran(sonuc.gerekenOran));
      $("#sGerekenKatki").appendChild(alt);
    }
    $("#sGerekenKatki").title = gerekenKatki === null ? "" : para(gerekenKatki) + " / ay (ilk yıl)";
    $("#sSurdur").textContent = kisaPara(reel ? surdurulebilirHarcama : surdurulebilirHarcama * F);
    $("#sBitis").textContent = baz.bitisYasi === null ? p.ufukYas + "+ yaş" : yasYazi(baz.bitisYasi);
    $("#sBitis").className = baz.bitisYasi === null ? "iyi" : "kotu";

    const yil = p.emekYas - p.yas;
    let cumle;
    if (hedefteMi) {
      cumle = `<b>${yil} yıl</b> sonra, ${p.emekYas} yaşında emekli olduğunda birikimin <b>${p.ufukYas} yaşına kadar yetiyor</b>. ` +
        `Aylık <b>${para(p.harcama)}</b> harcamayı (bugünün parasıyla) karşılayıp üstüne ${kisaPara(Math.abs(farkDeger))} fazla bırakıyor.`;
    } else {
      const es = p.esVar === 1;
      const oranEk = sonuc.gerekenOran !== null
        ? `, yani ${es ? "hane gelirinizin" : "gelirinin"} <b>${oranYazi(yukariOran(sonuc.gerekenOran))}</b> kadarını ${es ? "biriktirmelisiniz" : "biriktirmelisin"} (şu an ${oranYazi(sonuc.oran)})`
        : ` (şu an ${para(p.toplamKatki)})`;
      const ek = gerekenKatki === null ? ""
        : es ? ` Hedefe ulaşmak için ikinizin toplam aylık katkısı <b>${para(gerekenKatki)}</b> olmalı${oranEk}.`
        : ` Hedefe ulaşmak için aylık katkını <b>${para(gerekenKatki)}</b> yapmalısın${oranEk}.`;
      cumle = `Bu planla birikimin <b>${Math.floor(baz.bitisYasi)} yaşında tükeniyor</b>; ${p.ufukYas} yaşına ${Math.ceil(p.ufukYas - baz.bitisYasi)} yıl kala.` + ek;
    }
    $("#ozetCumle").innerHTML = cumle; // yalnızca kendi ürettiğimiz sayılar ve metinler

    const yasam = $("#yasamNotu");
    yasam.classList.toggle("gizli", !(p.toplamGelir > 0));
    if (p.toplamGelir > 0) {
      const kalan = para(Math.max(0, p.toplamGelir - p.toplamKatki));
      yasam.textContent = p.esVar
        ? `Şu an birikimden sonra hane olarak aylık ${kalan} ile yaşıyorsunuz. Emeklilikteki harcamayı buna göre seçebilirsiniz.`
        : `Şu an birikimden sonra aylık ${kalan} ile yaşıyorsun. Emeklilikteki harcamanı buna göre seçebilirsin.`;
    }

    // Hane özeti (eş eklenince "Eşin" bölümünün altında)
    if (p.esVar) {
      const haneOran = sonuc.oran === null ? "" : ` (hane gelirinin ${oranYazi(sonuc.oran)})`;
      $("#haneNotu").textContent =
        `Hane: aylık gelir ${para(p.toplamGelir)}, toplam katkı ${para(p.toplamKatki)}${haneOran}. ` +
        `Katkının %${Math.round((1 - p.esPayi) * 100)} senden, %${Math.round(p.esPayi * 100)} eşinden.`;
    }

    $("#sonucNot").textContent =
      `Tutarlar ${birim}. Sürdürülebilir harcama aylık, diğer gelir dahil. ` +
      ((sonuc.harcamaOzet || []).some((h) => h.gecerli) ? "Planlı harcamalar birikimden düşüldü; gereken birikim emeklilikteki harcamaları da kapsar. " : "") +
      `Kötümser senaryoda para ${sonuc.kotumser.bitisYasi === null ? p.ufukYas + " yaşına kadar yetiyor" : Math.floor(sonuc.kotumser.bitisYasi) + " yaşında bitiyor"}, ` +
      `iyimserde ${sonuc.iyimser.bitisYasi === null ? p.ufukYas + " yaşına kadar yetiyor" : Math.floor(sonuc.iyimser.bitisYasi) + " yaşında bitiyor"}.`;
  }

  /* ------------------------------------------------------------ oran tablosu */
  const STANDART_ORANLAR = [5, 10, 15, 20, 25, 30, 40, 50];

  /** Tablodan seçilen oranı herkese uygular (eş varsa ikiniz de aynı oranı biriktirirsiniz). */
  function oranSec(yeni) {
    const kisiler = girdiler.esVar === 1 ? KISILER : KISILER.slice(0, 1);
    for (const k of kisiler) {
      oranlar[k.oran] = Math.round(yeni * 10) / 10;
      alanYaz(k.oran, oranlar[k.oran]);
      if (girdiler[k.gelir] > 0) {
        girdiler[k.katki] = Math.round((girdiler[k.gelir] * yeni) / 100);
        alanYaz(k.katki, girdiler[k.katki]);
      }
    }
    hesaplaVeCiz();
  }

  function oranCiz() {
    const { p } = sonuc;
    const varMi = p.toplamGelir > 0;
    $("#oranBos").classList.toggle("gizli", varMi);
    $("#oranKap").classList.toggle("gizli", !varMi);
    $("#oranNot").classList.toggle("gizli", !varMi);
    $("#oranBaslik").textContent = varMi ? (p.esVar ? "hane geliri " : "gelir ") + para(p.toplamGelir) + "/ay" : "";
    if (!varMi) return;

    const simdiki = sonuc.oran; // yuvarlanmadan: "Şu an" satırı gerçek katkıyı göstersin
    const gereken = sonuc.gerekenOran !== null && sonuc.gerekenOran > 0 && sonuc.gerekenOran <= 100
      ? yukariOran(sonuc.gerekenOran)
      : null;
    const oranlar = [...STANDART_ORANLAR];
    for (const ek of [simdiki, gereken]) {
      if (ek !== null && ek <= 100 && !oranlar.some((o) => Math.abs(o - ek) < 0.05)) oranlar.push(ek);
    }
    oranlar.sort((a, b) => a - b);

    const govde = document.createDocumentFragment();
    for (const s of H.oranTaramasi(p, oranlar)) {
      const tr = document.createElement("tr");
      tr.tabIndex = 0;
      const buMu = Math.abs(s.oran - simdiki) < 0.05;
      const gerekenMi = gereken !== null && Math.abs(s.oran - gereken) < 0.05;
      tr.className = [buMu ? "secili" : "", gerekenMi ? "gereken" : ""].join(" ").trim();
      if (buMu) tr.setAttribute("aria-current", "true");
      const hucre = (metin, sinif) => {
        const td = document.createElement("td");
        td.textContent = metin;
        if (sinif) td.className = sinif;
        tr.appendChild(td);
        return td;
      };
      const ilk = hucre(oranYazi(s.oran));
      for (const [kosul, metin, renk] of [[buMu, "Şu an", ""], [gerekenMi, "Gereken", "yesil"]]) {
        if (!kosul) continue;
        const r = document.createElement("span");
        r.className = "rozet" + (renk ? " " + renk : "");
        r.textContent = metin;
        ilk.appendChild(r);
      }
      hucre(para(s.katki));
      hucre(kisaPara(goster(s.emekliBakiye, s.emekliFiyat)));
      hucre(kisaPara(reel ? s.surdurulebilirHarcama : s.surdurulebilirHarcama * s.emekliFiyat) + "/ay");
      hucre(s.hedefteMi ? p.ufukYas + "+ yaş ✓" : yasYazi(s.bitisYasi), s.hedefteMi ? "" : "yetmiyor");
      tr.title = oranYazi(s.oran) + " oranını seç";
      tr.addEventListener("click", () => oranSec(s.oran));
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); oranSec(s.oran); }
      });
      govde.appendChild(tr);
    }
    $("#oranGovde").replaceChildren(govde);

    let not = "";
    if (sonuc.gerekenOran === null) not = "";
    else if (sonuc.gerekenOran <= 0) not = "Mevcut birikimin tek başına yetiyor; katkı yapmasan da plan tutuyor.";
    else if (sonuc.gerekenOran > 100) not = `Gelirinin tamamını biriktirsen bile yetmiyor (gereken ${oranYazi(sonuc.gerekenOran)}). Emeklilik yaşını, harcamayı ya da varsayımları gözden geçir.`;
    else if (p.esVar) not = `Planın tutması için hane gelirinizin en az ${oranYazi(yukariOran(sonuc.gerekenOran))} kadarını biriktirmeniz gerekiyor. Bir satıra tıklayınca o oran ikinize de uygulanır.`;
    else not = `Planın tutması için gelirinin en az ${oranYazi(yukariOran(sonuc.gerekenOran))} kadarını biriktirmen gerekiyor. Bir satıra tıklayınca o oran seçilir.`;
    $("#oranNot").textContent = not;
  }

  /* ------------------------------------------------------------ grafik */
  function seriler() {
    const { p, baz, kotumser, iyimser } = sonuc;
    const nokta = (s, i) => (i === 0 ? p.birikim : goster(s.yillar[i - 1].bitis, s.yillar[i - 1].fiyat));
    const adet = baz.yillar.length + 1;
    const veri = [];
    for (let i = 0; i < adet; i++) {
      const y = baz.yillar[i - 1];
      veri.push({
        yas: p.yas + i,
        baz: nokta(baz, i),
        kot: nokta(kotumser, i),
        iyi: nokta(iyimser, i),
        harcama: i === 0 || !y.harcama ? 0 : goster(y.harcama, y.fiyat), // o yıl (yaş i−1 → i) yapılan planlı harcama
      });
    }
    return veri;
  }

  function guzelAdim(maks, hedefAdet) {
    const ham = maks / hedefAdet;
    const us = Math.pow(10, Math.floor(Math.log10(ham)));
    const oran = ham / us;
    const adim = oran <= 1 ? 1 : oran <= 2 ? 2 : oran <= 2.5 ? 2.5 : oran <= 5 ? 5 : 10;
    return adim * us;
  }

  function el(ad, nitelik, ebeveyn) {
    const d = document.createElementNS(SVG_NS, ad);
    for (const [k, v] of Object.entries(nitelik)) d.setAttribute(k, v);
    if (ebeveyn) ebeveyn.appendChild(d);
    return d;
  }

  let grafikGeometri = null;

  function grafikCiz() {
    const kap = $("#grafik");
    const G = kap.clientWidth;
    const Y = kap.clientHeight;
    if (!G || !Y) return;
    const veri = seriler();
    const { p, hedef, baz } = sonuc;
    const hedefGoster = goster(hedef, baz.emekliFiyat);
    $("#grafikBirim").textContent = reel ? "bugünün parasıyla" : "nominal";

    // Ölçeği baz senaryo ve hedef belirler; iyimser bant çok uçarsa üstten kırpılır (değeri ipucunda).
    const bazMaks = Math.max(hedefGoster, ...veri.map((d) => d.baz), 1);
    const yMaksHam = Math.min(Math.max(...veri.map((d) => d.iyi), bazMaks), bazMaks * 1.6);
    // Harcamalar bakiyeyi eksiye düşürdüyse açık da görünsün (çok derinse kırpılır).
    const yMinHam = Math.max(Math.min(0, ...veri.map((d) => d.baz)), -yMaksHam * 1.5);
    const adim = guzelAdim(yMaksHam - yMinHam, G < 480 ? 4 : 5);
    const yMaks = Math.ceil((yMaksHam * 1.04) / adim) * adim;
    const yMin = yMinHam < 0 ? Math.floor((yMinHam * 1.04) / adim) * adim : 0;

    // Sol boşluk en uzun tik etiketine göre
    const tikler = [];
    for (let v = yMin; v <= yMaks + adim / 2; v += adim) tikler.push(Math.abs(v) < adim / 1e6 ? 0 : v);
    const solBosluk = Math.max(...tikler.map((v) => kisaPara(v).length)) * 6.4 + 12;
    const kenar = { sol: solBosluk, sag: 14, ust: 22, alt: 26 };
    const cG = G - kenar.sol - kenar.sag;
    const cY = Y - kenar.ust - kenar.alt;
    const xOlcek = (yas) => kenar.sol + ((yas - p.yas) / (p.ufukYas - p.yas)) * cG;
    const yOlcek = (v) => kenar.ust + cY - ((Math.max(yMin, v) - yMin) / (yMaks - yMin)) * cY;
    grafikGeometri = { veri, xOlcek, yOlcek, kenar, cG, cY };

    const svg = el("svg", { viewBox: `0 0 ${G} ${Y}`, "aria-hidden": "true" });
    const kirp = el("clipPath", { id: "grafikAlani" }, el("defs", {}, svg));
    el("rect", { x: kenar.sol, y: kenar.ust - 6, width: cG + kenar.sag, height: cY + 6 }, kirp);

    // Izgara + y etiketleri
    for (const v of tikler) {
      const y = yOlcek(v);
      el("line", { x1: kenar.sol, x2: G - kenar.sag, y1: y, y2: y, class: v === 0 ? "g-sifir" : "g-izgara" }, svg);
      const t = el("text", { x: kenar.sol - 8, y: y + 4, "text-anchor": "end", class: "g-eksen-yazi" }, svg);
      t.textContent = kisaPara(v);
    }
    // x etiketleri
    const aralik = p.ufukYas - p.yas;
    const xAdim = aralik / (G < 480 ? 4 : 8) > 5 ? 10 : 5;
    for (let yas = Math.ceil(p.yas / xAdim) * xAdim; yas <= p.ufukYas; yas += xAdim) {
      const t = el("text", { x: xOlcek(yas), y: Y - 6, "text-anchor": "middle", class: "g-eksen-yazi" }, svg);
      t.textContent = String(yas);
    }

    // Kötümser–iyimser bandı
    const ust = veri.map((d) => `${xOlcek(d.yas).toFixed(1)},${yOlcek(d.iyi).toFixed(1)}`);
    const alt = veri.slice().reverse().map((d) => `${xOlcek(d.yas).toFixed(1)},${yOlcek(d.kot).toFixed(1)}`);
    el("path", { d: "M" + ust.join("L") + "L" + alt.join("L") + "Z", class: "g-bant", "clip-path": "url(#grafikAlani)" }, svg);

    // Emeklilik çizgisi
    const xE = xOlcek(p.emekYas);
    el("line", { x1: xE, x2: xE, y1: kenar.ust - 8, y2: kenar.ust + cY, class: "g-emeklilik" }, svg);
    const et = el("text", { x: xE + 6, y: kenar.ust - 8, class: "g-emeklilik-yazi" }, svg);
    et.textContent = "Emeklilik · " + p.emekYas;

    // Baz çizgi
    el("path", { d: "M" + veri.map((d) => `${xOlcek(d.yas).toFixed(1)},${yOlcek(d.baz).toFixed(1)}`).join("L"), class: "g-cizgi", "clip-path": "url(#grafikAlani)" }, svg);

    // Planlı harcama işaretleri: harcamanın yaşında, baz çizginin üstünde
    const gecerliHarcamalar = (sonuc.harcamaOzet || []).filter((h) => h.gecerli);
    for (const h of gecerliHarcamalar) {
      const idx = h.yas - p.yas;
      const i0 = Math.min(Math.floor(idx), veri.length - 1);
      const i1 = Math.min(i0 + 1, veri.length - 1);
      const v = veri[i0].baz + (idx - i0) * (veri[i1].baz - veri[i0].baz);
      const c = el("circle", { cx: xOlcek(h.yas), cy: yOlcek(v), r: 4.5, class: "g-harcama" }, svg);
      el("title", {}, c).textContent = `${h.ad || "Harcama"} · ${Math.floor(h.yas)} yaş`;
    }
    $("#lejantHarcama").classList.toggle("gizli", gecerliHarcamalar.length === 0);

    // Gereken birikim noktası + etiket
    const yH = yOlcek(hedefGoster);
    el("circle", { cx: xE, cy: yH, r: 5, class: "g-hedef" }, svg);
    // Etiket noktanın sol üstünde: baz çizgi oraya alttan yaklaşır, sağda iner.
    const ht = el("text", { x: xE - 8, y: Math.max(kenar.ust + 4, yH - 10), "text-anchor": "end", class: "g-hedef-yazi" }, svg);
    ht.textContent = "Gereken " + kisaPara(hedefGoster);

    // İmleç katmanı
    const imlec = el("g", { class: "g-imlec-katman", visibility: "hidden" }, svg);
    el("line", { y1: kenar.ust, y2: kenar.ust + cY, class: "g-imlec" }, imlec);
    el("circle", { r: 4.5, class: "g-imlec-nokta" }, imlec);

    kap.replaceChildren(svg);
    if (imlecIndeks !== null) imlecGoster(imlecIndeks, null);
  }

  function imlecGoster(i, olay) {
    if (!grafikGeometri) return;
    const { veri, xOlcek, yOlcek } = grafikGeometri;
    i = Math.max(0, Math.min(veri.length - 1, i));
    imlecIndeks = i;
    const d = veri[i];
    const kat = $("#grafik .g-imlec-katman");
    if (!kat) return;
    const x = xOlcek(d.yas);
    kat.setAttribute("visibility", "visible");
    kat.querySelector("line").setAttribute("x1", x);
    kat.querySelector("line").setAttribute("x2", x);
    kat.querySelector("circle").setAttribute("cx", x);
    kat.querySelector("circle").setAttribute("cy", yOlcek(d.baz));

    const ipucu = $("#grafikIpucu");
    ipucu.replaceChildren();
    const baslik = document.createElement("div");
    baslik.className = "ipucu-baslik";
    baslik.textContent = d.yas + " yaş" + (d.yas === sonuc.p.emekYas ? " · emeklilik" : "");
    ipucu.appendChild(baslik);
    const satirlar = [["İyimser", d.iyi, null], ["Baz", d.baz, "var(--mavi)"], ["Kötümser", d.kot, null]];
    if (d.harcama > 0) satirlar.push(["Planlı harcama (son 1 yıl)", -d.harcama, "var(--pembe)"]);
    for (const [ad, deger, renk] of satirlar) {
      const satir = document.createElement("div");
      satir.className = "ipucu-satir";
      const sol = document.createElement("span");
      if (renk) {
        const n = document.createElement("i");
        n.style.background = renk;
        sol.appendChild(n);
      }
      sol.appendChild(document.createTextNode(ad));
      const sag = document.createElement("b");
      sag.textContent = (deger < 0 ? "−" : "") + para(Math.abs(deger));
      satir.append(sol, sag);
      ipucu.appendChild(satir);
    }
    ipucu.classList.remove("gizli");

    const kutu = $("#grafik").getBoundingClientRect();
    const px = olay ? olay.clientX : kutu.left + x;
    const py = olay ? olay.clientY : kutu.top + yOlcek(d.baz);
    const w = ipucu.offsetWidth;
    const h = ipucu.offsetHeight;
    let left = px + 16;
    if (left + w > window.innerWidth - 8) left = px - w - 16;
    let top = py - h / 2;
    top = Math.max(8, Math.min(window.innerHeight - h - 8, top));
    ipucu.style.left = Math.max(8, left) + "px";
    ipucu.style.top = top + "px";
  }

  function imlecGizle() {
    imlecIndeks = null;
    $("#grafikIpucu").classList.add("gizli");
    const kat = $("#grafik .g-imlec-katman");
    if (kat) kat.setAttribute("visibility", "hidden");
  }

  function grafikBagla() {
    const kap = $("#grafik");
    const indeksBul = (olay) => {
      const { veri, kenar, cG } = grafikGeometri;
      const x = olay.clientX - kap.getBoundingClientRect().left;
      return Math.round(((x - kenar.sol) / cG) * (veri.length - 1));
    };
    kap.addEventListener("pointermove", (e) => { if (grafikGeometri) imlecGoster(indeksBul(e), e); });
    kap.addEventListener("pointerleave", imlecGizle);
    kap.addEventListener("blur", imlecGizle);
    kap.addEventListener("keydown", (e) => {
      if (!grafikGeometri) return;
      const son = grafikGeometri.veri.length - 1;
      const simdi = imlecIndeks ?? sonuc.p.emekYas - sonuc.p.yas;
      const yeni = { ArrowLeft: simdi - 1, ArrowRight: simdi + 1, Home: 0, End: son }[e.key];
      if (yeni === undefined) return;
      e.preventDefault();
      imlecGoster(yeni, null);
    });
    kap.addEventListener("focus", () => imlecGoster(imlecIndeks ?? sonuc.p.emekYas - sonuc.p.yas, null));
    window.addEventListener("scroll", () => { if (imlecIndeks !== null && document.activeElement !== kap) imlecGizle(); }, { passive: true });
    new ResizeObserver(() => { grafikCiz(); kaynakCiz(); }).observe(kap);
  }

  /* ------------------------------------------------------------ kaynak çubuğu */
  function kaynakCiz() {
    const { p, baz } = sonuc;
    const toplam = goster(baz.emekliBakiye, baz.emekliFiyat);
    const katki = reel ? baz.toplamKatkiReel : baz.toplamKatki;
    // Emeklilik öncesi planlı harcamalar birikimden çıktı: toplam = birikim + katkı + getiri − harcama
    const harcanan = reel ? baz.harcamaBirikimReel : baz.harcamaBirikim;
    const getiri = toplam - p.birikim - katki + harcanan;
    // Gelirler aynı oranda arttığı için eşin katkıdaki payı her yıl sabittir.
    const parcalar = p.esVar
      ? [
          { ad: "Mevcut birikim", deger: p.birikim, renk: "mavi" },
          { ad: "Senin katkın", deger: katki * (1 - p.esPayi), renk: "turuncu" },
          { ad: "Eşinin katkısı", deger: katki * p.esPayi, renk: "mor" },
          { ad: reel ? "Reel getiri" : "Getiri", deger: getiri, renk: "turkuaz" },
        ]
      : [
          { ad: "Mevcut birikim", deger: p.birikim, renk: "mavi" },
          { ad: "Katkıların", deger: katki, renk: "turuncu" },
          { ad: reel ? "Reel getiri" : "Getiri", deger: getiri, renk: "turkuaz" },
        ];
    // Harcamalar çubukta yer almaz (eksi kalem), yalnızca lejantta düşülen tutar olarak görünür.
    if (harcanan > 0) parcalar.push({ ad: "Planlı harcamalar", deger: -harcanan, renk: "pembe" });
    const pozitif = parcalar.filter((x) => x.deger > 0);
    const payda = pozitif.reduce((a, x) => a + x.deger, 0) || 1;
    $("#kaynakToplam").textContent = "toplam " + kisaPara(toplam);

    const cubuk = $("#kaynakCubuk");
    if (toplam <= 0) {
      // Harcamalar birikimi aşmış: dağılım anlamsız, açığı söyle.
      cubuk.replaceChildren();
      cubuk.removeAttribute("aria-label");
      const bos = document.createElement("p");
      bos.className = "bos";
      bos.textContent = `Emekliliğe girerken birikim yok; ${kisaPara(Math.abs(toplam))} açık var. Planlı harcamaları, katkıyı ya da emeklilik yaşını gözden geçir.`;
      $("#kaynakLejant").replaceChildren(bos);
      return;
    }
    const genislik = cubuk.clientWidth || 400;
    cubuk.replaceChildren();
    for (const x of pozitif) {
      const pay = x.deger / payda;
      const d = document.createElement("div");
      d.className = "kaynak-parca " + x.renk;
      d.style.flex = String(pay);
      const etiket = yuzde(pay * 100);
      if (pay * genislik > etiket.length * 7.5 + 16) d.textContent = etiket;
      d.title = `${x.ad}: ${para(x.deger)} (${etiket})`;
      cubuk.appendChild(d);
    }
    cubuk.setAttribute("aria-label", pozitif.map((x) => `${x.ad} ${yuzde((x.deger / payda) * 100)}`).join(", "));

    const lejant = $("#kaynakLejant");
    lejant.replaceChildren();
    for (const x of parcalar) {
      const s = document.createElement("span");
      const n = document.createElement("i");
      n.className = "nokta " + x.renk;
      const b = document.createElement("b");
      b.textContent = (x.deger < 0 ? "−" : "") + kisaPara(Math.abs(x.deger));
      s.append(n, document.createTextNode(x.ad + " "), b);
      lejant.appendChild(s);
    }
  }

  /* ------------------------------------------------------------ tablo */
  function tabloCiz() {
    const { p, baz } = sonuc;
    $("#tabloBirim").textContent = reel ? "bugünün parasıyla (yıl sonu fiyatlarıyla)" : "nominal";
    const govde = $("#tabloGovde");
    const parca = document.createDocumentFragment();
    baz.yillar.forEach((y) => {
      const tr = document.createElement("tr");
      const tukendi = y.eksik > 0;
      if (y.emeklilik && y.yas === p.emekYas) tr.className = "emeklilik-basi";
      if (tukendi) tr.className = "tukendi";
      const hucre = (metin, sinif) => {
        const td = document.createElement("td");
        if (sinif) td.className = sinif;
        td.textContent = metin;
        tr.appendChild(td);
        return td;
      };
      hucre(String(y.yas));
      const donem = hucre("");
      const r = document.createElement("span");
      r.className = "rozet" + (tukendi ? " kirmizi" : "");
      r.textContent = tukendi ? "Tükendi" : y.emeklilik ? "Emeklilik" : "Birikim";
      donem.appendChild(r);
      hucre(y.katki ? para(goster(y.katki, y.fiyat)) : "—", y.katki ? "" : "eksi");
      hucre(para(goster(y.getiri, y.fiyat)));
      hucre(y.harcama ? "−" + para(goster(y.harcama, y.fiyat)) : "—", y.harcama ? "" : "eksi");
      hucre(y.cekim ? "−" + para(goster(y.cekim, y.fiyat)) : "—", y.cekim ? "" : "eksi");
      hucre(para(goster(y.bitis, y.fiyat)));
      parca.appendChild(tr);
    });
    govde.replaceChildren(parca);
  }

  /* ------------------------------------------------------------ sayfalar */
  const SAYFALAR = { hesap: "Emeklilik Hesaplayıcı", tablo: "Yıllık Tablo", yontem: "Yöntem" };
  function sayfaGoster() {
    const ad = (location.hash || "#hesap").slice(1);
    const sayfa = ad in SAYFALAR ? ad : "hesap";
    for (const m of $$("[data-sayfa-icerik]")) m.classList.toggle("gizli", m.dataset.sayfaIcerik !== sayfa);
    for (const a of $$(".atlas-nav a")) {
      if (a.dataset.sayfa === sayfa) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    $("#sayfaBasligi").textContent = SAYFALAR[sayfa];
    document.title = sayfa === "hesap" ? "Emeklilik Hesaplayıcı" : SAYFALAR[sayfa] + " · Emeklilik Hesaplayıcı";
    imlecGizle();
    // Mobil menü açıksa kapat
    $(".atlas-kabuk").classList.remove("menu-mobil-acik");
    $(".mobil-menu-perdesi")?.classList.add("gizli");
    if (sayfa === "hesap") requestAnimationFrame(() => { grafikCiz(); kaynakCiz(); });
  }

  /* ------------------------------------------------------------ başlat */
  durumYukle();
  formuDoldur();
  formuBagla();
  harcamaListesiCiz();
  harcamaBagla();
  grafikBagla();
  window.addEventListener("hashchange", sayfaGoster);
  hesaplaVeCiz();
  sayfaGoster();
})();
