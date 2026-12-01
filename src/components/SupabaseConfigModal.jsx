import React, { useState } from 'react';
import {
  Database,
  HardDrive,
  ExternalLink,
  Key,
  Globe,
  AlertCircle,
  RefreshCw,
  Upload
} from 'lucide-react';
import { Modal } from './UI/Modal';
import { Button } from './UI/Button';
import { Badge } from './UI/Badge';
import { getSupabaseConfig, saveSupabaseConfig } from '../services/supabaseClient';

export const SupabaseConfigModal = ({
  isOpen,
  onClose,
  cloudStatus,
  onConfigUpdated,
  onSyncLocalToCloud
}) => {
  const currentConfig = getSupabaseConfig();
  const [url, setUrl] = useState(currentConfig.url || '');
  const [key, setKey] = useState(currentConfig.key || '');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const mode = cloudStatus?.mode || (currentConfig.isConfigured ? 'cloud' : 'local');
  const isCloudLive = mode === 'cloud';
  const isError = mode === 'error';

  const handleSave = (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    if (!url.trim() || !key.trim()) {
      setErrorMsg('Please enter both Supabase URL and Publishable / Anon Key.');
      return;
    }

    if (!url.startsWith('https://')) {
      setErrorMsg('Supabase URL must start with https://');
      return;
    }

    setLoading(true);
    try {
      saveSupabaseConfig(url.trim(), key.trim());
      setStatusMsg('Configuration saved! Connecting to Supabase Cloud...');
      setTimeout(() => {
        setLoading(false);
        onConfigUpdated();
      }, 600);
    } catch (err) {
      setLoading(false);
      setErrorMsg('Failed to save configuration: ' + err.message);
    }
  };

  const handleClear = () => {
    saveSupabaseConfig('', '');
    setUrl('');
    setKey('');
    setStatusMsg('Switched to LocalStorage Mode.');
    setTimeout(() => {
      onConfigUpdated();
      onClose();
    }, 500);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const result = await onSyncLocalToCloud();
      setStatusMsg(
        result?.uploaded > 0
          ? `Uploaded ${result.uploaded} local event(s) to Supabase Cloud!`
          : 'Cloud database is up to date with this device!'
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Sync failed. Make sure schema.sql was executed in Supabase.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cloud Database Setup & Sync"
      subtitle="Multi-device synchronization via Supabase PostgreSQL"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">

        {/* Live Connection Status Banner */}
        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
          isCloudLive
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
            : isError
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
        }`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              isCloudLive ? 'bg-emerald-600 text-white' : isError ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
            }`}>
              {isCloudLive ? <Database className="w-5 h-5" /> : isError ? <AlertCircle className="w-5 h-5" /> : <HardDrive className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider block text-slate-500 dark:text-slate-400">
                Live Sync Status
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white block truncate">
                {isCloudLive
                  ? 'Supabase Cloud Active (Synced across devices)'
                  : isError
                  ? 'Cloud Connection Error (Using Local Fallback)'
                  : 'Local Mode (Saved ONLY on this browser/device)'}
              </span>
            </div>
          </div>

          <Badge variant={isCloudLive ? 'success' : isError ? 'danger' : 'warning'}>
            {isCloudLive ? 'Synced' : isError ? 'Error' : 'Local Only'}
          </Badge>
        </div>

        {/* Exact Error Details if Supabase failed */}
        {isError && cloudStatus?.error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
            <strong>Supabase Error:</strong> {cloudStatus.error}
            <p className="mt-1 text-[11px] opacity-85">
              Make sure you pasted and ran <code>schema.sql</code> inside your Supabase SQL Editor.
            </p>
          </div>
        )}

        {/* Helpful Diagnostic when site build lacks GitHub Secrets */}
        {!cloudStatus?.hasEnvBuildKeys && (
          <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">Why devices might show different data:</p>
            <p className="leading-relaxed">
              This website build has no baked-in cloud keys. To make <strong>every device</strong> (Mobile + Laptop + Friends) connect to your shared database automatically, add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in <strong>GitHub → Settings → Secrets and variables → Actions</strong>, or enter them below on each device.
            </p>
          </div>
        )}

        {/* 1-Click Sync Local Device Data to Cloud */}
        {currentConfig.isConfigured && onSyncLocalToCloud && (
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-blue-900 dark:text-blue-200">
              <span className="font-bold block">Have trips saved only on this phone/browser?</span>
              <span className="text-[11px] opacity-85">Upload this device's local trips to Supabase so Laptop & Friends see them.</span>
            </div>
            <Button
              size="sm"
              variant="manager"
              icon={syncing ? RefreshCw : Upload}
              loading={syncing}
              onClick={handleManualSync}
              className="flex-shrink-0"
            >
              Sync Device → Cloud
            </Button>
          </div>
        )}

        {/* Instructions */}
        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Create a free project at <a href="https://supabase.com" target="_blank" rel="noreferrer" className="text-brand-600 font-semibold underline inline-flex items-center gap-0.5">supabase.com <ExternalLink className="w-3 h-3" /></a>, run <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-brand-600">schema.sql</code> in SQL Editor, and paste your Project URL + Publishable/Anon Key below:
        </div>

        {/* Form Inputs */}
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Supabase Project URL
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                placeholder="https://your-project-id.supabase.co"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Supabase Publishable / Anon Key
            </label>
            <div className="relative">
              <Key className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                placeholder="sb_publishable_... or eyJhbGciOi..."
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </div>
          </div>

          {statusMsg && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">{statusMsg}</p>
          )}
          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            {currentConfig.isConfigured ? (
              <Button size="sm" variant="outline" type="button" onClick={handleClear}>
                Use Local Mode
              </Button>
            ) : (
              <span className="text-[11px] text-slate-400">LocalStorage saves automatically on this device.</span>
            )}

            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" type="button" onClick={onClose}>
                Close
              </Button>
              <Button size="sm" variant="primary" type="submit" loading={loading}>
                Save & Connect
              </Button>
            </div>
          </div>
        </form>

      </div>
    </Modal>
  );
};
