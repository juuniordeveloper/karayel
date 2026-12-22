# KARAYEL

**Işık sönmesin.** Tarayıcıda çalışan, birinci şahıs, hikâyeli bir korku ve hayatta kalma oyunu.

![Menü](docs/menu.jpg)

1985. Karadeniz'in ortasında Kuzgun Adası'na fener bekçisi olarak geliyorsun. Kural tek: lamba yanık kalacak. Çünkü ışık gidince denizden boğulanlar çıkıyor, ve rüzgâr karayele döndükçe çoğalıyorlar. Yedi gece, bir batık, iki farklı son.

| | |
|---|---|
| ![Kar gecesi](docs/kar.jpg) | ![Boğulan](docs/bogulan.jpg) |
| ![Sarnıç](docs/sarnic.jpg) | ![Yankı](docs/yanki.jpg) |
| ![1951, Meltem](docs/meltem.jpg) | ![Güvertedeki çocuk](docs/cocuk.jpg) |
| ![İskele](docs/iskele.jpg) | ![Son gece](docs/son-gece.jpg) |

## Çalıştırma

Derleme ve kurulum yok. Klasörü herhangi bir statik sunucuyla aç:

```bash
python3 -m http.server 8080
```

Sonra `http://localhost:8080` adresine git. (`index.html` dosyasına çift tıklamak çalışmaz; tarayıcılar modülleri `file://` üzerinden yüklemez.) WebGL 2 destekleyen güncel bir tarayıcı gerekir. Kulaklık önerilir.

## Kontroller

| Tuş | İş | Tuş | İş |
|---|---|---|---|
| `W A S D` | Yürü | `F` | El feneri |
| `Shift` | Koş | Sağ tık | Işığı odakla ve yak |
| `C` | Eğil | `R` | Pil değiştir |
| `Boşluk` | Zıpla | `G` | İşaret fişeği |
| `E` | Al, oku, kullan | `H` | Yarayı sar |
| `T` | Tuz çemberi | `J` | Bulunan yazılar |
| `M` | Harita | | |

Oyun kolu da çalışır: sol çubuk yürür, sağ çubuk bakar, LT odaklar, RT koşar, X kullanır.

## Oynanış

- **Lamba** gazyağı yakar. Bidonları adadan topla, 20 metrelik merdiveni çık, hazneyi doldur. Lamba yanarken kuleye giremezler; dönen huzme değdiğini yakar.
- **El feneri** odaklanınca silahtır ama pil yer. **Akıl** karanlıkta erir; azaldıkça gördüklerine güvenme.
- **Altı düşman**, altı ayrı kural: Boğulan, Şişkin, Sürünen, yalnızca bakmadığında hareket eden Gelin, el fenerinin işlemediği Kaptan ve gözleri olmayan ama her adımını duyan Yankı.
- **Sarnıç**: altıncı gece kuyudan adanın altına inilir. Vanalar suyu boşaltır ama bağırarak döner.
- **Meltem**: dördüncü gecenin geri dönüşünde 1951'e, batan geminin güvertesine geçersin.
- **Tuz** döküp çemberin içinde dur, ölüler giremez. **Hurda** topla, gündüz atölyede fenerini, çizmeni, paltonu geliştir.
- On dört başarım, gizli bir sahne, ses altyazıları.
- Her gece hava, görev ve tehdit değişir. Bazı geceler kuleye yıldırım düşer, bazılarında deniz bir an çekilir ve hepsi birden gelir. Bitirince havası durmadan değişen **Sonsuz Gece** açılır. Üç zorluk seviyesi var. Türkçe ve İngilizce oynanır.

## Teknik

Tek bağımlılık [three.js](https://threejs.org) (`vendor/` içinde). Oyunda **hiç görsel, model ya da ses dosyası yok**; hepsi açılışta kodla üretilir:

- Canavarlar: işaretli uzaklık alanından surface nets ile çıkarılan, otomatik ağırlıklandırılmış iskeletli ağlar ve yordamsal animasyon
- Hacimsel fener huzmesi (analitik koni kesişimi), SSAO, HDR bloom, analitik yükseklik sisi, ACES
- Gerstner dalgalı deniz, kıyı köpüğü, akan bulutlar, şimşek, su birikintileri, kar örtüsü
- Oyuncuyu saran 42 bin GPU çim yaprağı, ıslanan çok katmanlı arazi
- Web Audio ile sentezlenen 3B sesler: gırtlak, çan, telsiz, rüzgâr, müzik
- Akış alanı tabanlı yol bulma: bütün düşmanlar tek haritayı paylaşır
- Yavaş makinede çözünürlüğü kendiliğinden düşüren kare süresi denetimi

Ölçüm (M2 Pro, 1080p): Yüksek ayarda kare başına yaklaşık 6 ms, Ultra ayarda yaklaşık 7–8 ms.

## Lisanslar

three.js MIT, yazı tipleri (Forum, Spectral, Caveat) SIL Open Font License.
