import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Wallet,
  CreditCard,
  ArrowDownLeft,
  Plus,
  Check,
  Sparkles,
  Calendar,
  AlertCircle,
  SlidersHorizontal,
  Users
} from 'lucide-react';
import { Button } from './UI/Button';
import { CATEGORIES, CURRENCY_SYMBOLS, formatCurrency } from '../utils/formatters';
import { evaluateMathExpression, guessCategoryFromTitle } from '../utils/smartParser';

export const QuickExpenseComposer = ({
  eventId,
  participants = [],
  currency = 'INR',
  quickAddInputRef,
  onAddTransaction
}) => {
  const managers = participants.filter(p => p.is_manager);
  const defaultManager = managers[0] || participants[0];
  const today = new Date().toISOString().split('T')[0];
  const sym = CURRENCY_SYMBOLS[currency] || '₹';

  const [txType, setTxType] = useState('pool_expense'); // 'pool_expense' | 'direct_expense' | 'pool_deposit'
  const [title, setTitle] = useState('');
  const [rawAmount, setRawAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [categoryManual, setCategoryManual] = useState(false);
  const [paidById, setPaidById] = useState('');
  const [managerId, setManagerId] = useState('');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [showExtra, setShowExtra] = useState(false);

  // Split mode: 'all' | 'select' | 'custom'
  const [splitMode, setSplitMode] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [customAmounts, setCustomAmounts] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fallbackRef = useRef(null);
  const titleRef = quickAddInputRef || fallbackRef;

  // Reset defaults when event or participant list changes
  useEffect(() => {
    setSelectedIds(participants.map(p => p.id));
    setManagerId(defaultManager?.id || participants[0]?.id || '');
    if (txType === 'pool_expense') {
      setPaidById(defaultManager?.id || participants[0]?.id || '');
    } else {
      const firstFriend = participants.find(p => !p.is_manager) || participants[0];
      setPaidById(firstFriend?.id || '');
    }
  }, [eventId, participants.length]);

  const parsedMath = useMemo(() => evaluateMathExpression(rawAmount), [rawAmount]);
  const resolvedAmount = parsedMath.value;

  const handleTitleChange = (val) => {
    setTitle(val);
    setError('');
    if (!categoryManual && txType !== 'pool_deposit') {
      const guessed = guessCategoryFromTitle(val);
      if (guessed) {
        setCategory(guessed);
      }
    }
  };

  const handleModeSwitch = (mode) => {
    setTxType(mode);
    setError('');
    if (mode === 'pool_expense') {
      setPaidById(defaultManager?.id || participants[0]?.id || '');
    } else {
      const firstFriend = participants.find(p => !p.is_manager) || participants[0];
      setPaidById(firstFriend?.id || '');
    }
  };

  const togglePersonSelect = (pid) => {
    setSelectedIds(prev => {
      if (prev.includes(pid)) {
        if (prev.length === 1) return prev;
        return prev.filter(id => id !== pid);
      }
      return [...prev, pid];
    });
  };

  const handleCustomAmountChange = (pid, val) => {
    setCustomAmounts(prev => ({ ...prev, [pid]: val }));
    setError('');
  };

  // Sum of custom split entries
  const customTotal = useMemo(() => {
    return participants.reduce((sum, p) => {
      const val = parseFloat(customAmounts[p.id]);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0);
  }, [customAmounts, participants]);

  const handleDistributeRemaining = () => {
    if (!resolvedAmount) return;
    const emptyIds = participants.filter(p => !parseFloat(customAmounts[p.id])).map(p => p.id);
    const remaining = Math.round((resolvedAmount - customTotal) * 100) / 100;
    if (remaining <= 0) return;

    if (emptyIds.length > 0) {
      const share = Math.round((remaining / emptyIds.length) * 100) / 100;
      const next = { ...customAmounts };
      emptyIds.forEach((id, idx) => {
        if (idx === emptyIds.length - 1) {
          const prevAdded = share * (emptyIds.length - 1);
          next[id] = String(Math.round((remaining - prevAdded) * 100) / 100);
        } else {
          next[id] = String(share);
        }
      });
      setCustomAmounts(next);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!resolvedAmount || resolvedAmount <= 0) {
      setError('Enter a valid amount (supports math like 450+250)');
      return;
    }

    const effectiveTitle = title.trim() || (txType === 'pool_deposit' ? 'Pool Deposit' : '');
    if (!effectiveTitle) {
      setError('Enter what this expense was for');
      titleRef.current?.focus();
      return;
    }

    const payer = paidById || participants[0]?.id;
    if (!payer) {
      setError('Add at least one member first');
      return;
    }

    let splitBetween = [];
    let explicitSplits = [];

    if (txType !== 'pool_deposit') {
      if (splitMode === 'all') {
        splitBetween = participants.map(p => p.id);
      } else if (splitMode === 'select') {
        splitBetween = selectedIds.length > 0 ? selectedIds : participants.map(p => p.id);
      } else if (splitMode === 'custom') {
        const diff = Math.abs(resolvedAmount - customTotal);
        if (diff > 0.5) {
          setError(`Custom split total (${formatCurrency(customTotal, currency)}) must equal ${formatCurrency(resolvedAmount, currency)}`);
          return;
        }
        explicitSplits = participants
          .map(p => ({
            participant_id: p.id,
            share_amount: Math.round((parseFloat(customAmounts[p.id]) || 0) * 100) / 100
          }))
          .filter(s => s.share_amount > 0);
        splitBetween = explicitSplits.map(s => s.participant_id);
      }
    }

    setSubmitting(true);
    try {
      const mgr = managerId || defaultManager?.id || payer;
      await onAddTransaction({
        type: txType,
        title: effectiveTitle,
        category: txType === 'pool_deposit' ? 'misc' : category,
        amount: resolvedAmount,
        quantity: 1,
        paid_by_id: payer,
        manager_id: txType === 'pool_deposit' ? mgr : (txType === 'pool_expense' ? payer : null),
        date: date || today,
        notes: notes.trim(),
        split_between: splitBetween,
        splits: explicitSplits
      });

      setTitle('');
      setRawAmount('');
      setNotes('');
      setCategoryManual(false);
      setCustomAmounts({});
      if (splitMode === 'custom') setSplitMode('all');
      titleRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const activeSplitCount = splitMode === 'all' ? participants.length : selectedIds.length;
  const perHeadPreview = resolvedAmount && activeSplitCount > 0
    ? resolvedAmount / activeSplitCount
    : 0;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-brand-500/25 dark:border-brand-500/20 shadow-md overflow-hidden">

      {/* Header: 3 Clear Mode Tabs */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => handleModeSwitch('pool_expense')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              txType === 'pool_expense'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>From Pool</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeSwitch('direct_expense')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              txType === 'direct_expense'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Paid by Friend</span>
          </button>

          <button
            type="button"
            onClick={() => handleModeSwitch('pool_deposit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              txType === 'pool_deposit'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Pool Deposit</span>
          </button>
        </div>

        <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
          <Sparkles className="w-3 h-3 text-brand-500" />
          {txType === 'pool_expense'
            ? 'Manager pays from group pool • Auto-categorizes as you type'
            : txType === 'direct_expense'
            ? 'Friend pays out-of-pocket • Math allowed in amount (e.g. 450+200)'
            : 'Friend adds cash/UPI into Pool Manager’s balance'}
        </span>
      </div>

      {/* Main Composer Form */}
      <form onSubmit={handleSubmit} className="p-3 sm:p-4 space-y-3">

        {/* Row 1: Title + Amount + Add Button */}
        <div className="grid grid-cols-12 gap-2.5 items-center">
          <div className="col-span-12 sm:col-span-6">
            <div className="relative flex items-center">
              <input
                ref={titleRef}
                type="text"
                placeholder={
                  txType === 'pool_deposit'
                    ? 'Deposit label (optional — defaults to "Pool Deposit")'
                    : 'What was spent? (e.g. Dinner, Cab to Goa, Espresso gift)'
                }
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40 pr-28"
              />
              {txType !== 'pool_deposit' && (
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setCategoryManual(true);
                  }}
                  title="Expense Category (auto-detected from title)"
                  className="absolute right-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none max-w-[110px]"
                >
                  {CATEGORIES.map(c => (
                    <option key={c.id} value={c.id}>{c.label.split(' ')[0]}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="col-span-8 sm:col-span-4">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-bold">
                {sym}
              </span>
              <input
                type="text"
                inputMode="text"
                placeholder="Amount (or 500+250)"
                value={rawAmount}
                onChange={(e) => {
                  setRawAmount(e.target.value);
                  setError('');
                }}
                className="w-full pl-7 pr-20 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold font-mono text-right text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              {parsedMath.isExpression && resolvedAmount && (
                <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold">
                  = {formatCurrency(resolvedAmount, currency)}
                </span>
              )}
            </div>
          </div>

          <div className="col-span-4 sm:col-span-2">
            <Button
              type="submit"
              variant="primary"
              size="md"
              icon={Plus}
              loading={submitting}
              className="w-full py-2.5 shadow-sm"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Preset Amount Pills in Pool Deposit Mode */}
        {txType === 'pool_deposit' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">Quick amount:</span>
            {[500, 1000, 2000, 3000, 5000, 10000].map(amt => (
              <button
                key={amt}
                type="button"
                onClick={() => setRawAmount(String(amt))}
                className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold transition-colors border ${
                  rawAmount === String(amt)
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                }`}
              >
                {sym}{amt.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        )}

        {/* Row 2: 1-Click Paid By Avatar Pills + Split Mode Selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">

          {/* Left: Who Paid? (1-Click Pills) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
              {txType === 'pool_deposit' ? 'From:' : txType === 'pool_expense' ? 'Pool:' : 'Paid By:'}
            </span>

            {(() => {
              const payerOptions = txType === 'pool_expense' && managers.length > 0 ? managers : participants;
              if (payerOptions.length <= 7) {
                return payerOptions.map(p => {
                  const isSelected = paidById === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaidById(p.id)}
                      className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-semibold transition-all border ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full flex items-center justify-center text-white text-[9px] font-bold"
                        style={{ backgroundColor: p.color || '#0d9488' }}
                      >
                        {p.name.charAt(0).toUpperCase()}
                      </span>
                      <span>{p.name.split(' ')[0]}</span>
                      {p.is_manager && <span className="text-[9px] opacity-75">(Mgr)</span>}
                    </button>
                  );
                });
              }
              return (
                <select
                  value={paidById}
                  onChange={(e) => setPaidById(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {payerOptions.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.is_manager ? '(Manager)' : ''}
                    </option>
                  ))}
                </select>
              );
            })()}

            {/* Deposit Recipient Manager tag or selector */}
            {txType === 'pool_deposit' && (
              managers.length > 1 ? (
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="ml-1 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-full text-xs font-bold text-emerald-700 dark:text-emerald-300"
                >
                  {managers.map(m => (
                    <option key={m.id} value={m.id}>→ To {m.name.split(' ')[0]}'s Pool</option>
                  ))}
                </select>
              ) : defaultManager ? (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 ml-1">
                  → {defaultManager.name.split(' ')[0]}'s Pool
                </span>
              ) : null
            )}
          </div>

          {/* Right: Split Mode Pills + Date/Note Toggle */}
          <div className="flex items-center gap-2 flex-wrap">
            {txType !== 'pool_deposit' && (
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSplitMode('all')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    splitMode === 'all'
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Equal (All {participants.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('select')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    splitMode === 'select'
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Select ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('custom')}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                    splitMode === 'custom'
                      ? 'bg-white dark:bg-slate-700 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Custom {sym}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowExtra(prev => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                showExtra || date !== today || notes
                  ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-700'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>{date === today ? 'Today' : date}</span>
              <span>{notes ? '• Note ✓' : '• +Note'}</span>
            </button>
          </div>
        </div>

        {/* Inline Select People Panel */}
        {txType !== 'pool_deposit' && splitMode === 'select' && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Split among:
              </span>
              {participants.map(p => {
                const active = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePersonSelect(p.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-all ${
                      active
                        ? 'bg-brand-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span>{p.name.split(' ')[0]}</span>
                    {active && <Check className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
            {perHeadPreview > 0 && (
              <span className="text-xs font-mono font-bold text-brand-700 dark:text-brand-300">
                {formatCurrency(perHeadPreview, currency)} / person
              </span>
            )}
          </div>
        )}

        {/* Inline Custom Amounts Split Panel */}
        {txType !== 'pool_deposit' && splitMode === 'custom' && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Enter exact share per friend:
              </span>
              <div className="flex items-center gap-2">
                {resolvedAmount ? (
                  <span className={`font-mono font-bold ${
                    Math.abs(resolvedAmount - customTotal) <= 0.5
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    Assigned: {formatCurrency(customTotal, currency)} / {formatCurrency(resolvedAmount, currency)}
                  </span>
                ) : (
                  <span className="text-slate-400">Enter total amount above first</span>
                )}
                {resolvedAmount && resolvedAmount - customTotal > 0.5 && (
                  <button
                    type="button"
                    onClick={handleDistributeRemaining}
                    className="px-2 py-0.5 rounded bg-brand-600 text-white text-[11px] font-semibold hover:bg-brand-500"
                  >
                    Auto-fill rest
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {participants.map(p => (
                <div key={p.id} className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate flex-1">
                    {p.name.split(' ')[0]}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={customAmounts[p.id] || ''}
                    onChange={(e) => handleCustomAmountChange(p.id, e.target.value)}
                    className="w-16 text-right font-mono text-xs font-bold bg-transparent text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Optional Date & Notes Row */}
        {showExtra && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <div className="sm:col-span-4">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-8">
              <input
                type="text"
                placeholder="Optional note / receipt / UPI ref..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5 font-medium">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </p>
        )}

      </form>
    </div>
  );
};
