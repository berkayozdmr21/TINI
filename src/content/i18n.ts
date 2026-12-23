import type { FinishId } from '../theme/finishes';
import type { LayerId } from '../gl/device/layout';

export type Lang = 'tr' | 'en';

interface Dict {
  text: Record<string, string>;
  layers: { id: LayerId; name: string; body: string }[];
  dial: { soft: string; sharp: string };
  finishes: Record<FinishId, { name: string; body: string }>;
  specs: [string, string][];
  sections: Record<string, string>;
  hello: string;
}

const tr: Dict = {
  text: {
    skip: 'Doğrudan çalmaya geç',
    nav: 'Bölümler',
    sound: 'Ses',
    'hero.lead': 'Cebine sığan sentezleyici. On üç tuş, tek kadran, dört tını.',
    'hero.cta': 'Çalmaya başla',
    'hero.hint': 'Klavyende A ile K arasındaki tuşlara bas. TINI hemen çalar.',
    'hero.hint.touch': 'Tuşlara dokun. TINI hemen çalar.',
    'idea.text': 'Müzik yapmak için önce kurulum yapman gerekmesin. TINI’yi aç, bir tuşa bas, kadranı çevir. Menü yok, hesap yok, güncelleme yok. Yalnızca ses var.',
    'idea.size': '16 cm eninde, 19 mm kalınlığında, 245 gram.',
    'inside.title': 'İçinde ne varsa ses için.',
    'dial.title': 'Tek kadran, bütün tını.',
    'dial.body': 'Sola çevir, ses yumuşasın. Sağa çevir, keskinleşsin. Kadranı tutup sen de çevirebilirsin.',
    'dial.filter': 'Filtre',
    'colors.title': 'Dört renk, dört ses.',
    'colors.listen': 'Bu rengi dinle',
    'play.title': 'Sıra sende.',
    'play.body': 'Klavyenle, farenle ya da parmağınla çal.',
    'play.song': 'Örnek parçayı çal',
    'play.stop': 'Parçayı durdur',
    'play.swatches': 'Renk ve ses',
    'pit.title': 'Her parçanın ayrı bir sesi var.',
    'pit.body': 'İmlecini aralarında gezdir. Çarpıştıkça çalarlar.',
    'pit.body.touch': 'Parmağınla dağıt. Çarpıştıkça çalarlar.',
    'pit.burst': 'Hepsini havaya at',
    'specs.title': 'Künye',
    'end.title': 'TINI gerçek bir ürün değil. Ama çıkardığı ses gerçek.',
    'end.body': 'Bu site bir frontend çalışması. Cihaz, dokular ve sesler tarayıcında kodla üretiliyor. İndirilen tek bir 3D model, görsel ya da ses dosyası yok.',
    'end.top': 'Başa dön',
    'end.source': 'Kaynak kodu',
    plain: 'Bu tarayıcıda WebGL açılamadı, o yüzden cihazı gösteremiyoruz. WebGL destekli bir tarayıcıda çalabilirsin.',
  },
  layers: [
    { id: 'caps', name: 'Tuşlar', body: 'On üç tuş, 1,8 mm yol. Yavaş bastığını da sert bastığını da anlar.' },
    { id: 'plate', name: 'Ön kapak', body: 'Tek parça. Hoparlör delikleri sonradan delinmedi, kapakla birlikte kalıptan çıktı.' },
    { id: 'membrane', name: 'Silikon membran', body: 'Parmağınla devre arasındaki tek şey. Her tuşa yayını o verir.' },
    { id: 'board', name: 'Ses kartı', body: 'Ses burada doğar. Yüz de burada, kapak açılınca bile sana bakar.' },
    { id: 'power', name: 'Hoparlör ve pil', body: '40 mm sürücü, 2000 mAh pil. Bir şarjla 18 saat çalar.' },
    { id: 'back', name: 'Arka kapak', body: 'Yapıştırıcı yok, dört vida var. Açar, onarır, geri kapatırsın.' },
  ],
  dial: { soft: 'yumuşak', sharp: 'keskin' },
  finishes: {
    vapur: { name: 'Vapur', body: 'Sabah iskelesi. Kalın, sıcak, biraz sisli bir korna.' },
    cay: { name: 'Çay', body: 'İnce belli bardağa değen kaşık. Kısa ve pırıl pırıl.' },
    lodos: { name: 'Lodos', body: 'Pencereyi zorlayan rüzgâr. Geniş ve huzursuz.' },
    gazoz: { name: 'Gazoz', body: 'Kapağı yeni açılmış şişe. Köpüklü, hızlı, şımarık.' },
  },
  specs: [
    ['Ölçü', '160 × 100 × 19 mm'],
    ['Ağırlık', '245 g'],
    ['Tuş', '13 adet, basış duyarlı'],
    ['Ses', '4 tını, 8 ses çoksesli'],
    ['Hoparlör', '40 mm, tam bant'],
    ['Pil', '18 saat, USB-C ile 70 dakikada dolar'],
    ['Bağlantı', 'USB-C MIDI, 3,5 mm kulaklık'],
    ['Onarım', 'Dört vida, yedek parça listesi kutuda'],
  ],
  sections: {
    giris: 'Giriş', fikir: 'Fikir', ici: 'İçi', kadran: 'Kadran', renkler: 'Renkler', cal: 'Çal', parcalar: 'Parçalar', kunye: 'Künye',
  },
  hello: 'merhaba',
};

const en: Dict = {
  text: {
    skip: 'Skip to playing',
    nav: 'Sections',
    sound: 'Sound',
    'hero.lead': 'A synth that fits your pocket. Thirteen keys, one dial, four voices.',
    'hero.cta': 'Start playing',
    'hero.hint': 'Press any key from A to K on your keyboard. TINI plays right away.',
    'hero.hint.touch': 'Tap the keys. TINI plays right away.',
    'idea.text': 'Making music should not start with a setup. Switch TINI on, press a key, turn the dial. No menus, no account, no updates. Only sound.',
    'idea.size': '16 cm wide, 19 mm thick, 245 grams.',
    'inside.title': 'Everything inside is there for sound.',
    'dial.title': 'One dial, every tone.',
    'dial.body': 'Turn left and the sound softens. Turn right and it sharpens. Grab the dial and try it.',
    'dial.filter': 'Filter',
    'colors.title': 'Four colours, four sounds.',
    'colors.listen': 'Hear this colour',
    'play.title': 'Your turn.',
    'play.body': 'Play with your keyboard, mouse or finger.',
    'play.song': 'Play the demo tune',
    'play.stop': 'Stop the tune',
    'play.swatches': 'Colour and sound',
    'pit.title': 'Every part has its own sound.',
    'pit.body': 'Move your cursor through them. They play when they collide.',
    'pit.body.touch': 'Push them around. They play when they collide.',
    'pit.burst': 'Throw them all up',
    'specs.title': 'Specifications',
    'end.title': 'TINI is not a real product. The sound it makes is.',
    'end.body': 'This site is a frontend study. The device, its textures and its sounds are generated by code in your browser. Not a single 3D model, image or audio file is downloaded.',
    'end.top': 'Back to top',
    'end.source': 'Source code',
    plain: 'WebGL could not start in this browser, so the device is not shown. Open the page in a browser with WebGL to play it.',
  },
  layers: [
    { id: 'caps', name: 'Keys', body: 'Thirteen keys, 1.8 mm of travel. They know a light touch from a hard one.' },
    { id: 'plate', name: 'Front cover', body: 'One piece. The speaker holes were moulded with it, not drilled afterwards.' },
    { id: 'membrane', name: 'Silicone membrane', body: 'The only thing between your finger and the circuit. It gives every key its spring.' },
    { id: 'board', name: 'Sound board', body: 'Sound starts here. So does the face, which keeps watching you with the cover off.' },
    { id: 'power', name: 'Speaker and battery', body: 'A 40 mm driver and a 2000 mAh battery. Eighteen hours on one charge.' },
    { id: 'back', name: 'Back cover', body: 'Four screws and no glue. Open it, fix it, close it again.' },
  ],
  dial: { soft: 'soft', sharp: 'sharp' },
  finishes: {
    vapur: { name: 'Vapur', body: 'The ferry at the morning pier. A thick, warm, slightly foggy horn.' },
    cay: { name: 'Çay', body: 'A spoon touching a tea glass. Short and very bright.' },
    lodos: { name: 'Lodos', body: 'The south wind leaning on a window. Wide and restless.' },
    gazoz: { name: 'Gazoz', body: 'A soda bottle, just opened. Fizzy, fast and a little spoiled.' },
  },
  specs: [
    ['Size', '160 × 100 × 19 mm'],
    ['Weight', '245 g'],
    ['Keys', '13, velocity sensitive'],
    ['Sound', '4 voices, 8-note polyphony'],
    ['Speaker', '40 mm, full range'],
    ['Battery', '18 hours, full in 70 minutes over USB-C'],
    ['Connections', 'USB-C MIDI, 3.5 mm headphones'],
    ['Repair', 'Four screws, spare parts list in the box'],
  ],
  sections: {
    giris: 'Start', fikir: 'Idea', ici: 'Inside', kadran: 'Dial', renkler: 'Colours', cal: 'Play', parcalar: 'Parts', kunye: 'Specs',
  },
  hello: 'hello',
};

export const DICT: Record<Lang, Dict> = { tr, en };

export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem('tini-lang');
    if (saved === 'tr' || saved === 'en') return saved;
  } catch { /* storage can be blocked; fall through to the browser language */ }
  return navigator.languages.some((l) => l.toLowerCase().startsWith('tr')) ? 'tr' : 'en';
}
