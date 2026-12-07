/**
 * BackupRestoreManager — database backup download and restore upload.
 *
 * Snapshots are real SQL dumps stored inside the database (md_backups.content);
 * the Download button saves a .sql copy to the admin's computer.
 */
import { useState, useEffect, FC } from 'react';
import { HardDrive, RotateCcw, ShieldCheck, Trash2, Download, History, AlertTriangle, DatabaseBackup } from 'lucide-react';
import { formatDate, formatDateTime } from '@/src/lib/utils';
import { Badge, Button, EmptyState } from '@/src/components/atoms/Components';

function BackupRestoreManager({ showConfirm, showAlert }: { showConfirm: any, showAlert: any }) {
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    fetchBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchBackups = () => {
    setLoading(true);
    setLoadError(null);
    fetch('/api/backups')
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.status === 'success') {
          setBackups(json.data);
        } else {
          setLoadError(json.message || `Could not load snapshots (HTTP ${res.status}).`);
        }
      })
      .catch(() => setLoadError('Network error — could not reach the server.'))
      .finally(() => setLoading(false));
  };

  const triggerBackup = async () => {
    setProcessing(true);
    try {
      const res = await fetch('/api/backups/trigger', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.status === 'success') {
        fetchBackups();
        showAlert('Backup Created', json.message, 'success');
      } else {
        showAlert('Backup Failed', json.message || `Server error (HTTP ${res.status}). Please try again.`, 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Network fault while creating the snapshot.', 'danger');
    }
    setProcessing(false);
  };

  const downloadBackup = async (backup: any) => {
    setDownloadingId(backup.id);
    try {
      const res = await fetch(`/api/backups/download/${backup.id}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showAlert('Download Failed', json.message || `Could not download this backup (HTTP ${res.status}).`, 'danger');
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
    } finally {
      setDownloadingId(null);
    }
  };

  const restoreBackup = async (id: number) => {
    showConfirm(
      'System Restore',
      'WARNING: Restoring will DROP and recreate all tables, replacing ALL current data with this snapshot. Anything added after the snapshot is lost. Continue?',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/restore/${id}`, { method: 'POST' });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json.status === 'success') {
            showAlert('Restore Complete', `${json.message} Reload the page to see the restored data.`, 'success');
          } else {
            showAlert('Restore Failed', json.message || `Server error (HTTP ${res.status}).`, 'danger');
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
      'Are you sure you want to permanently delete this snapshot? This cannot be undone.',
      async () => {
        setProcessing(true);
        try {
          const res = await fetch(`/api/backups/${id}`, { method: 'DELETE' });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json.status === 'success') {
            fetchBackups();
            showAlert('Deleted', 'Snapshot removed.', 'success');
          } else {
            showAlert('Delete Failed', json.message || `Server error (HTTP ${res.status}).`, 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'Network fault while deleting.', 'danger');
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
          <p className="text-slate-500 text-xs font-medium mt-0.5">Create database snapshots, download them as .sql files, and restore when needed.</p>
        </div>
        <Button
          type="button"
          onClick={triggerBackup} disabled={processing || downloadingId !== null}
          variant="primary" className="px-4 h-10 text-xs hover:brightness-110 flex items-center gap-2"
        >
          {processing ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <HardDrive className="w-3.5 h-3.5" />}
          Create Snapshot
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3">
        <DatabaseBackup className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-2xs text-slate-600 leading-relaxed">
          Snapshots are full SQL dumps stored securely <span className="font-bold">inside your database</span> — they survive redeploys and server restarts.
          Use <span className="font-bold">Download</span> to keep a copy on your computer as an off-server safety net.
          <span className="font-bold text-emergency"> Restore replaces ALL current data</span> with the snapshot.
        </p>
      </div>

      {loadError && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emergency/20 bg-emergency/5 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-emergency shrink-0" />
            <p className="text-2xs font-semibold text-slate-700">{loadError}</p>
          </div>
          <Button type="button" onClick={fetchBackups} variant="primary" className="px-3 h-8 text-2xs shrink-0">
            Retry
          </Button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2.5 bg-slate-50/50">
          <History className="w-4 h-4 text-slate-400" />
          <h3 className="text-xs font-bold text-slate-700">Snapshot History</h3>
          {backups.length > 0 && <Badge variant="neutral" className="ml-auto">{backups.length} total</Badge>}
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
              {backups.length > 0 ? backups.map((backup) => {
                const legacy = !backup.has_content;
                return (
                  <tr key={backup.id} className="hover:bg-slate-50/70 transition-all group">
                    <td className="px-5 py-3 font-mono text-primary" title={backup.filename}>
                      <span className="block max-w-[220px] truncate">{backup.filename}</span>
                      {backup.type === 'auto' && <Badge variant="neutral" className="mt-1">auto-safety</Badge>}
                    </td>
                    <td className="px-4 py-3">{legacy ? <span className="text-slate-400" title="Size unknown — created before file storage existed">—</span> : backup.size}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(backup.created_at)}</td>
                    <td className="px-4 py-3">
                      {legacy ? (
                        <span title="Legacy record — no stored file. Create a new snapshot.">
                          <Badge variant="warning" className="gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Legacy
                          </Badge>
                        </span>
                      ) : (
                        <Badge variant="success" className="gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          {backup.status}
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {legacy ? (
                          <span className="text-2xs text-slate-400 italic pr-1" title="Created before file storage existed — download and restore are unavailable">
                            No stored file
                          </span>
                        ) : (
                          <>
                            <Button
                              type="button"
                              onClick={() => downloadBackup(backup)}
                              disabled={processing || downloadingId !== null}
                              variant="primary" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs"
                              aria-label={`Download ${backup.filename}`}
                            >
                              {downloadingId === backup.id
                                ? <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                : <Download className="w-3 h-3" />}
                              Download
                            </Button>
                            <Button
                              type="button"
                              onClick={() => restoreBackup(backup.id)}
                              disabled={processing || downloadingId !== null}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                              aria-label={`Restore from ${backup.filename}`}
                              title="Replace ALL current data with this snapshot"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </Button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteBackup(backup.id)}
                          disabled={processing || downloadingId !== null}
                          aria-label={`Delete ${backup.filename}`}
                          className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-30"
                          title="Delete Snapshot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12">
                    <EmptyState icon={History} title={loadError ? 'Snapshots unavailable.' : 'No snapshot records found.'} />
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
