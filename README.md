# Dashboard Karhutla Indonesia 2024

Dashboard interaktif titik panas kebakaran hutan dan lahan (Karhutla) di Indonesia tahun 2024.
Dibuat dengan HTML + CSS + JavaScript (Chart.js untuk grafik, MapLibre GL untuk peta), tanpa proses build.

## Isi halaman
Halaman disusun sebagai cerita dengan bahasa sehari-hari supaya mudah dibaca orang awam:
1. **Ringkasan**: judul berisi jawaban utama, 4 angka kunci, filter, dan peta besar.
2. **Kapan**: grafik harian dengan rata-rata 7 hari, grafik per bulan, dan kalender titik panas (calendar heatmap).
3. **Di mana**: balapan 10 provinsi teratas (bar chart race).
4. **Seberapa besar**: sebaran kekuatan api (FRP), porsi deteksi malam, dan penjelasan FRP.
5. **Tentang data**: arti titik panas, sumber data, data yang dibuang, dan anggota kelompok.

## Interaksi dan animasi
- **Satu pengatur waktu untuk semua tampilan.** Tombol putar di peta (atau "Putar balapan") menjalankan tanggal dari hari ke hari. Peta, angka kunci, grafik harian, grafik bulanan, kalender, dan balapan provinsi ikut bergerak bersamaan.
- **Slider tanggal** untuk lompat ke hari tertentu, dan **kecepatan 1×, 2×, 4×**.
- **Peta 4 mode**: titik (warna = kekuatan api), kepadatan (heatmap), per provinsi (choropleth), dan 3D (tinggi kolom = jumlah titik per kotak ±28 km).
- **Klik untuk memfilter**: provinsi di peta, baris balapan, batang bulan, atau kotak kalender. Klik titik api untuk melihat detailnya.
- **Filter**: rentang bulan, provinsi, keyakinan satelit, siang/malam.
- **Navbar kaca** dengan indikator yang meluncur mengikuti bagian yang sedang dibaca.

## Materi kuliah yang dipakai
| Materi | Dipakai sebagai |
|---|---|
| Minggu 5, Visualisasi 3D | Peta kolom 3D |
| Minggu 6, Time Series | Grafik harian, moving average 7 hari, calendar heatmap |
| Minggu 10, Geospasial | Peta titik, heatmap kepadatan, choropleth, animasi spatio-temporal |
| Minggu 12, Interaktif | Filter, klik untuk memfilter, tooltip, popup |
| Minggu 13, Animasi | Animasi tersinkron, bar chart race |
| Minggu 14, Web | HTML + Chart.js, deploy ke Vercel |

## Struktur folder
```
karhutla-dashboard/
├── index.html          halaman utama
├── style.css           tampilan
├── app.js              logika filter, grafik, peta, kalender, balapan, animasi
├── lib/                Chart.js & MapLibre GL (disimpan lokal)
├── fonts/              Geist dan Geist Mono
├── data/
│   ├── hotspots.json   83.272 titik panas yang sudah dibersihkan
│   └── provinsi.geojson batas 34 provinsi (disederhanakan)
└── scripts/prep_data.py skrip Python untuk mengolah CSV mentah
```

## Desain
Gaya terang dan bercerita, terinspirasi dari referensi dashboard properti (kartu putih membulat, navigasi pill hitam), navbar kaca, dan sidebar dengan indikator meluncur. Prinsip dari skill [unslop](https://github.com/heydamir/unslop) oleh Damir Sokolovsky (CC BY 4.0) tetap dipakai: satu warna aksen oranye bara hanya untuk hal terpenting, font Geist dan Geist Mono, efek kaca hanya di atas peta dan navbar.

## Data
- Sumber: NASA FIRMS, VIIRS S-NPP 375 m, Indonesia 2024
  (`https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/2024/viirs-snpp_2024_Indonesia.csv`)
- Pembersihan:
  - Hanya `type = 0` (api vegetasi). Gunung api, sumber panas industri, dan lepas pantai dibuang.
  - Hanya `confidence` nominal/tinggi. Keyakinan rendah dibuang.
  - Data mentah 104.186 baris, setelah dibersihkan tersisa 83.272 titik.
- Provinsi ditentukan dengan spatial join (point-in-polygon) ke batas 34 provinsi BAKOSURTANAL
  (https://github.com/ans-4175/peta-indonesia-geojson).
- Peta dasar: [OpenFreeMap](https://openfreemap.org) (gratis, tanpa API key), data © OpenStreetMap contributors.
- `acq_time` dari UTC dikonversi ke WIB (+7 jam).

Untuk mengolah ulang data (misalnya tahun lain):
```
pip install pandas shapely
python scripts/prep_data.py viirs-snpp_2024_Indonesia.csv indonesia-prov.geojson data
```

## Menjalankan di komputer sendiri
Halaman ini memuat file JSON, jadi tidak bisa dibuka dengan klik dua kali `index.html`. Jalankan server lokal dulu:
```
python -m http.server 8000
```
Lalu buka http://localhost:8000. Cara lain: pakai ekstensi **Live Server** di VS Code.

## Deploy ke Vercel
**Cara 1: lewat GitHub (disarankan)**
1. Upload folder `karhutla-dashboard` ke repository GitHub baru.
2. Masuk ke vercel.com, pilih **Add New → Project**, lalu import repository tadi.
3. Framework Preset: **Other**. Build command dan output directory dikosongkan.
4. Klik **Deploy**. Situs akan tersedia di `https://<nama-project>.vercel.app`.

**Cara 2: lewat terminal**
```
npm i -g vercel
cd karhutla-dashboard
vercel --prod
```

## Kelompok KPK (Kadang Pekerja Keras)
- Arief Bagas Nugraha — 103012300114
- Aziz Syanjaya — 103012300300
- Brian Julio Arsibald — 103012300388
- Muhammad Zainul Alif — 103012300481
