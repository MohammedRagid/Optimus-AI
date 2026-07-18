'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KBDocument, KBListResponse, ReindexResponse,
  deleteKBDocument, forceReindex, listKBDocuments, uploadKBDocument,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Upload, Trash2, RefreshCw, Search, FileText, AlertCircle, Loader2, Database } from 'lucide-react';

function fmtSize(kb: number) {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function KBPanel() {
  const { token, user } = useAuth();
  const [docs, setDocs]           = useState<KBDocument[]>([]);
  const [chunks, setChunks]       = useState(0);
  const [loading, setLoading]     = useState(true);
  const [uploading, setUploading] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [dragOver, setDragOver]   = useState(false);
  const [query, setQuery]         = useState('');
  const [toast, setToast]         = useState<{ msg: string; ok: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDocs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res: KBListResponse = await listKBDocuments(token);
      setDocs(res.documents);
      setChunks(res.indexed_chunks);
    } catch (e: any) {
      const msg = e?.isStarting
        ? 'Services are starting up. Please wait a moment…'
        : 'Could not load documents. Please retry.';
      showToast(msg, false);
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { void fetchDocs(); }, [fetchDocs]);

  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
        <AlertCircle className="w-8 h-8 text-red-400" />
        <p className="text-sm text-[#4A6080]">Knowledge Base management is admin-only.</p>
      </div>
    );
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || !token) return;
    const pdfs = Array.from(files).filter((f) => f.type === 'application/pdf');
    if (!pdfs.length) { showToast('Only PDF files accepted.', false); return; }
    setUploading(true);
    for (const pdf of pdfs) {
      try {
        const res: ReindexResponse = await uploadKBDocument(token, pdf);
        showToast(res.message);
      } catch (e: any) { showToast(`${pdf.name}: ${e.message}`, false); }
    }
    setUploading(false);
    void fetchDocs();
  };

  const handleDelete = async (filename: string) => {
    if (!token) return;
    setDeletingFile(filename);
    try {
      const res = await deleteKBDocument(token, filename);
      showToast(res.message);
      void fetchDocs();
    } catch (e: any) { showToast(e.message, false); }
    finally { setDeletingFile(null); }
  };

  const handleReindex = async () => {
    if (!token) return;
    setReindexing(true);
    try {
      const res = await forceReindex(token);
      showToast(`Reindexed — ${res.chunks} chunks`);
      void fetchDocs();
    } catch (e: any) { showToast(e.message, false); }
    finally { setReindexing(false); }
  };

  const filtered = docs.filter((d) =>
    !query.trim() || d.name.toLowerCase().includes(query.toLowerCase())
  );

  const busy = uploading || reindexing;

  return (
    <div className="space-y-4">
      {/* Toast */}
      {toast && (
        <div className={`text-xs px-3 py-2 rounded-lg border ${
          toast.ok ? 'bg-emerald-900/40 border-emerald-700 text-emerald-300'
                   : 'bg-red-900/40 border-red-700 text-red-300'}`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Knowledge Base</h2>
          <p className="text-xs text-[#3D5170] mt-0.5">
            {docs.length} document{docs.length !== 1 ? 's' : ''} · {chunks} chunks indexed
          </p>
        </div>
        <button
          onClick={handleReindex} disabled={busy}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-purple-600/20 text-purple-400 hover:bg-purple-600/30 border border-purple-500/20 disabled:opacity-40 transition-colors"
        >
          {reindexing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          {reindexing ? 'Indexing…' : 'Reindex'}
        </button>
      </div>

      {/* Upload zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => !busy && fileRef.current?.click()}
        className={`flex flex-col items-center gap-2 py-6 rounded-xl border-2 border-dashed cursor-pointer transition-all select-none ${
          dragOver ? 'border-purple-400 bg-purple-500/10'
                   : 'border-white/10 hover:border-purple-500/40 hover:bg-white/[0.02]'
        } ${busy ? 'pointer-events-none opacity-50' : ''}`}
      >
        <input ref={fileRef} type="file" accept=".pdf" multiple className="hidden"
          onChange={(e) => handleFiles(e.target.files)} />
        {uploading ? (
          <><Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
            <p className="text-xs text-purple-300">Uploading & reindexing…</p></>
        ) : (
          <><Upload className="w-6 h-6 text-[#3D5170]" />
            <p className="text-xs text-[#4A6080]">{dragOver ? 'Drop PDFs here' : 'Drag PDFs or click to upload'}</p>
            <p className="text-[10px] text-[#3D5170]">max 50 MB per file</p></>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#3D5170]" />
        <input
          value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search documents…"
          className="w-full bg-white/[0.04] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-[#3D5170] focus:outline-none focus:border-purple-500/50 transition-colors"
        />
      </div>

      {/* Document list */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <Database className="w-8 h-8 text-[#3D5170]" />
          <p className="text-sm text-[#3D5170]">{query ? 'No matching documents.' : 'No documents yet.'}</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((doc) => {
            const isDeleting = deletingFile === doc.filename;
            return (
              <div key={doc.filename}
                className="flex items-center gap-3 px-3 py-2.5 bg-white/[0.03] border border-white/8 rounded-lg hover:bg-white/[0.05] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-red-500/10 ring-1 ring-red-500/20 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-red-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-neutral-200 font-medium truncate">{doc.name}</p>
                  <p className="text-[10px] text-[#3D5170]">{fmtSize(doc.size_kb)} · {fmtDate(doc.modified_at)}</p>
                </div>
                <button
                  onClick={() => handleDelete(doc.filename)}
                  disabled={isDeleting || busy}
                  className="text-[#3D5170] hover:text-red-400 disabled:opacity-30 transition-colors shrink-0"
                  title="Delete"
                >
                  {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
