-- Logbook Muhammad Randy Karna (NIK 2012), 23–27 November 2026
-- Sumber: Laporan Progres SDM KINRA minggu 23–27 Nov 2026.
-- Jalankan manual di Supabase SQL Editor. Aman dijalankan ulang (data tanggal yang sama diperbarui).

with u as (
  select id from public.profiles
  where nim_nik = '2012' and role = 'participant'
  limit 1
),
v (d, title, descr, output, obstacles) as (
  values
  (
    date '2026-11-23',
    'Beranda Pribadi, Mesin Absensi Lama, Evaluasi PKWT 4 Tahap, Rekap KPI, dan Login IAM',
    'Mengembangkan beranda pribadi agar setiap pegawai melihat ringkasan datanya sendiri.
Menyambungkan data dari mesin absensi lama agar ikut diterima sistem.
Membangun alur evaluasi kontrak PKWT 4 tahap sampai keputusan perpanjangan.
Menyusun rekap KPI per bagian dan jabatan, ringkasan tahap, dan rekap kepatuhan.
Mengaktifkan login pegawai memakai akun IAM.',
    'Beranda pribadi, integrasi mesin absensi lama, alur evaluasi PKWT 4 tahap, rekap KPI, dan login IAM selesai.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-11-24',
    'Sertifikasi & Riwayat Jabatan Karyawan, Presensi Saya, Master Perjanjian Kontrak, dan E-Slip Gaji',
    'Membuat tab Sertifikasi dengan unggah banyak foto serta pratinjau gambar dan PDF.
Memperbaiki penyimpanan data karyawan: data yang benar tetap tersimpan walau ada isian salah, draft tersimpan otomatis.
Membuat menu Riwayat Jabatan (garis waktu per pegawai) beserta validasi lampiran SK, SK ganda, jabatan sama, dan tanggal mundur.
Membuat halaman Presensi Saya (kalender, jam masuk/pulang, grafik harian) dan PIN mesin absensi otomatis dari NIK SAP.
Membuat menu Master Perjanjian Kontrak dan menghubungkan kontrak PKWT karyawan ke master kontrak.
Menyesuaikan ekspor Excel rekap KPI ke format Draft KPI.
Merapikan E-Slip Gaji Saya, kolom verifikasi SPD, dan integrasi buka aplikasi dari OneSeiMangkei.',
    'Tab Sertifikasi, menu Riwayat Jabatan, Presensi Saya, Master Perjanjian Kontrak, ekspor Excel KPI, E-Slip Gaji Saya, verifikasi SPD, dan integrasi OneSeiMangkei selesai.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-11-25',
    'Master Data Karyawan, Profil Saya, Form Data Magang, Penilaian PKWT, dan Template KPI',
    'Membuat master data karyawan yang bisa diubah oleh SDM dan memperbarui template impor Excel.
Mengambil data Profil Saya langsung dari data pegawai; data organisasi tidak bisa diubah sendiri.
Memperbaiki impor riwayat jabatan (bisa pakai nama pegawai dan jabatan lama).
Membagi form Data Magang menjadi 3 tab; nama ayah dan ibu tidak wajib.
Membuat nomor perjanjian PKWT otomatis, daftar kontrak berjalan, master indikator penilaian (maks. 12 butir, total 100 poin), form penilaian Kabag, dan dashboard pribadi PKWT.
Menampilkan Template KPI sebagai kartu per jabatan.',
    'Master data karyawan, Profil Saya, Form Data Magang 3 tab, penilaian dan dashboard PKWT, serta Template KPI per jabatan selesai.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-11-26',
    'Susunan Tab Karyawan, Tinjauan & Kinerja Saya KPI, Biaya SPD USD/IDR, dan Activity Log',
    'Memindahkan Hubungan Kerja ke tab Pendidikan & Kontrak sesuai hasil rapat.
Membuat Tinjauan Kinerja: antrean revisi, lihat eviden langsung, grafik target vs realisasi, dan riwayat penilaian.
Memperbaiki Kinerja Saya: status tahap dan nama penilai tampil, isian tidak hilang saat unggah eviden; menu Tinjauan disembunyikan bagi staf yang tidak menilai.
Mendukung biaya SPD dalam USD/IDR dengan kurs otomatis, pesan kesalahan per kolom, dan bukti lampiran tanpa pindah halaman.
Membuat menu Activity Log dan Monitoring Sesi untuk IT, lonceng notifikasi baru, dan memperbarui Panduan.',
    'Tinjauan Kinerja, Kinerja Saya, biaya SPD USD/IDR, Activity Log, dan pembaruan tampilan umum selesai.',
    'Beberapa hasil belum sesuai poin rapat (misalnya susunan tab Pendidikan & Kontrak), sehingga revisi dikerjakan berurutan per modul dan dicek ulang.'
  ),
  (
    date '2026-11-27',
    'Tampilan Beranda dan Penyusunan Laporan Progres Minggu ke-4',
    'Merapikan tabel aktivitas pengajuan di beranda.
Membuat halaman "tidak ditemukan" baru dengan ikon animasi.
Menyusun laporan progres Sistem SDM KINRA minggu 23–27 November 2026 dan breakdown 21 task revisi hasil rapat untuk minggu berikutnya.',
    'Tampilan beranda dirapikan, halaman tidak ditemukan baru, dan laporan progres minggu ke-4 (progres 85%) selesai disusun.',
    'Layanan notifikasi email dan WhatsApp belum tersedia, jadi notifikasi masih di dalam aplikasi.'
  )
)
insert into public.logbooks
  (user_id, date, start_time, end_time, duration_minutes, title, category,
   raw_description, final_description, output, obstacles, work_location, status)
select u.id, v.d, '08:00', '16:00', 480, v.title, 'tugas',
       v.descr, v.descr, v.output, v.obstacles, 'kantor', 'approved'
from u cross join v
on conflict (user_id, date) do update set
  title = excluded.title,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  duration_minutes = excluded.duration_minutes,
  raw_description = excluded.raw_description,
  final_description = excluded.final_description,
  output = excluded.output,
  obstacles = excluded.obstacles,
  work_location = excluded.work_location,
  status = excluded.status,
  updated_at = now();

-- Cek hasil: harus 5 baris
select date, title from public.logbooks
where user_id = (select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1)
  and date between '2026-11-23' and '2026-11-27'
order by date;
