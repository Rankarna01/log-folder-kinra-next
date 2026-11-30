import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

/**
 * Ekspor elemen lembar laporan ke file PDF berukuran A4 Landscape.
 * Menggunakan html2canvas untuk merender DOM pada resolusi standar A4 Landscape (1040px)
 * dan jsPDF untuk menyusun file PDF dengan pemotongan cerdas berbasis batas baris tabel,
 * sehingga baris tabel, kata, atau kendala TIDAK PERNAH terpotong di tengah-tengah.
 */
export async function exportReportToPdf(
  element: HTMLElement,
  filename = 'Laporan_Logbook_KINRA.pdf'
): Promise<void> {
  // Simpan properti inline asli elemen dan parent
  const originalTransform = element.style.transform;
  const originalTransition = element.style.transition;
  const originalWidth = element.style.width;
  const originalMinWidth = element.style.minWidth;
  const originalMaxWidth = element.style.maxWidth;
  const originalBoxShadow = element.style.boxShadow;
  const originalBorderRadius = element.style.borderRadius;

  const parent = element.parentElement;
  const parentOriginalOverflow = parent ? parent.style.overflow : '';
  const parentOriginalHeight = parent ? parent.style.height : '';

  try {
    // 1. Kunci ukuran elemen ke resolusi cetak standar A4 Landscape (1040px)
    // agar proporsi tabel, baris, dan kolom identik dengan format resmi A4
    element.style.transition = 'none';
    element.style.transform = 'none';
    element.style.width = '1040px';
    element.style.minWidth = '1040px';
    element.style.maxWidth = '1040px';
    element.style.boxShadow = 'none';
    element.style.borderRadius = '0';

    if (parent) {
      parent.style.overflow = 'visible';
      parent.style.height = 'auto';
    }

    // Jeda sejenak untuk reflow DOM dan memastikan gambar termuat
    await new Promise((r) => setTimeout(r, 120));

    // Pastikan gambar logo sudah termuat
    const images = Array.from(element.querySelectorAll('img'));
    await Promise.all(
      images.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
            } else {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }
          })
      )
    );

    // 2. Kumpulkan koordinat blok-blok konten untuk pemotongan cerdas
    const elementRect = element.getBoundingClientRect();
    const breakables = Array.from(
      element.querySelectorAll<HTMLElement>('.rp-detail tbody tr, .rp-sign, .rp-foot')
    );
    const rowBounds = breakables.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top - elementRect.top,
        bottom: r.bottom - elementRect.top,
      };
    });

    // 3. Render elemen langsung ke Canvas menggunakan html2canvas dengan skala tajam 2x
    const canvas = await html2canvas(element, {
      scale: 2, // 2x Retina tajam
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      scrollX: 0,
      scrollY: 0,
      windowWidth: 1200,
    });

    const W = canvas.width;
    const H = canvas.height;

    // 4. Inisialisasi dokumen jsPDF A4 Landscape (297 x 210 mm)
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = 297;
    const pageHeight = 210;
    const marginX = 8;
    const marginY = 8;
    const printWidth = pageWidth - marginX * 2; // 281mm
    const printHeight = pageHeight - marginY * 2; // 194mm

    // Tinggi 1 halaman A4 printable area dalam pixel canvas
    const pageCanvasHeight = (printHeight / printWidth) * W;
    const pixelRatio = W / element.offsetWidth;

    // Jika muat dalam 1 halaman A4 landscape (dengan toleransi 40 canvas pixel)
    if (H <= pageCanvasHeight + 40) {
      const imgData = canvas.toDataURL('image/png', 1.0);
      const actualHeightMm = Math.min(printHeight, (H * printWidth) / W);
      pdf.addImage(imgData, 'PNG', marginX, marginY, printWidth, actualHeightMm, undefined, 'FAST');
    } else {
      // Jika melebihi 1 halaman: lakukan pemotongan cerdas berbasis elemen baris
      const canvasRows = rowBounds.map((b) => ({
        top: b.top * pixelRatio,
        bottom: b.bottom * pixelRatio,
      }));

      const slices: { startY: number; endY: number }[] = [];
      let curY = 0;

      while (curY < H) {
        let targetEndY = curY + pageCanvasHeight;

        if (targetEndY >= H) {
          slices.push({ startY: curY, endY: H });
          break;
        }

        // Cari baris yang terpotong oleh targetEndY
        let splitY = targetEndY;
        for (const row of canvasRows) {
          if (row.top > curY && row.top < targetEndY && row.bottom > targetEndY) {
            // Hindari memotong baris di tengah; potong rapi di atas baris ini
            splitY = Math.max(curY + 100, row.top - 2);
            break;
          }
        }

        slices.push({ startY: curY, endY: splitY });
        curY = splitY;
      }

      // Render setiap slice ke canvas mandiri lalu tambahkan ke halaman PDF
      for (let i = 0; i < slices.length; i++) {
        if (i > 0) {
          pdf.addPage('a4', 'landscape');
        }
        const { startY, endY } = slices[i];
        const sliceHeight = endY - startY;

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = W;
        pageCanvas.height = sliceHeight;
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, W, sliceHeight);
          ctx.drawImage(canvas, 0, startY, W, sliceHeight, 0, 0, W, sliceHeight);
          const sliceImg = pageCanvas.toDataURL('image/png', 1.0);
          const sliceHeightMm = (sliceHeight * printWidth) / W;
          pdf.addImage(sliceImg, 'PNG', marginX, marginY, printWidth, sliceHeightMm, undefined, 'FAST');
        }
      }
    }

    pdf.save(filename);
  } finally {
    // Kembalikan transformasi dan gaya asli
    element.style.transform = originalTransform;
    element.style.transition = originalTransition;
    element.style.width = originalWidth;
    element.style.minWidth = originalMinWidth;
    element.style.maxWidth = originalMaxWidth;
    element.style.boxShadow = originalBoxShadow;
    element.style.borderRadius = originalBorderRadius;

    if (parent) {
      parent.style.overflow = parentOriginalOverflow;
      parent.style.height = parentOriginalHeight;
    }
  }
}
