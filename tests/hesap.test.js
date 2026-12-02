// Çalıştır: node --test tests
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../hesap.js");

const yakin = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test("aylık oran yıllığa geri bileşir", () => {
  yakin(Math.pow(1 + H.ayliga(12), 12) - 1, 0.12);
});

test("getiri ve enflasyon sıfırken birikim = katkıların toplamı", () => {
  const s = H.simuleEt(H.dogrula({ yas: 30, emekYas: 40, ufukYas: 50, birikim: 1000, aylikKatki: 100, katkiArtis: 0, getiriBirikim: 0, getiriEmekli: 0, enflasyon: 0, harcama: 0, digerGelir: 0 }).p);
  yakin(s.emekliBakiye, 1000 + 100 * 120);
  yakin(s.toplamKatki, 12000);
  assert.equal(s.yillar.length, 20);
});

test("hedef birikimle başlayan plan ufukta tam sıfıra iner", () => {
  const girdi = { yas: 60, emekYas: 61, ufukYas: 90, birikim: 0, aylikKatki: 0, katkiArtis: 0, getiriBirikim: 0, getiriEmekli: 20, enflasyon: 15, harcama: 30000, digerGelir: 10000 };
  const ilk = H.hesapla(girdi);
  // Gereken katkıyı uygulayınca emeklilik bakiyesi hedefe eşit olmalı ve para ufka kadar yetmeli.
  const ikinci = H.hesapla({ ...girdi, aylikKatki: ilk.gerekenKatki });
  yakin(ikinci.baz.emekliBakiye, ilk.hedef, 1e-9);
  assert.equal(ikinci.baz.bittiAy, null);
  yakin(ikinci.baz.sonBakiye / ilk.hedef, 0, 1e-6);
});

test("sürdürülebilir harcama, kendisiyle hesaplanan planı tam karşılar", () => {
  const r = H.hesapla(H.VARSAYILAN);
  const t = H.hesapla({ ...H.VARSAYILAN, harcama: r.surdurulebilirHarcama });
  yakin(t.hedef, r.baz.emekliBakiye, 1e-9);
});

test("yetersiz birikimde paranın bittiği yaş bulunur", () => {
  const r = H.hesapla({ ...H.VARSAYILAN, aylikKatki: 0, birikim: 0, harcama: 50000 });
  assert.equal(r.hedefteMi, false);
  assert.ok(r.baz.bitisYasi >= 60 && r.baz.bitisYasi < 61);
});

test("tutarsız yaşlar düzeltilir ve uyarı verilir", () => {
  const { p, uyarilar } = H.dogrula({ yas: 50, emekYas: 40, ufukYas: 45 });
  assert.equal(p.emekYas, 51);
  assert.equal(p.ufukYas, 52);
  assert.equal(uyarilar.length, 2);
});

test("iyimser ≥ baz ≥ kötümser", () => {
  const r = H.hesapla(H.VARSAYILAN);
  assert.ok(r.iyimser.emekliBakiye > r.baz.emekliBakiye);
  assert.ok(r.baz.emekliBakiye > r.kotumser.emekliBakiye);
});

test("birikim oranı ve gereken oran gelire göre hesaplanır", () => {
  const r = H.hesapla({ ...H.VARSAYILAN, gelir: 50000, aylikKatki: 10000 });
  yakin(r.oran, 20);
  yakin(r.gerekenOran, (r.gerekenKatki / 50000) * 100);
  // Gereken oranla biriktirince plan tam tutar
  const t = H.hesapla({ ...H.VARSAYILAN, gelir: 50000, aylikKatki: (50000 * r.gerekenOran) / 100 });
  yakin(t.baz.emekliBakiye, t.hedef, 1e-9);
});

test("gelir girilmezse oran hesapları kapalı", () => {
  const r = H.hesapla({ ...H.VARSAYILAN, gelir: 0 });
  assert.equal(r.oran, null);
  assert.equal(r.gerekenOran, null);
  assert.deepEqual(H.oranTaramasi({ ...H.VARSAYILAN, gelir: 0 }, [10, 20]), []);
});

test("oran taraması: oran arttıkça birikim ve sürdürülebilir harcama artar", () => {
  const satirlar = H.oranTaramasi(H.VARSAYILAN, [5, 10, 20, 40]);
  assert.equal(satirlar.length, 4);
  for (let i = 1; i < satirlar.length; i++) {
    assert.ok(satirlar[i].emekliBakiye > satirlar[i - 1].emekliBakiye);
    assert.ok(satirlar[i].surdurulebilirHarcama > satirlar[i - 1].surdurulebilirHarcama);
  }
  // Mevcut orandaki satır, ana hesapla aynı sonucu verir
  const [yirmi] = H.oranTaramasi(H.VARSAYILAN, [20]);
  yakin(yirmi.emekliBakiye, H.hesapla(H.VARSAYILAN).baz.emekliBakiye, 1e-12);
});

test("eş kapalıyken eşin alanları hesabı etkilemez", () => {
  const a = H.hesapla({ ...H.VARSAYILAN, esVar: 0, esGelir: 999999, esKatki: 99999 });
  const b = H.hesapla(H.VARSAYILAN);
  yakin(a.baz.emekliBakiye, b.baz.emekliBakiye, 1e-12);
  yakin(a.oran, b.oran);
});

test("eş eklenince katkılar toplanır, oranlar hane gelirine göre", () => {
  const g = { ...H.VARSAYILAN, gelir: 60000, aylikKatki: 12000, esVar: 1, esGelir: 40000, esKatki: 8000 };
  const r = H.hesapla(g);
  assert.equal(r.p.toplamGelir, 100000);
  assert.equal(r.p.toplamKatki, 20000);
  yakin(r.oran, 20);
  yakin(r.p.esPayi, 0.4);
  // Hane katkısı 20.000 olan tek kişilik planla aynı sonuç
  const tek = H.hesapla({ ...H.VARSAYILAN, gelir: 100000, aylikKatki: 20000 });
  yakin(r.baz.emekliBakiye, tek.baz.emekliBakiye, 1e-12);
  yakin(r.gerekenOran, (r.gerekenKatki / 100000) * 100);
  const [satir] = H.oranTaramasi(g, [20]);
  yakin(satir.katki, 20000);
  yakin(satir.emekliBakiye, r.baz.emekliBakiye, 1e-12);
});

// ------------------------------------------------------------ planlı harcamalar
const SADE = { yas: 30, emekYas: 40, ufukYas: 50, birikim: 0, aylikKatki: 1000, katkiArtis: 0, getiriBirikim: 0, getiriEmekli: 0, enflasyon: 0, harcama: 0, digerGelir: 0, gelir: 0 };

test("peşin harcama birikimden düşer", () => {
  const yok = H.hesapla(SADE);
  const var_ = H.hesapla({ ...SADE, harcamalar: [{ ad: "Araba", tutar: 50000, yas: 35, odeme: "pesin" }] });
  yakin(yok.baz.emekliBakiye - var_.baz.emekliBakiye, 50000);
  yakin(var_.baz.harcamaBirikim, 50000);
  assert.equal(var_.baz.yillar[5].harcama, 50000);
});

test("faizsiz kredi: toplam ödeme tutara eşit, taksitler vadeye yayılır", () => {
  const p = H.dogrula({ ...SADE, harcamalar: [{ tutar: 120000, yas: 31, odeme: "kredi", pesinat: 25, vade: 30, faiz: 0 }] }).p;
  const { cikis, ozet } = H.harcamaPlani(p);
  yakin(ozet[0].pesinatTutar, 30000);
  yakin(ozet[0].taksit, 3000);
  yakin(cikis.reduce((a, b) => a + b, 0), 120000);
  yakin(cikis[12], 30000); // peşinat 31 yaşında (12. ay)
  yakin(cikis[13], 3000);
  yakin(cikis[42], 3000);
  assert.equal(cikis[43], 0);
});

test("faizli kredi taksiti anüite formülüne uyar", () => {
  const t = H.krediTaksiti(100000, 2, 12);
  yakin(t, (100000 * 0.02) / (1 - Math.pow(1.02, -12)));
  assert.ok(t * 12 > 100000);
});

test("harcamalarla da gereken katkı planı tam tutturur", () => {
  const g = {
    ...H.VARSAYILAN,
    harcamalar: [
      { ad: "Bedelli", tutar: 300000, yas: 31, odeme: "pesin" },
      { ad: "Ev", tutar: 5000000, yas: 35, odeme: "kredi", pesinat: 20, vade: 120, faiz: 2.5 },
      { ad: "Araba (emeklilikte)", tutar: 1500000, yas: 65, odeme: "pesin" },
    ],
  };
  const r = H.hesapla(g);
  const t = H.hesapla({ ...g, aylikKatki: r.gerekenKatki });
  yakin(t.baz.emekliBakiye, r.hedef, 1e-9);
  assert.equal(t.baz.bittiAy, null);
  yakin(t.baz.sonBakiye / r.hedef, 0, 1e-6);
});

test("plan dışındaki harcama yok sayılır ve uyarı verilir", () => {
  const r = H.hesapla({ ...SADE, harcamalar: [{ ad: "Eski", tutar: 1000, yas: 20 }] });
  assert.equal(r.harcamaOzet[0].gecerli, false);
  assert.ok(r.uyarilar.some((u) => u.includes("Eski")));
  yakin(r.baz.emekliBakiye, H.hesapla(SADE).baz.emekliBakiye);
});

test("harcama birikimi aşarsa eksiye düşme yaşı bildirilir", () => {
  const r = H.hesapla({ ...SADE, harcamalar: [{ ad: "Ev", tutar: 100000, yas: 31 }] });
  assert.ok(r.baz.eksiYasi >= 31 && r.baz.eksiYasi < 32);
  assert.ok(r.uyarilar.some((u) => u.includes("eksiye")));
});
