import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Search,
  Download,
  FileText,
  Check,
  X,
  Copy,
  Users,
  ShieldCheck,
  ArrowRight,
  ArrowDownLeft,
  Wallet,
  CreditCard,
  Table,
  List,
  FileSpreadsheet,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  ChevronDown
} from 'lucide-react';
import { Card } from './UI/Card';
import { Button } from './UI/Button';
import { PasteExcelModal } from './PasteExcelModal';
import {
  formatCurrency,
  formatDate,
  CATEGORIES,
  getCategoryMeta,
  CURRENCY_SYMBOLS
} from '../utils/formatters';

const AVATAR_COLORS = [
  '#0d9488', '#2563eb', '#f59e0b', '#ec4899', '#8b5cf6', '#10b981', '#06b6d4', '#e11d48'
];

export const ExcelSheetView = ({
  event,
  participants = [],
  transactions = [],
  finances,
  currency = 'INR',
  quickAddInputRef,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onBulkImport,
  onAddParticipant,
  onUpdateParticipant,
  onRemoveParticipant,
  onSwitchTab,
  onOpenReport
}) => {
  const managers = participants.filter(p => p.is_manager);
  const defaultManager = managers[0] || participants[0];
  const today = new Date().toISOString().split('T')[0];

  const participantMap = new Map(participants.map(p => [p.id, p]));
  const { participantsSummary = [], settlements = [] } = finances || {};

  // --- Quick Add Row State ---
  const [newType, setNewType] = useState('pool_expense');
  const [newDate, setNewDate] = useState(today);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('food');
  const [newPaidById, setNewPaidById] = useState('');
  const [newManagerId, setNewManagerId] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newSplitBetween, setNewSplitBetween] = useState([]);
  const [showQuickSplitPopover, setShowQuickSplitPopover] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [justAddedId, setJustAddedId] = useState(null);

  // --- Filter & View State ---
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [mobileView, setMobileView] = useState('cards'); // 'cards' | 'grid'
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);

  // --- Inline Cell Editing State (Desktop Grid) ---
  const [editingCell, setEditingCell] = useState(null); // { txId, field }
  const [editValue, setEditValue] = useState('');
  const [activeSplitRowId, setActiveSplitRowId] = useState(null);
  const [expandedMobileTxId, setExpandedMobileTxId] = useState(null);

  // --- Inline Member Add / Edit State ---
  const [friendName, setFriendName] = useState('');
  const [friendUpi, setFriendUpi] = useState('');
  const [friendIsMgr, setFriendIsMgr] = useState(false);
  const [editingMember, setEditingMember] = useState(null); // { id, field }
  const [memberEditVal, setMemberEditVal] = useState('');

  const internalInputRef = useRef(null);
  const titleInputRef = quickAddInputRef || internalInputRef;
  const splitContainerRef = useRef(null);

  // Keep defaults aligned when event or participants change
  useEffect(() => {
    setNewSplitBetween(participants.map(p => p.id));
    setNewManagerId(defaultManager?.id || participants[0]?.id || '');
    if (newType === 'pool_expense') {
      setNewPaidById(defaultManager?.id || participants[0]?.id || '');
    } else {
      const firstFriend = participants.find(p => !p.is_manager) || participants[0];
      setNewPaidById(firstFriend?.id || '');
    }
  }, [event?.id, participants.length]);

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (splitContainerRef.current && !splitContainerRef.current.contains(e.target)) {
        setShowQuickSplitPopover(false);
      }
      if (!e.target.closest('[data-split-popover]')) {
        setActiveSplitRowId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleModeChange = (mode) => {
    setNewType(mode);
    setQuickError('');
    if (mode === 'pool_expense') {
      setNewPaidById(defaultManager?.id || participants[0]?.id || '');
    } else {
      const firstFriend = participants.find(p => !p.is_manager) || participants[0];
      setNewPaidById(firstFriend?.id || '');
    }
  };

  const toggleQuickSplit = (pid) => {
    setNewSplitBetween(prev => {
      if (prev.includes(pid)) {
        if (prev.length === 1) return prev;
        return prev.filter(id => id !== pid);
      }
      return [...prev, pid];
    });
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    setQuickError('');

    const numAmount = parseFloat(newAmount);
    if (!numAmount || numAmount <= 0) {
      setQuickError('Enter a valid amount');
      return;
    }

    const effectiveTitle = newTitle.trim() || (newType === 'pool_deposit' ? 'Pool Deposit' : '');
    if (!effectiveTitle) {
      setQuickError('Enter an item name');
      titleInputRef.current?.focus();
      return;
    }

    const payerId = newPaidById || participants[0]?.id;
    const mgrId = newManagerId || defaultManager?.id || payerId;

    const txData = {
      type: newType,
      title: effectiveTitle,
      category: newType === 'pool_deposit' ? 'misc' : newCategory,
      amount: numAmount,
      quantity: 1,
      paid_by_id: payerId,
      manager_id: newType === 'pool_deposit' ? mgrId : (newType === 'pool_expense' ? payerId : null),
      date: newDate || today,
      notes: '',
      split_between: newType === 'pool_deposit'
        ? []
        : (newSplitBetween.length > 0 ? newSplitBetween : participants.map(p => p.id))
    };

    const created = await onAddTransaction(txData);
    if (created?.id) {
      setJustAddedId(created.id);
      setTimeout(() => setJustAddedId(null), 1800);
    }

    setNewTitle('');
    setNewAmount('');
    setShowQuickSplitPopover(false);
    titleInputRef.current?.focus();
  };

  // --- Inline Cell Editing Handlers ---
  const startEditCell = (txId, field, initialVal) => {
    setEditingCell({ txId, field });
    setEditValue(String(initialVal ?? ''));
  };

  const commitEditCell = () => {
    if (!editingCell) return;
    const { txId, field } = editingCell;
    const tx = transactions.find(t => t.id === txId);
    if (!tx) {
      setEditingCell(null);
      return;
    }

    if (field === 'title') {
      const trimmed = editValue.trim();
      if (trimmed && trimmed !== tx.title) {
        onUpdateTransaction(txId, { title: trimmed });
      }
    } else if (field === 'amount') {
      const num = parseFloat(editValue);
      if (num > 0 && num !== Number(tx.amount)) {
        onUpdateTransaction(txId, { amount: num });
      }
    } else if (field === 'notes') {
      if (editValue.trim() !== (tx.notes || '')) {
        onUpdateTransaction(txId, { notes: editValue.trim() });
      }
    }
    setEditingCell(null);
  };

  const handleRowTypeChange = (tx, targetType) => {
    const patch = { type: targetType };
    if (targetType === 'pool_deposit') {
      patch.split_between = [];
      patch.manager_id = defaultManager?.id || participants[0]?.id || null;
      patch.category = 'misc';
    } else {
      patch.split_between = tx.split_between?.length > 0
        ? tx.split_between
        : participants.map(p => p.id);
      if (targetType === 'pool_expense') {
        const mgr = defaultManager?.id || tx.paid_by_id;
        patch.paid_by_id = mgr;
        patch.manager_id = mgr;
      } else {
        patch.manager_id = null;
      }
    }
    onUpdateTransaction(tx.id, patch);
  };

  const toggleRowSplitParticipant = (tx, pid) => {
    const current = tx.split_between?.length > 0
      ? tx.split_between
      : participants.map(p => p.id);

    let next;
    if (current.includes(pid)) {
      if (current.length === 1) return; // keep at least 1
      next = current.filter(id => id !== pid);
    } else {
      next = [...current, pid];
    }
    onUpdateTransaction(tx.id, { split_between: next });
  };

  const handleDuplicateRow = (tx) => {
    onAddTransaction({
      type: tx.type,
      title: `${tx.title} (Copy)`,
      category: tx.category || 'misc',
      amount: Number(tx.amount) || 0,
      quantity: tx.quantity || 1,
      paid_by_id: tx.paid_by_id,
      manager_id: tx.manager_id || null,
      date: tx.date || today,
      notes: tx.notes || '',
      split_between: tx.type === 'pool_deposit' ? [] : (tx.split_between || participants.map(p => p.id))
    });
  };

  // --- Filtered Rows & Totals ---
  const filteredTransactions = transactions.filter(tx => {
    const payerName = participantMap.get(tx.paid_by_id)?.name || '';
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      tx.title.toLowerCase().includes(q) ||
      payerName.toLowerCase().includes(q) ||
      (tx.notes && tx.notes.toLowerCase().includes(q));
    const matchesType = filterType === 'all' || tx.type === filterType;
    const matchesCategory = filterCategory === 'all' || tx.category === filterCategory;
    return matchesSearch && matchesType && matchesCategory;
  });

  const filteredDepositSum = filteredTransactions
    .filter(t => t.type === 'pool_deposit')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const filteredExpenseSum = filteredTransactions
    .filter(t => t.type !== 'pool_deposit')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  // --- CSV Export ---
  const handleQuickCsvExport = () => {
    const headers = ['Date', 'Type', 'Item', 'Category', 'Paid By', 'Split Count', 'Amount', 'Notes'];
    const lines = [headers.join(',')];
    filteredTransactions.forEach(tx => {
      const payer = participantMap.get(tx.paid_by_id)?.name || '';
      const splitCount = tx.type === 'pool_deposit'
        ? 0
        : (tx.split_between?.length || participants.length);
      lines.push([
        `"${tx.date || ''}"`,
        `"${tx.type}"`,
        `"${(tx.title || '').replace(/"/g, '""')}"`,
        `"${tx.category || 'misc'}"`,
        `"${payer.replace(/"/g, '""')}"`,
        splitCount,
        Number(tx.amount) || 0,
        `"${(tx.notes || '').replace(/"/g, '""')}"`
      ].join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(event?.title || 'PoolSplit').replace(/[^a-z0-9]/gi, '_')}_Sheet.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // --- Member Quick Add & Inline Edit ---
  const handleQuickAddFriend = (e) => {
    e.preventDefault();
    if (!friendName.trim()) return;
    const color = AVATAR_COLORS[participants.length % AVATAR_COLORS.length];
    onAddParticipant({
      name: friendName.trim(),
      upi_id: friendUpi.trim(),
      is_manager: friendIsMgr,
      color
    });
    setFriendName('');
    setFriendUpi('');
    setFriendIsMgr(false);
  };

  const commitMemberEdit = () => {
    if (!editingMember) return;
    const { id, field } = editingMember;
    const member = participants.find(p => p.id === id);
    if (member) {
      if (field === 'name' && memberEditVal.trim() && memberEditVal.trim() !== member.name) {
        onUpdateParticipant(id, { name: memberEditVal.trim() });
      } else if (field === 'upi_id' && memberEditVal.trim() !== (member.upi_id || '')) {
        onUpdateParticipant(id, { upi_id: memberEditVal.trim() });
      }
    }
    setEditingMember(null);
  };

  const getSplitSummaryLabel = (tx) => {
    if (tx.type === 'pool_deposit') return 'Pool Inflow';
    const ids = tx.split_between?.length > 0 ? tx.split_between : participants.map(p => p.id);
    if (ids.length === participants.length) return `All (${participants.length})`;
    if (ids.length <= 2) {
      return ids.map(id => participantMap.get(id)?.name?.split(' ')[0]).filter(Boolean).join(', ');
    }
    return `${ids.length} of ${participants.length}`;
  };

  return (
    <div className="space-y-4 sm:space-y-5 mb-8">

      {/* 1. LIVE "WHO PAYS WHOM" RESULT STRIP (Like Excel's Summary Formula Box) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-shrink-0">
            {settlements.length === 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            )}
            Settlement:
          </span>

          {settlements.length === 0 ? (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              All balanced to zero — no pending payments!
            </span>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              {settlements.slice(0, 3).map((s, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-lg bg-brand-50 dark:bg-brand-950/50 text-slate-800 dark:text-slate-200 border border-brand-200/70 dark:border-brand-800/60"
                >
                  <span className="text-rose-600 dark:text-rose-400 font-bold">{s.fromName.split(' ')[0]}</span>
                  <span className="text-slate-400">→</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">{s.toName.split(' ')[0]}</span>
                  <span className="font-mono font-extrabold text-brand-700 dark:text-brand-300 ml-0.5">
                    {formatCurrency(s.amount, currency)}
                  </span>
                </span>
              ))}
              {settlements.length > 3 && (
                <span className="text-[11px] text-slate-500 font-medium">
                  +{settlements.length - 3} more
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSwitchTab('settle')}
          className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 self-start sm:self-center flex-shrink-0"
        >
          <span>Full Settle & WhatsApp</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 2. EXCEL-STYLE QUICK ENTRY ROW (Zero Modals!) */}
      <Card className="border-2 border-brand-500/25 dark:border-brand-500/20 bg-white dark:bg-slate-900 shadow-sm overflow-visible">
        <form onSubmit={handleQuickAdd} className="p-3 sm:p-4 space-y-3">
          {/* Top Bar: Mode Pills + Keyboard Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                + Add Row:
              </span>

              <button
                type="button"
                onClick={() => handleModeChange('pool_expense')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  newType === 'pool_expense'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Paid from Pool</span>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('pool_deposit')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  newType === 'pool_deposit'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Deposit to Pool</span>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('direct_expense')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  newType === 'direct_expense'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Paid by Friend</span>
              </button>
            </div>

            <span className="hidden lg:inline text-[11px] text-slate-400">
              {newType === 'pool_deposit'
                ? 'Friend gives cash/UPI to Pool Manager'
                : newType === 'pool_expense'
                ? 'Manager spends from collected pool'
                : 'Friend pays directly from own pocket'}
              {' • '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                Enter
              </kbd> to add
            </span>
          </div>

          {/* Inline Spreadsheet Inputs Grid */}
          <div className="grid grid-cols-12 gap-2 items-center">
            {/* Date (2 cols on md+, 5 cols on mobile) */}
            <div className="col-span-5 md:col-span-2">
              <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">Date</label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                title="Date"
                className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </div>

            {/* Item / Description (7 cols on mobile, 3 cols on md+) */}
            <div className="col-span-7 md:col-span-3">
              <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">
                {newType === 'pool_deposit' ? 'Note (Optional)' : 'Item / Expense *'}
              </label>
              <input
                ref={titleInputRef}
                type="text"
                placeholder={
                  newType === 'pool_deposit'
                    ? 'Pool Deposit (optional label)'
                    : 'Item name (e.g. Dinner, Cab, Gift)'
                }
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  setQuickError('');
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </div>

            {/* Paid By (6 cols on mobile, 2 cols on md+) */}
            <div className="col-span-6 md:col-span-2">
              <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">
                {newType === 'pool_deposit' ? 'From Friend' : 'Paid By'}
              </label>
              <select
                value={newPaidById}
                onChange={(e) => setNewPaidById(e.target.value)}
                title={newType === 'pool_deposit' ? 'Depositing Friend' : 'Who Paid'}
                className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              >
                {participants.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name.split(' ')[0]} {p.is_manager ? '(Mgr)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Category OR To Manager (6 cols on mobile, 2 cols on md+) */}
            <div className="col-span-6 md:col-span-2">
              {newType === 'pool_deposit' ? (
                <>
                  <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">To Manager</label>
                  {managers.length > 1 ? (
                    <select
                      value={newManagerId}
                      onChange={(e) => setNewManagerId(e.target.value)}
                      className="w-full px-2.5 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 focus:outline-none"
                    >
                      {managers.map(m => (
                        <option key={m.id} value={m.id}>To: {m.name.split(' ')[0]}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="w-full px-2.5 py-2 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                      → {defaultManager?.name?.split(' ')[0] || 'Manager'} Pool
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </>
              )}
            </div>

            {/* Split Popover Trigger (5 cols on mobile, 1 col on md+ - or combined) */}
            {newType !== 'pool_deposit' ? (
              <div className="col-span-5 md:col-span-1 relative" ref={splitContainerRef}>
                <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">Split</label>
                <button
                  type="button"
                  onClick={() => setShowQuickSplitPopover(prev => !prev)}
                  title="Choose who shares this expense"
                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-1 hover:border-brand-500/60"
                >
                  <span className="truncate">
                    {newSplitBetween.length === participants.length
                      ? `All (${participants.length})`
                      : `${newSplitBetween.length}/${participants.length}`}
                  </span>
                  <ChevronDown className="w-3 h-3 flex-shrink-0 text-slate-400" />
                </button>

                {showQuickSplitPopover && (
                  <div className="absolute right-0 md:left-0 top-full mt-1.5 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-2.5 z-50">
                    <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Split Among</span>
                      <button
                        type="button"
                        onClick={() => setNewSplitBetween(participants.map(p => p.id))}
                        className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        Select All
                      </button>
                    </div>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {participants.map(p => {
                        const checked = newSplitBetween.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleQuickSplit(p.id)}
                              className="rounded text-brand-600 focus:ring-brand-500"
                            />
                            <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                              {p.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden md:block md:col-span-1 text-center text-[11px] text-slate-400 font-medium">
                —
              </div>
            )}

            {/* Amount & Submit Button */}
            <div className={`${newType !== 'pool_deposit' ? 'col-span-7' : 'col-span-12'} md:col-span-2 flex items-end gap-1.5`}>
              <div className="flex-1 min-w-0">
                <label className="block md:hidden text-[10px] font-semibold text-slate-400 mb-0.5">Amount *</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                    {CURRENCY_SYMBOLS[currency] || '₹'}
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    placeholder="Amount"
                    value={newAmount}
                    onChange={(e) => {
                      setNewAmount(e.target.value);
                      setQuickError('');
                    }}
                    className="w-full pl-6 pr-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-bold text-right font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="sm"
                variant="primary"
                icon={Plus}
                className="py-2 px-3 flex-shrink-0 shadow-sm"
              >
                Add
              </Button>
            </div>
          </div>

          {quickError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{quickError}</span>
            </p>
          )}
        </form>
      </Card>

      {/* 3. SPREADSHEET LEDGER TABLE (Click any cell to edit inline!) */}
      <Card className="border border-slate-200 dark:border-slate-800 shadow-sm overflow-visible">
        {/* Toolbar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-900/60 rounded-t-2xl">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 sm:flex-none sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search rows..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </div>

            {/* Type Filter Pills */}
            <div className="flex items-center bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
              {[
                { id: 'all', label: 'All' },
                { id: 'pool_expense', label: 'From Pool' },
                { id: 'pool_deposit', label: 'Deposits' },
                { id: 'direct_expense', label: 'By Friend' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterType(f.id)}
                  className={`px-2 py-1 rounded-md transition-all ${
                    filterType === f.id
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Category Filter */}
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>

          {/* Right Excel / Export / Mobile View Controls */}
          <div className="flex items-center justify-between lg:justify-end gap-2">
            {/* Mobile View Toggle: Cards vs Grid Table */}
            <div className="flex md:hidden items-center bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setMobileView('cards')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 ${mobileView === 'cards' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'}`}
              >
                <List className="w-3 h-3" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileView('grid')}
                className={`px-2 py-1 rounded-md flex items-center gap-1 ${mobileView === 'grid' ? 'bg-white dark:bg-slate-700 text-brand-600 shadow-xs' : 'text-slate-500'}`}
              >
                <Table className="w-3 h-3" />
                <span>Grid</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-colors"
                title="Copy rows from Excel and paste directly"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Paste Excel</span>
              </button>

              <button
                type="button"
                onClick={handleQuickCsvExport}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
                title="Download Excel CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">CSV</span>
              </button>

              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition-colors"
                title="Generate PDF Report"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Hint bar on desktop */}
        <div className="hidden md:flex items-center justify-between px-4 py-1.5 bg-slate-50/40 dark:bg-slate-900/30 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
          <span>💡 Tip: Click any cell (Item, Amount, Type, Paid By, Date, Split) to edit directly like Excel.</span>
          <span>{filteredTransactions.length} rows</span>
        </div>

        {/* DESKTOP SPREADSHEET TABLE (Also shown on mobile if Grid selected) */}
        <div className={`${mobileView === 'grid' ? 'block' : 'hidden md:block'} overflow-x-auto`}>
          <table className="w-full text-left text-xs border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3 w-10 text-center border-r border-slate-200/70 dark:border-slate-700/70">#</th>
                <th className="py-2.5 px-3 w-32 border-r border-slate-200/70 dark:border-slate-700/70">Date</th>
                <th className="py-2.5 px-3 w-32 border-r border-slate-200/70 dark:border-slate-700/70">Type</th>
                <th className="py-2.5 px-3 min-w-[200px] border-r border-slate-200/70 dark:border-slate-700/70">Item / Description</th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-200/70 dark:border-slate-700/70">Category</th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-200/70 dark:border-slate-700/70">Paid By</th>
                <th className="py-2.5 px-3 w-32 border-r border-slate-200/70 dark:border-slate-700/70">Split Among</th>
                <th className="py-2.5 px-3 w-32 text-right border-r border-slate-200/70 dark:border-slate-700/70">Amount ({currency})</th>
                <th className="py-2.5 px-2 w-16 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No rows yet. Type in the "+ Add Row" bar above and press Enter!
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx, idx) => {
                  const isTitleEditing = editingCell?.txId === tx.id && editingCell?.field === 'title';
                  const isAmountEditing = editingCell?.txId === tx.id && editingCell?.field === 'amount';
                  const isJustAdded = justAddedId === tx.id;
                  const splitIds = tx.split_between?.length > 0
                    ? tx.split_between
                    : participants.map(p => p.id);

                  return (
                    <tr
                      key={tx.id}
                      className={`group transition-colors ${
                        isJustAdded
                          ? 'bg-emerald-50 dark:bg-emerald-950/40'
                          : 'hover:bg-brand-50/30 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* # */}
                      <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-400 border-r border-slate-100 dark:border-slate-800">
                        {idx + 1}
                      </td>

                      {/* Date */}
                      <td className="py-1.5 px-2 border-r border-slate-100 dark:border-slate-800">
                        <input
                          type="date"
                          value={tx.date || today}
                          onChange={(e) => onUpdateTransaction(tx.id, { date: e.target.value })}
                          className="w-full bg-transparent hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 px-1.5 py-1 rounded text-xs text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                      </td>

                      {/* Type */}
                      <td className="py-1.5 px-2 border-r border-slate-100 dark:border-slate-800">
                        <select
                          value={tx.type}
                          onChange={(e) => handleRowTypeChange(tx, e.target.value)}
                          className={`w-full px-2 py-1 rounded-md text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer ${
                            tx.type === 'pool_deposit'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : tx.type === 'pool_expense'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                          }`}
                        >
                          <option value="pool_expense">From Pool</option>
                          <option value="pool_deposit">Deposit</option>
                          <option value="direct_expense">By Friend</option>
                        </select>
                      </td>

                      {/* Item / Title (Click to edit inline) */}
                      <td
                        onClick={() => !isTitleEditing && startEditCell(tx.id, 'title', tx.title)}
                        className="py-1.5 px-2.5 border-r border-slate-100 dark:border-slate-800 cursor-text"
                      >
                        {isTitleEditing ? (
                          <input
                            autoFocus
                            type="text"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitEditCell}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEditCell();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-brand-500 rounded text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <div className="px-1 py-0.5 rounded hover:bg-white dark:hover:bg-slate-800/80 transition-colors">
                            <span className="font-semibold text-slate-900 dark:text-white block">
                              {tx.title}
                            </span>
                            {tx.notes && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-[220px]">
                                {tx.notes}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-1.5 px-2 border-r border-slate-100 dark:border-slate-800">
                        {tx.type === 'pool_deposit' ? (
                          <span className="px-2 text-slate-400 text-[11px]">Pool Inflow</span>
                        ) : (
                          <select
                            value={tx.category || 'misc'}
                            onChange={(e) => onUpdateTransaction(tx.id, { category: e.target.value })}
                            className="w-full bg-transparent hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 px-1.5 py-1 rounded text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          >
                            {CATEGORIES.map(c => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        )}
                      </td>

                      {/* Paid By */}
                      <td className="py-1.5 px-2 border-r border-slate-100 dark:border-slate-800">
                        <select
                          value={tx.paid_by_id}
                          onChange={(e) => onUpdateTransaction(tx.id, {
                            paid_by_id: e.target.value,
                            ...(tx.type === 'pool_expense' ? { manager_id: e.target.value } : {})
                          })}
                          className="w-full bg-transparent hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 px-1.5 py-1 rounded text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        >
                          {participants.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name.split(' ')[0]} {p.is_manager ? '(Mgr)' : ''}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Split Among */}
                      <td className="py-1.5 px-2 border-r border-slate-100 dark:border-slate-800 relative" data-split-popover>
                        {tx.type === 'pool_deposit' ? (
                          <span className="px-2 text-slate-400 text-[11px]">—</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveSplitRowId(activeSplitRowId === tx.id ? null : tx.id)}
                              className="w-full text-left px-2 py-1 rounded hover:bg-white dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between gap-1"
                            >
                              <span className="truncate">{getSplitSummaryLabel(tx)}</span>
                              <ChevronDown className="w-3 h-3 text-slate-400 flex-shrink-0" />
                            </button>

                            {activeSplitRowId === tx.id && (
                              <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2 z-50">
                                <div className="flex items-center justify-between pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase">Split Between</span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateTransaction(tx.id, { split_between: participants.map(p => p.id) })}
                                    className="text-[10px] font-semibold text-brand-600 hover:underline"
                                  >
                                    All
                                  </button>
                                </div>
                                <div className="space-y-1 max-h-44 overflow-y-auto">
                                  {participants.map(p => {
                                    const isChecked = splitIds.includes(p.id);
                                    return (
                                      <label key={p.id} className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs">
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => toggleRowSplitParticipant(tx, p.id)}
                                          className="rounded text-brand-600"
                                        />
                                        <span className="truncate">{p.name}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </td>

                      {/* Amount (Click to edit inline) */}
                      <td
                        onClick={() => !isAmountEditing && startEditCell(tx.id, 'amount', tx.amount)}
                        className="py-1.5 px-2.5 text-right border-r border-slate-100 dark:border-slate-800 cursor-text font-mono"
                      >
                        {isAmountEditing ? (
                          <input
                            autoFocus
                            type="number"
                            step="any"
                            min="1"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitEditCell}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEditCell();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-brand-500 rounded text-xs font-bold text-right text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <span className={`font-bold px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-800 inline-block ${
                            tx.type === 'pool_deposit'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          }`}>
                            {formatCurrency(tx.amount, currency)}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-1.5 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicateRow(tx)}
                            title="Duplicate Row"
                            className="p-1 text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            title="Delete Row"
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Excel-style =SUM() Footer Row */}
            {filteredTransactions.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 dark:bg-slate-800/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-xs">
                  <td colSpan={4} className="py-2.5 px-3 text-slate-700 dark:text-slate-200">
                    TOTAL ({filteredTransactions.length} rows)
                  </td>
                  <td colSpan={3} className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400 font-semibold">
                    Deposits: <span className="text-emerald-600 dark:text-emerald-400 font-mono">{formatCurrency(filteredDepositSum, currency)}</span>
                    {' • '}
                    Expenses: <span className="text-blue-600 dark:text-blue-400 font-mono">{formatCurrency(filteredExpenseSum, currency)}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700">
                    {formatCurrency(filteredExpenseSum, currency)}
                  </td>
                  <td className="py-2.5 px-2 text-center text-[10px] text-slate-400 font-normal">SUM</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* MOBILE TAP-FRIENDLY CARD LIST (When mobileView === 'cards') */}
        <div className={`${mobileView === 'cards' ? 'md:hidden' : 'hidden'} divide-y divide-slate-100 dark:divide-slate-800`}>
          {filteredTransactions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 px-4">
              No rows yet. Use the "+ Add Row" bar right above!
            </div>
          ) : (
            filteredTransactions.map((tx) => {
              const payer = participantMap.get(tx.paid_by_id);
              const catMeta = getCategoryMeta(tx.category);
              const isExpanded = expandedMobileTxId === tx.id;
              const splitIds = tx.split_between?.length > 0 ? tx.split_between : participants.map(p => p.id);

              return (
                <div key={tx.id} className="p-3 bg-white dark:bg-slate-900">
                  <div
                    onClick={() => setExpandedMobileTxId(isExpanded ? null : tx.id)}
                    className="flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          tx.type === 'pool_deposit'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : tx.type === 'pool_expense'
                            ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                            : 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                        }`}>
                          {tx.type === 'pool_deposit' ? 'Deposit' : tx.type === 'pool_expense' ? 'From Pool' : 'By Friend'}
                        </span>
                        {tx.type !== 'pool_deposit' && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {catMeta.label}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {tx.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {payer?.name?.split(' ')[0] || 'Member'} • {formatDate(tx.date)}
                        {tx.type !== 'pool_deposit' && ` • Split: ${getSplitSummaryLabel(tx)}`}
                      </p>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className={`text-sm font-black font-mono block ${
                        tx.type === 'pool_deposit'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}>
                        {formatCurrency(tx.amount, currency)}
                      </span>
                      <span className="text-[10px] text-brand-600 dark:text-brand-400 font-semibold">
                        {isExpanded ? 'Close ▲' : 'Tap to edit'}
                      </span>
                    </div>
                  </div>

                  {/* Inline Expanded Editor on Mobile */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          key={`${tx.id}-t-${tx.title}`}
                          type="text"
                          defaultValue={tx.title}
                          onBlur={(e) => {
                            if (e.target.value.trim() && e.target.value.trim() !== tx.title) {
                              onUpdateTransaction(tx.id, { title: e.target.value.trim() });
                            }
                          }}
                          className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white"
                        />
                        <input
                          key={`${tx.id}-a-${tx.amount}`}
                          type="number"
                          step="any"
                          min="1"
                          defaultValue={tx.amount}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value);
                            if (val > 0 && val !== Number(tx.amount)) {
                              onUpdateTransaction(tx.id, { amount: val });
                            }
                          }}
                          className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold font-mono text-right text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={tx.type}
                          onChange={(e) => handleRowTypeChange(tx, e.target.value)}
                          className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          <option value="pool_expense">From Pool</option>
                          <option value="pool_deposit">Deposit</option>
                          <option value="direct_expense">By Friend</option>
                        </select>

                        <select
                          value={tx.paid_by_id}
                          onChange={(e) => onUpdateTransaction(tx.id, {
                            paid_by_id: e.target.value,
                            ...(tx.type === 'pool_expense' ? { manager_id: e.target.value } : {})
                          })}
                          className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          {participants.map(p => (
                            <option key={p.id} value={p.id}>{p.name.split(' ')[0]}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {tx.type !== 'pool_deposit' ? (
                          <select
                            value={tx.category || 'misc'}
                            onChange={(e) => onUpdateTransaction(tx.id, { category: e.target.value })}
                            className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-slate-200"
                          >
                            {CATEGORIES.map(c => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="px-2 py-1.5 text-[11px] text-slate-400">Pool Deposit</div>
                        )}

                        <input
                          type="date"
                          value={tx.date || today}
                          onChange={(e) => onUpdateTransaction(tx.id, { date: e.target.value })}
                          className="px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-slate-200"
                        />
                      </div>

                      {tx.type !== 'pool_deposit' && (
                        <div className="flex flex-wrap gap-1.5">
                          {participants.map(p => {
                            const active = splitIds.includes(p.id);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => toggleRowSplitParticipant(tx, p.id)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  active
                                    ? 'bg-brand-600 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                }`}
                              >
                                {p.name.split(' ')[0]}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(tx)}
                          className="text-xs text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          className="text-xs text-rose-600 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Mobile Total Bar */}
          {filteredTransactions.length > 0 && (
            <div className="p-3 bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between text-xs font-bold">
              <span>Total ({filteredTransactions.length} rows)</span>
              <span className="font-mono">
                Deposits: <span className="text-emerald-600">{formatCurrency(filteredDepositSum, currency)}</span> • Exp: <span className="text-blue-600">{formatCurrency(filteredExpenseSum, currency)}</span>
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 4. MEMBER-WISE SUMMARY TABLE + INLINE "+ ADD FRIEND" ROW */}
      <Card className="border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              Member-Wise Summary ({participants.length} Friends)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click Name or UPI to edit • Click Role badge to assign/remove Pool Manager
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3 border-r border-slate-200/70 dark:border-slate-700/70">Friend Name</th>
                <th className="py-2.5 px-3 border-r border-slate-200/70 dark:border-slate-700/70">Role</th>
                <th className="py-2.5 px-3 border-r border-slate-200/70 dark:border-slate-700/70">UPI ID</th>
                <th className="py-2.5 px-3 text-right border-r border-slate-200/70 dark:border-slate-700/70">Deposited</th>
                <th className="py-2.5 px-3 text-right border-r border-slate-200/70 dark:border-slate-700/70">Paid Direct</th>
                <th className="py-2.5 px-3 text-right border-r border-slate-200/70 dark:border-slate-700/70">Total Paid</th>
                <th className="py-2.5 px-3 text-right border-r border-slate-200/70 dark:border-slate-700/70">Fair Share</th>
                <th className="py-2.5 px-3 text-right border-r border-slate-200/70 dark:border-slate-700/70">Net Balance</th>
                <th className="py-2.5 px-2 text-center w-12">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {participantsSummary.map((p) => {
                const isEditingName = editingMember?.id === p.id && editingMember?.field === 'name';
                const isEditingUpi = editingMember?.id === p.id && editingMember?.field === 'upi_id';
                const isPlus = p.netBalance > 0.01;
                const isMinus = p.netBalance < -0.01;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {/* Name (Click to edit) */}
                    <td
                      onClick={() => {
                        if (!isEditingName) {
                          setEditingMember({ id: p.id, field: 'name' });
                          setMemberEditVal(p.name);
                        }
                      }}
                      className="py-2 px-3 border-r border-slate-100 dark:border-slate-800 cursor-text font-bold text-slate-900 dark:text-white"
                    >
                      {isEditingName ? (
                        <input
                          autoFocus
                          type="text"
                          value={memberEditVal}
                          onChange={(e) => setMemberEditVal(e.target.value)}
                          onBlur={commitMemberEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitMemberEdit();
                            if (e.key === 'Escape') setEditingMember(null);
                          }}
                          className="w-full px-2 py-0.5 bg-white dark:bg-slate-800 border border-brand-500 rounded text-xs"
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span>{p.name}</span>
                        </div>
                      )}
                    </td>

                    {/* Role Toggle */}
                    <td className="py-2 px-3 border-r border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onUpdateParticipant(p.id, { is_manager: !p.isManager })}
                        title="Click to toggle Pool Manager role"
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                          p.isManager
                            ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {p.isManager && <ShieldCheck className="w-3 h-3" />}
                        <span>{p.isManager ? 'Manager' : 'Friend'}</span>
                      </button>
                    </td>

                    {/* UPI ID (Click to edit) */}
                    <td
                      onClick={() => {
                        if (!isEditingUpi) {
                          setEditingMember({ id: p.id, field: 'upi_id' });
                          setMemberEditVal(p.upiId || '');
                        }
                      }}
                      className="py-2 px-3 border-r border-slate-100 dark:border-slate-800 cursor-text font-mono text-[11px] text-slate-500"
                    >
                      {isEditingUpi ? (
                        <input
                          autoFocus
                          type="text"
                          placeholder="name@upi"
                          value={memberEditVal}
                          onChange={(e) => setMemberEditVal(e.target.value)}
                          onBlur={commitMemberEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitMemberEdit();
                            if (e.key === 'Escape') setEditingMember(null);
                          }}
                          className="w-full px-2 py-0.5 bg-white dark:bg-slate-800 border border-brand-500 rounded text-xs"
                        />
                      ) : (
                        <span>{p.upiId || <span className="text-slate-300 dark:text-slate-600 italic">+ Add UPI</span>}</span>
                      )}
                    </td>

                    <td className="py-2 px-3 text-right font-mono border-r border-slate-100 dark:border-slate-800">
                      {formatCurrency(p.poolDepositsMade, currency)}
                    </td>

                    <td className="py-2 px-3 text-right font-mono border-r border-slate-100 dark:border-slate-800">
                      {formatCurrency(p.directExpensesPaid, currency)}
                    </td>

                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white border-r border-slate-100 dark:border-slate-800">
                      {formatCurrency(p.totalContributed, currency)}
                    </td>

                    <td className="py-2 px-3 text-right font-mono border-r border-slate-100 dark:border-slate-800">
                      {formatCurrency(p.totalExpenseShare, currency)}
                    </td>

                    <td className="py-2 px-3 text-right font-mono font-bold border-r border-slate-100 dark:border-slate-800">
                      <span className={`px-1.5 py-0.5 rounded ${
                        isPlus
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : isMinus
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : 'text-slate-500'
                      }`}>
                        {isPlus
                          ? `+${formatCurrency(p.netBalance, currency)}`
                          : isMinus
                          ? `-${formatCurrency(Math.abs(p.netBalance), currency)}`
                          : formatCurrency(0, currency)}
                      </span>
                    </td>

                    <td className="py-2 px-2 text-center">
                      {participants.length > 2 && (
                        <button
                          type="button"
                          onClick={() => onRemoveParticipant(p.id)}
                          title="Remove Friend"
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {participantsSummary.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 dark:bg-slate-800/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-xs">
                  <td colSpan={3} className="py-2 px-3 text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-700">
                    TOTAL ({participantsSummary.length} Members)
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-200 dark:border-slate-700">
                    {formatCurrency(participantsSummary.reduce((s, p) => s + p.poolDepositsMade, 0), currency)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-200 dark:border-slate-700">
                    {formatCurrency(participantsSummary.reduce((s, p) => s + p.directExpensesPaid, 0), currency)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-slate-900 dark:text-white border-r border-slate-200 dark:border-slate-700">
                    {formatCurrency(participantsSummary.reduce((s, p) => s + p.totalContributed, 0), currency)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono border-r border-slate-200 dark:border-slate-700">
                    {formatCurrency(participantsSummary.reduce((s, p) => s + p.totalExpenseShare, 0), currency)}
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-right text-[10px] text-slate-400 font-normal">
                    Cash w/ Mgr: {formatCurrency(finances?.remainingPoolCash || 0, currency)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Inline "+ Add Friend" Bar inside Member Summary */}
        <form
          onSubmit={handleQuickAddFriend}
          className="p-3 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2"
        >
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mr-1">
            + Add Friend:
          </span>
          <input
            type="text"
            placeholder="Friend Name *"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            className="flex-1 min-w-[140px] px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          <input
            type="text"
            placeholder="UPI ID (optional)"
            value={friendUpi}
            onChange={(e) => setFriendUpi(e.target.value)}
            className="w-36 sm:w-44 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer px-1">
            <input
              type="checkbox"
              checked={friendIsMgr}
              onChange={(e) => setFriendIsMgr(e.target.checked)}
              className="rounded text-brand-600"
            />
            <span>Manager?</span>
          </label>
          <Button type="submit" size="sm" variant="secondary" icon={UserPlus}>
            Add
          </Button>
        </form>
      </Card>

      {/* Paste from Excel Modal */}
      <PasteExcelModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        participants={participants}
        currency={currency}
        onImportRows={onBulkImport}
      />
    </div>
  );
};
