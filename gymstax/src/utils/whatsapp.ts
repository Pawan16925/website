/**
 * WhatsApp integration utility for GymStax
 */
import { Member, Payment, Batch } from '../types';
import { formatDisplayDate } from './dateUtils';
import { getMemberPortalUrl } from './portal';

export const DEFAULT_RECEIPT_TEMPLATE = `Hello {{member_name}}, your gym fee payment of ₹{{amount_paid}} has been received successfully.

📋 *Receipt No:* {{receipt_number}}
🏋️ *Plan:* {{plan_name}}
📅 *Valid From:* {{start_date}}
⏳ *Valid Till:* {{expiry_date}}
✅ *Balance Due:* {{due_amount}}

🔗 *View your membership & receipt:*
{{portal_link}}

Thank you for choosing {{gym_name}}! Crush your workout goals 💪🔥`;

export const DEFAULT_PAYMENT_CONFIRMATION_TEMPLATE = `Hello {{member_name}}, your gym fee payment of ₹{{amount}} has been confirmed.

📋 *Receipt No:* {{receipt_no}}
💳 *Payment Mode:* {{payment_mode}}
📅 *Payment Date:* {{payment_date}}
🏋️ *Plan:* {{plan}}
⏰ *Batch:* {{batch}}
⏳ *Valid Till:* {{valid_till}}
✅ *Balance Due:* ₹{{balance_due}} ({{payment_status}})

🔗 *View digital receipt & membership:*
{{membership_url}}

Thank you for choosing {{gym_name}}! Keep training hard 🏋️‍♂️🔥`;

export const DEFAULT_EXPIRY_REMINDER_TEMPLATE = `Hello {{member_name}}, this is a friendly reminder that your gym membership at *{{gym_name}}* is expiring soon! ⏳

🏋️ *Plan:* {{plan}}
⏰ *Batch:* {{batch}}
📅 *Expiry Date:* {{valid_till}} ({{days_left}})
{{due_info}}

To continue your fitness routine without interruption, please visit the desk or contact us to renew on time.

🔗 *View your membership pass:*
{{membership_url}}

📞 *Help / Front Desk:* {{owner_phone}}
Stay disciplined, stay strong! 💪🔥`;

export const DEFAULT_EXPIRED_NOTICE_TEMPLATE = `Dear {{member_name}}, your gym membership at *{{gym_name}}* expired on *{{valid_till}}* ({{days_left}}).

🏋️ *Previous Plan:* {{plan}}
⏰ *Batch:* {{batch}}
{{due_info}}

Don't let your fitness progress break! Please visit the front desk or reply to this message to renew your membership today.

🔗 *View your pass & renewal options:*
{{membership_url}}

📞 *Contact:* {{owner_phone}}
See you on the workout floor! 🏋️‍♂️💪`;

export const DEFAULT_DUE_REMINDER_TEMPLATE = `Hello {{member_name}}, this is a reminder regarding your pending fee balance for *{{gym_name}}*.

👤 *Member Name:* {{member_name}}
🏋️ *Plan:* {{plan}}
⏰ *Batch:* {{batch}}
⏳ *Valid Till:* {{valid_till}}
⚠️ *Pending Balance Due:* ₹{{balance_due}}

{{upi_info}}

Kindly clear your pending balance at the gym desk or pay online. Thank you for your cooperation!

🔗 *View your account & dues details:*
{{membership_url}}

Regards,
{{gym_name}} 📞 {{owner_phone}}`;

export const DEFAULT_RENEWAL_CONFIRMATION_TEMPLATE = `🎉 Congratulations {{member_name}}! Your membership at *{{gym_name}}* has been renewed successfully!

📋 *Receipt No:* {{receipt_no}}
🏋️ *Plan:* {{plan}}
⏰ *Batch:* {{batch}}
📅 *Valid From:* {{valid_from}}
⏳ *Extended Till:* {{valid_till}}
💳 *Amount Paid:* ₹{{amount}} ({{payment_mode}})
✅ *Balance Due:* ₹{{balance_due}} ({{payment_status}})

🔗 *View your updated digital pass:*
{{membership_url}}

Keep pushing your limits and crushing your goals! 🏋️‍♀️⚡`;

export const DEFAULT_INACTIVE_ABSENTEE_TEMPLATE = `Hey {{member_name}}, we haven't seen you at *{{gym_name}}* lately! We miss your energy on the floor 💪

🏋️ *Active Plan:* {{plan}}
⏰ *Batch:* {{batch}}
⏳ *Valid Till:* {{valid_till}}

Consistency is where the magic happens. Don't let your progress slip! Pack your gear and hit the gym today.

🔗 *View your workout pass:*
{{membership_url}}

📞 *Front Desk:* {{owner_phone}}
Let's get back to crushing your fitness goals! 🔥⚡`;

export const DEFAULT_TEMPLATES_BY_KEY: Record<string, { name: string; content: string; desc: string }> = {
  receipt: {
    name: 'Fee Receipt',
    content: DEFAULT_RECEIPT_TEMPLATE,
    desc: 'Sent immediately when a member enrolls and pays fee'
  },
  payment_confirmation: {
    name: 'Payment Confirmation',
    content: DEFAULT_PAYMENT_CONFIRMATION_TEMPLATE,
    desc: 'Sent when fee collection or partial payment is recorded'
  },
  expiry_reminder: {
    name: 'Expiry Reminder',
    content: DEFAULT_EXPIRY_REMINDER_TEMPLATE,
    desc: 'Sent before a membership expires to remind for renewal'
  },
  expired_notice: {
    name: 'Expired Notice',
    content: DEFAULT_EXPIRED_NOTICE_TEMPLATE,
    desc: 'Sent to inactive or lapsed members encouraging return'
  },
  due_reminder: {
    name: 'Payment Due Reminder',
    content: DEFAULT_DUE_REMINDER_TEMPLATE,
    desc: 'Sent to members with pending balance fees'
  },
  renewal_confirmation: {
    name: 'Renewal Confirmation',
    content: DEFAULT_RENEWAL_CONFIRMATION_TEMPLATE,
    desc: 'Sent when a member renews their subscription pass'
  },
  inactive_absentee: {
    name: 'We Miss You (Absentee)',
    content: DEFAULT_INACTIVE_ABSENTEE_TEMPLATE,
    desc: 'Sent to members absent for 7+ days to re-engage them'
  }
};

export interface TemplateVariableCategory {
  category: string;
  items: { key: string; label: string; desc: string; sample: string }[];
}

export const AVAILABLE_TEMPLATE_VARIABLES: TemplateVariableCategory[] = [
  {
    category: 'Member Details',
    items: [
      { key: '{{member_name}}', label: 'Member Name', desc: "Full name of the gym member", sample: 'Rahul Sharma' },
      { key: '{{batch}}', label: 'Batch', desc: 'Workout slot (Morning, Evening, etc.)', sample: 'Morning' }
    ]
  },
  {
    category: 'Plan & Validity',
    items: [
      { key: '{{plan_name}}', label: 'Plan Name', desc: 'Selected membership tier', sample: '3 Months Standard' },
      { key: '{{start_date}}', label: 'Valid From (Start Date)', desc: 'Membership start date', sample: '01 Nov 2026' },
      { key: '{{expiry_date}}', label: 'Valid Till (Expiry Date)', desc: 'Membership expiry date', sample: '01 Feb 2027' },
      { key: '{{days_left}}', label: 'Days Remaining', desc: 'Days left until expiration', sample: '15 days remaining' }
    ]
  },
  {
    category: 'Payment & Due Details',
    items: [
      { key: '{{amount_paid}}', label: 'Amount Paid', desc: 'Payment received amount', sample: '2,700' },
      { key: '{{receipt_number}}', label: 'Receipt No', desc: 'Official transaction receipt code', sample: 'GYM-2026-000108' },
      { key: '{{due_amount}}', label: 'Balance Due', desc: 'Pending fee balance', sample: '₹0 (Paid)' },
      { key: '{{payment_status}}', label: 'Payment Status', desc: 'Status flag (Paid, Partial Due)', sample: 'Paid' },
      { key: '{{payment_mode}}', label: 'Payment Mode', desc: 'Cash, UPI, Card, Net Banking', sample: 'UPI' },
      { key: '{{payment_date}}', label: 'Payment Date', desc: 'Date transaction was recorded', sample: '01 Nov 2026' }
    ]
  },
  {
    category: 'Gym & Portal Pass',
    items: [
      { key: '{{portal_link}}', label: 'Member Pass Link', desc: 'Digital pass & receipt web link', sample: 'https://gym.staxtech.in/member/pass-demo' },
      { key: '{{gym_name}}', label: 'Gym Name', desc: 'Your gym branding name', sample: 'Power Fitness Club' },
      { key: '{{owner_phone}}', label: 'Gym Phone', desc: 'Front desk or owner contact', sample: '9876543210' },
      { key: '{{upi_id}}', label: 'Gym UPI ID', desc: 'UPI ID for fee payments', sample: 'powergym@upi' }
    ]
  }
];

export function cleanPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function replacePlaceholders(template: string, variables: Record<string, string | number | undefined>): string {
  let result = template;
  for (const [key, val] of Object.entries(variables)) {
    const placeholder = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
    result = result.replace(placeholder, val !== undefined ? String(val) : '');
  }
  return result;
}

export function generateWhatsAppLink(phone: string, message: string): string {
  const cleaned = cleanPhoneNumber(phone);
  const encoded = encodeURIComponent(message.trim());
  return `https://wa.me/${cleaned}?text=${encoded}`;
}

export function openWhatsAppChat(phone: string, message: string): void {
  const link = generateWhatsAppLink(phone, message);
  try {
    const a = document.createElement('a');
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    window.open(link, '_blank', 'noopener,noreferrer');
  }
}

export function formatReadableDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m, d] = dateStr.split('-');
      const dateObj = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
      return dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
  } catch {
    // fallback
  }
  return formatDisplayDate(dateStr);
}

export interface UniversalWhatsAppParams {
  member: Partial<Member>;
  gym?: any;
  payment?: Partial<Payment>;
  templateText: string;
  portalUrl?: string;
  daysRemaining?: number;
}

export function buildUniversalWhatsAppMessage(params: UniversalWhatsAppParams): string {
  const { member, gym, payment, templateText, portalUrl, daysRemaining } = params;

  const gymName = gym?.gym_name || 'GymStax Fitness';
  const ownerPhone = gym?.phone || '';
  const upiId = gym?.upi_id || '';

  const amountPaid = Number(payment?.amount_paid ?? member.total_amount_paid ?? 0);
  const dueAmount = Number(payment?.due_amount ?? member.total_due_amount ?? 0);
  const paymentStatus = dueAmount <= 0 ? 'Paid' : (amountPaid <= 0 ? 'Unpaid' : 'Partial Due');

  const batchRaw = String(payment?.batch || member.batch || 'Morning');
  const batchFormatted = batchRaw.charAt(0).toUpperCase() + batchRaw.slice(1).toLowerCase();

  const planName = String(payment?.plan_name || member.plan_name || 'Standard Pass');
  const receiptNo = String(payment?.receipt_number || 'GYM-CURRENT');

  const startDateRaw = payment?.membership_start_date || member.membership_start_date || payment?.payment_date || '';
  const expiryDateRaw = payment?.membership_expiry_date || member.membership_expiry_date || '';

  const validFromFormatted = formatReadableDate(startDateRaw);
  const validTillFormatted = formatReadableDate(expiryDateRaw);

  const resolvedDays = typeof daysRemaining === 'number'
    ? (daysRemaining >= 0 ? `${daysRemaining} days remaining` : `Expired ${Math.abs(daysRemaining)} days ago`)
    : 'Active';

  const resolvedUrl = portalUrl || (member.portal_token ? getMemberPortalUrl(member.portal_token) : '');

  const upiInfo = upiId ? `💳 *UPI ID:* ${upiId}` : '';

  const variables: Record<string, string | number | undefined> = {
    member_name: member.member_name || payment?.member_name || 'Member',
    amount: amountPaid.toLocaleString('en-IN'),
    amount_paid: amountPaid.toLocaleString('en-IN'),
    receipt_no: receiptNo,
    receipt_number: receiptNo,
    plan: planName,
    plan_name: planName,
    batch: batchFormatted,
    valid_from: validFromFormatted,
    start_date: validFromFormatted,
    valid_till: validTillFormatted,
    expiry_date: validTillFormatted,
    days_left: resolvedDays,
    balance_due: dueAmount.toLocaleString('en-IN'),
    due_amount: dueAmount > 0 ? `₹${dueAmount.toLocaleString('en-IN')}` : '₹0 (Paid)',
    payment_status: paymentStatus,
    membership_url: resolvedUrl,
    portal_link: resolvedUrl,
    gym_name: gymName,
    owner_phone: ownerPhone,
    gym_phone: ownerPhone,
    upi_id: upiId,
    upi_info: upiInfo,
    payment_mode: String(payment?.payment_mode || 'Cash').toUpperCase(),
    payment_date: payment?.payment_date ? formatReadableDate(payment.payment_date) : formatReadableDate(new Date().toISOString()),
    due_info: dueAmount > 0
      ? `⚠️ *Balance Due Pending:* ₹${dueAmount.toLocaleString('en-IN')} (${paymentStatus})`
      : '✅ *Balance Due:* ₹0 (Paid)'
  };

  let message = replacePlaceholders(templateText, variables);
  message = message.replace(/₹\s*₹/g, '₹');

  if (resolvedUrl && !message.includes(resolvedUrl)) {
    message = `${message}\n\n🔗 *View your membership & receipt:*\n${resolvedUrl}`;
  }

  return message;
}

export interface ReceiptWhatsAppParams {
  member: Partial<Member>;
  payment: Partial<Payment>;
  gymName?: string;
  template?: string;
  portalUrl?: string;
}

export function buildReceiptWhatsAppMessage(params: ReceiptWhatsAppParams): string {
  return buildUniversalWhatsAppMessage({
    member: params.member,
    payment: params.payment,
    gym: { gym_name: params.gymName },
    templateText: params.template || DEFAULT_RECEIPT_TEMPLATE,
    portalUrl: params.portalUrl
  });
}

export function sendAutomaticWhatsAppReceipt(params: ReceiptWhatsAppParams): boolean {
  const phone = params.payment.member_phone || params.member.phone;
  if (!phone || phone.replace(/\D/g, '').length < 10) {
    return false;
  }
  const message = buildReceiptWhatsAppMessage(params);
  openWhatsAppChat(phone, message);
  return true;
}

export function getSampleWhatsAppVariables(gymName?: string, gymPhone?: string, upiId?: string) {
  return {
    member_name: 'Rahul Sharma',
    amount: '2,700',
    amount_paid: '2,700',
    receipt_no: 'GYM-2026-000108',
    receipt_number: 'GYM-2026-000108',
    plan: '3 Months Standard',
    plan_name: '3 Months Standard',
    batch: 'Morning',
    valid_from: '01 Nov 2026',
    start_date: '01 Nov 2026',
    valid_till: '01 Feb 2027',
    expiry_date: '01 Feb 2027',
    days_left: '15 days remaining',
    balance_due: '0',
    due_amount: '₹0 (Paid)',
    payment_status: 'Paid',
    membership_url: 'https://gym.staxtech.in/member/demo-pass-108',
    portal_link: 'https://gym.staxtech.in/member/demo-pass-108',
    gym_name: gymName || 'Power Fitness Club',
    owner_phone: gymPhone || '9876543210',
    gym_phone: gymPhone || '9876543210',
    upi_id: upiId || 'powergym@upi',
    upi_info: upiId ? `💳 *UPI ID:* ${upiId}` : '💳 *UPI ID:* powergym@upi',
    payment_mode: 'UPI',
    payment_date: '01 Nov 2026',
    due_info: '✅ *Balance Due:* ₹0 (Paid)'
  };
}
