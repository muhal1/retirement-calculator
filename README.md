# Emeklilik Hesaplayıcı

Bugünkü birikimin ve aylık katkınla emeklilikte ne kadar paran olacağını, ne
kadar gerektiğini ve paranın kaç yaşına kadar yeteceğini hesaplayan statik site.

**Canlı:** https://muhal1.github.io/retirement-calculator/

- Birikim ve emeklilik dönemleri için ayrı getiri, enflasyon ve yıllık katkı artışı
- Tutarlar bugünün parasıyla (reel) ya da nominal
- Gereken birikim, gereken aylık katkı, sürdürülebilir aylık harcama, paranın bittiği yaş
- Aylık net gelir ve birikim oranı: gelirinin yüzde kaçını biriktirmen gerektiği ve
  %5–50 arası oranların karşılaştırması (satıra tıklayınca o oran seçilir)
- Eş ekleme: eşin geliri, birikim oranı ve katkısı ayrı girilir; hesap hane
  toplamıyla yapılır, kaynak çubuğunda senin ve eşinin katkısı ayrı görünür
- Planlı harcamalar (ev, araba, düğün, ev eşyası, bedelli askerlik…): bugünün fiyatıyla
  tutar, yaş, peşin ya da kredi (peşinat, vade, aylık faiz); birikimden düşülür,
  gereken birikim ve gereken katkıya yansır
- Kötümser / baz / iyimser senaryo bandı, yıllık tablo
- Girdiler adres çubuğunda tutulur: bağlantıyı paylaşınca aynı hesap açılır
- Hesap tamamen tarayıcıda yapılır; sunucu, çerez, izleme yok

Arayüz, [CRN Atlas](https://github.com/muhal1/crn-atlas) tasarım dilini kullanır
(`atlas-tema.css`, `tema.js`); açık, koyu ve sistem teması.

## Dosyalar

| Dosya | Ne |
|---|---|
| `index.html` | Sayfa iskeleti: hesaplayıcı, yıllık tablo, yöntem |
| `hesap.js` | Saf hesap motoru (DOM'suz; tarayıcı ve Node'da çalışır) |
| `app.js` | Arayüz: form, sonuçlar, SVG grafik, tablo, sayfa geçişi |
| `app.css` | Projeye özgü stiller (yalnızca tema token'ları) |
| `atlas-tema.css`, `tema.js` | CRN Atlas tasarım sistemi |
| `tests/hesap.test.js` | Hesap motoru testleri |

## Yerelde çalıştırma

Derleme yok; `index.html`'i tarayıcıda aç. Testler:

```
node --test tests/hesap.test.js
```

## Yayınlama

`main`'e push edilen her şey GitHub Pages'e çıkar. GitHub Pages dosyaları 10 dakika
önbellekte tuttuğu için **CSS/JS değiştiğinde `index.html`'deki `?v=` sayısını
artır**; yoksa tarayıcılar yeni HTML'i eski JS ile çalıştırabilir.

## Yöntem

Aylık adımlı simülasyon. Birikim döneminde bakiye getiriyle büyür ve katkı
eklenir (katkı her yıl başında artış oranıyla büyür). Emeklilikte bakiye
emeklilik getirisiyle büyür ve *harcama − diğer gelir* farkı enflasyonla
büyütülerek çekilir. Ayrıntılar sitedeki **Yöntem** sayfasında.

Getiri ve enflasyon sabit varsayılır; vergi, komisyon, BES devlet katkısı ve
SGK emeklilik şartları hesaba katılmaz. **Yatırım tavsiyesi değildir.**
