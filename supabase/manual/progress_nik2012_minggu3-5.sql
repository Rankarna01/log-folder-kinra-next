-- Muhammad Randy Karna (NIK 2012)
-- 1) Logbook minggu ke-5 (30 Nov – 4 Des 2026), disusun dari riwayat commit repositori
--    SDM KINRA dan Timesheet MagangHub. Logbook 1–2 Des (Survei Stakeholder) ada di file
--    logbook_nik2012_1-2des2026.sql.
-- 2) Progres per minggu (blok "S.d saat ini", Progress/Timeline, Update sd Saat Ini, PICA,
--    Next Actions) untuk minggu ke-3 (16 Nov), ke-4 (23 Nov), dan ke-5 (30 Nov).
--
-- Syarat: migrasi 20261206000000_report_weekly_progress.sql sudah dijalankan.
-- Jalankan di Supabase SQL Editor. Aman dijalankan ulang (data yang sama diperbarui).

-- =====================================================================
-- 1) LOGBOOK MINGGU KE-5
-- =====================================================================
with u as (
  select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1
),
v (d, title, descr, output, obstacles) as (
  values
  (
    date '2026-11-30',
    'Data Kepegawaian (Pendidikan & Sertifikasi, Kesehatan MCU, Riwayat Jabatan) dan Fitur Laporan Timesheet',
    'SDM KINRA: membuat kartu info karyawan baru, menggabungkan tab Pendidikan & Sertifikasi, menambah tab Kesehatan (MCU), dan membuka menu Riwayat Jabatan untuk semua pegawai.
Timesheet MagangHub: memperbaiki ekspor dan format cetak PDF agar baris tidak terpotong antar halaman.
Timesheet MagangHub: menambah unduhan laporan logbook dalam format Word.
Timesheet MagangHub: membuat halaman Review Logbook mentor berbentuk kartu per anak magang dengan pratinjau laporan sesuai template.
Timesheet MagangHub: memperbaiki penomoran minggu dan pengingat pengisian logbook mulai minggu ke-3 November.',
    'Tab Pendidikan & Sertifikasi, tab Kesehatan (MCU), dan Riwayat Jabatan di SDM KINRA selesai. Timesheet: PDF rapi, unduh Word, review mentor per anak magang, dan pengingat mingguan selesai.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-12-03',
    'Cetak CV Pegawai, Pengingat PKWT, Notifikasi E-Slip, Filter Magang, dan Absensi Outsourcing',
    'Membuat fitur konversi dan cetak CV per akun di Detail Karyawan dan Profil Saya, termasuk pratinjau dan kop dengan logo KINRA.
Monitoring PKWT: menambah pengingat EWS H-30, H-21, dan H-7 ke tiga pihak, unggah evidence penilaian Kabag, dan helper WhatsApp (nonaktif bawaan).
E-Slip Gaji dan SPD: menyiapkan helper notifikasi Email dan WhatsApp (nonaktif bawaan) serta memperbaiki modal SPD yang terbuka sendiri saat halaman dimuat ulang.
Data Magang dan Absensi: menambah filter riwayat tahun magang dan modul absensi Cleaning Service / Outsourcing dengan panel filter yang seragam.
Merapikan footer tombol Detail Karyawan agar selalu terlihat tanpa scroll.',
    'Cetak CV per pegawai, pengingat EWS dan evidence PKWT, helper notifikasi E-Slip, filter tahun magang, dan absensi Cleaning Service / Outsourcing selesai.',
    'Notifikasi Email dan WhatsApp disiapkan tetapi masih nonaktif karena penyedia layanan belum ditetapkan.'
  ),
  (
    date '2026-12-04',
    'Struktur Organisasi, Profil Jabatan, Assessment Kompetensi, Learning Journey, Talent 9-Box, Pelatihan, dan Sharing Knowledge',
    'Organisasi: Struktur Organisasi dari IAM berupa bagan pohon (zoom, layar penuh), upload dokumen SDM per jabatan, menu Profil Jabatan & Kamus Kompetensi, dan Assessment Kompetensi (periode, penilaian diri, atasan, gap).
Pengembangan: usulan TNA dari gap kompetensi, Learning Journey 10-20-70 dengan komposisi belajar yang lebih informatif, dan master Pengaturan Learning Journey untuk Admin/Kabag SDM.
Talenta: menu Talent 9-Box, profil talenta, dan kalibrasi SDM (termasuk disiplin absensi).
Pelatihan: modul TNA, upload form audit ISO SDM, evaluasi dampak 3 bulan oleh atasan, pratinjau berkas, serta pemisahan menu TNA, Evaluasi, dan Audit ISO.
Sharing Knowledge: dipisah menjadi modul mandiri dengan daftar nama pembaca dan penyuka.
Perbaikan: Activity Log kompatibel dengan mode dev lokal, posisi scroll dan logo sidebar, serta persiapan konfigurasi AI KIRA (LLM belum aktif).',
    'Struktur Organisasi, Profil Jabatan & Kamus Kompetensi, Assessment Kompetensi, Learning Journey, Talent 9-Box, modul Pelatihan, dan Sharing Knowledge mandiri selesai dikerjakan.',
    'Fitur baru (Assessment, Learning Journey, Talent 9-Box, Pelatihan) masih perlu diuji per peran bersama Tim SDM. AI KIRA baru tahap persiapan, LLM belum aktif.'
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

-- =====================================================================
-- 2) PROGRES PER MINGGU (blok progres laporan)
--    Warna sel: mid = target, dark = selesai, light = on-going, warn = tertunda.
-- =====================================================================
with u as (
  select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1
),
w (week_start, progress, sections) as (
  values
  -- ---------------- Minggu ke-3: 16–20 November 2026 ----------------
  (
    date '2026-11-16',
    $json${
      "percent": 80,
      "percentLabel": "S.d saat ini",
      "rows": [
        {"name": "1. Dashboard dan Beranda", "status": "done", "target": ["none","none","mid","none"], "real": ["none","none","dark","none"]},
        {"name": "2. Data Karyawan dan integrasi IAM", "status": "ongoing", "target": ["none","none","mid","none"], "real": ["none","none","light","none"]},
        {"name": "3. Absensi Karyawan, Absensi Magang, dan Fingerspot", "status": "done", "target": ["none","none","mid","none"], "real": ["none","none","dark","none"]},
        {"name": "4. Data Magang, Cuti, dan Lembur", "status": "done", "target": ["none","none","mid","none"], "real": ["none","none","dark","none"]},
        {"name": "5. E-Slip Gaji, Perhitungan SPD, dan Verifikasi SPD", "status": "ongoing", "target": ["none","none","mid","none"], "real": ["none","none","light","none"]},
        {"name": "6. Laporan Perjalanan, Rekap Perjalanan, dan Sharing Knowledge", "status": "done", "target": ["none","none","mid","none"], "real": ["none","none","dark","none"]},
        {"name": "7. Pengaturan Tim SDM dan Keamanan", "status": "delayed", "target": ["none","none","mid","none"], "real": ["none","none","warn","none"]},
        {"name": "8. KPI: Kinerja Saya, Tinjauan, Template, dan Rekap", "status": "ongoing", "target": ["none","none","mid","none"], "real": ["none","none","light","none"]},
        {"name": "9. UI, Akun Uji Login, dan Skeleton", "status": "done", "target": ["none","none","mid","none"], "real": ["none","none","dark","none"]}
      ]
    }$json$::jsonb,
    $json$[
      {"title": "Update sd Saat Ini", "bullets": [
        "Dashboard, data karyawan dengan IAM, absensi, magang, cuti, lembur, E-Slip, SPD digital, perjalanan dinas, sharing knowledge, pengaturan tim, dan KPI sudah dikerjakan di repositori.",
        "Pengajuan SPD digital oleh pemohon sendiri dengan bukti wajib per komponen biaya dan riwayat persetujuan.",
        "KPI memiliki Kinerja Saya, Tinjauan, Template (kartu, edit per indikator, ubah dan hapus jabatan), dan Rekap.",
        "Skeleton loading sudah dipasang di seluruh menu yang memuat data dari server.",
        "Akun uji per peran hanya untuk development dan tidak dipakai di produksi."
      ]},
      {"title": "PICA", "bullets": [
        "Problem Identification (PI): Belum ada penyedia email sehingga notifikasi hanya di dalam aplikasi. Migrasi RLS sudah dibuat tetapi belum diterapkan. Peran persetujuan KPI dan SPD belum dikonfirmasi.",
        "Corrective Action (CA): Uji tinjauan KPI dua tingkat dan cek visual Tinjauan Kinerja serta Pengaturan Tim di browser."
      ]},
      {"title": "Next Actions", "bullets": [
        "Menetapkan penyedia email dan mengaktifkan notifikasi email.",
        "Menerapkan migrasi RLS setelah uji akses per peran.",
        "Mengonfirmasi peran persetujuan KPI dan SPD, lalu merilis ke produksi."
      ]}
    ]$json$::jsonb
  ),
  -- ---------------- Minggu ke-4: 23–27 November 2026 ----------------
  (
    date '2026-11-23',
    $json${
      "percent": 85,
      "percentLabel": "S.d saat ini",
      "rows": [
        {"name": "1. Data Karyawan, Riwayat Jabatan, dan Profil Saya", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]},
        {"name": "2. Absensi dan Data Magang", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]},
        {"name": "3. Perjanjian Kontrak dan Monitoring PKWT", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]},
        {"name": "4. KPI: Kinerja Saya, Tinjauan, Template, dan Rekap", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]},
        {"name": "5. E-Slip Gaji dan Perjalanan Dinas (SPD)", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]},
        {"name": "6. Beranda, Pengaturan, dan Tampilan Umum", "status": "done", "target": ["none","none","none","mid"], "real": ["none","none","none","dark"]}
      ]
    }$json$::jsonb,
    $json$[
      {"title": "Update sd Saat Ini", "bullets": [
        "Menu baru: Riwayat Jabatan, Master Perjanjian Kontrak, Presensi Saya, dan Activity Log.",
        "Monitoring PKWT lengkap dari penilaian Kabag sampai keputusan perpanjangan.",
        "KPI: rekap per bagian dan jabatan, antrean revisi, dan ekspor Excel format Draft KPI.",
        "Data Karyawan: sertifikasi, riwayat jabatan, dan Profil Saya dari data pegawai.",
        "SPD mendukung biaya USD/IDR, E-Slip Gaji tampil lebih ringkas."
      ]},
      {"title": "PICA", "bullets": [
        "Problem Identification (PI): Beberapa hasil belum sesuai poin rapat, misalnya susunan tab Pendidikan & Kontrak. Layanan notifikasi email dan WhatsApp belum tersedia.",
        "Corrective Action (CA): Revisi hasil rapat dikerjakan berurutan per modul dan dicek ulang sebelum ditandai selesai."
      ]},
      {"title": "Next Actions", "bullets": [
        "Data Kepegawaian: gabung Pendidikan & Sertifikasi, tab Kesehatan (MCU), cetak CV.",
        "Monitoring PKWT: pengingat evaluasi, unggah evidence penilaian, notifikasi WhatsApp.",
        "KPI: pemisahan peran input, periode triwulan, kunci KPI, dan ekspor Word.",
        "Sharing Knowledge jadi modul sendiri, menu Pelatihan (TNA & evaluasi)."
      ]}
    ]$json$::jsonb
  ),
  -- ---------------- Minggu ke-5: 30 November – 4 Desember 2026 ----------------
  -- Timeline hanya 4 kolom; minggu ini dicatat di kolom 1 (minggu pertama Desember).
  (
    date '2026-11-30',
    $json${
      "percent": 90,
      "percentLabel": "S.d saat ini (30 Nov – 4 Des)",
      "rows": [
        {"name": "1. Data Kepegawaian: Pendidikan & Sertifikasi, Kesehatan (MCU), Riwayat Jabatan, Cetak CV", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]},
        {"name": "2. Monitoring PKWT: Pengingat EWS, Evidence Penilaian, Notifikasi WhatsApp", "status": "ongoing", "target": ["mid","none","none","none"], "real": ["light","none","none","none"]},
        {"name": "3. Data Magang & Absensi: Filter Tahun Magang, Absensi Cleaning Service / Outsourcing", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]},
        {"name": "4. E-Slip Gaji & SPD: Notifikasi Email/WhatsApp, Perbaikan Modal SPD", "status": "ongoing", "target": ["mid","none","none","none"], "real": ["light","none","none","none"]},
        {"name": "5. Sharing Knowledge Modul Mandiri", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]},
        {"name": "6. Pelatihan: TNA, Audit ISO, Evaluasi Dampak 3 Bulan", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]},
        {"name": "7. Organisasi & Talenta: Struktur Organisasi, Profil Jabatan, Assessment, Learning Journey, Talent 9-Box", "status": "ongoing", "target": ["mid","none","none","none"], "real": ["light","none","none","none"]},
        {"name": "8. KPI: Pemisahan Peran Input, Periode Triwulan, Kunci KPI, Ekspor Word", "status": "delayed", "target": ["mid","none","none","none"], "real": ["warn","none","none","none"]},
        {"name": "9. Timesheet MagangHub: Unduh Word, Review Mentor per Anak Magang, Progres per Minggu", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]},
        {"name": "10. Survei Kepuasan Stakeholder KINRA: Formulir, Tautan Umum, dan Laporan", "status": "done", "target": ["mid","none","none","none"], "real": ["dark","none","none","none"]}
      ]
    }$json$::jsonb,
    $json$[
      {"title": "Update sd Saat Ini", "bullets": [
        "Data Kepegawaian: tab Pendidikan & Sertifikasi digabung, tab Kesehatan (MCU), Riwayat Jabatan untuk semua pegawai, serta konversi dan cetak CV per akun.",
        "Monitoring PKWT: pengingat EWS H-30, H-21, dan H-7 ke tiga pihak dan unggah evidence penilaian Kabag.",
        "Data Magang & Absensi: filter riwayat tahun magang dan modul absensi Cleaning Service / Outsourcing.",
        "Modul baru: Struktur Organisasi dari IAM, Profil Jabatan & Kamus Kompetensi, Assessment Kompetensi, Learning Journey 10-20-70, Talent 9-Box, dan Pelatihan (TNA, Audit ISO, evaluasi 3 bulan).",
        "Sharing Knowledge menjadi modul mandiri dengan daftar nama pembaca dan penyuka.",
        "Timesheet MagangHub: unduh laporan Word, review mentor per anak magang, dan isian progres per minggu.",
        "Survei Kepuasan Stakeholder KINRA: formulir ramah HP, edit jadwal periode, tautan umum per tahun, filter laporan, dan tanda tangan laporan rapi di PDF."
      ]},
      {"title": "PICA", "bullets": [
        "Problem Identification (PI): Notifikasi Email dan WhatsApp (PKWT, E-Slip) masih nonaktif karena penyedia belum ditetapkan. Task KPI (pemisahan peran input, periode triwulan, kunci KPI, ekspor Word) belum dikerjakan. Fitur Assessment, Learning Journey, dan Talent 9-Box belum diuji per peran.",
        "Corrective Action (CA): Helper notifikasi disiapkan dalam keadaan nonaktif agar tinggal diaktifkan. Task KPI diprioritaskan minggu berikutnya, dan fitur baru diuji bersama Tim SDM per peran."
      ]},
      {"title": "Next Actions", "bullets": [
        "KPI: pemisahan peran input (SDM isi indikator dan bobot, pengguna isi target, realisasi, evidence), periode triwulan, kunci KPI, dan ekspor Word.",
        "Menetapkan penyedia Email dan WhatsApp, lalu mengaktifkan notifikasi PKWT dan E-Slip Gaji.",
        "Uji alur Pelatihan, Assessment Kompetensi, Learning Journey, dan Talent 9-Box bersama Tim SDM.",
        "Mengaktifkan AI KIRA setelah layanan LLM disetujui."
      ]}
    ]$json$::jsonb
  )
)
insert into public.report_weekly_progress (user_id, week_start, progress, sections, updated_at)
select u.id, w.week_start, w.progress, w.sections, now()
from u cross join w
on conflict (user_id, week_start) do update set
  progress = excluded.progress,
  sections = excluded.sections,
  updated_at = now();

-- =====================================================================
-- Cek hasil
-- =====================================================================
select date, title from public.logbooks
where user_id = (select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1)
  and date between '2026-11-30' and '2026-12-04'
order by date;

select week_start, progress->>'percent' as persen, jsonb_array_length(progress->'rows') as aktivitas
from public.report_weekly_progress
where user_id = (select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1)
order by week_start;
