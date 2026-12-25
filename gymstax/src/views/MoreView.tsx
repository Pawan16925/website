import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { WhatsAppTemplate } from '../types';
import {
  FileText,
  BarChart3,
  MessageCircle,
  Dumbbell,
  Settings,
  LogOut,
  ChevronRight,
  Plus,
  Trash2,
  Edit2,
  Check,
  Download,
  Upload,
  Copy,
  AlertCircle,
  Save,
  Users,
  CreditCard,
  Calendar,
  RotateCcw,
  Eye,
  Edit3,
  Send,
  Sparkles,
  Info,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Receipt,
  Headphones,
  FileSpreadsheet
} from 'lucide-react';
import { TODAY_ISO, getTodayDateString, formatDisplayDate } from '../utils/dateUtils';
import { triggerSoftHaptic } from '../utils/haptics';
import { useToast } from '../context/ToastContext';
import { AccountSettingsView } from './settings/AccountSettingsView';
import { ExpenseTrackerModal } from '../components/expense/ExpenseTrackerModal';
import { BulkImportModal } from '../components/member/BulkImportModal';
import { SupportModal } from '../components/common/SupportModal';
import { escapeCsvCell } from '../utils/validation';
import {
  DEFAULT_TEMPLATES_BY_KEY,
  AVAILABLE_TEMPLATE_VARIABLES,
  replacePlaceholders,
  getSampleWhatsAppVariables,
  openWhatsAppChat
} from '../utils/whatsapp';
import {
  getTrialDaysRemaining,
  getSubscriptionDaysRemaining,
  getAdminWhatsAppUrl
} from '../utils/subscription';
import { ShieldCheck } from 'lucide-react';

export const MoreView: React.FC = () => {
  const {
    currentUser,
    currentGym,
    logOut,
    isCloudConnected,
    isOnline,
    subscription,
    subscriptionStatus
  } = useAuth();

  const {
    plans,
    templates,
    saveTemplate,
    members,
    payments,
    metrics
  } = useGym();

  const { showToast } = useToast();

  const [activeSection, setActiveSection] = useState<
    'menu' | 'account' | 'reports' | 'templates' | 'import_export'
  >('menu');

  // Submodals
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);

  // Template editing
  const [activeTemplateKey, setActiveTemplateKey] = useState<string>('receipt');
  const [templateText, setTemplateText] = useState<string>('');
  const [templateViewMode, setTemplateViewMode] = useState<'preview' | 'editor'>('preview');
  const [showFullVariables, setShowFullVariables] = useState<boolean>(true);

  const currentTemplate =
    templates.find((t) => t.template_key === activeTemplateKey) || templates[0];

  React.useEffect(() => {
    if (currentTemplate) {
      setTemplateText(currentTemplate.template_content);
    }
  }, [activeTemplateKey, currentTemplate]);

  // Save template
  const handleSaveTemplate = async () => {
    if (!currentTemplate) return;
    triggerSoftHaptic();
    await saveTemplate(currentTemplate.id, templateText);
    showToast({
      type: 'success',
      title: 'Template Saved',
      message: `${currentTemplate.template_name} updated successfully.`
    });
  };

  // Reset to recommended official template
  const handleResetToDefault = () => {
    triggerSoftHaptic();
    const def = DEFAULT_TEMPLATES_BY_KEY[activeTemplateKey];
    if (def) {
      setTemplateText(def.content);
      showToast({
        type: 'info',
        title: 'Template Reset',
        message: `Restored official ${def.name} template.`
      });
    }
  };

  // Send sample preview to Gym Owner's WhatsApp
  const handleSendTestToSelf = () => {
    triggerSoftHaptic();
    const phone = currentGym?.phone || currentUser?.phone || '';
    if (!phone) {
      showToast({
        type: 'error',
        title: 'No Phone Number Found',
        message: 'Please set your phone number in Gym Settings first.'
      });
      return;
    }
    const sampleVars = getSampleWhatsAppVariables(currentGym?.gym_name, currentGym?.phone, currentGym?.upi_id);
    const sampleRendered = replacePlaceholders(templateText, sampleVars);
    openWhatsAppChat(phone, sampleRendered);
  };

  // CSV Export Payments
  const handleExportPaymentsCSV = () => {
    triggerSoftHaptic();
    const headers = ['Receipt No', 'Date', 'Member Name', 'Phone', 'Batch', 'Plan', 'Paid (INR)', 'Mode', 'Due (INR)'];
    const rows = payments.map((p) => [
      p.receipt_number,
      p.payment_date,
      p.member_name || '',
      p.member_phone || '',
      p.batch || 'Morning',
      p.plan_name || '',
      p.amount_paid,
      p.payment_mode,
      p.due_amount
    ]);
    const csvString = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const filename = `GymStax_Payments_${getTodayDateString()}.csv`;
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast({
      type: 'success',
      title: 'File Downloaded',
      message: filename
    });
  };

  // CSV Export Members
  const handleExportMembersCSV = () => {
    triggerSoftHaptic();
    const headers = ['Member ID', 'Name', 'Phone', 'Gender', 'Batch', 'Plan', 'Start Date', 'Expiry Date', 'Status', 'Paid (INR)', 'Due (INR)'];
    const rows = members.map((m) => [
      m.member_id,
      m.member_name,
      m.phone,
      m.gender,
      m.batch,
      m.plan_name || '',
      m.membership_start_date || m.joining_date,
      m.membership_expiry_date || '',
      m.status,
      m.total_amount_paid || 0,
      m.total_due_amount || 0
    ]);
    const csvString = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const filename = `GymStax_Members_${getTodayDateString()}.csv`;
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast({
      type: 'success',
      title: 'File Downloaded',
      message: filename
    });
  };

  // Subview 1: Account Settings
  if (activeSection === 'account') {
    return <AccountSettingsView onBack={() => setActiveSection('menu')} />;
  }

  // Subview 2: Business Reports
  if (activeSection === 'reports') {
    const totalRevenue = payments.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
    const cashTotal = payments.filter((p) => p.payment_mode === 'cash').reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
    const onlineTotal = payments.filter((p) => p.payment_mode === 'online').reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);

    return (
      <div className="space-y-4">
        <button
          onClick={() => setActiveSection('menu')}
          className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center space-x-1 py-1 cursor-pointer"
        >
          <span>← Back to More</span>
        </button>

        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Business Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">Overview of gym performance and collections</p>
        </div>

        {/* Revenue Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-2xl bg-slate-900 text-white shadow-soft">
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Lifetime Revenue</span>
            <p className="text-2xl sm:text-3xl font-black text-white mt-1">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">{payments.length} transactions</p>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-700 text-white shadow-soft">
            <span className="text-[10px] uppercase font-bold text-emerald-200">This Month&apos;s Revenue</span>
            <p className="text-2xl sm:text-3xl font-black text-white mt-1">
              ₹{metrics.monthCollectionTotal.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-emerald-200 mt-1">
              Today: ₹{metrics.todayCollectionTotal.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Payment Modes Split */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
          <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-600">
            Payment Mode Distribution
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-semibold text-slate-500 block">Cash Collection</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">
                ₹{cashTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-semibold text-slate-500 block">Online Collection</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">
                ₹{onlineTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

        {/* Batch Distribution */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
          <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-600">
            Member Batch Breakdown
          </h3>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {(['morning', 'noon', 'evening', 'night'] as const).map((b) => {
              const count = members.filter((m) => m.batch === b).length;
              return (
                <div key={b} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-bold uppercase text-[10px] text-slate-500 block">{b}</span>
                  <span className="text-lg font-black text-slate-900 mt-0.5 block">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Subview 3: WhatsApp Templates
  if (activeSection === 'templates') {
    const activeConfig = DEFAULT_TEMPLATES_BY_KEY[activeTemplateKey];
    const sampleVars = getSampleWhatsAppVariables(currentGym?.gym_name, currentGym?.phone, currentGym?.upi_id);
    const sampleRendered = replacePlaceholders(templateText, sampleVars);

    return (
      <div className="space-y-4">
        <button
          onClick={() => setActiveSection('menu')}
          className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center space-x-1 py-1 cursor-pointer"
        >
          <span>← Back to More</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">WhatsApp Templates</h2>
            <p className="text-xs text-slate-500 mt-0.5">Automated receipts, renewal confirmations, and fee reminders</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleResetToDefault}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center space-x-1.5 shadow-2xs cursor-pointer transition-all active:scale-95"
              title="Reset this template to system default"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Reset Template</span>
            </button>
            <button
              onClick={handleSendTestToSelf}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-1.5 shadow-2xs cursor-pointer transition-all active:scale-95"
              title="Send a sample preview to your own WhatsApp"
            >
              <Send className="w-3.5 h-3.5 text-emerald-600" />
              <span>Test on WhatsApp</span>
            </button>
          </div>
        </div>

        {/* Template Selector Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => {
                triggerSoftHaptic();
                setActiveTemplateKey(tpl.template_key);
              }}
              className={`px-3.5 py-2 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTemplateKey === tpl.template_key
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tpl.template_name}
            </button>
          ))}
        </div>

        {/* View Mode Toggle Bar */}
        <div className="flex items-center justify-between bg-slate-100 p-1.5 rounded-2xl">
          <div className="text-xs font-bold text-slate-700 px-2 flex items-center space-x-1.5">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>{currentTemplate?.template_name}</span>
            {activeConfig?.desc && (
              <span className="hidden sm:inline text-slate-400 font-normal">
                — {activeConfig.desc}
              </span>
            )}
          </div>

          <div className="flex bg-white rounded-xl p-0.5 shadow-2xs border border-slate-200">
            <button
              onClick={() => {
                triggerSoftHaptic();
                setTemplateViewMode('preview');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center space-x-1.5 transition-all cursor-pointer ${
                templateViewMode === 'preview'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Full Details Preview</span>
            </button>
            <button
              onClick={() => {
                triggerSoftHaptic();
                setTemplateViewMode('editor');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center space-x-1.5 transition-all cursor-pointer ${
                templateViewMode === 'editor'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Template</span>
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        {templateViewMode === 'preview' ? (
          /* FULL DETAILS PREVIEW MODE */
          <div className="space-y-4">
            {/* Authentic WhatsApp Bubble */}
            <div className="p-4 sm:p-6 rounded-3xl bg-[#ECE5DD] border border-[#DDD4C8] shadow-inner relative overflow-hidden">
              <div className="max-w-md mx-auto">
                {/* Chat Top Banner */}
                <div className="flex items-center justify-between bg-emerald-800 text-white px-3.5 py-2 rounded-2xl mb-3 shadow-xs">
                  <div className="flex items-center space-x-2">
                    <MessageCircle className="w-4 h-4 fill-emerald-200 text-emerald-800" />
                    <span className="text-xs font-extrabold">{currentGym?.gym_name || 'GymStax Fitness'}</span>
                  </div>
                  <span className="text-[10px] bg-emerald-700/60 text-emerald-200 px-2 py-0.5 rounded-md font-mono">
                    Official Message
                  </span>
                </div>

                {/* Message Bubble */}
                <div className="p-4 rounded-2xl rounded-tr-none bg-[#DCF8C6] border border-[#C5E1A5] text-slate-900 shadow-sm relative text-xs leading-relaxed font-sans whitespace-pre-wrap">
                  {sampleRendered}
                  <div className="flex items-center justify-end space-x-1 mt-2 text-[10px] text-emerald-800/60 font-semibold">
                    <span>10:30 AM</span>
                    <span className="text-emerald-600 font-bold">✓✓</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Sample Data Breakdown Drawer */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Info className="w-4 h-4 text-emerald-600" />
                  <span className="font-extrabold text-xs text-slate-800">
                    Full Details Breakdown (Resolved Values)
                  </span>
                </div>
                <button
                  onClick={() => setShowFullVariables(!showFullVariables)}
                  className="text-xs font-bold text-emerald-700 hover:underline flex items-center space-x-0.5 cursor-pointer"
                >
                  <span>{showFullVariables ? 'Hide Values' : 'Show Values'}</span>
                  {showFullVariables ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {showFullVariables && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Member Name</span>
                    <span className="font-extrabold text-slate-800 text-xs">{sampleVars.member_name}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Plan & Batch</span>
                    <span className="font-extrabold text-slate-800 text-xs">{sampleVars.plan} ({sampleVars.batch})</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Amount & Mode</span>
                    <span className="font-extrabold text-slate-800 text-xs">₹{sampleVars.amount} via {sampleVars.payment_mode}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Receipt Number</span>
                    <span className="font-extrabold text-slate-800 text-xs font-mono">{sampleVars.receipt_no}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Validity Period</span>
                    <span className="font-extrabold text-slate-800 text-xs">{sampleVars.valid_from} → {sampleVars.valid_till}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Balance Due</span>
                    <span className="font-extrabold text-emerald-700 text-xs">₹{sampleVars.balance_due} ({sampleVars.payment_status})</span>
                  </div>
                  <div className="col-span-2 sm:col-span-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Digital Pass URL</span>
                    <span className="font-extrabold text-emerald-600 text-xs break-all">{sampleVars.membership_url}</span>
                  </div>
                </div>
              )}

              <div className="pt-2 flex gap-2">
                <button
                  onClick={() => setTemplateViewMode('editor')}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Customize Template Text</span>
                </button>
                <button
                  onClick={handleSendTestToSelf}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Test to WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* TEMPLATE EDITOR MODE */
          <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
            <div className="flex justify-between items-center">
              <span className="font-bold text-xs text-slate-700">
                {currentTemplate?.template_name} Raw Content
              </span>
              <span className="text-[10px] text-slate-400">
                {templateText.length} characters
              </span>
            </div>

            <textarea
              value={templateText}
              onChange={(e) => setTemplateText(e.target.value)}
              rows={12}
              className="w-full p-4 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed resize-none shadow-2xs"
            />

            {/* Grouped Dynamic Placeholders Chips */}
            <div className="space-y-3 pt-1">
              <label className="block text-[11px] font-bold text-slate-500 uppercase">
                Available Dynamic Variables (Click chip to insert)
              </label>

              {AVAILABLE_TEMPLATE_VARIABLES.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    {cat.category}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          triggerSoftHaptic();
                          setTemplateText((prev) => `${prev} ${item.key}`);
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 border border-slate-200 rounded-lg text-[11px] font-mono font-semibold text-slate-700 transition-all cursor-pointer flex items-center space-x-1 shadow-2xs"
                        title={`${item.label} (Example: ${item.sample})`}
                      >
                        <span>{item.key}</span>
                        <span className="text-[9px] text-slate-400 font-sans">({item.label})</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex gap-2.5">
              <button
                onClick={handleResetToDefault}
                className="py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>

              <button
                onClick={handleSaveTemplate}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center space-x-1.5 shadow-md shadow-emerald-600/30 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Template</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Subview 4: Import / Export Data
  if (activeSection === 'import_export') {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setActiveSection('menu')}
          className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center space-x-1 py-1 cursor-pointer"
        >
          <span>← Back to More</span>
        </button>

        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Import & Export</h2>
          <p className="text-xs text-slate-500 mt-0.5">Download or import your gym data anytime in CSV format</p>
        </div>

        <div className="space-y-3">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900">Bulk Import Members (CSV)</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                New
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Switching from Excel or another software? Import your entire member list in one tap.
            </p>
            <button
              onClick={() => setShowBulkImportModal(true)}
              className="py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center space-x-1.5 cursor-pointer mt-2 shadow-xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Import Members CSV</span>
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
            <h3 className="font-extrabold text-sm text-slate-900">Export Payments Ledger</h3>
            <p className="text-xs text-slate-500">
              Download all recorded fee collections, payment modes, and dues in spreadsheet format.
            </p>
            <button
              onClick={handleExportPaymentsCSV}
              className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center space-x-1.5 cursor-pointer mt-2"
            >
              <Download className="w-4 h-4" />
              <span>Export Payments CSV</span>
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
            <h3 className="font-extrabold text-sm text-slate-900">Export Members Register</h3>
            <p className="text-xs text-slate-500">
              Download complete register of all gym members with batch, dates, and status.
            </p>
            <button
              onClick={handleExportMembersCSV}
              className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center space-x-1.5 cursor-pointer mt-2"
            >
              <Download className="w-4 h-4" />
              <span>Export Members CSV</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT VIEW: MAIN MORE MENU
  return (
    <div className="space-y-4">
      {/* Account Info Bar */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-500">
        <span>Owner: <strong className="text-slate-800">{currentUser?.owner_name || currentUser?.email}</strong></span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          {!isCloudConnected ? 'Not Configured' : isOnline ? 'Cloud Active' : 'Reconnecting'}
        </span>
      </div>

      {/* GymStax Platform Subscription Card (Subtle & Non-intrusive) */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-soft-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-slate-900 text-white shrink-0">
              <ShieldCheck className="w-5 h-5 text-brand-500" />
            </div>
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-500">
                GymStax Platform Access
              </h3>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span className="text-sm font-black text-slate-900 capitalize">
                  {subscriptionStatus === 'trial' ? '10-Day Free Trial' : `${subscriptionStatus} Subscription`}
                </span>
                {subscriptionStatus === 'trial' && (
                  <span className="text-[11px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                    {getTrialDaysRemaining(subscription)} days left
                  </span>
                )}
                {subscriptionStatus === 'active' && (
                  <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                    {getSubscriptionDaysRemaining(subscription) !== null
                      ? `${getSubscriptionDaysRemaining(subscription)} days left`
                      : 'Active'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <a
            href={getAdminWhatsAppUrl(currentGym?.gym_name, currentUser?.owner_name, currentGym?.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-3 py-1.5 rounded-xl border border-brand-200 transition shrink-0 ml-2"
          >
            Manage
          </a>
        </div>
      </div>

      {/* Menu Cards */}
      <div className="bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-soft-sm">
        {/* 1. Account & Gym Settings */}
        <div
          onClick={() => setActiveSection('account')}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
              <Settings className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Gym Settings</h3>
              <p className="text-xs text-slate-400">Gym profile, address, UPI ID & invoice prefix</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>

        {/* 2. Business Reports */}
        <div
          onClick={() => setActiveSection('reports')}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Business Reports</h3>
              <p className="text-xs text-slate-400">Revenue stats, cash vs online & batch breakdown</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>

        {/* 3. WhatsApp Templates */}
        <div
          onClick={() => setActiveSection('templates')}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">WhatsApp Reminder Templates</h3>
              <p className="text-xs text-slate-400">Receipts, expiry notices & balance reminders</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>

        {/* 4. Gym Expense Tracker */}
        <div
          onClick={() => setShowExpenseModal(true)}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900">Gym Expense Tracker</h3>
                {metrics.monthExpenseTotal > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    -₹{metrics.monthExpenseTotal.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">Rent, electricity bills, trainer salary & net profit</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>

        {/* 5. Import & Export */}
        <div
          onClick={() => setActiveSection('import_export')}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Import & Export Data</h3>
              <p className="text-xs text-slate-400">Bulk import & export members & payment ledgers</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>

        {/* 6. 24x7 Chat & Call Support */}
        <div
          onClick={() => setShowSupportModal(true)}
          className="p-4 flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-sm text-slate-900">24x7 Chat & Call Support</h3>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="text-xs text-slate-400">WhatsApp & Call Helpdesk: 8816925215</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>
      </div>

      {/* Log Out Button */}
      <button
        onClick={logOut}
        className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-600 font-extrabold text-xs flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-soft-sm"
      >
        <LogOut className="w-4 h-4" />
        <span>Log Out from GymStax</span>
      </button>

      {/* Submodals */}
      {showExpenseModal && (
        <ExpenseTrackerModal
          isOpen={showExpenseModal}
          onClose={() => setShowExpenseModal(false)}
        />
      )}

      {showBulkImportModal && (
        <BulkImportModal
          isOpen={showBulkImportModal}
          onClose={() => setShowBulkImportModal(false)}
        />
      )}

      {showSupportModal && (
        <SupportModal
          isOpen={showSupportModal}
          onClose={() => setShowSupportModal(false)}
        />
      )}
    </div>
  );
};
