import { Payment, Gym } from '../types';
import { formatDisplayDate, formatDisplayDateTime } from './dateUtils';

interface ExportPaymentsOptions {
  payments: Payment[];
  gym?: Gym | null;
  periodLabel: string;
}

export async function exportPaymentsPDF({
  payments,
  gym,
  periodLabel
}: ExportPaymentsOptions): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm

  const gymName = gym?.gym_name || 'GymStax Fitness';
  const gymAddress = gym?.address || 'Gym & Fitness Center';
  const gymPhone = gym?.phone || 'Desk: +91 98765 43210';
  const gymUpi = gym?.upi_id ? ` • UPI: ${gym.upi_id}` : '';

  // Aggregate metrics
  const totalCollected = payments.reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
  const totalPayable = payments.reduce((sum, p) => sum + (Number(p.amount_payable) || 0), 0);
  const totalDue = payments.reduce((sum, p) => sum + (Number(p.due_amount) || 0), 0);
  const cashTotal = payments
    .filter((p) => p.payment_mode === 'cash')
    .reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);
  const onlineTotal = payments
    .filter((p) => p.payment_mode === 'online')
    .reduce((sum, p) => sum + (Number(p.amount_paid) || 0), 0);

  const drawHeaderAndSummary = (isFirstPage: boolean) => {
    // Top brand bar
    doc.setFillColor(67, 56, 202); // indigo-700
    doc.rect(0, 0, pageWidth, 5, 'F');

    if (isFirstPage) {
      // Gym Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text(gymName, marginX, 15);

      // Sub-details
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(`${gymAddress} • ${gymPhone}${gymUpi}`, marginX, 20);

      // Statement Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(67, 56, 202);
      doc.text('PAYMENTS & COLLECTIONS REPORT', marginX, 28);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Filter Period: ${periodLabel.toUpperCase()} • Generated: ${formatDisplayDateTime(new Date().toISOString())}`,
        marginX,
        33
      );

      // KPI Summary Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, 37, contentWidth, 22, 2, 2, 'FD');

      const colW = contentWidth / 4;

      // Col 1: Total Collected
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL COLLECTED', marginX + 4, 43);
      doc.setFontSize(12);
      doc.setTextColor(16, 185, 129);
      doc.text(`INR ${totalCollected.toLocaleString('en-IN')}`, marginX + 4, 51);
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${payments.length} transactions`, marginX + 4, 56);

      // Col 2: Cash Collection
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('CASH COLLECTION', marginX + colW + 4, 43);
      doc.setFontSize(12);
      doc.setTextColor(30, 41, 59);
      doc.text(`INR ${cashTotal.toLocaleString('en-IN')}`, marginX + colW + 4, 51);

      // Col 3: Online Collection
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('ONLINE COLLECTION', marginX + colW * 2 + 4, 43);
      doc.setFontSize(12);
      doc.setTextColor(79, 70, 229);
      doc.text(`INR ${onlineTotal.toLocaleString('en-IN')}`, marginX + colW * 2 + 4, 51);

      // Col 4: Pending Due
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL PENDING DUE', marginX + colW * 3 + 4, 43);
      doc.setFontSize(12);
      doc.setTextColor(225, 29, 72);
      doc.text(`INR ${totalDue.toLocaleString('en-IN')}`, marginX + colW * 3 + 4, 51);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(`${gymName} — Payments Report (${periodLabel})`, marginX, 12);
    }
  };

  // Table Column Definitions
  const colDef = [
    { header: 'DATE', x: marginX + 2, w: 22, align: 'left' as const },
    { header: 'RECEIPT', x: marginX + 24, w: 26, align: 'left' as const },
    { header: 'MEMBER NAME', x: marginX + 50, w: 42, align: 'left' as const },
    { header: 'BATCH', x: marginX + 92, w: 20, align: 'left' as const },
    { header: 'PLAN', x: marginX + 112, w: 26, align: 'left' as const },
    { header: 'MODE', x: marginX + 138, w: 18, align: 'left' as const },
    { header: 'PAID (INR)', x: marginX + 158, w: 22, align: 'right' as const },
  ];

  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(241, 245, 249); // slate-100
    doc.rect(marginX, yPos, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);

    colDef.forEach((col) => {
      const xPos = col.align === 'right' ? col.x + col.w : col.x;
      doc.text(col.header, xPos, yPos + 4.8, { align: col.align });
    });
  };

  // Render pages & rows
  let currentPage = 1;
  drawHeaderAndSummary(true);

  let currentY = 65;
  drawTableHeader(currentY);
  currentY += 9;

  const rowHeight = 7.5;
  const maxY = pageHeight - 16;

  payments.forEach((payment, idx) => {
    if (currentY + rowHeight > maxY) {
      doc.addPage();
      currentPage++;
      drawHeaderAndSummary(false);
      currentY = 16;
      drawTableHeader(currentY);
      currentY += 9;
    }

    // Alternating zebra row
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, currentY - 2, contentWidth, rowHeight, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);

    // Date
    doc.text(formatDisplayDate(payment.payment_date), colDef[0].x, currentY + 3);

    // Receipt
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(67, 56, 202);
    doc.text(payment.receipt_number || '-', colDef[1].x, currentY + 3);

    // Member Name
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const mName = (payment.member_name || 'Member').slice(0, 22);
    doc.text(mName, colDef[2].x, currentY + 3);

    // Batch
    doc.setTextColor(100, 116, 139);
    doc.text((payment.batch || 'Morning').toUpperCase(), colDef[3].x, currentY + 3);

    // Plan
    const pName = (payment.plan_name || '-').slice(0, 15);
    doc.text(pName, colDef[4].x, currentY + 3);

    // Mode
    doc.text((payment.payment_mode || 'cash').toUpperCase(), colDef[5].x, currentY + 3);

    // Paid
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(
      Number(payment.amount_paid || 0).toLocaleString('en-IN'),
      colDef[6].x + colDef[6].w,
      currentY + 3,
      { align: 'right' }
    );

    currentY += rowHeight;
  });

  // Footer on each page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `GymStax Cloud SaaS • Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const safePeriod = periodLabel.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const filename = `GymStax_Payments_${safePeriod}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
