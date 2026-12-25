import type { jsPDF as JsPDFType } from 'jspdf';
import { Payment, Member, Gym } from '../types';
import { formatDisplayDate } from './dateUtils';
import { getMemberPortalUrl } from './portal';

export async function generateReceiptPDF(
  payment: Payment,
  member?: Partial<Member>,
  gym?: Gym | null,
  portalUrlOverride?: string
): Promise<JsPDFType> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5'
  });

  const pageWidth = 148;
  const pageHeight = 210;
  const marginX = 10;
  const contentWidth = pageWidth - marginX * 2; // 128mm

  const gymName = gym?.gym_name || 'GymStax Fitness';
  const gymAddress = gym?.address || 'Fitness & Strength Center';
  const gymPhone = gym?.phone || 'Desk: +91 98765 43210';
  const gymUpi = gym?.upi_id || '';

  const memberName = payment.member_name || member?.member_name || 'Gym Member';
  const memberPhone = payment.member_phone || member?.phone || 'N/A';
  const memberId = member?.member_id || '';
  const batch = (payment.batch || member?.batch || 'Morning').toUpperCase();
  const planName = payment.plan_name || member?.plan_name || 'Membership Plan';
  const startDate = formatDisplayDate(payment.membership_start_date || member?.membership_start_date);
  const expiryDate = formatDisplayDate(payment.membership_expiry_date || member?.membership_expiry_date);
  const paymentDate = formatDisplayDate(payment.payment_date);

  const rawAdmission = Number(payment.admission_amount || 0);
  const rawDiscount = Number(payment.discount || 0);
  const rawPaid = Number(payment.amount_paid || 0);
  const rawDue = Number(payment.due_amount || 0);
  let rawPayable = Number(payment.amount_payable || 0);
  let rawMembership = Number(payment.membership_fee || 0);

  // If membership_fee is 0 or missing, resolve it intelligently from payable or paid amounts:
  if (rawMembership <= 0) {
    if (rawPayable > 0) {
      rawMembership = Math.max(0, rawPayable + rawDiscount - rawAdmission);
    } else if (rawPaid > 0) {
      rawMembership = Math.max(0, (rawPaid + rawDue + rawDiscount) - rawAdmission);
    }
  }

  // If still 0 or less, fallback to paid amount, payable amount, or member's recorded plan payable:
  if (rawMembership <= 0) {
    if (rawPaid > 0) {
      rawMembership = rawPaid;
    } else if (rawPayable > 0) {
      rawMembership = rawPayable;
    } else if (member?.total_amount_payable && Number(member.total_amount_payable) > 0) {
      rawMembership = Math.max(0, Number(member.total_amount_payable) - rawAdmission);
    }
  }

  // Re-verify payable:
  if (rawPayable <= 0) {
    rawPayable = Math.max(0, rawMembership + rawAdmission - rawDiscount);
    if (rawPayable <= 0 && rawPaid > 0) {
      rawPayable = rawPaid + rawDue;
    }
  }

  const amountPayable = rawPayable;
  const amountPaid = rawPaid;
  const dueAmount = rawDue;
  const admissionFee = rawAdmission;
  const membershipFee = rawMembership;
  const discount = rawDiscount;
  const paymentMode = (payment.payment_mode || 'CASH').toUpperCase();

  const portalToken = member?.portal_token;
  const portalUrl = portalUrlOverride || (portalToken ? getMemberPortalUrl(portalToken) : '');

  // 1. Page Background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // 2. Top Header Accent Banner (Dark Slate SaaS theme)
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 13, 'F');

  // GymStax Logo / Brand Indicator
  doc.setFillColor(79, 70, 229); // indigo-600 badge
  doc.roundedRect(marginX, 2.5, 26, 8, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('GYMSTAX', marginX + 13, 7.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(203, 213, 225);
  doc.text('SMART GYM SAAS', marginX + 28, 7.5);

  // Top Right: Tax Invoice / Official Receipt Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  doc.text('PAYMENT RECEIPT & INVOICE', pageWidth - marginX, 6.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  doc.text('ORIGINAL MEMBER COPY', pageWidth - marginX, 10, { align: 'right' });

  // 3. Gym Particulars (Left) & Receipt Meta Card (Right)
  let y = 17;

  // Left: Gym Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const splitGymName = doc.splitTextToSize(gymName, 76);
  doc.text(splitGymName, marginX, y + 2);
  const gymNameHeight = (splitGymName.length - 1) * 4.5;

  let currentGymY = y + 6 + gymNameHeight;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const splitAddress = doc.splitTextToSize(gymAddress, 76);
  doc.text(splitAddress, marginX, currentGymY);
  currentGymY += splitAddress.length * 3.5;

  let contactLine = `Phone: ${gymPhone}`;
  if (gymUpi) {
    contactLine += `  |  UPI: ${gymUpi}`;
  }
  doc.text(contactLine, marginX, currentGymY);

  // Right: Receipt Meta Card
  const metaBoxX = 90;
  const metaBoxW = 48;
  const metaBoxH = 20;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(metaBoxX, y, metaBoxW, metaBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('RECEIPT NO', metaBoxX + 3.5, y + 4.5);

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(payment.receipt_number || 'REC-0001', metaBoxX + 3.5, y + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('DATE:', metaBoxX + 3.5, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(paymentDate, metaBoxX + 16, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('MODE:', metaBoxX + 3.5, y + 18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(79, 70, 229);
  doc.text(paymentMode, metaBoxX + 16, y + 18);

  y = Math.max(currentGymY + 4, y + metaBoxH + 3.5);

  // 4. Status Banner (Paid in Full vs Due Pending)
  if (dueAmount <= 0) {
    // Green Paid Badge
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(167, 243, 208); // emerald-200
    doc.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(5, 150, 105); // emerald-600
    doc.text('PAID IN FULL  -  ZERO OUTSTANDING', marginX + 4, y + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(4, 120, 87);
    doc.text(`Settled via ${paymentMode}`, marginX + contentWidth - 4, y + 5.2, { align: 'right' });
  } else {
    // Red/Rose Due Pending Badge
    doc.setFillColor(254, 242, 242); // rose-50
    doc.setDrawColor(254, 202, 202); // rose-200
    doc.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(225, 29, 72); // rose-600
    doc.text(`PARTIAL PAYMENT  -  BALANCE DUE: Rs. ${dueAmount.toLocaleString('en-IN')}`, marginX + 4, y + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(190, 18, 60);
    doc.text('Pending Settlement', marginX + contentWidth - 4, y + 5.2, { align: 'right' });
  }

  y += 11;

  // 5. Member Details & Membership Validity Card
  const infoCardH = 27;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentWidth, infoCardH, 2, 2, 'FD');

  // Column 1: Member Info
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('MEMBER DETAILS', marginX + 4, y + 5);

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const splitMemberName = doc.splitTextToSize(memberName, 58);
  doc.text(splitMemberName, marginX + 4, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Mobile: ${memberPhone}`, marginX + 4, y + 15.5);
  doc.text(`Workout Batch: ${batch}${memberId ? `  |  ID: ${memberId}` : ''}`, marginX + 4, y + 20.5);

  // Vertical Divider line between columns
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX + 66, y + 3, marginX + 66, y + infoCardH - 3);

  // Column 2: Membership Validity
  const col2X = marginX + 70;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('MEMBERSHIP VALIDITY', col2X, y + 5);

  doc.setFontSize(9);
  doc.setTextColor(79, 70, 229); // indigo-600
  const splitPlanName = doc.splitTextToSize(planName, 52);
  doc.text(splitPlanName, col2X, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Start Date:  ${startDate}`, col2X, y + 15.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Valid Till:    ${expiryDate}`, col2X, y + 20.5);

  y += infoCardH + 4;

  // 6. Payment Summary Table
  const tableHeaderH = 6.5;
  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentWidth, tableHeaderH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('ITEM / DESCRIPTION', marginX + 4, y + 4.5);
  doc.text('AMOUNT (INR)', marginX + contentWidth - 4, y + 4.5, { align: 'right' });

  y += tableHeaderH + 4;

  // Table rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);

  if (admissionFee > 0) {
    doc.text('Admission / Registration Fee', marginX + 4, y);
    doc.text(`Rs. ${admissionFee.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y, { align: 'right' });
    y += 5;
  }

  doc.text(`Gym Membership Fee (${planName})`, marginX + 4, y);
  doc.text(`Rs. ${membershipFee.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y, { align: 'right' });
  y += 5;

  if (discount > 0) {
    doc.setTextColor(5, 150, 105);
    doc.text('Discount / Concession Applied', marginX + 4, y);
    doc.text(`- Rs. ${discount.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y, { align: 'right' });
    y += 5;
  }

  // Divider line
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 4;

  // Net Total Payable
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total Net Payable', marginX + 4, y);
  doc.text(`Rs. ${amountPayable.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y, { align: 'right' });
  y += 4.5;

  // Amount Paid Highlight Row
  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(marginX, y, contentWidth, 8, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(4, 120, 87);
  doc.text('AMOUNT PAID', marginX + 4, y + 5.2);
  doc.text(`Rs. ${amountPaid.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y + 5.2, { align: 'right' });

  y += 10.5;

  // Due Balance Row
  if (dueAmount > 0) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(254, 202, 202);
    doc.roundedRect(marginX, y, contentWidth, 7, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(225, 29, 72);
    doc.text('BALANCE DUE PENDING:', marginX + 4, y + 4.7);
    doc.text(`Rs. ${dueAmount.toLocaleString('en-IN')}`, marginX + contentWidth - 4, y + 4.7, { align: 'right' });
    y += 9.5;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(16, 185, 129);
    doc.text('Balance Due: Rs. 0.00 (All dues fully cleared)', marginX + 4, y);
    y += 5.5;
  }

  // 7. Member Portal Card (if URL exists)
  if (portalUrl) {
    const portalBoxH = 17;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentWidth, portalBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(79, 70, 229);
    doc.text('DIGITAL MEMBER PASS & ONLINE RECEIPT', marginX + 4, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Access your digital member pass, batch schedule, and payment records online at:', marginX + 4, y + 8.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(30, 41, 59);
    const splitUrl = doc.splitTextToSize(portalUrl, contentWidth - 8);
    doc.text(splitUrl, marginX + 4, y + 13);

    y += portalBoxH + 4;
  } else {
    y += 2;
  }

  // 8. Terms & Conditions and Authorized Signatory
  const footerStartY = Math.max(y, 182);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  if (gym?.terms_note) {
    const splitNote = doc.splitTextToSize(`Note: ${gym.terms_note}`, 75);
    doc.text(splitNote, marginX, footerStartY);
  } else {
    doc.text('* Fees once paid are non-refundable and non-transferable.', marginX, footerStartY);
    doc.text('* Computer-generated valid electronic receipt issued via GymStax.', marginX, footerStartY + 3.5);
  }

  // Authorized Signatory Block (Right)
  const sigX = 100;
  const sigW = 38;
  doc.setDrawColor(203, 213, 225);
  doc.line(sigX, footerStartY + 6, sigX + sigW, footerStartY + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('Authorized Signatory', sigX + sigW / 2, footerStartY + 10, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  const cleanGymShort = gymName.length > 25 ? `${gymName.slice(0, 23)}...` : gymName;
  doc.text(cleanGymShort, sigX + sigW / 2, footerStartY + 13.5, { align: 'center' });

  // 9. Bottom Branding Watermark
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  doc.text('Powered by GymStax SaaS - Complete Gym Management Solution', pageWidth / 2, 206, { align: 'center' });

  return doc;
}

export async function downloadReceiptPDF(
  payment: Payment,
  member?: Partial<Member>,
  gym?: Gym | null,
  portalUrl?: string
): Promise<string> {
  const doc = await generateReceiptPDF(payment, member, gym, portalUrl);
  const safeName = (payment.member_name || member?.member_name || 'member')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 30);
  const receiptNo = (payment.receipt_number || 'receipt').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${receiptNo}_${safeName}.pdf`;
  doc.save(filename);
  return filename;
}
