# Jejak Kekerasan

Portal pemantauan satu halaman untuk menjelajahi indikator perlindungan anak UNICEF secara global. Peta interaktif menjadi tampilan utama; panel dan grafik merangkum hasil survei yang tersedia.

## Visualisasi

- Peta dunia choropleth berdasarkan indikator terpilih dan tahun survei.
- Filter untuk kekerasan seksual sebelum usia 18, disiplin keras, dan kekerasan oleh pasangan.
- Ringkasan negara pelapor, rata-rata sederhana, dan nilai tertinggi untuk indikator aktif.
- Perbandingan perempuan dan laki-laki, tren survei disiplin keras, peringkat negara, dan perbandingan disiplin keras menurut jenis kelamin.
- Pilih negara pada peta untuk melihat nilai dan tahun surveinya.
- Inspektor negara dengan ilustrasi 100 siluet yang mengikuti persentase saat peta di-hover atau dipilih.
- Playback untuk menjelajahi tahun survei yang tersedia.

## Sumber data

- UNICEF Child Protection SDMX API:
  https://sdmx.data.unicef.org/ws/public/sdmxapi/rest/data/UNICEF,PT,1.0/all?format=sdmx-json
- Batas negara Natural Earth:
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson

Nilai peta adalah persentase hasil survei, bukan jumlah kasus. Rata-rata memberi bobot yang sama pada setiap negara pelapor dan bukan estimasi prevalensi populasi global. Mode “terbaru tiap negara” dapat mencampur tahun survei yang berbeda. Wilayah tanpa observasi tidak dianggap bernilai nol. Natural Earth hanya menyediakan geometri batas negara, bukan pengukuran indikator; beberapa negara kecil tidak memiliki padanan geometri pada skala peta yang digunakan.

Siluet pada inspektor adalah ilustrasi persentase per 100, bukan jumlah responden sebenarnya atau orang yang teridentifikasi.

## Menjalankan secara lokal

Buka `index.html` melalui Live Server di VS Code atau server statis lainnya. Koneksi internet diperlukan untuk memuat data UNICEF, batas negara, Leaflet, dan Chart.js. Node.js tidak diperlukan.

## Teknologi

- HTML, CSS, dan JavaScript
- Leaflet untuk peta interaktif
- Chart.js untuk grafik
- Vercel (deployment statis)
