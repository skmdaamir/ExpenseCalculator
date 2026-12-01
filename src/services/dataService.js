/**
 * Unified Data Service with Supabase Cloud & LocalStorage Fallback
 * Provides persistent CRUD for Events, Participants, and Transactions,
 * plus automatic UUID seeding and local-to-cloud synchronization.
 */

import { getSupabaseClient, getSupabaseConfig } from './supabaseClient';
import { INITIAL_DEMO_EVENTS } from './mockData';

const LOCAL_STORAGE_KEY = 'poolsplit_events_data_v1';
const DIRTY_FLAG_KEY = 'poolsplit_dirty_local_v1';
const BACKUP_KEY = 'poolsplit_local_backup_v1';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (id) => typeof id === 'string' && UUID_REGEX.test(id);

const DEMO_EVENT_IDS = new Set(INITIAL_DEMO_EVENTS.map(e => e.id));
const DEMO_PARTICIPANT_IDS = new Set(INITIAL_DEMO_EVENTS.flatMap(e => e.participants.map(p => p.id)));
const DEMO_TX_IDS = new Set(INITIAL_DEMO_EVENTS.flatMap(e => e.transactions.map(t => t.id)));

let cloudSyncState = {
  mode: 'local', // 'cloud' | 'local' | 'error'
  error: null
};

const markLocalDirty = () => {
  try {
    localStorage.setItem(DIRTY_FLAG_KEY, '1');
  } catch (_) {}
};

const clearLocalDirty = () => {
  try {
    localStorage.removeItem(DIRTY_FLAG_KEY);
  } catch (_) {}
};

const isLocalDirty = () => {
  try {
    return localStorage.getItem(DIRTY_FLAG_KEY) === '1';
  } catch (_) {
    return false;
  }
};

// Initialize local storage with mock demo data if empty
const getLocalEvents = () => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(INITIAL_DEMO_EVENTS));
      return INITIAL_DEMO_EVENTS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEMO_EVENTS;
  } catch (err) {
    console.warn('Error reading from localStorage, using demo data', err);
    return INITIAL_DEMO_EVENTS;
  }
};

const saveLocalEvents = (events) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(events));
  } catch (err) {
    console.error('Failed to save events to localStorage', err);
  }
};

const hasUnsyncedUserEvents = (localEvents = []) => {
  if (isLocalDirty()) return true;
  return localEvents.some(evt => {
    if (!isUuid(evt.id) && !DEMO_EVENT_IDS.has(evt.id)) return true;
    if (!isUuid(evt.id) && DEMO_EVENT_IDS.has(evt.id)) {
      const demoMatch = INITIAL_DEMO_EVENTS.find(d => d.id === evt.id);
      const hasNewP = (evt.participants || []).some(p => !DEMO_PARTICIPANT_IDS.has(p.id));
      const hasNewT = (evt.transactions || []).some(t => !DEMO_TX_IDS.has(t.id));
      const countChanged = demoMatch && (
        evt.title !== demoMatch.title ||
        (evt.participants || []).length !== demoMatch.participants.length ||
        (evt.transactions || []).length !== demoMatch.transactions.length
      );
      if (hasNewP || hasNewT || countChanged) return true;
    }
    return false;
  });
};

export const dataService = {
  isCloudConnected() {
    return getSupabaseConfig().isConfigured && cloudSyncState.mode !== 'error';
  },

  getCloudStatus() {
    const { isConfigured, url } = getSupabaseConfig();
    const hasEnvBuildKeys = Boolean(
      import.meta.env?.VITE_SUPABASE_URL &&
      import.meta.env?.VITE_SUPABASE_ANON_KEY
    );
    return {
      isConfigured,
      url,
      mode: isConfigured ? cloudSyncState.mode : 'local',
      error: cloudSyncState.error,
      hasEnvBuildKeys,
      hasPendingLocalData: hasUnsyncedUserEvents(getLocalEvents())
    };
  },

  /**
   * Hydrate full participants & transactions for an array of Supabase event rows
   */
  async _hydrateEventsFromSupabase(supabase, events) {
    return Promise.all(
      events.map(async (evt) => {
        const { data: participants, error: pErr } = await supabase
          .from('participants')
          .select('*')
          .eq('event_id', evt.id);

        if (pErr) throw pErr;

        const { data: transactions, error: tErr } = await supabase
          .from('transactions')
          .select(`
            *,
            splits:transaction_splits(*)
          `)
          .eq('event_id', evt.id)
          .order('date', { ascending: false });

        if (tErr) throw tErr;

        return {
          ...evt,
          participants: participants || [],
          transactions: (transactions || []).map(tx => ({
            ...tx,
            split_between: tx.splits?.map(s => s.participant_id) || []
          }))
        };
      })
    );
  },

  async _fetchFullEventsFromSupabase(supabase) {
    const { data: events, error } = await supabase
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return this._hydrateEventsFromSupabase(supabase, events || []);
  },

  /**
   * Upload an array of local event objects to Supabase with fresh UUIDs
   */
  async _uploadEventsToSupabase(supabase, eventsList = []) {
    let uploadedCount = 0;

    for (const evt of eventsList) {
      const { data: createdEvt, error: evtErr } = await supabase
        .from('events')
        .insert({
          title: evt.title,
          description: evt.description || '',
          category: evt.category || 'trip',
          currency: evt.currency || 'INR',
          status: evt.status || 'active'
        })
        .select()
        .single();

      if (evtErr) throw evtErr;
      if (!createdEvt) continue;
      uploadedCount++;

      const idMap = {};
      for (const p of evt.participants || []) {
        const { data: insertedP, error: pErr } = await supabase
          .from('participants')
          .insert({
            event_id: createdEvt.id,
            name: p.name,
            upi_id: p.upi_id || '',
            is_manager: Boolean(p.is_manager),
            color: p.color || '#0d9488'
          })
          .select()
          .single();
        if (pErr) throw pErr;
        if (insertedP) idMap[p.id] = insertedP.id;
      }

      const fallbackParticipantId = Object.values(idMap)[0];
      for (const t of evt.transactions || []) {
        if (!fallbackParticipantId) continue;
        const hasCustomSplits = Array.isArray(t.splits) && t.splits.length > 0;
        const { data: insertedTx, error: txErr } = await supabase
          .from('transactions')
          .insert({
            event_id: createdEvt.id,
            type: t.type,
            title: t.title,
            category: t.category || 'misc',
            amount: Number(t.amount) || 0,
            quantity: Number(t.quantity) || 1,
            paid_by_id: idMap[t.paid_by_id] || fallbackParticipantId,
            manager_id: t.manager_id ? (idMap[t.manager_id] || null) : null,
            split_type: hasCustomSplits ? 'custom' : 'equal',
            date: t.date || new Date().toISOString().split('T')[0],
            notes: t.notes || ''
          })
          .select()
          .single();

        if (txErr) throw txErr;

        if (insertedTx && t.type !== 'pool_deposit') {
          if (hasCustomSplits) {
            const splitRows = t.splits
              .map(s => ({
                transaction_id: insertedTx.id,
                participant_id: idMap[s.participant_id],
                share_amount: Number(s.share_amount) || 0
              }))
              .filter(s => s.participant_id);
            if (splitRows.length > 0) {
              await supabase.from('transaction_splits').insert(splitRows);
            }
          } else if (Array.isArray(t.split_between) && t.split_between.length > 0) {
            const mappedIds = t.split_between.map(pid => idMap[pid]).filter(Boolean);
            if (mappedIds.length > 0) {
              const share = (Number(t.amount) || 0) / mappedIds.length;
              const splitRows = mappedIds.map(pid => ({
                transaction_id: insertedTx.id,
                participant_id: pid,
                share_amount: share
              }));
              await supabase.from('transaction_splits').insert(splitRows);
            }
          }
        }
      }
    }

    return uploadedCount;
  },

  /**
   * Manually or automatically sync local non-UUID events from this device up to Supabase
   */
  async syncLocalToCloud({ includeAllLocal = false } = {}) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase is not configured on this device.');
    }

    const localEvents = getLocalEvents();
    const eventsToUpload = includeAllLocal
      ? localEvents.filter(e => !isUuid(e.id))
      : localEvents.filter(evt => {
          if (isUuid(evt.id)) return false;
          if (!DEMO_EVENT_IDS.has(evt.id)) return true;
          const hasNewP = (evt.participants || []).some(p => !DEMO_PARTICIPANT_IDS.has(p.id));
          const hasNewT = (evt.transactions || []).some(t => !DEMO_TX_IDS.has(t.id));
          return hasNewP || hasNewT || isLocalDirty();
        });

    if (eventsToUpload.length === 0) {
      clearLocalDirty();
      const cloudEvents = await this._fetchFullEventsFromSupabase(supabase);
      cloudSyncState = { mode: 'cloud', error: null };
      if (cloudEvents.length > 0) saveLocalEvents(cloudEvents);
      return { uploaded: 0, events: cloudEvents };
    }

    const uploaded = await this._uploadEventsToSupabase(supabase, eventsToUpload);
    clearLocalDirty();
    const refreshed = await this._fetchFullEventsFromSupabase(supabase);
    cloudSyncState = { mode: 'cloud', error: null };
    saveLocalEvents(refreshed);
    return { uploaded, events: refreshed };
  },

  /**
   * Load all events with their participants and transactions
   */
  async getEvents() {
    const supabase = getSupabaseClient();

    if (!supabase) {
      cloudSyncState = { mode: 'local', error: null };
      return getLocalEvents();
    }

    try {
      const { data: events, error: evtErr } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false });

      if (evtErr) throw evtErr;

      // Case 1: Supabase database is completely empty -> seed from local data (if user edited) or demo data, then re-fetch UUIDs!
      if (!events || events.length === 0) {
        const localEvents = getLocalEvents();
        const seedSource = hasUnsyncedUserEvents(localEvents) ? localEvents : INITIAL_DEMO_EVENTS;
        await this._uploadEventsToSupabase(supabase, seedSource);
        clearLocalDirty();
        const freshCloudEvents = await this._fetchFullEventsFromSupabase(supabase);
        cloudSyncState = { mode: 'cloud', error: null };
        saveLocalEvents(freshCloudEvents);
        return freshCloudEvents;
      }

      // Case 2: Supabase has events, check if this device ALSO has unsynced local-only changes from offline/buggy seed
      const localEvents = getLocalEvents();
      if (hasUnsyncedUserEvents(localEvents)) {
        try {
          localStorage.setItem(BACKUP_KEY, JSON.stringify(localEvents));
        } catch (_) {}

        const unsyncedOnly = localEvents.filter(evt => {
          if (isUuid(evt.id)) return false;
          if (!DEMO_EVENT_IDS.has(evt.id)) return true;
          const hasNewP = (evt.participants || []).some(p => !DEMO_PARTICIPANT_IDS.has(p.id));
          const hasNewT = (evt.transactions || []).some(t => !DEMO_TX_IDS.has(t.id));
          return hasNewP || hasNewT;
        });

        if (unsyncedOnly.length > 0) {
          await this._uploadEventsToSupabase(supabase, unsyncedOnly);
        }
        clearLocalDirty();
        const mergedCloudEvents = await this._fetchFullEventsFromSupabase(supabase);
        cloudSyncState = { mode: 'cloud', error: null };
        saveLocalEvents(mergedCloudEvents);
        return mergedCloudEvents;
      }

      // Case 3: Normal cloud sync
      const fullEvents = await this._hydrateEventsFromSupabase(supabase, events);
      cloudSyncState = { mode: 'cloud', error: null };
      saveLocalEvents(fullEvents);
      return fullEvents;
    } catch (err) {
      cloudSyncState = { mode: 'error', error: err?.message || 'Supabase connection error' };
      console.warn('Supabase fetch failed, falling back to LocalStorage:', err.message);
      return getLocalEvents();
    }
  },

  /**
   * Create a new event
   */
  async createEvent(eventData) {
    const newId = `evt-${Date.now()}`;
    const newEvent = {
      id: newId,
      title: eventData.title.trim(),
      description: eventData.description || '',
      category: eventData.category || 'trip',
      currency: eventData.currency || 'INR',
      status: 'active',
      created_at: new Date().toISOString(),
      participants: eventData.participants || [
        { id: `p-mgr-${Date.now()}`, name: 'You (Manager)', is_manager: true, upi_id: '', color: '#2563eb' }
      ],
      transactions: []
    };

    const supabase = getSupabaseClient();
    let syncedToCloud = false;
    if (supabase) {
      try {
        const { data: createdEvt, error: eErr } = await supabase
          .from('events')
          .insert({
            title: newEvent.title,
            description: newEvent.description,
            category: newEvent.category,
            currency: newEvent.currency,
            status: 'active'
          })
          .select()
          .single();

        if (eErr) throw eErr;

        if (createdEvt && newEvent.participants.length > 0) {
          const partRows = newEvent.participants.map(p => ({
            event_id: createdEvt.id,
            name: p.name,
            upi_id: p.upi_id || '',
            is_manager: Boolean(p.is_manager),
            color: p.color || '#2563eb'
          }));

          const { data: insertedParts, error: pErr } = await supabase
            .from('participants')
            .insert(partRows)
            .select();

          if (pErr) throw pErr;

          newEvent.id = createdEvt.id;
          newEvent.participants = insertedParts || newEvent.participants;
          syncedToCloud = true;
          cloudSyncState = { mode: 'cloud', error: null };
        }
      } catch (err) {
        cloudSyncState = { mode: 'error', error: err?.message || 'Failed to save event to Supabase' };
        console.warn('Supabase createEvent failed, using local fallback:', err);
      }
    }

    if (!syncedToCloud) {
      markLocalDirty();
    }

    const events = getLocalEvents();
    const updated = [newEvent, ...events];
    saveLocalEvents(updated);
    return newEvent;
  },

  /**
   * Update an existing event
   */
  async updateEvent(eventId, patch) {
    const supabase = getSupabaseClient();
    let synced = false;
    if (supabase && isUuid(eventId)) {
      try {
        const { error } = await supabase.from('events').update(patch).eq('id', eventId);
        if (error) throw error;
        synced = true;
      } catch (err) {
        cloudSyncState = { mode: 'error', error: err?.message || 'Supabase updateEvent error' };
        console.warn('Supabase updateEvent error:', err);
      }
    }
    if (!synced) markLocalDirty();

    const events = getLocalEvents();
    const updated = events.map(evt => evt.id === eventId ? { ...evt, ...patch, updated_at: new Date().toISOString() } : evt);
    saveLocalEvents(updated);
    return updated.find(e => e.id === eventId);
  },

  /**
   * Delete an event
   */
  async deleteEvent(eventId) {
    const supabase = getSupabaseClient();
    if (supabase && isUuid(eventId)) {
      try {
        await supabase.from('events').delete().eq('id', eventId);
      } catch (err) {
        console.warn('Supabase deleteEvent error:', err);
      }
    }

    const events = getLocalEvents();
    const updated = events.filter(evt => evt.id !== eventId);
    saveLocalEvents(updated);
    return updated;
  },

  /**
   * Add a participant to an event
   */
  async addParticipant(eventId, participantData) {
    const newParticipant = {
      id: `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: participantData.name.trim(),
      upi_id: participantData.upi_id || '',
      is_manager: Boolean(participantData.is_manager),
      color: participantData.color || '#0d9488'
    };

    const supabase = getSupabaseClient();
    let synced = false;
    if (supabase && isUuid(eventId)) {
      try {
        const { data: inserted, error } = await supabase
          .from('participants')
          .insert({
            event_id: eventId,
            name: newParticipant.name,
            upi_id: newParticipant.upi_id,
            is_manager: newParticipant.is_manager,
            color: newParticipant.color
          })
          .select()
          .single();

        if (error) throw error;
        if (inserted) {
          newParticipant.id = inserted.id;
          synced = true;
          cloudSyncState = { mode: 'cloud', error: null };
        }
      } catch (err) {
        cloudSyncState = { mode: 'error', error: err?.message || 'Supabase addParticipant error' };
        console.warn('Supabase addParticipant error:', err);
      }
    }
    if (!synced) markLocalDirty();

    const events = getLocalEvents();
    const updated = events.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          participants: [...(evt.participants || []), newParticipant]
        };
      }
      return evt;
    });
    saveLocalEvents(updated);
    return newParticipant;
  },

  /**
   * Bulk add participants to an event
   */
  async bulkAddParticipants(eventId, participantList = []) {
    const added = [];
    for (const p of participantList) {
      const created = await this.addParticipant(eventId, p);
      added.push(created);
    }
    return added;
  },

  /**
   * Update participant details (e.g. toggle Manager role, edit UPI id)
   */
  async updateParticipant(eventId, participantId, patch) {
    const supabase = getSupabaseClient();
    let synced = false;
    if (supabase && isUuid(participantId)) {
      try {
        const { error } = await supabase.from('participants').update(patch).eq('id', participantId);
        if (error) throw error;
        synced = true;
      } catch (err) {
        console.warn('Supabase updateParticipant error:', err);
      }
    }
    if (!synced) markLocalDirty();

    const events = getLocalEvents();
    const updated = events.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          participants: evt.participants.map(p => p.id === participantId ? { ...p, ...patch } : p)
        };
      }
      return evt;
    });
    saveLocalEvents(updated);
  },

  /**
   * Remove a participant from an event
   */
  async removeParticipant(eventId, participantId) {
    const supabase = getSupabaseClient();
    if (supabase && isUuid(participantId)) {
      try {
        await supabase.from('participants').delete().eq('id', participantId);
      } catch (err) {
        console.warn('Supabase removeParticipant error:', err);
      }
    }

    const events = getLocalEvents();
    const updated = events.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          participants: evt.participants.filter(p => p.id !== participantId),
          transactions: evt.transactions.filter(t => t.paid_by_id !== participantId && t.manager_id !== participantId)
        };
      }
      return evt;
    });
    saveLocalEvents(updated);
  },

  /**
   * Add a new transaction (pool deposit, pool expense, or direct expense)
   */
  async addTransaction(eventId, txData) {
    const newTx = {
      id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: txData.type,
      title: txData.title.trim(),
      category: txData.category || 'misc',
      amount: Number(txData.amount) || 0,
      quantity: Number(txData.quantity) || 1,
      paid_by_id: txData.paid_by_id,
      manager_id: txData.manager_id || null,
      date: txData.date || new Date().toISOString().split('T')[0],
      notes: txData.notes || '',
      split_between: txData.split_between || [],
      splits: txData.splits || []
    };

    const supabase = getSupabaseClient();
    let synced = false;
    if (supabase && isUuid(eventId) && isUuid(newTx.paid_by_id)) {
      try {
        const { data: createdTx, error } = await supabase
          .from('transactions')
          .insert({
            event_id: eventId,
            type: newTx.type,
            title: newTx.title,
            category: newTx.category,
            amount: newTx.amount,
            quantity: newTx.quantity,
            paid_by_id: newTx.paid_by_id,
            manager_id: isUuid(newTx.manager_id) ? newTx.manager_id : null,
            split_type: newTx.splits?.length > 0 ? 'custom' : 'equal',
            date: newTx.date,
            notes: newTx.notes
          })
          .select()
          .single();

        if (error) throw error;
        if (createdTx) {
          newTx.id = createdTx.id;
          synced = true;
          cloudSyncState = { mode: 'cloud', error: null };

          if (newTx.type !== 'pool_deposit') {
            if (newTx.splits?.length > 0) {
              const splitRows = newTx.splits
                .filter(s => isUuid(s.participant_id))
                .map(s => ({
                  transaction_id: createdTx.id,
                  participant_id: s.participant_id,
                  share_amount: Number(s.share_amount) || 0
                }));
              if (splitRows.length > 0) {
                await supabase.from('transaction_splits').insert(splitRows);
              }
            } else if (newTx.split_between?.length > 0) {
              const validIds = newTx.split_between.filter(isUuid);
              if (validIds.length > 0) {
                const share = newTx.amount / validIds.length;
                const splitRows = validIds.map(pid => ({
                  transaction_id: createdTx.id,
                  participant_id: pid,
                  share_amount: share
                }));
                await supabase.from('transaction_splits').insert(splitRows);
              }
            }
          }
        }
      } catch (err) {
        cloudSyncState = { mode: 'error', error: err?.message || 'Supabase addTransaction error' };
        console.warn('Supabase addTransaction error:', err);
      }
    }
    if (!synced) markLocalDirty();

    const events = getLocalEvents();
    const updated = events.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          transactions: [newTx, ...(evt.transactions || [])]
        };
      }
      return evt;
    });
    saveLocalEvents(updated);
    return newTx;
  },

  /**
   * Update an existing transaction inline (type, title, amount, category, payer, date, split_between)
   */
  async updateTransaction(eventId, txId, patch) {
    const events = getLocalEvents();
    let updatedTx = null;

    const updatedEvents = events.map(evt => {
      if (evt.id !== eventId) return evt;
      return {
        ...evt,
        transactions: (evt.transactions || []).map(t => {
          if (t.id !== txId) return t;
          const merged = { ...t, ...patch };
          if (patch.amount !== undefined) {
            merged.amount = Number(patch.amount) || 0;
          }
          if (patch.quantity !== undefined) {
            merged.quantity = Number(patch.quantity) || 1;
          }
          if (merged.type === 'pool_deposit') {
            merged.split_between = [];
            merged.splits = [];
          } else if (patch.splits !== undefined) {
            merged.splits = patch.splits;
            merged.split_between = patch.splits.map(s => s.participant_id);
          } else if (patch.amount !== undefined || patch.split_between !== undefined || patch.type !== undefined) {
            merged.splits = [];
          }
          updatedTx = merged;
          return merged;
        })
      };
    });

    saveLocalEvents(updatedEvents);

    const supabase = getSupabaseClient();
    let synced = false;
    if (supabase && updatedTx && isUuid(txId)) {
      try {
        const dbPatch = {};
        const allowedFields = ['type', 'title', 'category', 'amount', 'quantity', 'paid_by_id', 'manager_id', 'date', 'notes'];
        allowedFields.forEach(field => {
          if (patch[field] !== undefined) {
            dbPatch[field] = updatedTx[field];
          }
        });
        if (patch.splits !== undefined) {
          dbPatch.split_type = patch.splits.length > 0 ? 'custom' : 'equal';
        }

        if (Object.keys(dbPatch).length > 0) {
          const { error } = await supabase.from('transactions').update(dbPatch).eq('id', txId);
          if (error) throw error;
        }

        if (patch.amount !== undefined || patch.split_between !== undefined || patch.splits !== undefined || patch.type !== undefined) {
          await supabase.from('transaction_splits').delete().eq('transaction_id', txId);
          if (updatedTx.type !== 'pool_deposit') {
            if (updatedTx.splits?.length > 0) {
              const splitRows = updatedTx.splits
                .filter(s => isUuid(s.participant_id))
                .map(s => ({
                  transaction_id: txId,
                  participant_id: s.participant_id,
                  share_amount: Number(s.share_amount) || 0
                }));
              if (splitRows.length > 0) {
                await supabase.from('transaction_splits').insert(splitRows);
              }
            } else if (updatedTx.split_between?.length > 0) {
              const validIds = updatedTx.split_between.filter(isUuid);
              if (validIds.length > 0) {
                const share = updatedTx.amount / validIds.length;
                const splitRows = validIds.map(pid => ({
                  transaction_id: txId,
                  participant_id: pid,
                  share_amount: share
                }));
                await supabase.from('transaction_splits').insert(splitRows);
              }
            }
          }
        }
        synced = true;
      } catch (err) {
        cloudSyncState = { mode: 'error', error: err?.message || 'Supabase updateTransaction error' };
        console.warn('Supabase updateTransaction error:', err);
      }
    }
    if (!synced) markLocalDirty();

    return updatedTx;
  },

  /**
   * Bulk add multiple transactions (e.g. from Paste from Excel / CSV import)
   */
  async bulkAddTransactions(eventId, txList = []) {
    const added = [];
    for (const tx of txList) {
      const created = await this.addTransaction(eventId, tx);
      added.push(created);
    }
    return added;
  },

  /**
   * Delete a transaction
   */
  async deleteTransaction(eventId, txId) {
    const supabase = getSupabaseClient();
    if (supabase && isUuid(txId)) {
      try {
        await supabase.from('transactions').delete().eq('id', txId);
      } catch (err) {
        console.warn('Supabase deleteTransaction error:', err);
      }
    }

    const events = getLocalEvents();
    const updated = events.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          transactions: (evt.transactions || []).filter(t => t.id !== txId)
        };
      }
      return evt;
    });
    saveLocalEvents(updated);
  },

  /**
   * Reset data to initial demo data
   */
  resetToDemo() {
    clearLocalDirty();
    saveLocalEvents(INITIAL_DEMO_EVENTS);
    return INITIAL_DEMO_EVENTS;
  }
};
