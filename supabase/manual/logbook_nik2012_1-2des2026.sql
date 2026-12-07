-- Logbook Muhammad Randy Karna (NIK 2012), 1–2 Desember 2026 (minggu ke-5)
-- Sumber: riwayat commit repositori Survei Stakeholder KINRA (survey-kinra) dan monev-automate.
-- Jalankan manual di Supabase SQL Editor. Aman dijalankan ulang (data tanggal yang sama diperbarui).

with u as (
  select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1
),
v (d, title, descr, output, obstacles) as (
  values
  (
    date '2026-12-01',
    'Survei Kepuasan Stakeholder KINRA: Formulir, Jadwal Periode, dan Laporan; Bot Monev',
    'Survei Stakeholder: menambah opsi "Lainnya" yang bisa diketik pada pertanyaan lama dan frekuensi interaksi.
Survei Stakeholder: menyembunyikan nama dimensi di formulir stakeholder, judul formulir 2 baris di HP, dan tabel skala penilaian.
Survei Stakeholder: fitur edit jadwal periode; formulir tanpa label periode dan pengantar, judul rata tengah.
Survei Stakeholder: beranda dan /mulai langsung ke halaman login, judul formulir 2 mode, serta tanda tangan laporan (Mengetahui) sejajar di tampilan dan ekspor PDF.
Menyiapkan panduan audit keamanan (pencarian celah dan skrip validasi) untuk pengecekan aplikasi.
Monev-automate: menambah catatan teks hybrid opsional pada bot setelah mengambil data commit GitHub.',
    'Formulir survei stakeholder lebih ringkas dan ramah HP, jadwal periode bisa diubah, tanda tangan laporan rapi di PDF, dan bot monev mendukung catatan teks tambahan.',
    'Tidak ada kendala berarti.'
  ),
  (
    date '2026-12-02',
    'Survei Kepuasan Stakeholder KINRA: Tautan Umum, Filter Laporan, dan Penyempurnaan Kuesioner',
    'Membuat tautan umum singkat per tahun untuk survei stakeholder (/stakeholder-<tahun>).
Laporan: blok Mengetahui sejajar dengan Disusun oleh dan tanggal di atas, penyusun default Kabag Sekretariat Perusahaan, Hukum & TJSP, serta garis nama di PDF.
Laporan: filter opsional per kategori, nilai, dan instansi; periode yang ditutup tidak lagi punya tautan umum.
Kuesioner: istilah "pernyataan" diganti "poin evaluasi" dan pertanyaan stakeholder dikunci.
Merapikan jarak vertikal bagian tanda tangan di tampilan laporan dan ekspor PDF.',
    'Tautan umum survei per tahun, filter laporan per kategori/nilai/instansi, istilah poin evaluasi, dan tata letak tanda tangan laporan selesai.',
    'Tidak ada kendala berarti.'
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

-- Cek hasil: minggu ke-5 harus 5 baris (30 Nov, 1, 2, 3, 4 Des)
select date, title from public.logbooks
where user_id = (select id from public.profiles where nim_nik = '2012' and role = 'participant' limit 1)
  and date between '2026-11-30' and '2026-12-04'
order by date;
