'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { Logbook, Profile } from '@/types/database';
import {
  CELL_OPTIONS,
  STATUS_OPTIONS,
  WEEKS,
  type ColumnKey,
  type IdentitySource,
  type TemplateConfig,
} from '@/lib/reports/template';

// Ekspor laporan logbook ke Word (.docx) dengan susunan yang sama seperti lembar cetak:
// kop, header, blok progres, tabel logbook, ringkasan & kendala, tanda tangan, dan footer status.

const NAMES_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const STATUS_LABEL: Record<Logbook['status'], string> = {
  draft: 'Draf',
  submitted: 'Menunggu review',
  approved: 'Disetujui',
  rejected: 'Perlu revisi',
};

const GREY = '7F7F7F';
const GREEN = '2F6B36';
const TITLE_GREEN = '2E7D32';
const BORDER = 'BBBBBB';
const FONT = 'Arial';
const SIZE = 17; // 8,5 pt (satuan setengah poin)

const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const fmtLong = (iso: string) => {
  const d = parseIso(iso);
  return `${d.getDate()} ${NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
};
const hex = (c: string) => c.replace('#', '').toUpperCase();

const thin = { style: BorderStyle.SINGLE, size: 4, color: BORDER };
const allBorders = { top: thin, bottom: thin, left: thin, right: thin };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };

type CellOpts = {
  bold?: boolean;
  color?: string;
  fill?: string;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  width?: number; // persen
  span?: number;
  rowSpan?: number;
  size?: number;
  borders?: boolean;
};

function runs(text: string, opts: CellOpts = {}) {
  // Baris baru di teks menjadi paragraf terpisah agar Word tidak menumpuknya
  return text.split('\n').map(
    (line) =>
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [new TextRun({ text: line, bold: opts.bold, color: opts.color, size: opts.size ?? SIZE, font: FONT })],
      })
  );
}

function cell(content: string | Paragraph[], opts: CellOpts = {}) {
  return new TableCell({
    children: typeof content === 'string' ? runs(content, opts) : content,
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: opts.span,
    rowSpan: opts.rowSpan,
    verticalAlign: VerticalAlign.CENTER,
    shading: opts.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    borders: opts.borders === false ? noBorders : allBorders,
  });
}

function table(rows: TableRow[], widthsPct?: number[], borders = true) {
  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    columnWidths: widthsPct ? widthsPct.map((p) => Math.round((p / 100) * 15000)) : undefined,
    borders: borders ? undefined : noBorders,
  });
}

const gap = (after = 160) => new Paragraph({ spacing: { before: 0, after }, children: [] });

function sectionTitle(text: string) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: GREEN },
    spacing: { before: 60, after: 60 },
    children: [new TextRun({ text, bold: true, color: 'FFFFFF', size: SIZE + 2, font: FONT })],
  });
}

function bullets(items: string[]) {
  const list = items.filter((i) => i.trim());
  if (list.length === 0) return runs('–');
  return list.map(
    (t) =>
      new Paragraph({
        bullet: { level: 0 },
        spacing: { before: 0, after: 40 },
        children: [new TextRun({ text: t, size: SIZE, font: FONT })],
      })
  );
}

async function loadImage(url: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const data = await blob.arrayBuffer();
    return { data, w: bmp.width, h: bmp.height };
  } catch {
    return null;
  }
}

function logo(img: { data: ArrayBuffer; w: number; h: number } | null, height: number, align: (typeof AlignmentType)[keyof typeof AlignmentType]) {
  if (!img) return [new Paragraph({ children: [] })];
  const width = Math.round((img.w / img.h) * height);
  return [
    new Paragraph({
      alignment: align,
      children: [new ImageRun({ type: 'png', data: img.data, transformation: { width, height } })],
    }),
  ];
}

function headerValue(source: IdentitySource | undefined, value: string, profile: Profile | null, periodText: string, kindText: string) {
  switch (source) {
    case 'name':
      return profile?.name || '–';
    case 'division':
      return profile?.division || '–';
    case 'position':
      return profile?.position || '–';
    case 'mentor':
      return profile?.mentor_name || '–';
    case 'period':
      return periodText;
    case 'kind':
      return kindText;
    default:
      return value || '–';
  }
}

function logCell(l: Logbook, key: ColumnKey, origin: string): string | Paragraph[] {
  switch (key) {
    case 'date': {
      const d = parseIso(l.date);
      return `${d.getDate()} ${NAMES_ID[d.getMonth()].slice(0, 3)}`;
    }
    case 'time':
      return `${l.start_time.slice(0, 5)}–${l.end_time.slice(0, 5)}`;
    case 'title':
      return l.title;
    case 'description':
      return l.final_description;
    case 'output':
      return l.output || '–';
    case 'location':
      return l.work_location === 'lapangan' ? 'Lapangan' : 'Kantor';
    case 'duration':
      return l.duration_minutes ? `${(l.duration_minutes / 60).toFixed(1)} jam` : '–';
    case 'status':
      return STATUS_LABEL[l.status];
    case 'attachments': {
      const n = l.attachments?.length ?? 0;
      if (n === 0 || !origin) return String(n);
      return [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(n), size: SIZE, font: FONT })] }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ExternalHyperlink({
              link: `${origin}/logbook/${l.id}#bukti`,
              children: [new TextRun({ text: 'Buka bukti', style: 'Hyperlink', size: SIZE - 2, font: FONT })],
            }),
          ],
        }),
      ];
    }
    case 'obstacles':
      return l.obstacles || '–';
    case 'review_notes':
      return l.review_notes || '–';
  }
}

const CENTER: ColumnKey[] = ['date', 'time', 'duration', 'location', 'status', 'attachments'];

export type WordExportInput = {
  config: TemplateConfig;
  profile: Profile | null;
  logs: Logbook[];
  daysCount: number;
  periodText: string;
  kindText: string;
  filename: string;
};

export async function exportReportToWord({ config, profile, logs, daysCount, periodText, kindText, filename }: WordExportInput) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const [dana, kinra] = await Promise.all([
    loadImage('/images/logo/danantara-logo.png'),
    loadImage('/images/logo/kinra-logo.png'),
  ]);

  const body: (Paragraph | Table)[] = [];

  // Kop
  body.push(
    table(
      [
        new TableRow({
          children: [
            cell(logo(dana, 34, AlignmentType.LEFT), { width: 22, borders: false }),
            cell(runs(config.title, { bold: true, color: TITLE_GREEN, size: 30, align: AlignmentType.CENTER }), { width: 56, borders: false }),
            cell(logo(kinra, 42, AlignmentType.RIGHT), { width: 22, borders: false }),
          ],
        }),
      ],
      [22, 56, 22],
      false
    ),
    gap(120)
  );

  // Header (dua pasang label-nilai per baris)
  const headerRows: TableRow[] = [];
  for (let i = 0; i < config.header.length; i += 2) {
    const pair = [config.header[i], config.header[i + 1]];
    headerRows.push(
      new TableRow({
        children: pair.flatMap((h) =>
          h
            ? [
                cell(h.label, { bold: true, color: 'FFFFFF', fill: GREY, width: 13 }),
                cell(headerValue(h.source, h.value, profile, periodText, kindText), { width: 37 }),
              ]
            : [cell('', { span: 2, width: 50 })]
        ),
      })
    );
  }
  if (headerRows.length) body.push(table(headerRows, [13, 37, 13, 37]), gap());

  // Blok progres
  if (config.progress.enabled) {
    const pct = Math.min(100, Math.max(0, config.progress.percent));
    body.push(
      table(
        [
          new TableRow({
            children: [
              cell(config.progress.percentLabel || 'S.d saat ini', { bold: true, color: 'FFFFFF', fill: GREY, width: 15 }),
              cell(`${pct}%`, { bold: true, color: TITLE_GREEN, fill: 'E5F2E5', width: 85, align: AlignmentType.CENTER }),
            ],
          }),
        ],
        [15, 85]
      ),
      gap(80)
    );

    const statusOf = (k: string) => STATUS_OPTIONS.find((o) => o.key === k);
    const fillOf = (c: string) => hex(CELL_OPTIONS.find((o) => o.key === c)?.color ?? '#FFFFFF');
    const weekCols = Array.from({ length: WEEKS }, (_, i) => i);
    const progressRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          cell('Progress', { bold: true, color: 'FFFFFF', fill: GREY, rowSpan: 2, align: AlignmentType.CENTER }),
          cell('Status', { bold: true, color: 'FFFFFF', fill: GREY, rowSpan: 2, align: AlignmentType.CENTER }),
          cell('Timeline', { bold: true, color: 'FFFFFF', fill: GREY, span: WEEKS + 1, align: AlignmentType.CENTER }),
        ],
      }),
      new TableRow({
        tableHeader: true,
        children: [
          cell('Minggu', { bold: true, color: 'FFFFFF', fill: GREY, align: AlignmentType.CENTER }),
          ...weekCols.map((w) => cell(String(w + 1), { bold: true, color: 'FFFFFF', fill: GREY, align: AlignmentType.CENTER })),
        ],
      }),
    ];
    config.progress.rows.forEach((r) => {
      const st = statusOf(r.status);
      progressRows.push(
        new TableRow({
          children: [
            cell(r.name, { bold: true, rowSpan: 2 }),
            cell(
              [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: '●', color: hex(st?.color ?? '#9CA3AF'), size: 26, font: FONT }),
                    new TextRun({ text: `  ${st?.name ?? ''}`, size: SIZE - 2, font: FONT }),
                  ],
                }),
              ],
              { rowSpan: 2 }
            ),
            cell('Target', { align: AlignmentType.CENTER }),
            ...weekCols.map((w) => cell('', { fill: fillOf(r.target[w] ?? 'none') })),
          ],
        }),
        new TableRow({
          children: [
            cell('Real', { align: AlignmentType.CENTER }),
            ...weekCols.map((w) => cell('', { fill: fillOf(r.real[w] ?? 'none') })),
          ],
        })
      );
    });
    body.push(table(progressRows, [40, 16, 12, ...weekCols.map(() => 32 / WEEKS)]), gap(100));

    // Bagian teks (Update, PICA, Next Actions) berdampingan
    if (config.sections.length) {
      const w = 100 / config.sections.length;
      body.push(
        table(
          [
            new TableRow({
              children: config.sections.map((sec) => cell([sectionTitle(sec.title), ...bullets(sec.bullets)], { width: w, borders: false })),
            }),
          ],
          config.sections.map(() => w),
          false
        ),
        gap()
      );
    }
  }

  // Tabel logbook
  const cols = config.columns.filter((c) => c.visible);
  const total = cols.reduce((a, c) => a + (c.width || 1), 0) || 1;
  const widths = [4, ...cols.map((c) => ((c.width || 1) / total) * 96)];
  if (logs.length === 0) {
    body.push(...runs('Belum ada logbook pada periode ini.', { align: AlignmentType.CENTER, color: '666666' }), gap());
  } else {
    body.push(
      table(
        [
          new TableRow({
            tableHeader: true,
            children: [
              cell('No', { bold: true, color: 'FFFFFF', fill: GREY, align: AlignmentType.CENTER }),
              ...cols.map((c) => cell(c.label, { bold: true, color: 'FFFFFF', fill: GREY, align: AlignmentType.CENTER })),
            ],
          }),
          ...logs.map(
            (l, i) =>
              new TableRow({
                cantSplit: true,
                children: [
                  cell(String(i + 1), { align: AlignmentType.CENTER }),
                  ...cols.map((c) => {
                    const v = logCell(l, c.key, origin);
                    const align = CENTER.includes(c.key) ? AlignmentType.CENTER : AlignmentType.LEFT;
                    return typeof v === 'string' ? cell(v, { align, bold: c.key === 'title' }) : cell(v);
                  }),
                ],
              })
          ),
        ],
        widths
      ),
      gap()
    );
  }

  // Ringkasan & Kendala (dua kolom)
  const count = (s: Logbook['status']) => logs.filter((l) => l.status === s).length;
  const minutes = logs.reduce((a, l) => a + (l.duration_minutes || 0), 0);
  const summary = [
    `Hari tercatat: ${logs.length}${daysCount ? ` dari ${daysCount} hari` : ''}`,
    `Disetujui: ${count('approved')}, menunggu review: ${count('submitted')}, perlu revisi: ${count('rejected')}`,
    `Total jam tercatat: ${Math.round((minutes / 60) * 10) / 10} jam`,
    `Lampiran bukti: ${logs.reduce((a, l) => a + (l.attachments?.length ?? 0), 0)} berkas`,
  ];
  const obstacles = logs.filter((l) => l.obstacles).map((l) => `${fmtLong(l.date)}: ${l.obstacles}`);
  body.push(
    table(
      [
        new TableRow({
          children: [
            cell([sectionTitle(config.headings.summary), ...bullets(summary)], { width: 50, borders: false }),
            cell([sectionTitle(config.headings.obstacles), ...bullets(obstacles.length ? obstacles : ['Tidak ada kendala tercatat.'])], {
              width: 50,
              borders: false,
            }),
          ],
        }),
      ],
      [50, 50],
      false
    )
  );
  const notes = logs.filter((l) => l.status === 'rejected' && l.review_notes).map((l) => `${fmtLong(l.date)}: ${l.review_notes}`);
  if (notes.length) body.push(gap(80), sectionTitle(config.headings.mentorNotes), ...bullets(notes));

  if (config.footnote) {
    body.push(
      new Paragraph({ spacing: { before: 160 }, children: [new TextRun({ text: config.footnote, italics: true, size: SIZE - 2, color: '555555', font: FONT })] })
    );
  }

  // Tanda tangan
  const sign = (label: string, name: string) =>
    cell(
      [
        ...runs(label, { align: AlignmentType.CENTER }),
        new Paragraph({ spacing: { before: 700 }, children: [] }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: name, bold: true, underline: {}, size: SIZE, font: FONT })],
        }),
      ],
      { width: 50, borders: false }
    );
  body.push(
    gap(240),
    table([new TableRow({ cantSplit: true, children: [sign(config.signLeft, profile?.name || '–'), sign(config.signRight, profile?.mentor_name || '–')] })], [50, 50], false)
  );

  // Footer tiap halaman: legenda status + bar tiga warna
  const footer = new Footer({
    children: [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: 'Status Capaian   ', bold: true, size: 15, font: FONT }),
          ...STATUS_OPTIONS.flatMap((o) => [
            new TextRun({ text: '●', color: hex(o.color), size: 20, font: FONT }),
            new TextRun({ text: ` ${o.name}     `, size: 15, font: FONT }),
          ]),
        ],
      }),
      table(
        [
          new TableRow({
            height: { value: 90, rule: 'exact' },
            children: [
              cell('', { fill: '3A6B37', width: 40, borders: false }),
              cell('', { fill: 'E8B84A', width: 30, borders: false }),
              cell('', { fill: '4F7FC0', width: 30, borders: false }),
            ],
          }),
        ],
        [40, 30, 30],
        false
      ),
    ],
  });

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
            margin: { top: 567, bottom: 850, left: 567, right: 567, footer: 280 },
          },
        },
        footers: { default: footer },
        children: body,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
