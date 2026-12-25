import { WhatsAppTemplate, MembershipPlan } from '../types';
import {
  DEFAULT_RECEIPT_TEMPLATE,
  DEFAULT_PAYMENT_CONFIRMATION_TEMPLATE,
  DEFAULT_EXPIRY_REMINDER_TEMPLATE,
  DEFAULT_EXPIRED_NOTICE_TEMPLATE,
  DEFAULT_DUE_REMINDER_TEMPLATE,
  DEFAULT_RENEWAL_CONFIRMATION_TEMPLATE,
  DEFAULT_INACTIVE_ABSENTEE_TEMPLATE
} from '../utils/whatsapp';

// Default system WhatsApp message templates for newly created Gyms
export const DEFAULT_WHATSAPP_TEMPLATES: Omit<WhatsAppTemplate, 'id' | 'gym_id'>[] = [
  {
    template_key: 'receipt',
    template_name: 'Fee Receipt',
    template_content: DEFAULT_RECEIPT_TEMPLATE
  },
  {
    template_key: 'payment_confirmation',
    template_name: 'Payment Confirmation',
    template_content: DEFAULT_PAYMENT_CONFIRMATION_TEMPLATE
  },
  {
    template_key: 'expiry_reminder',
    template_name: 'Membership Expiry Reminder',
    template_content: DEFAULT_EXPIRY_REMINDER_TEMPLATE
  },
  {
    template_key: 'expired_notice',
    template_name: 'Membership Expired Notice',
    template_content: DEFAULT_EXPIRED_NOTICE_TEMPLATE
  },
  {
    template_key: 'due_reminder',
    template_name: 'Payment Due Reminder',
    template_content: DEFAULT_DUE_REMINDER_TEMPLATE
  },
  {
    template_key: 'renewal_confirmation',
    template_name: 'Membership Renewal Confirmation',
    template_content: DEFAULT_RENEWAL_CONFIRMATION_TEMPLATE
  },
  {
    template_key: 'inactive_absentee',
    template_name: 'We Miss You! (Absentee)',
    template_content: DEFAULT_INACTIVE_ABSENTEE_TEMPLATE
  }
];

// No predefined or fake plans. The gym owner creates their own real plans.
export const DEFAULT_STARTER_PLANS: Omit<MembershipPlan, 'id' | 'gym_id'>[] = [];
