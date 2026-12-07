/**
 * BackupRestoreManager — database backup download and restore upload.
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { HardDrive, RotateCcw, ShieldCheck, Trash2, Download } from 'lucide-react';
import { History } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

function BackupRestoreManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchBackups();
  }, []);

  const fetchBackups = () => {
    fetch('/api/backups')
      .then(res => res.json())
      .then(json => {
        if (json.status === 'success') setBackups(json.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  const triggerBackup = async () => {
    setProcessing(true);
    try {
      const res = await fetch('/api/backups/trigger', { method: 'POST' });
      const json = await res.json();
      if (json.status === 'success') {
        fetchBackups();
        showAlert('Backup Created', json.message, 'success');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Backup failed.', 'danger');
    }
    setProcessing(false);
  };

  const downloadBackup = async (backup: any) => {
    try {
      const res = await fetch(`/api/backups/download/${backup.id}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showAlert('Download Failed', json.message || 'Could not download this backup.', 'danger');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backup.filename || 'modaaktar-backup.sql';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showAlert('Download Started', `${a.download} is being saved to your computer.`, 'success');
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault during download.', 'danger');
    }
  };

  const restoreBackup = async (id: number) => {
    showConfirm(
      'System Restore',
      'WARNING: Restoring will DROP and recreate all tables, replacing ALL current data with this snapshot. Continue?',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/restore/${id}`, { method: 'POST' });
          const json = await res.json();
          if (json.status === 'success') {
            showAlert('Success', json.message, 'success');
          } else {
            showAlert('Restore Failed', json.message || 'Unknown error', 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network fault during restore.', 'danger');
        }
        setProcessing(false);
      }
    );
  };

  const deleteBackup = async (id: number) => {
    showConfirm(
      'Delete Backup',
      'Are you sure you want to delete this backup signature?',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/${id}`, { method: 'DELETE' });
          const json = await res.json();
          if (json.status === 'success') {
            fetchBackups();
            showAlert('Deleted', 'Snapshot signature removed.', 'success');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Deletion failed.', 'danger');
        }
        setProcessing(false);
      }
    );
  };

  if (loading) return (<div className="space-y-6 animate-pulse">
    <div className="h-8 bg-slate-200 rounded w-1/4"></div>
    <div className="h-4 bg-slate-200 rounded w-1/3"></div>
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100/50">
      <div className="space-y-4">
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
        <div className="h-12 bg-slate-100 rounded-xl w-full"></div>
      </div>
    </div>
  </div>);

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">Backups & Restore</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">Create database backups and restore saved snapshots.</p>
        </div>
        <Button
          type="button"
          onClick={triggerBackup} disabled={processing}
          variant="primary" className="px-4 h-10 text-xs hover:brightness-110 flex items-center gap-2"
        >
          {processing ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <HardDrive className="w-3.5 h-3.5" />}
          Create Snapshot
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2.5 bg-slate-50/50">
          <History className="w-4 h-4 text-slate-400" />
          <h3 className="text-xs font-bold text-slate-700">Snapshot History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Snapshot</th>
                <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Size</th>
                <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Created</th>
                <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-600">
              {backups.length > 0 ? backups.map((backup) => (
                <tr key={backup.id} className="hover:bg-slate-50/70 transition-all group">
                  <td className="px-5 py-3 font-mono text-primary">{backup.filename}</td>
                  <td className="px-4 py-3">{backup.size}</td>
                  <td className="px-4 py-3">{formatDate(backup.created_at)}</td>
                  <td className="px-4 py-3">
                    <Badge variant="success" className="gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      {backup.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        onClick={() => downloadBackup(backup)}
                        disabled={processing}
                        variant="primary" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs"
                        title="Download .sql file"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </Button>
                      <Button
                        type="button"
                        onClick={() => restoreBackup(backup.id)}
                        disabled={processing}
                        variant="primary" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </Button>
                      <button
                        type="button"
                        onClick={() => deleteBackup(backup.id)}
                        disabled={processing}
                        aria-label="Delete snapshot"
                        className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-30"
                        title="Delete Snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12">
                    <EmptyState icon={History} title="No snapshot records found." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export { BackupRestoreManager };
