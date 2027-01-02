# Karhutla Indonesia 2024

> Dashboard interaktif yang memvisualisasikan 83.272 titik panas kebakaran hutan dan lahan (karhutla) di Indonesia sepanjang 2024, dengan data satelit VIIRS dari NASA FIRMS.

🌐 Demo: https://karhutla-kpk.vercel.app

## Isi Dashboard
- Chart 1: **Titik panas per hari** (bar + line) — jumlah titik panas tiap hari sepanjang 2024, ditambah garis rata-rata 7 hari (moving average) supaya tren lebih jelas
- Chart 2: **Per bulan** (bar) — total titik panas tiap bulan; bulan terparah diberi warna aksen
- Chart 3: **Per pulau besar** (doughnut) — porsi titik panas di Sumatera, Jawa, Kalimantan, Sulawesi, Bali & Nusa Tenggara, serta Maluku & Papua
- Chart 4: **Ukuran api** (bar) — jumlah titik menurut kekuatan panasnya (FRP, megawatt)
- Chart 5: **Masih menyala saat malam** (bar) — persen titik yang tertangkap satelit pada malam hari, per bulan
- Visual pendukung (di luar Chart.js): peta sebaran titik panas dengan 4 mode (titik, kepadatan/heatmap, per provinsi/choropleth, kolom 3D), kalender titik panas (calendar heatmap), dan balapan 10 provinsi teratas (bar chart race)
- Fitur interaktif: tooltip di semua chart, filter dropdown (rentang bulan, provinsi, keyakinan satelit, siang/malam), klik legend untuk menyembunyikan/menampilkan data, klik batang/kotak kalender/provinsi di peta untuk memfilter, popup detail saat titik api diklik, slider tanggal
- Animasi: animasi entrance Chart.js, count-up angka KPI dari 0, CSS fade-in dengan `@keyframes`, animasi waktu tersinkron (peta, KPI, chart, kalender dan balapan provinsi bergerak hari demi hari, kecepatan 1×/2×/4×), bar chart race provinsi

## Sumber Data
- Nama dataset: NASA FIRMS — VIIRS S-NPP 375 m Active Fire, Indonesia 2024 (104.186 deteksi mentah, 83.272 titik setelah dibersihkan)
- URL sumber: https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/2024/viirs-snpp_2024_Indonesia.csv
- Batas provinsi: 34 provinsi BAKOSURTANAL — https://github.com/ans-4175/peta-indonesia-geojson
- Peta dasar: OpenFreeMap (https://openfreemap.org), data © OpenStreetMap contributors

## Cara Jalankan di Lokal
# Jalur A (static):
Buka `index.html` langsung di browser (atau pakai Live Server di VS Code). Data sudah disimpan sebagai file JavaScript di folder `data/`, jadi tidak perlu server.

# Jalur B (server):
Tidak wajib. Kalau ingin lewat server lokal, cukup pakai Python:
```
python -m http.server 8000
# Buka http://localhost:8000
```

## Teknologi
- Chart.js 4.6.3 (visualisasi, dimuat dari CDN jsDelivr dengan cadangan lokal di `lib/`)
- MapLibre GL JS (peta interaktif)
- HTML + CSS + JavaScript
- Python, pandas dan shapely (pengolahan data, `scripts/prep_data.py`)
- Vercel (deployment)

## Anggota
Kelompok KPK (Kadang Pekerja Keras)
- Arief Bagas Nugraha (103012300114)
- Aziz Syanjaya (103012300300)
- Brian Julio Arsibald (103012300388)
- Muhammad Zainul Alif (103012300481)

---

## Informasi Tambahan

### Alur halaman
Halaman disusun sebagai cerita dengan bahasa sehari-hari supaya mudah dibaca orang awam. Setiap bagian dibuka dengan pertanyaan, lalu langsung dijawab dengan angka yang berubah otomatis mengikuti filter.
1. **Ringkasan**: judul berisi jawaban utama, 4 angka kunci, filter, dan peta besar
2. **Kapan api paling banyak muncul?** Grafik harian, grafik per bulan, kalender titik panas
3. **Di mana api paling banyak?** Balapan 10 provinsi teratas dan doughnut per pulau
4. **Seberapa besar apinya?** Ukuran api (FRP), porsi deteksi malam, penjelasan FRP
5. **Tentang data**: arti titik panas, sumber data, data yang dibuang, anggota kelompok

### Pengolahan data
- Hanya `type = 0` (api vegetasi). Gunung api, sumber panas industri, dan titik lepas pantai dibuang
- Hanya `confidence` nominal atau tinggi. Keyakinan rendah dibuang
- Provinsi ditentukan dengan spatial join (point-in-polygon) ke batas 34 provinsi
- `acq_time` dari UTC dikonversi ke WIB (+7 jam)
- Satu titik panas adalah satu deteksi panas dari satelit, bukan satu kejadian kebakaran

Untuk mengolah ulang data (misalnya tahun lain):
```
pip install pandas shapely
python scripts/prep_data.py viirs-snpp_2024_Indonesia.csv indonesia-prov.geojson data
```

### Materi kuliah yang dipakai
| Materi | Dipakai sebagai |
|---|---|
| Minggu 5, Visualisasi 3D | Peta kolom 3D |
| Minggu 6, Time Series | Grafik harian, moving average 7 hari, calendar heatmap |
| Minggu 10, Geospasial | Peta titik, heatmap kepadatan, choropleth, animasi spatio-temporal |
| Minggu 12, Interaktif | Tooltip, filter dropdown, toggle legend, klik untuk memfilter |
| Minggu 13, Animasi | Entrance Chart.js, count-up, fade-in, animasi tersinkron, bar chart race |
| Minggu 14, Web | HTML + Chart.js, deploy ke Vercel |

### Struktur folder
```
karhutla-dashboard/
├── index.html            halaman utama
├── style.css             tampilan
├── app.js                logika chart, filter, peta, kalender, balapan, animasi
├── README.md
├── data/
│   ├── hotspots.js       83.272 titik panas yang sudah dibersihkan
│   └── provinsi.js       batas 34 provinsi (disederhanakan)
├── lib/                  salinan lokal Chart.js dan MapLibre GL
├── fonts/                Geist dan Geist Mono
└── scripts/prep_data.py  skrip Python pengolah CSV mentah
```

### Deployment
Repository ini terhubung ke Vercel (project `karhutla-kpk`, preset Other, tanpa build command). Setiap push ke branch `main` otomatis ter-deploy ke https://karhutla-kpk.vercel.app.

### Desain
Gaya terang dan bercerita: kartu putih membulat, navigasi pill dengan indikator yang meluncur, dan navbar kaca. Prinsip dari skill [unslop](https://github.com/heydamir/unslop) oleh Damir Sokolovsky (CC BY 4.0) dipakai sebagai panduan: satu warna aksen oranye bara hanya untuk hal terpenting, serta font Geist dan Geist Mono.
