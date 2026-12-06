-- Logbook Muhammad Randy Karna (NIK 2012), minggu ke-3 November 2026 (17–20 Nov)
-- Sumber: Laporan Progres Sistem SDM KINRA, periode 16–20 November 2026.
-- Logbook 16 Nov yang sudah diisi sendiri tidak diubah.
-- Jalankan manual di Supabase SQL Editor. Aman dijalankan ulang (data tanggal yang sama diperbarui).

with u as (
  select id from public.profiles
  where nim_nik = '2012' and role = 'participant'
  limit 1
),
v (d, title, descr, output, obstacles) as (
  values
  (
    date '2026-11-17',
    'Refaktor Dashboard, Modul Data Karyawan, Absensi Fingerspot, Data Magang, Cuti, Lembur, E-Slip, dan Biaya SPD',
    'Merefaktor dashboard agar memakai data layer dan repository terpusat.
Membuat modul Data Karyawan dengan impor data dari XLSX.
Membuat webhook Fingerspot sehingga data mesin absensi diterima dan tercatat.
Membuat modul Absensi Magang (rekap absensi peserta) dan modul Data Magang (CRUD data peserta).
Membuat modul Cuti (pengajuan dan pengelolaan) dan modul Lembur (pengajuan dan ekspor CSV).
Membuat E-Slip Gaji (unggah dan hapus slip per pegawai) dan logika perhitungan biaya SPD mengikuti NewDashboardKinra.',
    'Dashboard terpusat, modul Data Karyawan, webhook Fingerspot, Absensi Magang, Data Magang, Cuti, Lembur, E-Slip Gaji, dan perhitungan biaya SPD selesai.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-11-18',
    'Data Live Dashboard, Verifikasi SPD Bertahap, Perjalanan Dinas, Sharing Knowledge, dan Pengaturan Tim SDM',
    'Menghubungkan kartu SPD, presensi, dan ticker KPI di dashboard ke data live dari database.
Memindahkan akses data karyawan ke server dan menghapus data contoh dari layar.
Membuat verifikasi SPD per tahap (tahap 1 Admin dan Kasubag, tahap 2 Kasubag, Kabag memantau) dengan pemeriksaan di server: larangan memproses pengajuan sendiri dan hak akses per peran.
Membuat CRUD Laporan dan Rekap Perjalanan Dinas, serta Sharing Knowledge (unggah, pratinjau, unduh, dan suka).
Membuat Pengaturan Tim SDM (tabel sdm_team_members), hapus tidak permanen dengan riwayat persetujuan, dan pembatasan serta penyamaran data pribadi karyawan.
Menyusun migrasi RLS untuk semua tabel public.',
    'Data live dashboard, verifikasi SPD bertahap, laporan dan rekap perjalanan dinas, Sharing Knowledge, Pengaturan Tim SDM, dan perlindungan data pribadi selesai. Migrasi RLS sudah dibuat.',
    'Migrasi RLS sudah dibuat tetapi belum diterapkan, menunggu uji akses per peran.'
  ),
  (
    date '2026-11-19',
    'Integrasi IAM, Skeleton Loading, Pengajuan SPD Digital, dan Modul KPI',
    'Menambahkan skeleton loading di Beranda dan halaman Absensi Karyawan serta Magang; menyembunyikan menu Cuti dan Lembur di sidebar sesuai keputusan.
Menautkan data karyawan ke IAM (skrip impor, kolom IAM dikunci dari aplikasi) dan mengambil master bagian serta jabatan dari tabel IAM.
Membuat pengajuan SPD digital oleh pemohon sendiri dengan bukti wajib per komponen biaya; notifikasi email SPD dimatikan sementara.
Merapikan Topbar dan dialog konfirmasi agar seragam, serta menyiapkan akun uji login per peran untuk development.
Membangun fondasi KPI (migrasi, aturan, operasi server), halaman Kinerja Saya dan Tinjauan berjenjang, seeder 39 indikator untuk 12 jabatan 2026, Template KPI berbasis kartu, dan Rekap KPI.',
    'Skeleton loading, integrasi IAM, pengajuan SPD digital, Topbar dan ConfirmDialog, akun uji per peran, serta modul KPI (Kinerja Saya, Tinjauan, Template, Rekap) selesai.',
    'Belum ada penyedia email sehingga notifikasi SPD hanya di dalam aplikasi. Tautan karyawan ke IAM dan pengajuan SPD digital masih perlu diuji.'
  ),
  (
    date '2026-11-20',
    'Sinkron Jabatan Template KPI dengan IAM, Eviden KPI, dan Laporan Progres Minggu ke-3',
    'Menyinkronkan jabatan pada template KPI dengan IAM: form per indikator, tinjauan, dan notifikasi.
Menambahkan eviden banyak berkas, detail jabatan, aturan penilaian, serta impor dan ekspor KPI.
Menyusun laporan progres Sistem SDM KINRA periode 16–20 November 2026 beserta daftar fitur yang belum siap dan rencana tindak lanjut.',
    'Sinkron jabatan template KPI dengan IAM, eviden dan impor-ekspor KPI, serta laporan progres minggu ke-3 (progres 80%) selesai.',
    'Tinjauan KPI dua tingkat belum bisa diuji langsung karena akun uji hanya punya satu atasan. Peran persetujuan KPI dan SPD belum dikonfirmasi.'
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

-- Cek hasil: minggu ke-3 (16–20 Nov)
select date, title, status from public.logbooks
where user_id = (select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1)
  and date between '2026-11-16' and '2026-11-20'
order by date;
