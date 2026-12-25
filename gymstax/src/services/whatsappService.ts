import { cleanPhoneNumber, generateWhatsAppLink } from '../utils/whatsapp';
import { ADMIN_CONTACT_PHONE, formatSubscriptionDate } from '../utils/subscription';

export interface WhatsAppNotificationResult {
  sentAutomatically: boolean;
  directUrl: string;
  message: string;
  phone: string;
  providerNotice?: string;
}

export const whatsappService = {
  /**
   * Generates and dispatches a renewal/extension WhatsApp notification to a gym owner.
   * If a WhatsApp Business API is configured (e.g. VITE_WHATSAPP_API_URL), sends it via API.
   * Otherwise, provides a direct click-to-chat WhatsApp link without faking automated sending.
   */
  async notifySubscriptionRenewed(params: {
    ownerPhone: string;
    ownerName: string;
    gymName: string;
    newExpiryDate: string;
    durationLabel: string;
    notes?: string;
  }): Promise<WhatsAppNotificationResult> {
    const { ownerPhone, ownerName, gymName, newExpiryDate, durationLabel, notes } = params;

    const formattedExpiry = formatSubscriptionDate(newExpiryDate);

    const messageLines = [
      `Hello ${ownerName || 'Gym Owner'},`,
      `Your GymStax Platform Subscription for "${gymName}" has been successfully renewed! 🎉`,
      '',
      `• Status: Active`,
      `• Valid Until: ${formattedExpiry}`,
      `• Renewal Plan: ${durationLabel}${notes ? ` (${notes})` : ''}`,
      `• GymStax Support / Contact: ${ADMIN_CONTACT_PHONE}`,
      '',
      `Your dashboard and all member management features are fully active.`,
      `Thank you for using GymStax!`
    ];

    const message = messageLines.join('\n');
    const directUrl = generateWhatsAppLink(ownerPhone, message);

    // Check if external WhatsApp gateway is configured in environment
    const apiUrl = import.meta.env.VITE_WHATSAPP_API_URL;
    const apiKey = import.meta.env.VITE_WHATSAPP_API_KEY || import.meta.env.VITE_WHATSAPP_TOKEN;

    if (apiUrl && apiKey) {
      try {
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            to: cleanPhoneNumber(ownerPhone),
            message
          })
        });

        if (response.ok) {
          return {
            sentAutomatically: true,
            directUrl,
            message,
            phone: ownerPhone,
            providerNotice: 'Sent via connected WhatsApp Business Cloud API'
          };
        }
      } catch (err) {
        console.warn('Connected WhatsApp API request error, fallback to direct link:', err);
      }
    }

    // Honest fallback: No API key configured, provide direct WhatsApp chat link
    return {
      sentAutomatically: false,
      directUrl,
      message,
      phone: ownerPhone,
      providerNotice: 'WhatsApp API credentials not configured in environment. Direct click-to-chat link ready.'
    };
  }
};
