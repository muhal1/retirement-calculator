/* =====================================================================
   Emeklilik hesap motoru — saf fonksiyonlar, DOM'a dokunmaz.
   Tarayıcıda window.Hesap, Node'da module.exports olarak kullanılır.

   Model (aylık adım):
   - Birikim dönemi: bakiye ← bakiye·(1+rB) + katkı. Katkı her yıl başında
     "katkı artışı" kadar büyür.
   - Emeklilik dönemi: bakiye ← bakiye·(1+rE) − çekim. Çekim, bugünün
     parasıyla (harcama − diğer gelir) tutarının enflasyonla büyümüş hâlidir.
   - Yıllık oranlar aylığa bileşik olarak çevrilir: r_ay = (1+r)^(1/12) − 1.
   - "Reel" tutar = nominal / fiyat düzeyi; fiyat düzeyi bugün 1'dir.
   ===================================================================== */
(function (kok) {
  "use strict";

  const VARSAYILAN = Object.freeze({
    yas: 30,
    emekYas: 60,
    ufukYas: 90,
    birikim: 250000,
    gelir: 50000, // aylık net gelir; 0 = girilmedi (oran hesapları kapalı)
    aylikKatki: 10000,
    esVar: 0, // 1 = eşin geliri ve katkısı haneye eklenir
    esGelir: 40000,
    esKatki: 8000,
    katkiArtis: 25,
    getiriBirikim: 32,
    getiriEmekli: 28,
    enflasyon: 25,
    harcama: 45000,
    digerGelir: 15000,
    senaryoFark: 3,
  });

  const SINIR = Object.freeze({
    yas: [16, 90],
    emekYas: [17, 100],
    ufukYas: [18, 110],
    birikim: [0, 1e13],
    gelir: [0, 1e11],
    aylikKatki: [0, 1e11],
    esVar: [0, 1],
    esGelir: [0, 1e11],
    esKatki: [0, 1e11],
    katkiArtis: [-50, 200],
    getiriBirikim: [-50, 300],
    getiriEmekli: [-50, 300],
    enflasyon: [-20, 300],
    harcama: [0, 1e11],
    digerGelir: [0, 1e11],
    senaryoFark: [0, 50],
  });

  const ayliga = (yillikYuzde) => Math.pow(1 + yillikYuzde / 100, 1 / 12) - 1;

  /** Girdileri sayıya çevirir, sınırlar ve tutarsızlıkları düzeltir; uyarıları döndürür. */
  function dogrula(ham) {
    const p = {};
    const uyarilar = [];
    for (const anahtar of Object.keys(VARSAYILAN)) {
      let deger = Number(ham?.[anahtar]);
      if (!Number.isFinite(deger)) deger = VARSAYILAN[anahtar];
      const [alt, ust] = SINIR[anahtar];
      p[anahtar] = Math.min(ust, Math.max(alt, deger));
    }
    p.yas = Math.round(p.yas);
    p.emekYas = Math.round(p.emekYas);
    p.ufukYas = Math.round(p.ufukYas);
    if (p.emekYas <= p.yas) {
      p.emekYas = p.yas + 1;
      uyarilar.push("Emeklilik yaşı şimdiki yaştan büyük olmalı; " + p.emekYas + " alındı.");
    }
    if (p.ufukYas <= p.emekYas) {
      p.ufukYas = p.emekYas + 1;
      uyarilar.push("Plan ufku emeklilik yaşından büyük olmalı; " + p.ufukYas + " alındı.");
    }
    // Hane toplamları: eş eklenmemişse yalnızca senin gelirin ve katkın.
    p.esVar = p.esVar >= 0.5 ? 1 : 0;
    p.toplamGelir = p.gelir + (p.esVar ? p.esGelir : 0);
    p.toplamKatki = p.aylikKatki + (p.esVar ? p.esKatki : 0);
    p.esPayi = p.esVar && p.toplamKatki > 0 ? p.esKatki / p.toplamKatki : 0; // katkıda eşin payı
    return { p, uyarilar };
  }

  /** Tek senaryoyu ay ay simüle eder. getiriFark: iki dönemin getirisine eklenen puan. */
  function simuleEt(p, getiriFark = 0) {
    const rB = ayliga(p.getiriBirikim + getiriFark);
    const rE = ayliga(p.getiriEmekli + getiriFark);
    const iA = ayliga(p.enflasyon);
    const nBirikim = (p.emekYas - p.yas) * 12;
    const nToplam = (p.ufukYas - p.yas) * 12;
    const netIhtiyac = Math.max(0, p.harcama - p.digerGelir); // bugünün parasıyla, aylık

    let bakiye = p.birikim;
    let katki = p.toplamKatki; // hane toplamı (dogrula hesaplar)
    let toplamKatki = 0;
    let toplamKatkiReel = 0;
    let bittiAy = null;
    let karsilanamayan = 0;
    let emekliBakiye = p.birikim;
    const yillar = [];
    let yil = null;

    for (let m = 0; m < nToplam; m++) {
      if (m % 12 === 0) {
        if (m > 0 && m < nBirikim) katki *= 1 + p.katkiArtis / 100;
        yil = { yas: p.yas + m / 12, baslangic: bakiye, katki: 0, getiri: 0, cekim: 0, eksik: 0, emeklilik: m >= nBirikim };
      }
      const fiyat = Math.pow(1 + iA, m + 1); // ay sonundaki fiyat düzeyi
      if (m < nBirikim) {
        const getiri = bakiye * rB;
        bakiye += getiri + katki;
        yil.getiri += getiri;
        yil.katki += katki;
        toplamKatki += katki;
        toplamKatkiReel += katki / fiyat;
        if (m === nBirikim - 1) emekliBakiye = bakiye;
      } else {
        const getiri = Math.max(0, bakiye) * rE;
        const ihtiyac = netIhtiyac * Math.pow(1 + iA, m);
        const eldeki = bakiye + getiri;
        const cekim = Math.min(ihtiyac, Math.max(0, eldeki));
        bakiye = eldeki - cekim;
        if (ihtiyac - cekim > ihtiyac * 1e-9) { // kayan nokta payı
          const eksik = ihtiyac - cekim;
          karsilanamayan += eksik;
          yil.eksik += eksik;
          if (bittiAy === null) bittiAy = m;
        }
        yil.getiri += getiri;
        yil.cekim += cekim;
      }
      if (m % 12 === 11) {
        yil.bitis = bakiye;
        yil.fiyat = fiyat;
        yillar.push(yil);
      }
    }

    return {
      nBirikim,
      nToplam,
      emekliBakiye,
      emekliFiyat: Math.pow(1 + iA, nBirikim),
      toplamKatki,
      toplamKatkiReel,
      bittiAy,
      bitisYasi: bittiAy === null ? null : p.yas + bittiAy / 12,
      karsilanamayan,
      sonBakiye: bakiye,
      yillar,
    };
  }

  /**
   * Emeklilik başındaki nominal birikimin, aylık "1 birim bugünkü harcama"yı
   * ufka kadar karşılamak için ne kadar olması gerektiği (bugünkü değer çarpanı).
   */
  function birimBugunkuDeger(p) {
    const rE = ayliga(p.getiriEmekli);
    const iA = ayliga(p.enflasyon);
    const nBirikim = (p.emekYas - p.yas) * 12;
    const nEmekli = (p.ufukYas - p.emekYas) * 12;
    let toplam = 0;
    for (let k = 0; k < nEmekli; k++) {
      toplam += Math.pow(1 + iA, nBirikim + k) / Math.pow(1 + rE, k + 1);
    }
    return toplam;
  }

  /** Katkı = 1 iken (artış dahil) emeklilikte biriken nominal tutar. */
  function birimKatkiGelecekDegeri(p) {
    const rB = ayliga(p.getiriBirikim);
    const nBirikim = (p.emekYas - p.yas) * 12;
    let bakiye = 0;
    let katki = 1;
    for (let m = 0; m < nBirikim; m++) {
      if (m > 0 && m % 12 === 0) katki *= 1 + p.katkiArtis / 100;
      bakiye = bakiye * (1 + rB) + katki;
    }
    return bakiye;
  }

  /** Ana hesap: üç senaryo + hedefler. */
  function hesapla(ham) {
    const { p, uyarilar } = dogrula(ham);
    const baz = simuleEt(p, 0);
    const kotumser = simuleEt(p, -p.senaryoFark);
    const iyimser = simuleEt(p, p.senaryoFark);

    const netIhtiyac = Math.max(0, p.harcama - p.digerGelir);
    const pvBirim = birimBugunkuDeger(p);
    const hedef = netIhtiyac * pvBirim; // emeklilik başında gereken nominal birikim
    const fvBirim = birimKatkiGelecekDegeri(p);
    const baslangicFV = p.birikim * Math.pow(1 + ayliga(p.getiriBirikim), baz.nBirikim);
    const gerekenKatki = fvBirim > 0 ? Math.max(0, (hedef - baslangicFV) / fvBirim) : null;
    const surdurulebilirHarcama = (pvBirim > 0 ? baz.emekliBakiye / pvBirim : 0) + p.digerGelir;

    return {
      p,
      uyarilar,
      // Oranlar hane gelirine göre (eş yoksa yalnızca senin gelirin)
      oran: p.toplamGelir > 0 ? (p.toplamKatki / p.toplamGelir) * 100 : null,
      gerekenOran: p.toplamGelir > 0 && gerekenKatki !== null ? (gerekenKatki / p.toplamGelir) * 100 : null,
      baz,
      kotumser,
      iyimser,
      netIhtiyac,
      hedef,
      fark: baz.emekliBakiye - hedef,
      gerekenKatki, // ilk yılın aylık katkısı; sonraki yıllar katkı artışıyla büyür
      surdurulebilirHarcama, // bugünün parasıyla aylık
      hedefteMi: baz.bittiAy === null,
    };
  }

  /**
   * "Gelirimin %X'ini biriktirsem ne olur?" — her oran için baz senaryo özeti.
   * Oran hane gelirine uygulanır. Gelir girilmemişse boş dizi döner.
   */
  function oranTaramasi(ham, oranlar) {
    const { p } = dogrula(ham);
    if (!(p.toplamGelir > 0)) return [];
    const pvBirim = birimBugunkuDeger(p);
    return oranlar.map((oran) => {
      const katki = (p.toplamGelir * oran) / 100;
      const s = simuleEt({ ...p, toplamKatki: katki }, 0);
      return {
        oran,
        katki,
        emekliBakiye: s.emekliBakiye,
        emekliFiyat: s.emekliFiyat,
        surdurulebilirHarcama: (pvBirim > 0 ? s.emekliBakiye / pvBirim : 0) + p.digerGelir,
        bitisYasi: s.bitisYasi,
        hedefteMi: s.bittiAy === null,
      };
    });
  }

  const api = { VARSAYILAN, SINIR, ayliga, dogrula, simuleEt, hesapla, oranTaramasi, birimBugunkuDeger, birimKatkiGelecekDegeri };
  if (typeof module === "object" && module.exports) module.exports = api;
  else kok.Hesap = api;
})(typeof window !== "undefined" ? window : globalThis);
