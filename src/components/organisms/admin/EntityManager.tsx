/**
 * EntityManager — generic CRUD manager for simple entities (name, optional description, ordering).
 */
import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent, FC, Fragment } from 'react';
import { Activity, AlertTriangle, Building2, CheckCircle2, Download, Droplets, HeartPulse, Hospital, LayoutGrid, Microscope, Pencil, Pill, Power, RotateCcw, Search, ShieldCheck, Skull, Stethoscope, Syringe, Trash2, Truck, Upload, UserCircle, Users, X } from 'lucide-react';
import * as Icons from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { cn, formatDate, formatDateTime, percent, ADMIN_TYPE_ICON_MAP } from '@/src/lib/utils';
import { Badge, BrandAssetImage, Checkbox, WhatsAppIcon, Button, VerifySwitch, FocusTrap, EmptyState } from '@/src/components/atoms/Components';
import { Tooltip } from '@/src/components/atoms/Tooltip';
import { DatePicker, TimePicker, DateTimePicker } from '@/src/components/atoms/DateTimePicker';
import { handleAdminUnauthorized, countFailedRequests, exportRowsToExcel, sanitizeHtml, openDocumentUrl, EXPERIENCE_OPTIONS, ITEMS_PER_PAGE, Pagination, ViewModeToggle, StatCard } from './shared';

function EntityManager({ title, endpoint, subtitle, placeholder, showConfirm, showAlert, hasDescription = false, onShowUndoToast }: {
  title: string,
  endpoint: string,
  subtitle: string,
  placeholder: string,
  showConfirm: any,
  showAlert: any,
  hasDescription?: boolean,
  onShowUndoToast?: (message: string, undo: () => void) => void
}) {
  const [items, setItems] = useState<{ id: number, name: string, is_active: number, sort_order: number, description?: string, icon?: string, bg_image?: string, icon_image?: string, keywords?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newIcon, setNewIcon] = useState('Stethoscope');
  const [newBgImage, setNewBgImage] = useState('');
  const [newIconImage, setNewIconImage] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editKeywords, setEditKeywords] = useState('');
  const [editIcon, setEditIcon] = useState('Stethoscope');
  const [editBgImage, setEditBgImage] = useState('');
  const [editIconImage, setEditIconImage] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showTrash, setShowTrash] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const singularTitle = title.endsWith('ies')
    ? `${title.slice(0, -3)}y`
    : title.endsWith('s')
      ? title.slice(0, -1)
      : title;

  const isCaregiverType = endpoint === 'caregiver-types';
  const hasKeywords = ['speciality-types', 'specialities', 'diagnostic-types', 'diagnostic-services'].includes(endpoint);

  /** Shared palette with src/lib/utils.ts (ADMIN_TYPE_ICON_MAP) — the website resolves the DB `icon` through the same map */
  const AVAILABLE_ICONS = Object.entries(ADMIN_TYPE_ICON_MAP).map(([name, icon]) => ({ name, icon }));

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/${endpoint}${showTrash ? '?trashed=true' : '?includeInactive=true'}`);
      if (res.status === 401) {
        handleAdminUnauthorized();
        return;
      }
      const json = await res.json();
      if (json.status === 'success') setItems(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
    setEditingId(null);
    setNewName('');
    setNewDescription('');
    setNewIcon('Stethoscope');
    setNewBgImage('');
    setNewIconImage('');
    setCurrentPage(1);
  }, [endpoint, showTrash]);

  const handleRestore = async (id: number) => {
    try {
      const res = await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
      const json = await res.json().catch(() => null);
      fetchItems();
      if (res.ok && json?.status === 'success') {
        showAlert('Success', 'Record restored successfully.', 'success');
      } else {
        showAlert('Error', json?.message || 'Failed to restore record.', 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Failed to restore record.', 'danger');
    }
  };

  const handleBgImageUpload = (e: ChangeEvent<HTMLInputElement>, target: 'new' | 'edit') => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (target === 'new') setNewBgImage(result);
      else setEditBgImage(result);
      input.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleIconImageUpload = (e: ChangeEvent<HTMLInputElement>, target: 'new' | 'edit') => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (target === 'new') setNewIconImage(result);
      else setEditIconImage(result);
      input.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showAlert("Warning", "Please enter a name", "info");
      return;
    }
    setAdding(true);
    try {
      const res = await fetch(`/api/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          description: newDescription,
          keywords: hasKeywords ? (newKeywords.trim() || null) : undefined,
          icon: isCaregiverType ? newIcon : undefined,
          bg_image: isCaregiverType ? newBgImage : undefined,
          icon_image: isCaregiverType ? newIconImage : undefined
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setNewName('');
        setNewDescription('');
        setNewKeywords('');
        setNewIcon('Stethoscope');
        setNewBgImage('');
        setNewIconImage('');
        fetchItems();
      } else {
        showAlert('Error', 'Failed to save: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    } finally {
      setAdding(false);
    }
  };

  const handleUpdate = async (id: number) => {
    setSavingId(id);
    try {
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          description: editDescription,
          keywords: hasKeywords ? (editKeywords.trim() || null) : undefined,
          icon: isCaregiverType ? editIcon : undefined,
          bg_image: isCaregiverType ? editBgImage : undefined,
          icon_image: isCaregiverType ? editIconImage : undefined
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setEditingId(null);
        fetchItems();
      } else {
        showAlert('Error', 'Failed to update: ' + (data.message || 'Unknown error'), 'danger');
      }
    } catch (e) {
      console.error(e);
      showAlert('Error', 'Error connecting to server', 'danger');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleStatus = async (id: number, currentStatus: number) => {
    setTogglingId(id);
    try {
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus ? 0 : 1 } : item));
      const res = await fetch(`/api/${endpoint}/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: currentStatus ? 0 : 1 })
      });
      if ((await res.json()).status !== 'success') {
        setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
      }
    } catch (e) {
      console.error(e);
      setItems(prev => prev.map(item => item.id === id ? { ...item, is_active: currentStatus } : item));
    } finally {
      setTogglingId(null);
    }
  };

  const handleReorderDrop = async (fromIndex: number, toIndex: number) => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
      return;
    }

    const newItems = [...items];
    const [moved] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, moved);

    const orders = newItems.map((item, i) => ({
      id: item.id,
      sort_order: (i + 1) * 10
    }));

    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchItems();
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchItems();
      showAlert('Error', 'Failed to save the new order.', 'danger');
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const newItems = [...items];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;

    // Swap items
    [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];

    // Re-verify ordering based on the new array order
    const orders = newItems.map((item, i) => ({
      id: item.id,
      sort_order: (i + 1) * 10
    }));

    setItems(newItems.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 })));

    try {
      const res = await fetch(`/api/${endpoint}/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        fetchItems(); // Rollback UI if failed
        showAlert('Error', 'Failed to save the new order.', 'danger');
      }
    } catch (e) {
      console.error(e);
      fetchItems(); // Rollback UI if failed
      showAlert('Error', 'Failed to save the new order.', 'danger');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map(i => i.id));
    }
  };

  const handleExport = () => {
    const rows = filteredItems.map(item => ({
      'Name': item.name,
      ...(hasDescription ? { 'Description': item.description || '' } : {}),
      'Keywords': item.keywords || '',
      'Status': item.is_active ? 'Active' : 'Inactive',
      'Sort Order': item.sort_order
    }));
    if (rows.length === 0) {
      showAlert('Warning', 'Nothing to export.', 'info');
      return;
    }
    exportRowsToExcel(`${endpoint}-export.xlsx`, rows);
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
      showAlert('Warning', 'Please select a file first.', 'info');
      return;
    }
    setBulkUploading(true);

    const processData = async (rows: any[]) => {
      if (rows.length === 0) {
        showAlert('Error', 'The selected file is empty.', 'danger');
        setBulkUploading(false);
        return;
      }
      const entries = rows
        .map(row => ({
          name: row.name || row.Name || row[Object.keys(row)[0]] || '',
          description: row.description || row.Description || ''
        }))
        .filter(e => typeof e.name === 'string' && e.name.trim() !== '');

      if (entries.length === 0) {
        showAlert('Error', "No valid names found in the file. Ensure you have a 'name' column.", 'danger');
        setBulkUploading(false);
        return;
      }

      try {
        const res = await fetch(`/api/${endpoint}/bulk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: entries })
        });
        const json = await res.json();
        if (json.status === 'success') {
          setSelectedFile(null);
          setShowBulkModal(false);
          const fileInput = document.getElementById('entity-bulk-file-input') as HTMLInputElement;
          if (fileInput) fileInput.value = '';
          showAlert('Success', `Import complete. ${json.count} items added.`, 'success');
          fetchItems();
        } else {
          showAlert('Error', json.message || 'Import failed.', 'danger');
        }
      } catch (e) {
        console.error(e);
        showAlert('Error', 'Network error during import.', 'danger');
      } finally {
        setBulkUploading(false);
      }
    };

    if (selectedFile.name.endsWith('.csv')) {
      Papa.parse(selectedFile, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => processData(results.data as any[]),
        error: (err) => {
          console.error(err);
          showAlert('Error', 'Failed to parse CSV file.', 'danger');
          setBulkUploading(false);
        }
      });
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          processData(XLSX.utils.sheet_to_json(worksheet));
        } catch (err) {
          console.error(err);
          showAlert('Error', 'Failed to parse Excel file.', 'danger');
          setBulkUploading(false);
        }
      };
      reader.onerror = () => {
        showAlert('Error', 'Error reading file.', 'danger');
        setBulkUploading(false);
      };
      reader.readAsArrayBuffer(selectedFile);
    }
  };

  const downloadSampleCSV = () => {
    const header = hasDescription ? 'name,description\n' : 'name\n';
    const data = hasDescription
      ? 'Sample Entry,Description of the entry\nAnother Entry,Another description\n'
      : 'Sample Entry\nAnother Entry\n';
    const blob = new Blob([header + data], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${endpoint}_sample.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredItems = items.filter(item => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      (item.name || '').toLowerCase().includes(search) ||
      (item.keywords || '').toLowerCase().includes(search) ||
      (hasDescription && (item.description || '').toLowerCase().includes(search))
    );
  });
  const paginatedItems = filteredItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleBulkStatus = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const failedCount = await countFailedRequests(
        selectedIds.map(id =>
          fetch(`/api/${endpoint}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: isActive ? 1 : 0 })
          })
        )
      );
      if (failedCount > 0) {
        await fetchItems();
        showAlert('Error', `${failedCount} of ${selectedIds.length} ${title.toLowerCase()} failed to update.`, 'danger');
        return;
      }
      setItems(prev => prev.map(i => selectedIds.includes(i.id) ? { ...i, is_active: isActive ? 1 : 0 } : i));
      showAlert('Updated', `${selectedIds.length} ${title.toLowerCase()} ${isActive ? 'activated' : 'deactivated'}.`, 'success');
      setSelectedIds([]);
    } catch (e) {
      console.error(e);
      await fetchItems();
      showAlert('Error', 'Failed to update selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const count = selectedIds.length;
      const failedCount = await countFailedRequests(
        selectedIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' }))
      );
      setSelectedIds([]);
      await fetchItems();
      if (failedCount > 0) {
        showAlert('Error', `${failedCount} of ${count} ${title.toLowerCase()} failed to restore.`, 'danger');
      } else {
        showAlert('Restored', `${count} ${title.toLowerCase()} restored from trash.`, 'success');
      }
    } catch (e) {
      console.error(e);
      await fetchItems();
      showAlert('Error', 'Failed to restore selected items.', 'danger');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move Selected to Trash',
      isPermanent
        ? `Permanently delete ${targetIds.length} selected ${title.toLowerCase()}? This cannot be undone.`
        : `Move ${targetIds.length} selected ${title.toLowerCase()} to trash?`,
      async () => {
        setBulkBusy(true);
        try {
          const failedCount = await countFailedRequests(
            targetIds.map(id => fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' }))
          );
          setSelectedIds([]);
          await fetchItems();
          if (failedCount > 0) {
            showAlert('Error', `${failedCount} of ${targetIds.length} ${title.toLowerCase()} failed to delete.`, 'danger');
          } else if (isPermanent) {
            showAlert('Deleted', `${targetIds.length} items permanently deleted.`, 'success');
          } else if (onShowUndoToast) {
            onShowUndoToast(`${targetIds.length} ${title.toLowerCase()} moved to trash.`, async () => {
              const failedRestores = await countFailedRequests(targetIds.map(id => fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' })));
              fetchItems();
              if (failedRestores > 0) {
                showAlert('Error', `${failedRestores} of ${targetIds.length} ${title.toLowerCase()} failed to restore.`, 'danger');
              }
            });
          }
        } catch (e) {
          console.error(e);
          await fetchItems();
          showAlert('Error', 'Failed to delete selected items.', 'danger');
        } finally {
          setBulkBusy(false);
        }
      }
    );
  };

  const handleDelete = async (id: number) => {
    const isPermanent = showTrash;
    showConfirm(
      isPermanent ? 'Permanent Deletion' : 'Move to Trash',
      isPermanent ? `Are you sure you want to delete this ${title.slice(0, -1)} permanently?` : `Move this ${title.slice(0, -1)} to trash?`,
      async () => {
        try {
          const response = await fetch(`/api/${endpoint}/${id}${isPermanent ? '?force=true' : ''}`, { method: 'DELETE' });
          const result = await response.json();
          if (result.status === 'success') {
            fetchItems();
            if (!isPermanent && onShowUndoToast) {
              onShowUndoToast(`${title.slice(0, -1)} moved to trash.`, async () => {
                await fetch(`/api/${endpoint}/${id}/restore`, { method: 'PUT' });
                fetchItems();
              });
            }
          } else {
            showAlert('Error', 'Deletion failed: ' + (result.message || 'Server error'), 'danger');
          }
        } catch (e) {
          console.error(e);
          showAlert('Error', 'System error: Record remains locked.', 'danger');
        } finally {
          setDeletingId(null);
        }
      }
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900 italic">{title}</h2>
          <p className="text-slate-500 text-xs font-medium mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-1.5 h-9 bg-white border border-slate-200 px-3.5 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-50 hover:text-primary transition-all active:scale-95"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV / Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-1">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-4 border-b border-slate-100 pb-3">Add {singularTitle}</h3>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-2xs font-bold text-slate-500">{singularTitle} Name <span className="text-emergency">*</span></label>
                <input
                  type="text"
                  value={newName || ''}
                  onChange={e => setNewName(e.target.value)}
                  placeholder={placeholder}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                />
              </div>

              {hasKeywords && (
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-500">Keywords <span className="font-normal text-slate-400">(comma separated)</span></label>
                  <input
                    type="text"
                    value={newKeywords || ''}
                    onChange={e => setNewKeywords(e.target.value)}
                    placeholder="e.g. alternative names, short forms"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all"
                  />
                </div>
              )}

              {hasDescription && (
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-500">Description</label>
                  <textarea
                    value={newDescription || ''}
                    onChange={e => setNewDescription(e.target.value)}
                    placeholder="Brief description..."
                    rows={2}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all resize-none"
                  />
                </div>
              )}

              {isCaregiverType && (
                <>
                  <div className="space-y-2">
                    <label className="text-2xs font-bold text-slate-500">Assign Icon</label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {AVAILABLE_ICONS.map(I => (
                        <button
                          key={I.name}
                          type="button"
                          aria-label={`Select ${I.name} icon`}
                          onClick={() => { setNewIcon(I.name); setNewIconImage(''); }}
                          className={cn(
                            "w-9 h-9 rounded-lg flex items-center justify-center transition-all",
                            newIcon === I.name && !newIconImage ? "bg-primary text-white shadow-xs" : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                          )}
                        >
                          <I.icon className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-2xs font-bold text-slate-500">Custom Icon <span className="font-semibold text-slate-400">(Optional)</span></label>
                      {newIconImage && (
                        <button type="button" onClick={() => setNewIconImage('')} className="text-2xs font-bold text-emergency hover:underline">
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {newIconImage && (
                        <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                          <img src={newIconImage} alt="Custom icon preview" className="w-full h-full object-contain" />
                        </div>
                      )}
                      <label className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 transition-colors">
                        <Upload className="w-3.5 h-3.5 text-slate-500" />
                        <span className="text-2xs font-bold text-slate-600">{newIconImage ? 'Change Icon' : 'Upload Icon'}</span>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'new')} />
                      </label>
                    </div>
                    {newIconImage && (
                      <p className="text-2xs font-semibold text-slate-400">Uploaded icon will be used instead of the preset icon.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-2xs font-bold text-slate-500">App Card Background Image</label>
                      {newBgImage && (
                        <button type="button" onClick={() => setNewBgImage('')} className="text-2xs font-bold text-emergency hover:underline">
                          Remove
                        </button>
                      )}
                    </div>
                    {newBgImage && (
                      <div className="h-20 w-full rounded-xl overflow-hidden border border-slate-200 relative">
                        <img src={newBgImage} alt="Category background preview" className="w-full h-full object-cover" />
                      </div>
                    )}
                    <label className="w-full h-9 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-2xs font-bold text-slate-600">{newBgImage ? 'Change Image' : 'Upload Image'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'new')} />
                    </label>
                  </div>
                </>
              )}

              <Button
                type="submit"
                loading={adding}
                variant="primary" className="w-full h-10 text-xs"
              >
                Add {singularTitle}
              </Button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{showTrash ? 'Trash' : `Active ${title}`} ({filteredItems.length})</span>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={showTrash ? 'Search trash...' : `Search ${title.toLowerCase()}...`}
                    aria-label={`Search ${title}`}
                    value={searchTerm}
                    onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                    className="bg-white border border-slate-200 rounded-full py-1.5 pl-9 pr-7 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/15 transition-all w-full sm:w-52"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <ViewModeToggle viewMode={viewMode} onChange={setViewMode} />
                <button
                  type="button"
                  onClick={() => { setShowTrash(!showTrash); setCurrentPage(1); setSelectedIds([]); }}
                  className={cn(
                    "px-3 py-1 rounded-lg text-2xs font-bold transition-all border",
                    showTrash ? "bg-emergency/10 text-emergency border-emergency/20" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {showTrash ? 'View Active' : 'View Trash'}
                </button>
              </div>
            </div>

            {selectedIds.length > 1 && (
              <div className="px-5 py-2.5 border-b border-primary/15 bg-primary/5 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-150">
                <span className="text-xs font-bold text-primary">{selectedIds.length} items selected</span>
                <div className="flex items-center gap-2">
                  {showTrash ? (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkRestore}
                      className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-2xs font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore Selected
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(true)}
                        className="h-8 px-3 rounded-lg bg-white border border-success/30 text-success text-2xs font-bold hover:bg-success/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Activate
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => handleBulkStatus(false)}
                        className="h-8 px-3 rounded-lg bg-white border border-slate-200 text-slate-600 text-2xs font-bold hover:bg-slate-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Power className="w-3.5 h-3.5" />
                        Deactivate
                      </button>
                    </>
                  )}
                  <Button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleBulkDelete}
                    variant="emergency" className="h-8 px-3 rounded-lg text-2xs hover:brightness-110 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {showTrash ? 'Delete Permanently' : 'Move to Trash'}
                  </Button>
                  <Tooltip content="Clear selection">
                    <button type="button" aria-label="Clear selection" onClick={() => setSelectedIds([])} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            )}

            {loading ? (
              <div className="p-5 space-y-2.5">
                {Array(5).fill(0).map((_, i) => (
                  <div key={i} className="h-11 bg-slate-50 rounded-xl animate-pulse flex items-center px-4 gap-3">
                    <div className="w-7 h-7 bg-slate-200 rounded-lg" />
                    <div className="flex-1 h-3 bg-slate-200 rounded w-1/3" />
                  </div>
                ))}
              </div>
            ) : viewMode === 'cards' ? (
              <>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {paginatedItems.map((item, i) => {
                    const index = items.findIndex(x => x.id === item.id);
                    const canDrag = !showTrash && editingId !== item.id;
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        draggable={canDrag}
                        onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                        onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                        onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                        onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                        className={cn(
                          "group relative p-3.5 rounded-xl border bg-white transition-all flex flex-col justify-between gap-3",
                          canDrag && "cursor-grab active:cursor-grabbing",
                          draggedIndex === index ? "opacity-40 border-primary/40" : dragOverIndex === index ? "border-primary ring-2 ring-primary/20 bg-primary/5" : isSelected ? "border-primary bg-primary/[0.02] ring-1 ring-primary/20" : "border-slate-200/80 hover:border-primary/30"
                        )}
                      >
                        {editingId === item.id ? (
                          <div className="space-y-2">
                            <input type="text" value={editName || ''} onChange={e => setEditName(e.target.value)} className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800" autoFocus />
                            {hasKeywords && (
                              <input type="text" value={editKeywords || ''} onChange={e => setEditKeywords(e.target.value)} placeholder="Keywords (comma separated)" className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700" />
                            )}
                            {hasDescription && (
                              <textarea value={editDescription || ''} onChange={e => setEditDescription(e.target.value)} rows={2} placeholder="Description..." className="w-full bg-slate-50 border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 resize-none" />
                            )}
                            {isCaregiverType && (
                              <>
                                <div className="space-y-1.5 pt-1">
                                  <span className="text-2xs font-bold text-slate-500 block">Select Icon</span>
                                  <div className="grid grid-cols-5 gap-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/70">
                                    {AVAILABLE_ICONS.map(I => (
                                      <button
                                        key={I.name}
                                        type="button"
                                        aria-label={`Select ${I.name} icon`}
                                        onClick={() => { setEditIcon(I.name); setEditIconImage(''); }}
                                        className={cn(
                                          "w-8 h-8 rounded-md flex items-center justify-center transition-all",
                                          editIcon === I.name && !editIconImage ? "bg-primary text-white shadow-xs" : "bg-white text-slate-400 hover:text-slate-600"
                                        )}
                                      >
                                        <I.icon className="w-4 h-4" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 pt-1">
                                  {editIconImage && (
                                    <img src={editIconImage} alt="Icon" className="w-10 h-10 rounded-lg object-contain border border-slate-200 bg-slate-50 shrink-0" />
                                  )}
                                  <label className="flex-1 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-100 text-2xs font-bold text-slate-600">
                                    <Upload className="w-3 h-3" /> {editIconImage ? 'Replace Icon' : 'Upload Icon (Optional)'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'edit')} />
                                  </label>
                                  {editIconImage && (
                                    <button type="button" onClick={() => setEditIconImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-2xs font-bold">
                                      Clear
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {editBgImage && (
                                    <img src={editBgImage} alt="Preview" className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                                  )}
                                  <label className="flex-1 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-100 text-2xs font-bold text-slate-600">
                                    <Upload className="w-3 h-3" /> {editBgImage ? 'Replace BG' : 'Upload BG'}
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'edit')} />
                                  </label>
                                  {editBgImage && (
                                    <button type="button" onClick={() => setEditBgImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-2xs font-bold">
                                      Clear
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {isCaregiverType && item.bg_image && (
                              <div className="h-20 w-full rounded-lg overflow-hidden border border-slate-200/80 bg-slate-100">
                                <img src={item.bg_image} alt={item.name} className="w-full h-full object-cover" />
                              </div>
                            )}
                            <div className="flex items-start gap-2.5">
                              <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} className="mt-0.5" />
                              {isCaregiverType && (item.icon_image || item.icon) && (
                                <div className="w-8 h-8 rounded-lg bg-primary/5 flex items-center justify-center shrink-0 overflow-hidden">
                                  {item.icon_image ? (
                                    <img src={item.icon_image} alt={item.name} className="w-full h-full object-contain" />
                                  ) : (() => {
                                    const IconComp = AVAILABLE_ICONS.find(ic => ic.name === item.icon)?.icon || AlertTriangle;
                                    return <IconComp className="w-4 h-4 text-primary" />;
                                  })()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className={`font-bold text-sm truncate ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</p>
                                {hasDescription && item.description && (
                                  <p className="text-2xs text-slate-500 mt-0.5 line-clamp-2">{item.description}</p>
                                )}
                                {item.keywords && <p className="text-2xs text-slate-400 mt-0.5 line-clamp-2" title={item.keywords}>{item.keywords}</p>}
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center gap-1.5 text-slate-500" title="Drag card to reorder">
                              <Icons.GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" />
                              <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-slate-100 text-slate-700 text-2xs font-bold">
                                {index + 1}
                              </span>
                            </div>
                            <VerifySwitch
                              checked={!!item.is_active}
                              onChange={() => handleToggleStatus(item.id, item.is_active)}
                              loading={togglingId === item.id}
                              label={item.is_active ? 'Active' : 'Inactive'}
                              title={item.is_active ? 'Deactivate' : 'Activate'}
                              color="primary"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            {editingId === item.id ? (
                              <>
                                <button type="button" aria-label="Save changes" disabled={savingId === item.id} onClick={() => handleUpdate(item.id)} className="p-2 bg-success/10 text-success rounded-lg disabled:opacity-50">{savingId === item.id ? <div className="w-3.5 h-3.5 border-2 border-success/30 border-t-success rounded-full animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}</button>
                                <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-2 bg-slate-100 text-slate-500 rounded-lg"><X className="w-3.5 h-3.5" /></button>
                              </>
                            ) : (
                              <>
                                {showTrash ? (
                                  <button type="button" title="Restore" aria-label={`Restore ${item.name}`} onClick={() => handleRestore(item.id)} className="p-2 bg-success/10 text-success rounded-lg"><ShieldCheck className="w-3.5 h-3.5" /></button>
                                ) : (
                                  <button type="button" title="Edit" aria-label={`Edit ${item.name}`} onClick={() => { setEditingId(item.id); setEditName(item.name); setEditDescription(item.description || ''); setEditKeywords(item.keywords || ''); if (isCaregiverType) { setEditIcon(item.icon || 'Stethoscope'); setEditBgImage(item.bg_image || ''); setEditIconImage(item.icon_image || ''); } }} className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                <button type="button" title="Delete" aria-label={`Delete ${item.name}`} disabled={deletingId === item.id} onClick={() => handleDelete(item.id)} className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency disabled:opacity-50">{deletingId === item.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}</button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <div className="col-span-full py-10">
                      <EmptyState icon={Icons.Inbox} title={showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`} />
                    </div>
                  )}
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left border-b border-slate-100 bg-slate-50/50">
                        <th className="pl-4 pr-2 py-2.5 w-10">
                          <Checkbox
                            checked={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
                            indeterminate={selectedIds.length > 0 && selectedIds.length < filteredItems.length}
                            onChange={toggleSelectAll}
                            aria-label={`Select all ${title}`}
                          />
                        </th>
                        <th className="px-3 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider w-16">Order</th>
                        <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider">{singularTitle}</th>
                        <th className="px-4 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider w-24 text-center">Status</th>
                        <th className="px-5 py-2.5 text-2xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedItems.map((item, i) => {
                        const index = items.findIndex(x => x.id === item.id);
                        const canDrag = !showTrash && editingId !== item.id;
                        const isSelected = selectedIds.includes(item.id);
                        return (
                          <tr
                            key={item.id}
                            draggable={canDrag}
                            onDragStart={canDrag ? (e) => { setDraggedIndex(index); e.dataTransfer.effectAllowed = 'move'; } : undefined}
                            onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOverIndex !== index) setDragOverIndex(index); } : undefined}
                            onDrop={canDrag ? (e) => { e.preventDefault(); if (draggedIndex !== null) handleReorderDrop(draggedIndex, index); } : undefined}
                            onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                            className={cn(
                              "group transition-colors",
                              canDrag && "cursor-grab active:cursor-grabbing",
                              draggedIndex === index ? "opacity-40 bg-primary/5" : dragOverIndex === index ? "bg-primary/10 ring-1 ring-inset ring-primary/30" : isSelected ? "bg-primary/[0.03]" : "hover:bg-slate-50/70"
                            )}
                          >
                            <td className="pl-4 pr-2 py-2.5">
                              <Checkbox checked={isSelected} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} />
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="inline-flex items-center gap-1.5 text-slate-500" title="Drag row to reorder">
                                <Icons.GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" />
                                <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-md bg-slate-100 text-slate-700 text-2xs font-bold">
                                  {index + 1}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              {editingId === item.id ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    value={editName || ''}
                                    onChange={e => setEditName(e.target.value)}
                                    className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none"
                                    autoFocus
                                  />
                                  {hasKeywords && (
                                    <input
                                      type="text"
                                      value={editKeywords || ''}
                                      onChange={e => setEditKeywords(e.target.value)}
                                      placeholder="Keywords (comma separated)"
                                      className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none"
                                    />
                                  )}
                                  {hasDescription && (
                                    <textarea
                                      value={editDescription || ''}
                                      onChange={e => setEditDescription(e.target.value)}
                                      placeholder="Description..."
                                      className="w-full bg-white border border-primary/25 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 focus:outline-none resize-none"
                                      rows={2}
                                    />
                                  )}
                                  {isCaregiverType && (
                                    <div className="space-y-2">
                                      <div className="grid grid-cols-7 gap-1 bg-slate-50 p-1.5 rounded-lg">
                                        {AVAILABLE_ICONS.map(I => (
                                          <button
                                            key={I.name}
                                            type="button"
                                            onClick={() => { setEditIcon(I.name); setEditIconImage(''); }}
                                            className={cn(
                                              "w-7 h-7 rounded-md flex items-center justify-center transition-all",
                                              editIcon === I.name && !editIconImage ? "bg-primary text-white" : "bg-white text-slate-400"
                                            )}
                                          >
                                            <I.icon className="w-3.5 h-3.5" />
                                          </button>
                                        ))}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {editIconImage && (
                                          <img src={editIconImage} alt="Icon" className="w-9 h-9 rounded-lg object-contain border border-slate-200 bg-slate-50 shrink-0" />
                                        )}
                                        <label className="px-2.5 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 text-2xs font-bold text-slate-600">
                                          <Upload className="w-3 h-3" /> {editIconImage ? 'Change Custom Icon' : 'Upload Custom Icon'}
                                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleIconImageUpload(e, 'edit')} />
                                        </label>
                                        {editIconImage && (
                                          <button type="button" onClick={() => setEditIconImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-2xs font-bold">
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {editBgImage && (
                                          <img src={editBgImage} alt="BG" className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />
                                        )}
                                        <label className="px-2.5 h-8 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 text-2xs font-bold text-slate-600">
                                          <Upload className="w-3 h-3" /> {editBgImage ? 'Change App BG Image' : 'Upload App BG Image'}
                                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBgImageUpload(e, 'edit')} />
                                        </label>
                                        {editBgImage && (
                                          <button type="button" onClick={() => setEditBgImage('')} className="px-2 h-8 rounded-lg bg-emergency/10 text-emergency text-2xs font-bold">
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="flex flex-col">
                                  <div className="flex items-center gap-2.5">
                                    {isCaregiverType && (item.icon_image || item.icon) && (
                                      <div className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center shrink-0 overflow-hidden">
                                        {item.icon_image ? (
                                          <img src={item.icon_image} alt={item.name} className="w-full h-full object-contain" />
                                        ) : (() => {
                                          const IconComp = AVAILABLE_ICONS.find(i => i.name === item.icon)?.icon || AlertTriangle;
                                          return <IconComp className="w-3.5 h-3.5 text-primary" />;
                                        })()}
                                      </div>
                                    )}
                                    {isCaregiverType && item.bg_image && (
                                      <img src={item.bg_image} alt={item.name} className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                                    )}
                                    <span className={`font-bold text-sm ${item.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{item.name}</span>
                                  </div>
                                  {hasDescription && item.description && (
                                    <span className="text-2xs text-slate-500 mt-0.5">{item.description}</span>
                                  )}
                                  {item.keywords && <span className="text-2xs text-slate-400 mt-0.5 truncate max-w-[320px]" title={item.keywords}>{item.keywords}</span>}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <VerifySwitch
                                checked={!!item.is_active}
                                onChange={() => handleToggleStatus(item.id, item.is_active)}
                                loading={togglingId === item.id}
                                label={item.is_active ? 'Active' : 'Inactive'}
                                title={item.is_active ? 'Deactivate' : 'Activate'}
                                color="primary"
                              />
                            </td>
                            <td className="px-5 py-2.5 text-right">
                              <div className="flex justify-end gap-1.5">
                                {editingId === item.id ? (
                                  <>
                                    <button type="button" aria-label="Save changes" disabled={savingId === item.id} onClick={() => handleUpdate(item.id)} className="p-2 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all disabled:opacity-50">{savingId === item.id ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}</button>
                                    <button type="button" aria-label="Cancel edit" onClick={() => setEditingId(null)} className="p-2 bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 transition-all"><X className="w-3.5 h-3.5" /></button>
                                  </>
                                ) : (
                                  <>
                                    {showTrash ? (
                                      <button
                                        type="button"
                                        title="Restore"
                                        aria-label={`Restore ${item.name}`}
                                        onClick={() => handleRestore(item.id)}
                                        className="p-2 bg-success/10 text-success rounded-lg hover:bg-success hover:text-white transition-all"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Edit"
                                        aria-label={`Edit ${item.name}`}
                                        onClick={() => {
                                          setEditingId(item.id);
                                          setEditName(item.name);
                                          setEditDescription(item.description || '');
                                          setEditKeywords(item.keywords || '');
                                          if (isCaregiverType) {
                                            setEditIcon(item.icon || 'Stethoscope');
                                            setEditBgImage(item.bg_image || '');
                                            setEditIconImage(item.icon_image || '');
                                          }
                                        }}
                                        className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-primary hover:bg-primary/10 transition-all"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title={showTrash ? "Delete permanently" : "Move to trash"}
                                      aria-label={`Delete ${item.name}`}
                                      disabled={deletingId === item.id}
                                      onClick={() => handleDelete(item.id)}
                                      className="p-2 bg-slate-50 text-slate-500 rounded-lg hover:text-emergency hover:bg-emergency/10 transition-all disabled:opacity-50"
                                    >
                                      {deletingId === item.id ? <div className="w-3.5 h-3.5 border-2 border-emergency/30 border-t-emergency rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-10">
                            <EmptyState icon={Icons.Inbox} title={showTrash ? 'Trash is empty' : `No ${title.toLowerCase()} added yet`} />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination currentPage={currentPage} totalItems={filteredItems.length} onPageChange={setCurrentPage} />
              </>
            )}
          </div>
        </div>
      </div>

      {showBulkModal && (
        <FocusTrap onClose={() => setShowBulkModal(false)}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowBulkModal(false)} />
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">Batch Import</h3>
                <p className="text-2xs font-semibold text-slate-400">Upload CSV or Excel file</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowBulkModal(false)}
                className="p-2 bg-white rounded-xl border border-slate-200 text-slate-400 hover:text-slate-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between p-4 bg-primary/5 rounded-2xl border border-primary/10">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-white rounded-xl flex items-center justify-center shadow-xs">
                    <Download className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">Sample Template</span>
                </div>
                <button
                  type="button"
                  onClick={downloadSampleCSV}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-2xs font-bold text-primary hover:bg-primary hover:text-white transition-all"
                >
                  Download
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-2xs font-bold text-slate-500">Source File (.csv, .xlsx) <span className="text-emergency">*</span></label>
                  <div className="relative">
                    <input
                      id="entity-bulk-file-input"
                      type="file"
                      accept=".csv, .xlsx, .xls"
                      onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <label
                      htmlFor="entity-bulk-file-input"
                      className="flex items-center justify-between w-full h-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl px-4 cursor-pointer hover:bg-slate-100 transition-all group"
                    >
                      <span className="text-xs font-semibold text-slate-500 truncate max-w-[220px] group-hover:text-slate-900">
                        {selectedFile ? selectedFile.name : 'Choose file...'}
                      </span>
                      <Upload className="w-4 h-4 text-primary" />
                    </label>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleBulkUpload}
                  disabled={bulkUploading}
                  variant="primary" className="w-full h-11 text-xs"
                >
                  {bulkUploading ? 'Importing...' : `Import ${title}`}
                </Button>
              </div>
            </div>
          </div>
        </div>
        </FocusTrap>
      )}
    </div>
  );
}

export { EntityManager };
