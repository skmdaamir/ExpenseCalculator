import React, { useState, useMemo } from 'react';
import { FileSpreadsheet, Check, AlertCircle } from 'lucide-react';
import { Modal } from './UI/Modal';
import { Button } from './UI/Button';
import { CATEGORIES, formatCurrency } from '../utils/formatters';

const parseNumber = (val) => {
  if (!val) return NaN;
  const cleaned = String(val).replace(/[₹$,€£\s,]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : NaN;
};

const normalizeDate = (val) => {
  if (!val) return null;
  const trimmed = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }
  return null;
};

const matchParticipant = (val, participants) => {
  if (!val || !participants.length) return null;
  const q = String(val).trim().toLowerCase();
  if (!q) return null;
  return (
    participants.find(p => p.name.toLowerCase() === q) ||
    participants.find(p => p.name.toLowerCase().split(' ')[0] === q) ||
    participants.find(p => p.name.toLowerCase().includes(q)) ||
    null
  );
};

const matchCategory = (val) => {
  if (!val) return null;
  const q = String(val).trim().toLowerCase();
  const found = CATEGORIES.find(
    c => c.id === q || c.label.toLowerCase().includes(q)
  );
  if (found) return found.id;
  if (q.includes('hotel') || q.includes('villa') || q.includes('stay') || q.includes('room')) return 'accommodation';
  if (q.includes('cab') || q.includes('taxi') || q.includes('petrol') || q.includes('fuel') || q.includes('flight')) return 'travel';
  if (q.includes('lunch') || q.includes('dinner') || q.includes('breakfast') || q.includes('drinks') || q.includes('snack')) return 'food';
  if (q.includes('gift') || q.includes('present')) return 'gift';
  return null;
};

export const PasteExcelModal = ({
  isOpen,
  onClose,
  participants = [],
  currency = 'INR',
  onImportRows
}) => {
  const managers = participants.filter(p => p.is_manager);
  const defaultManager = managers[0] || participants[0];
  const today = new Date().toISOString().split('T')[0];

  const [rawText, setRawText] = useState('');
  const [defaultType, setDefaultType] = useState('pool_expense');
  const [defaultPayerId, setDefaultPayerId] = useState('');
  const [error, setError] = useState('');

  const effectiveDefaultPayer = useMemo(() => {
    if (defaultPayerId && participants.some(p => p.id === defaultPayerId)) {
      return defaultPayerId;
    }
    if (defaultType === 'pool_expense') {
      return defaultManager?.id || participants[0]?.id || '';
    }
    return participants.find(p => !p.is_manager)?.id || participants[0]?.id || '';
  }, [defaultPayerId, defaultType, defaultManager, participants]);

  const parsedRows = useMemo(() => {
    if (!rawText.trim()) return [];
    const lines = rawText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    const rows = [];
    lines.forEach((line, idx) => {
      // Split by tab first (Excel copy-paste), otherwise comma
      const cells = line.includes('\t')
        ? line.split('\t').map(c => c.trim())
        : line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));

      if (cells.length < 2) return;

      // Skip header row if no valid positive amount exists
      const amountCellIdx = cells.findIndex(c => !Number.isNaN(parseNumber(c)));
      if (amountCellIdx === -1) return;

      const amount = parseNumber(cells[amountCellIdx]);
      let detectedDate = today;
      let detectedPayer = null;
      let detectedCategory = 'misc';
      const titleCandidates = [];

      cells.forEach((cell, cIdx) => {
        if (cIdx === amountCellIdx || !cell) return;

        const d = normalizeDate(cell);
        if (d) {
          detectedDate = d;
          return;
        }

        const p = matchParticipant(cell, participants);
        if (p && !detectedPayer) {
          detectedPayer = p;
          return;
        }

        const cat = matchCategory(cell);
        if (cat && titleCandidates.length > 0) {
          detectedCategory = cat;
          return;
        }

        titleCandidates.push(cell);
      });

      const title = titleCandidates.join(' - ').trim() || (defaultType === 'pool_deposit' ? 'Pool Deposit' : `Item ${idx + 1}`);
      const paidById = detectedPayer?.id || effectiveDefaultPayer;

      rows.push({
        type: defaultType,
        title,
        category: defaultType === 'pool_deposit' ? 'misc' : detectedCategory,
        amount,
        quantity: 1,
        paid_by_id: paidById,
        paidByName: participants.find(p => p.id === paidById)?.name || 'Unknown',
        manager_id: defaultType === 'pool_deposit' || defaultType === 'pool_expense' ? (defaultManager?.id || paidById) : null,
        date: detectedDate,
        notes: 'Imported from Excel',
        split_between: defaultType === 'pool_deposit' ? [] : participants.map(p => p.id)
      });
    });

    return rows;
  }, [rawText, defaultType, effectiveDefaultPayer, participants, defaultManager, today]);

  const handleImport = () => {
    if (parsedRows.length === 0) {
      setError('No valid rows found. Make sure each line has at least an Item name and a numeric Amount.');
      return;
    }
    onImportRows(parsedRows);
    setRawText('');
    setError('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Paste from Excel / CSV"
      subtitle="Copy rows straight from Excel or Google Sheets and paste below"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">How it works:</span> Select rows in Excel (e.g. <code className="px-1 py-0.5 rounded bg-white/80 dark:bg-slate-800">Dinner   3500   Rohan</code> or <code className="px-1 py-0.5 rounded bg-white/80 dark:bg-slate-800">Hotel, 12000</code>), press <strong>Ctrl+C</strong>, and paste here.
          </div>
        </div>

        {/* Default Settings for Imported Rows */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Type for these rows
            </label>
            <select
              value={defaultType}
              onChange={(e) => {
                setDefaultType(e.target.value);
                setDefaultPayerId('');
              }}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="pool_expense">Paid from Pool (Manager spent)</option>
              <option value="pool_deposit">Deposit to Pool (Friend gave cash)</option>
              <option value="direct_expense">Paid by Friend (Out of pocket)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Default Paid By (if not in row)
            </label>
            <select
              value={effectiveDefaultPayer}
              onChange={(e) => setDefaultPayerId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
            >
              {participants.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.is_manager ? '(Manager)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Paste Textarea */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Paste Excel / CSV Data
          </label>
          <textarea
            rows={5}
            placeholder={"Villa Advance\t14000\tRohan\nLunch at Beach\t2400\tPriya\nCab to Airport, 1200, Aman"}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setError('');
            }}
            className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>

        {/* Live Preview */}
        {parsedRows.length > 0 && (
          <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <div className="bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>Preview ({parsedRows.length} rows ready)</span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Total: {formatCurrency(parsedRows.reduce((s, r) => s + r.amount, 0), currency)}
              </span>
            </div>
            <div className="max-h-40 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="p-2">Date</th>
                    <th className="p-2">Item</th>
                    <th className="p-2">Paid By</th>
                    <th className="p-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedRows.map((row, i) => (
                    <tr key={i}>
                      <td className="p-2 text-slate-500">{row.date}</td>
                      <td className="p-2 font-semibold text-slate-900 dark:text-white">{row.title}</td>
                      <td className="p-2 text-slate-600 dark:text-slate-300">{row.paidByName}</td>
                      <td className="p-2 text-right font-bold text-slate-900 dark:text-white">
                        {formatCurrency(row.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Check}
            disabled={parsedRows.length === 0}
            onClick={handleImport}
          >
            Import {parsedRows.length > 0 ? `${parsedRows.length} Rows` : 'Rows'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
