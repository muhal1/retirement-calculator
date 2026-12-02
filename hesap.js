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

    p.harcamalar = harcamaDogrula(ham?.harcamalar);
    for (const h of p.harcamalar) {
      if (h.tutar > 0 && (h.yas < p.yas || h.yas >= p.ufukYas)) {
        uyarilar.push(`"${h.ad || "Harcama"}" ${h.yas} yaşında; plan aralığının (${p.yas}–${p.ufukYas}) dışında olduğu için hesaba katılmadı.`);
      }
    }
    return { p, uyarilar };
  }

  /* ------------------------------------------------------- planlı harcamalar */
  const sinirla = (v, alt, ust, varsayilan) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(ust, Math.max(alt, n)) : varsayilan;
  };

  /**
   * Tek seferlik büyük harcamalar (ev, araba, düğün…). Tutar bugünün parasıyla girilir.
   * odeme "pesin": tamamı o ay birikimden çıkar.
   * odeme "kredi": peşinat o ay, kalan anapara sabit nominal taksitlerle (aylık faiz) ödenir;
   *                taksitler de birikimden çıkar (yani o dönem katkının bir kısmı taksite gider).
   */
  function harcamaDogrula(liste) {
    if (!Array.isArray(liste)) return [];
    return liste.slice(0, 30).map((h) => ({
      ad: String(h?.ad ?? "").slice(0, 40),
      tutar: sinirla(h?.tutar, 0, 1e12, 0),
      yas: Math.round(sinirla(h?.yas, 0, 120, 0) * 12) / 12,
      odeme: h?.odeme === "kredi" ? "kredi" : "pesin",
      pesinat: sinirla(h?.pesinat, 0, 100, 20),
      vade: Math.round(sinirla(h?.vade, 1, 600, 120)),
      faiz: sinirla(h?.faiz, 0, 20, 0), // aylık %
    }));
  }

  /** Sabit taksitli kredinin aylık taksiti (anüite). Faiz 0 ise eşit taksit. */
  function krediTaksiti(anapara, aylikFaizYuzde, vade) {
    const r = aylikFaizYuzde / 100;
    return r === 0 ? anapara / vade : (anapara * r) / (1 - Math.pow(1 + r, -vade));
  }

  /** Harcamaları aylık nominal çıkış dizisine çevirir; her harcama için özet döndürür. */
  function harcamaPlani(p) {
    const iA = ayliga(p.enflasyon);
    const nToplam = (p.ufukYas - p.yas) * 12;
    const cikis = new Float64Array(nToplam);
    const ozet = [];
    for (const h of p.harcamalar || []) {
      const m0 = Math.round((h.yas - p.yas) * 12);
      if (!(h.tutar > 0) || m0 < 0 || m0 >= nToplam) {
        ozet.push({ ...h, gecerli: false });
        continue;
      }
      const fiyat0 = Math.pow(1 + iA, m0);
      const nominal = h.tutar * fiyat0;
      let pesinatTutar = nominal;
      let taksit = 0;
      let reelOdeme = h.tutar;
      if (h.odeme === "kredi") {
        pesinatTutar = (nominal * h.pesinat) / 100;
        taksit = krediTaksiti(nominal - pesinatTutar, h.faiz, h.vade);
        reelOdeme = pesinatTutar / fiyat0;
        for (let k = 1; k <= h.vade; k++) {
          const m = m0 + k;
          if (m < nToplam) cikis[m] += taksit;
          reelOdeme += taksit / Math.pow(1 + iA, m0 + k);
        }
      }
      cikis[m0] += pesinatTutar;
      ozet.push({
        ...h,
        gecerli: true,
        ay: m0,
        nominal, // o günün fiyatıyla tutar
        pesinatTutar,
        taksit, // nominal, sabit
        taksitBugun: taksit / fiyat0, // ilk taksitin bugünün parasıyla karşılığı
        toplamOdeme: pesinatTutar + taksit * (h.odeme === "kredi" ? h.vade : 0),
        reelOdeme, // tüm ödemelerin bugünün parasıyla toplamı (enflasyon sabit taksiti eritir)
      });
    }
    return { cikis, ozet };
  }

  /** Tek senaryoyu ay ay simüle eder. getiriFark: iki dönemin getirisine eklenen puan. */
  function simuleEt(p, getiriFark = 0) {
    const rB = ayliga(p.getiriBirikim + getiriFark);
    const rE = ayliga(p.getiriEmekli + getiriFark);
    const iA = ayliga(p.enflasyon);
    const nBirikim = (p.emekYas - p.yas) * 12;
    const nToplam = (p.ufukYas - p.yas) * 12;
    const netIhtiyac = Math.max(0, p.harcama - p.digerGelir); // bugünün parasıyla, aylık
    const ek = harcamaPlani(p).cikis; // planlı harcamalar, aylık nominal

    let bakiye = p.birikim;
    let katki = p.toplamKatki; // hane toplamı (dogrula hesaplar)
    let toplamKatki = 0;
    let toplamKatkiReel = 0;
    let harcamaBirikim = 0; // birikim döneminde yapılan planlı harcamalar (nominal)
    let harcamaBirikimReel = 0;
    let eksiAy = null; // birikim döneminde bakiyenin ilk eksiye düştüğü ay
    let bittiAy = null;
    let karsilanamayan = 0;
    let emekliBakiye = p.birikim;
    const yillar = [];
    let yil = null;

    for (let m = 0; m < nToplam; m++) {
      if (m % 12 === 0) {
        if (m > 0 && m < nBirikim) katki *= 1 + p.katkiArtis / 100;
        yil = { yas: p.yas + m / 12, baslangic: bakiye, katki: 0, getiri: 0, harcama: 0, cekim: 0, eksik: 0, emeklilik: m >= nBirikim };
      }
      const fiyat = Math.pow(1 + iA, m + 1); // ay sonundaki fiyat düzeyi
      if (m < nBirikim) {
        // Eksi bakiye aynı oranda büyür: geleceğin katkılarından borçlanmak gibi (hesap doğrusal kalır).
        const getiri = bakiye * rB;
        bakiye += getiri + katki - ek[m];
        yil.getiri += getiri;
        yil.katki += katki;
        yil.harcama += ek[m];
        toplamKatki += katki;
        toplamKatkiReel += katki / fiyat;
        harcamaBirikim += ek[m];
        harcamaBirikimReel += ek[m] / fiyat;
        if (bakiye < -1e-6 && eksiAy === null) eksiAy = m;
        if (m === nBirikim - 1) emekliBakiye = bakiye;
      } else {
        const getiri = Math.max(0, bakiye) * rE;
        const yasam = netIhtiyac * Math.pow(1 + iA, m);
        const ihtiyac = yasam + ek[m];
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
        if (ihtiyac > 0) {
          yil.cekim += (cekim * yasam) / ihtiyac;
          yil.harcama += (cekim * ek[m]) / ihtiyac;
        }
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
      harcamaBirikim,
      harcamaBirikimReel,
      eksiAy,
      eksiYasi: eksiAy === null ? null : p.yas + eksiAy / 12,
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

  /**
   * Planlı harcamaların emeklilik başına taşınmış değerleri (nominal):
   * harcamaFV: birikim dönemindeki çıkışların birikim getirisiyle büyümüş toplamı,
   * harcamaPV: emeklilik dönemindeki çıkışların emeklilik getirisiyle iskonto edilmiş toplamı.
   */
  function harcamaDegerleri(p) {
    const { cikis, ozet } = harcamaPlani(p);
    const rB = ayliga(p.getiriBirikim);
    const rE = ayliga(p.getiriEmekli);
    const nBirikim = (p.emekYas - p.yas) * 12;
    let harcamaFV = 0;
    let harcamaPV = 0;
    for (let m = 0; m < cikis.length; m++) {
      if (!cikis[m]) continue;
      if (m < nBirikim) harcamaFV += cikis[m] * Math.pow(1 + rB, nBirikim - 1 - m);
      else harcamaPV += cikis[m] / Math.pow(1 + rE, m - nBirikim + 1);
    }
    return { harcamaFV, harcamaPV, ozet };
  }

  /** Emeklilik bakiyesinin ufka kadar taşıyabileceği aylık harcama (bugünün parasıyla, diğer gelir dahil). */
  function surdurulebilirHesapla(emekliBakiye, harcamaPV, pvBirim, p) {
    return (pvBirim > 0 ? Math.max(0, emekliBakiye - harcamaPV) / pvBirim : 0) + p.digerGelir;
  }

  /** Ana hesap: üç senaryo + hedefler. */
  function hesapla(ham) {
    const { p, uyarilar } = dogrula(ham);
    const baz = simuleEt(p, 0);
    const kotumser = simuleEt(p, -p.senaryoFark);
    const iyimser = simuleEt(p, p.senaryoFark);

    const netIhtiyac = Math.max(0, p.harcama - p.digerGelir);
    const pvBirim = birimBugunkuDeger(p);
    const { harcamaFV, harcamaPV, ozet: harcamaOzet } = harcamaDegerleri(p);
    // Emeklilik başında gereken nominal birikim: yaşam çekimleri + emeklilikteki planlı harcamalar
    const hedef = netIhtiyac * pvBirim + harcamaPV;
    const fvBirim = birimKatkiGelecekDegeri(p);
    // Katkısız emeklilik bakiyesi: mevcut birikimin büyümesi − birikim dönemindeki harcamaların büyümüş hâli
    const baslangicFV = p.birikim * Math.pow(1 + ayliga(p.getiriBirikim), baz.nBirikim) - harcamaFV;
    const gerekenKatki = fvBirim > 0 ? Math.max(0, (hedef - baslangicFV) / fvBirim) : null;
    const surdurulebilirHarcama = surdurulebilirHesapla(baz.emekliBakiye, harcamaPV, pvBirim, p);

    if (baz.eksiYasi !== null) {
      uyarilar.push(
        `Planlı harcamalar yüzünden birikimin ${Math.floor(baz.eksiYasi)} yaşında eksiye düşüyor. ` +
        `Hesap bu açığın sonraki katkılarla kapandığını varsayar (getiri oranında borçlanmak gibi); gerçekte kredi ya da erteleme gerekir.`
      );
    }

    return {
      p,
      uyarilar,
      harcamaOzet, // her planlı harcamanın özeti (taksit, toplam ödeme…)
      harcamaPV, // emeklilikteki harcamaların emeklilik başındaki değeri (nominal)
      harcamaFV, // birikim dönemindeki harcamaların emeklilik başındaki değeri (nominal)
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
    const { harcamaPV } = harcamaDegerleri(p);
    return oranlar.map((oran) => {
      const katki = (p.toplamGelir * oran) / 100;
      const s = simuleEt({ ...p, toplamKatki: katki }, 0);
      return {
        oran,
        katki,
        emekliBakiye: s.emekliBakiye,
        emekliFiyat: s.emekliFiyat,
        surdurulebilirHarcama: surdurulebilirHesapla(s.emekliBakiye, harcamaPV, pvBirim, p),
        bitisYasi: s.bitisYasi,
        hedefteMi: s.bittiAy === null,
      };
    });
  }

  const api = {
    VARSAYILAN, SINIR, ayliga, dogrula, simuleEt, hesapla, oranTaramasi,
    harcamaPlani, harcamaDegerleri, krediTaksiti, birimBugunkuDeger, birimKatkiGelecekDegeri,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else kok.Hesap = api;
})(typeof window !== "undefined" ? window : globalThis);
