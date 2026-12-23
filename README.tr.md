<div align="center">

# TINI

Tarayıcıda çalabildiğin bir cep sentezleyicisi.<br>
3D model, dokular ve bütün sesler kodla üretiliyor.

[English](README.md)

<img src="docs/tini.webp" width="100%" alt="TINI: sayfa açılır, cihaz parçalarına ayrılır, renk değiştirir ve sonunda bir parça yığınına dönüşür">

</div>

TINI gerçekte olmayan bir sentezleyici. Tanıtım sitesi ise gerçek. Sayfayı kaydırdıkça cihazı yakından görür, parçalarına ayırır, rengini değiştirirsin. Klavyenle, farenle ya da parmağınla çalabilirsin. Sayfa yalnızca JavaScript, CSS, iki yazı tipi ve bir favicon indiriyor.

## Sesli izle

https://github.com/user-attachments/assets/93e92202-4265-42c9-97e6-b5d12b96384c

Bütün sayfa 52 saniyede. Video sessiz başlıyor, sesi aç: duyduğun her şeyi TINI o anda çalıyor, rengi değişince sesi de değişiyor.

## Tur

### İlk saniyeden çalıyor

Sayfanın herhangi bir yerinde **A** ile **K** arasındaki tuşlara bas (siyah tuşlar: **W E T Y U**). Tuşlar iner, yüz sesin gerçek dalga biçimiyle ağzını oynatır, arka plandan bir dalga geçer.

<img src="docs/intro.webp" width="100%" alt="Sayfa açılır, cihaz dönerek gelir ve birkaç nota çalar">

### Parçalarına ayrılıyor

Kaydırdıkça altı katman sırayla açılıyor: tuşlar, kapak, membran, ses kartı, pil, arka kapak.

<img src="docs/inside.webp" width="100%" alt="Cihaz adları yazılı altı katmana ayrılır">

### Tek kadran, bütün tını

Kadran filtreyi çeviriyor. Arkasındaki kelime de sesle birlikte geniş ve inceden dar ve kalına dönüyor.

<img src="docs/dial.webp" width="100%" alt="Kadran döner, arkadaki kelime yumuşaktan keskine geçer">

### Dört renk, dört ses

Vapur, Çay, Lodos ve Gazoz. Her rengin kendi sesi var, yeni renk eskisinin üstüne yayılarak geliyor.

<img src="docs/colours.webp" width="100%" alt="Cihaz dönerken dört renk arasında değişir">

### Sıra sende

İstersen kendin çal, istersen hicaz makamındaki örnek parçayı dinle.

<img src="docs/play.webp" width="100%" alt="Cihaz örnek parçayı kendi kendine çalar, sonra renk değiştirir">

### Her parçanın ayrı bir sesi var

Parçaları havaya at, düşerken çıkardıkları sesi dinle.

<img src="docs/parts.webp" width="100%" alt="Tuşlar, kadranlar ve ekranlar yığılır, sonra havaya fırlar">

### Telefonda da çalışıyor

Dikey ekranların kendi kamera yolu var. Tuşlara dokunmak, parmağı tuşların üstünde kaydırmak ve kadranı çevirmek dokunmatikle de oluyor.

<p align="center"><img src="docs/phone.webp" width="270" alt="Aynı turun telefon ekranındaki hâli"></p>

## Nasıl çalışıyor

**Kaydırma filmi bir veri listesi.** Bütün hareketler [`src/story/track.ts`](src/story/track.ts) içinde anahtar kare olarak duruyor. Saf bir fonksiyon, verilen kaydırma konumu için bu listeden pozu hesaplıyor. Bu yüzden geri kaydırınca hep aynı görüntü çıkıyor. Yatay ve dikey ekranların ayrı listeleri var.

**Yazılar cihazın hem arkasında hem önünde.** Sayfa üst üste dört katman: arka plan tuvali, yazı, saydam WebGL tuvali ve yine yazı. Büyük kelimeler gerçek DOM metni. Sahnenin bulanıklaştırılmış yükseklik maskesi bu yazıların üstüne çiziliyor, böylece cihazın yumuşak gölgesi harflere düşüyor.

**Cihaz, dış çizgilerden kuruluyor.** Yuvarlatılmış dikdörtgenler kalınlaştırılıp pahlanarak tuşa, kapağa ve tırtıklı kadrana dönüşüyor. Yazılar, devre kartı ve pil etiketi 2D tuvale çiziliyor. Renk değişimi gölgelendiricinin içinde bir silme hareketi, bu yüzden cihazın yarısı maviyken öbür yarısı pembe olabiliyor.

**Ses sentezleniyor.** Dört ses, kadranı izleyen bir filtre, bir gecikme ve yankısı o anda üretilen bir reverb var. Hepsi Web Audio API ile yazıldı. Yüzü, üstteki simgeyi, şeridi ve harfleri aynı ses çözümleyici hareket ettiriyor.

**Fizik motoru sonradan geliyor.** Parça yığınını Rapier yönetiyor. En büyük dosya o olduğu için yalnızca o bölüme yaklaşınca indiriliyor.

| | gzip ile |
| --- | --- |
| İlk ekran için gereken JS | 235 KB |
| Rapier, yaklaşınca | 1,67 MB |

## Erişilebilirlik ve yedekler

- `prefers-reduced-motion` açıksa yumuşak kaydırma, yazı animasyonları, boştaki salınım ve imleç takibi kapanıyor.
- Bütün düğme ve bağlantılar klavyeyle kullanılabiliyor, tuşlar da klavyeden çalınabiliyor. Doğrudan çalma bölümüne geçen bir bağlantı da var.
- Bir test, on iki sayfa renginin hepsinde yazı karşıtlığının en az 4,5:1 olduğunu denetliyor.
- Kareler yavaşlarsa çizim çözünürlüğü düşüyor.
- WebGL yoksa metinler yine okunabiliyor.

## Çalıştırma

Node 22 veya üstü gerekiyor.

```bash
npm install
npm run dev
```

| Komut | |
| --- | --- |
| `npm run build` | tür denetimi ve `dist/` içine üretim derlemesi |
| `npm run preview` | derlemeyi yerelde açar |
| `npm test` | birim testleri |

Sayfayı `?debug` ile açarsan konsolda `tini` nesnesi oluşur. `tini.shot('kadran', 0.5)` kadran bölümünün ortasına atlar.

## Yayına alma

[`deploy.yml`](.github/workflows/deploy.yml), `main` dalına her gönderimde testleri çalıştırıp siteyi derliyor. **Settings → Pages → Source** ayarı **GitHub Actions** yapılırsa siteyi yayına da alıyor.

## Klasörler

```
src/
  audio/     sesler, efektler, örnek parça
  content/   Türkçe ve İngilizce bütün metinler
  gl/        çizim, cihazın geometrisi, gölgelendiriciler, fizik
  story/     kaydırma filmi: pozlar, anahtar kareler, bölümler
  theme/     cihaz renkleri ve sayfa renkleri
  ui/        üst bölüm, yükleme ekranı, yazı animasyonları
```

TypeScript, Three.js, GSAP, Lenis, Rapier ve Vite ile yazıldı. Yazı tipleri: Anybody ve Instrument Sans.

[Boost Software License 1.0](LICENSE)
