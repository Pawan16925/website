import React, { useState, useEffect, useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDisplayDate, parseDisplayDateToISO, isValidDisplayDate } from '../../utils/dateUtils';

interface DateInputProps {
  value: string; // Database ISO format (YYYY-MM-DD)
  onChange: (isoDate: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  className?: string;
  min?: string;
  max?: string;
}

export const DateInput: React.FC<DateInputProps> = ({
  value,
  onChange,
  label,
  placeholder = 'DD/MM/YYYY',
  disabled = false,
  readOnly = false,
  required = false,
  className = '',
  min,
  max
}) => {
  const [displayText, setDisplayText] = useState<string>(() => {
    return value ? formatDisplayDate(value) : '';
  });

  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  // Sync internal display when external ISO value changes
  useEffect(() => {
    if (value) {
      const formatted = formatDisplayDate(value);
      if (formatted !== 'N/A') {
        setDisplayText(formatted);
      }
    } else {
      setDisplayText('');
    }
  }, [value]);

  // Handle direct text typing in DD/MM/YYYY format
  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/[^\d/]/g, '');

    // Auto-insert slash after day and month if user is typing continuous digits
    if (!displayText.endsWith('/') && (raw.length === 2 || raw.length === 5)) {
      raw += '/';
    }

    // Limit to 10 characters (DD/MM/YYYY)
    if (raw.length > 10) {
      raw = raw.slice(0, 10);
    }

    setDisplayText(raw);

    // If complete 10-char date DD/MM/YYYY, parse and emit ISO
    if (raw.length === 10 && isValidDisplayDate(raw)) {
      const iso = parseDisplayDateToISO(raw);
      if (iso) {
        onChange(iso);
      }
    }
  };

  // Open calendar popup
  const handleCalendarClick = () => {
    if (disabled || readOnly) return;
    try {
      if (hiddenPickerRef.current) {
        if (typeof hiddenPickerRef.current.showPicker === 'function') {
          hiddenPickerRef.current.showPicker();
        } else {
          hiddenPickerRef.current.click();
        }
      }
    } catch {
      hiddenPickerRef.current?.click();
    }
  };

  // When selected from calendar picker (picker returns YYYY-MM-DD)
  const handlePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedISO = e.target.value;
    if (selectedISO) {
      onChange(selectedISO);
      setDisplayText(formatDisplayDate(selectedISO));
    }
  };

  return (
    <div className="w-full">
      {label && (
        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          value={displayText}
          onChange={handleTextChange}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          className={`w-full pl-3 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 ${
            readOnly ? 'bg-slate-50 cursor-not-allowed' : ''
          } ${className}`}
        />

        {/* Calendar Trigger Icon */}
        <button
          type="button"
          onClick={handleCalendarClick}
          disabled={disabled || readOnly}
          aria-label="Open calendar"
          className="absolute right-2.5 p-1 text-slate-400 hover:text-brand-600 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Calendar className="w-4 h-4" />
        </button>

        {/* Hidden Native Picker */}
        <input
          ref={hiddenPickerRef}
          type="date"
          value={value || ''}
          min={min}
          max={max}
          onChange={handlePickerChange}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only opacity-0 absolute pointer-events-none w-0 h-0"
        />
      </div>
      <p className="text-[10px] text-slate-400 mt-0.5">Format: DD/MM/YYYY</p>
    </div>
  );
};
