import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Check,
  X,
  Trash2,
  Coins,
  Filter,
  Sparkles,
  Pencil
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from './UI/Button';
import { formatCurrency, CURRENCY_SYMBOLS } from '../utils/formatters';
import { parseMemberNames } from '../utils/smartParser';

const AVATAR_COLORS = [
  '#0d9488', '#2563eb', '#f59e0b', '#ec4899', '#8b5cf6', '#10b981', '#06b6d4', '#e11d48'
];

export const MemberStrip = ({
  eventId,
  participants = [],
  participantsSummary = [],
  currency = 'INR',
  selectedMemberFilter = null,
  onSelectMemberFilter,
  onAddParticipant,
  onBulkAddParticipants,
  onUpdateParticipant,
  onRemoveParticipant,
  onBulkCollectPool
}) => {
  const [isAddOpen, setIsAddOpen] = useState(participants.length <= 1);
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [activeMemberId, setActiveMemberId] = useState(null);

  // Add Member form state (supports both single & comma-separated batch!)
  const [nameInput, setNameInput] = useState('');
  const [upiInput, setUpiInput] = useState('');
  const [isMgrInput, setIsMgrInput] = useState(false);

  // Bulk Pool Collection state
  const [collectAmount, setCollectAmount] = useState('1000');
  const [collectMemberIds, setCollectMemberIds] = useState([]);

  // Inline Member Edit popover state
  const [editName, setEditName] = useState('');
  const [editUpi, setEditUpi] = useState('');

  const addInputRef = useRef(null);
  const popoverRef = useRef(null);

  const summaryMap = useMemo(
    () => new Map(participantsSummary.map(p => [p.id, p])),
    [participantsSummary]
  );

  const managers = participants.filter(p => p.is_manager);
  const defaultManager = managers[0] || participants[0];
  const nonManagers = participants.filter(p => !p.is_manager);

  useEffect(() => {
    setActiveMemberId(null);
    setIsCollectOpen(false);
    setIsAddOpen(participants.length <= 1);
  }, [eventId]);

  useEffect(() => {
    setCollectMemberIds(
      (nonManagers.length > 0 ? nonManagers : participants).map(p => p.id)
    );
  }, [eventId, participants.length]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setActiveMemberId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const parsedBatchNames = useMemo(() => {
    return parseMemberNames(nameInput, participants.map(p => p.name));
  }, [nameInput, participants]);

  const isMultiMode = nameInput.includes(',') || nameInput.includes('\n') || nameInput.includes(';');

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (parsedBatchNames.length === 0) return;

    if (parsedBatchNames.length === 1 && !isMultiMode) {
      const color = AVATAR_COLORS[participants.length % AVATAR_COLORS.length];
      await onAddParticipant({
        name: parsedBatchNames[0],
        upi_id: upiInput.trim(),
        is_manager: isMgrInput,
        color
      });
    } else {
      const batch = parsedBatchNames.map((name, idx) => ({
        name,
        upi_id: '',
        is_manager: false,
        color: AVATAR_COLORS[(participants.length + idx) % AVATAR_COLORS.length]
      }));
      await onBulkAddParticipants(batch);
    }

    setNameInput('');
    setUpiInput('');
    setIsMgrInput(false);
    addInputRef.current?.focus();
  };

  const openMemberPopover = (p) => {
    if (activeMemberId === p.id) {
      setActiveMemberId(null);
      return;
    }
    setActiveMemberId(p.id);
    setEditName(p.name);
    setEditUpi(p.upi_id || '');
  };

  const handleSaveMemberEdit = (p) => {
    const patch = {};
    if (editName.trim() && editName.trim() !== p.name) {
      patch.name = editName.trim();
    }
    if (editUpi.trim() !== (p.upi_id || '')) {
      patch.upi_id = editUpi.trim();
    }
    if (Object.keys(patch).length > 0) {
      onUpdateParticipant(p.id, patch);
    }
    setActiveMemberId(null);
  };

  const handleCollectSubmit = async (e) => {
    e.preventDefault();
    const num = parseFloat(collectAmount);
    if (!num || num <= 0 || collectMemberIds.length === 0 || !defaultManager) return;

    await onBulkCollectPool(collectMemberIds, num, defaultManager.id);
    setIsCollectOpen(false);
  };

  const toggleCollectMember = (pid) => {
    setCollectMemberIds(prev =>
      prev.includes(pid) ? prev.filter(id => id !== pid) : [...prev, pid]
    );
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-3 sm:p-4 space-y-3">

      {/* Top Row: Member Avatar Chips + Quick Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 mr-1">
            <Users className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
            <span>Members ({participants.length})</span>
          </span>

          {participants.map((p) => {
            const summary = summaryMap.get(p.id);
            const net = summary?.netBalance || 0;
            const isPlus = net > 0.01;
            const isMinus = net < -0.01;
            const isFiltered = selectedMemberFilter === p.id;
            const isOpen = activeMemberId === p.id;

            return (
              <div key={p.id} className="relative" ref={isOpen ? popoverRef : null}>
                <button
                  type="button"
                  onClick={() => openMemberPopover(p)}
                  className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full border text-xs transition-all ${
                    isFiltered
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/60 ring-2 ring-brand-500/20'
                      : isOpen
                      ? 'border-slate-400 dark:border-slate-500 bg-slate-100 dark:bg-slate-800'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                    style={{ backgroundColor: p.color || '#0d9488' }}
                  >
                    {p.name.charAt(0).toUpperCase()}
                  </span>

                  <span className="font-semibold text-slate-800 dark:text-slate-200 max-w-[100px] truncate">
                    {p.name.split(' ')[0]}
                  </span>

                  {p.is_manager && (
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" title="Pool Manager" />
                  )}

                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                    isPlus
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                      : isMinus
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                      : 'text-slate-400'
                  }`}>
                    {isPlus
                      ? `+${formatCurrency(net, currency)}`
                      : isMinus
                      ? `-${formatCurrency(Math.abs(net), currency)}`
                      : formatCurrency(0, currency)}
                  </span>
                </button>

                {/* Inline Member Quick-Edit Popover */}
                {isOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Pencil className="w-3 h-3" /> Edit Member
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveMemberId(null)}
                        className="p-0.5 text-slate-400 hover:text-slate-600 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveMemberEdit(p)}
                      placeholder="Member Name"
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                    />

                    <input
                      type="text"
                      value={editUpi}
                      onChange={(e) => setEditUpi(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveMemberEdit(p)}
                      placeholder="UPI ID (e.g. name@okicici)"
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                    />

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onUpdateParticipant(p.id, { is_manager: !p.is_manager })}
                        className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          p.is_manager
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>{p.is_manager ? 'Manager ✓' : 'Make Manager'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectMemberFilter(isFiltered ? null : p.id);
                          setActiveMemberId(null);
                        }}
                        className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                          isFiltered
                            ? 'bg-brand-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                        title="Filter ledger by this member"
                      >
                        <Filter className="w-3 h-3" />
                        <span>{isFiltered ? 'Clear' : 'Filter'}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      {participants.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveParticipant(p.id);
                            setActiveMemberId(null);
                          }}
                          className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 font-semibold"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      ) : <span />}

                      <Button size="sm" variant="primary" icon={Check} onClick={() => handleSaveMemberEdit(p)}>
                        Save
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {selectedMemberFilter && (
            <button
              type="button"
              onClick={() => onSelectMemberFilter(null)}
              className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 ml-1"
            >
              <X className="w-3 h-3" /> Clear filter
            </button>
          )}
        </div>

        {/* Right Quick Buttons: + Add Member & Collect Pool */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {participants.length >= 2 && defaultManager && (
            <button
              type="button"
              onClick={() => {
                setIsCollectOpen(prev => !prev);
                setIsAddOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                isCollectOpen
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              }`}
              title="Record equal pool deposit from multiple friends at once"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Collect Pool</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsAddOpen(prev => !prev);
              setIsCollectOpen(false);
              setTimeout(() => addInputRef.current?.focus(), 60);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
              isAddOpen
                ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                : 'bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/40 dark:hover:bg-brand-900/50 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{isAddOpen ? 'Done Adding' : '+ Add Member'}</span>
          </button>
        </div>
      </div>

      {/* INLINE DRAWER 1: Instant Single OR Comma-Separated Batch Member Add */}
      <AnimatePresence>
        {isAddOpen && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleAddSubmit}
            className="overflow-hidden"
          >
            <div className="p-3 rounded-xl bg-brand-50/60 dark:bg-brand-950/20 border border-brand-200/80 dark:border-brand-900/50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-brand-900 dark:text-brand-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                  {participants.length <= 1
                    ? 'Step 1: Add your group friends (type 1 name or many separated by commas!)'
                    : 'Quick Add Friend(s) — single name or comma-separated list'}
                </span>
                {parsedBatchNames.length > 1 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-600 text-white">
                    {parsedBatchNames.length} friends detected!
                  </span>
                )}
              </div>

              <div className="grid grid-cols-12 gap-2 items-center">
                <div className={isMultiMode ? 'col-span-12 sm:col-span-9' : 'col-span-12 sm:col-span-5'}>
                  <input
                    ref={addInputRef}
                    type="text"
                    placeholder="Type 'Aman' OR multiple: 'Aman, Priya, Kabir, Sneha'"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  />
                </div>

                {!isMultiMode && (
                  <>
                    <div className="col-span-7 sm:col-span-3">
                      <input
                        type="text"
                        placeholder="UPI ID (optional)"
                        value={upiInput}
                        onChange={(e) => setUpiInput(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-2">
                      <label className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isMgrInput}
                          onChange={(e) => setIsMgrInput(e.target.checked)}
                          className="rounded text-blue-600"
                        />
                        <span>Manager?</span>
                      </label>
                    </div>
                  </>
                )}

                <div className={isMultiMode ? 'col-span-12 sm:col-span-3' : 'col-span-12 sm:col-span-2'}>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    icon={UserPlus}
                    disabled={parsedBatchNames.length === 0}
                    className="w-full py-2"
                  >
                    {parsedBatchNames.length > 1 ? `Add ${parsedBatchNames.length}` : 'Add'}
                  </Button>
                </div>
              </div>

              {parsedBatchNames.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-500">Preview:</span>
                  {parsedBatchNames.map((n, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-brand-200 dark:border-brand-800 text-[11px] font-semibold text-brand-700 dark:text-brand-300">
                      {n}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* INLINE DRAWER 2: 1-Click "Collect Pool from All" */}
      <AnimatePresence>
        {isCollectOpen && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCollectSubmit}
            className="overflow-hidden"
          >
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Collect Equal Pool Contribution into {defaultManager?.name?.split(' ')[0]}'s Pool
                </span>
                <div className="flex items-center gap-1">
                  {[500, 1000, 2000, 5000].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCollectAmount(String(preset))}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                        collectAmount === String(preset)
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {CURRENCY_SYMBOLS[currency] || '₹'}{preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative w-full sm:w-40 flex-shrink-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                    {CURRENCY_SYMBOLS[currency] || '₹'}
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    placeholder="Amount / person"
                    className="w-full pl-7 pr-3 py-2 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs sm:text-sm font-bold font-mono text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 flex-1">
                  {participants.map(p => {
                    const checked = collectMemberIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleCollectMember(p.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all flex items-center gap-1 ${
                          checked
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span>{p.name.split(' ')[0]}</span>
                        {checked && <Check className="w-3 h-3" />}
                      </button>
                    );
                  })}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={Check}
                  disabled={!parseFloat(collectAmount) || collectMemberIds.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-500 flex-shrink-0"
                >
                  Collect ({collectMemberIds.length})
                </Button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

    </div>
  );
};
