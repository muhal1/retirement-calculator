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
