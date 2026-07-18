'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  KBDocument,
  KBListResponse,
  ReindexResponse,
  deleteKBDocument,
  forceReindex,
  isAdmin,
  listKBDocuments,
  uploadKBDocument,
} from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type ToastKind = 'success' | 'error' | 'info';

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function fmtKB(kb: number) {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusBadge({ chunks }: { chunks: number }) {
  const ok = chunks > 0;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${
        ok
          ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30'
          : 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      {ok ? `${chunks} chunks indexed` : 'Not indexed'}
    </span>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const colors: Record<ToastKind, string> = {
    success: 'bg-emerald-900/90 border-emerald-700 text-emerald-200',
    error:   'bg-red-900/90 border-red-700 text-red-200',
    info:    'bg-blue-900/90 border-blue-700 text-blue-200',
  };
  const icons: Record<ToastKind, string> = { success: '✓', error: '✕', info: 'ℹ' };

  return (
    <div
      className={`flex items-start gap-3 px-4 py-3 rounded-lg border text-sm shadow-xl ${colors[toast.kind]}`}
    >
      <span className="font-bold mt-0.5 shrink-0">{icons[toast.kind]}</span>
      <span className="flex-1">{toast.message}</span>
      <button onClick={() => onDismiss(toast.id)} className="opacity-60 hover:opacity-100 shrink-0">
        ✕
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminKBPage() {
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [docs, setDocs]           = useState<KBDocument[]>([]);
  const [chunks, setChunks]       = useState(0);
  const [fetching, setFetching]   = useState(true);
  const [uploading, setUploading] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [dragOver, setDragOver]   = useState(false);
  const [toasts, setToasts]       = useState<Toast[]>([]);
  const toastId = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  // ── Guard ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) { router.replace('/'); return; }
    if (!isAdmin(user))   { router.replace('/'); return; }
  }, [isLoading, isAuthenticated, user, router]);

  // ── Toast helpers ──────────────────────────────────────────────────────────

  const addToast = useCallback((kind: ToastKind, message: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  // ── Fetch documents ────────────────────────────────────────────────────────

  const fetchDocs = useCallback(async () => {
    if (!token) return;
    setFetching(true);
    try {
      const res: KBListResponse = await listKBDocuments(token);
      setDocs(res.documents);
      setChunks(res.indexed_chunks);
    } catch (e: any) {
      addToast('error', e.message ?? 'Failed to load documents.');
    } finally {
      setFetching(false);
    }
  }, [token, addToast]);

  useEffect(() => {
    if (isAuthenticated && isAdmin(user)) fetchDocs();
  }, [isAuthenticated, user, fetchDocs]);

  // ── Upload ─────────────────────────────────────────────────────────────────

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || !token) return;
      const pdfs = Array.from(files).filter((f) => f.type === 'application/pdf');
      if (pdfs.length === 0) { addToast('error', 'Only PDF files are accepted.'); return; }

      setUploading(true);
      let ok = 0;
      for (const pdf of pdfs) {
        try {
          const res: ReindexResponse = await uploadKBDocument(token, pdf);
          addToast('success', res.message);
          ok++;
        } catch (e: any) {
          addToast('error', `${pdf.name}: ${e.message ?? 'Upload failed.'}`);
        }
      }
      setUploading(false);
      if (ok > 0) await fetchDocs();
    },
    [token, addToast, fetchDocs],
  );

  // ── Delete ─────────────────────────────────────────────────────────────────

  const handleDelete = useCallback(
    async (filename: string) => {
      if (!token) return;
      setDeletingFile(filename);
      try {
        const res: ReindexResponse = await deleteKBDocument(token, filename);
        addToast('success', res.message);
        await fetchDocs();
      } catch (e: any) {
        addToast('error', e.message ?? 'Delete failed.');
      } finally {
        setDeletingFile(null);
      }
    },
    [token, addToast, fetchDocs],
  );

  // ── Reindex ────────────────────────────────────────────────────────────────

  const handleReindex = useCallback(async () => {
    if (!token) return;
    setReindexing(true);
    try {
      const res: ReindexResponse = await forceReindex(token);
      addToast('success', `${res.message} (${res.chunks} chunks)`);
      await fetchDocs();
    } catch (e: any) {
      addToast('error', e.message ?? 'Reindex failed.');
    } finally {
      setReindexing(false);
    }
  }, [token, addToast, fetchDocs]);

  // ── Drag & Drop ────────────────────────────────────────────────────────────

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragOver(true); };
  const onDragLeave = () => setDragOver(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  };

  // ── Loading / access guard render ─────────────────────────────────────────

  if (isLoading || !isAuthenticated || !isAdmin(user)) {
    return (
      <main className="min-h-screen w-full flex items-center justify-center">
        <div className="text-purple-400 text-sm animate-pulse">Checking access…</div>
      </main>
    );
  }

  // ── Main render ────────────────────────────────────────────────────────────

  const busy = uploading || reindexing;

  return (
    <main className="min-h-screen w-full bg-[rgb(238,237,228)] text-white">

      {/* Toast stack */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-80">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>

      <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">

        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="text-2xl">🗄️</span>
              <h1 className="text-2xl font-bold tracking-tight">Knowledge Base</h1>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-purple-600/30 text-purple-300 ring-1 ring-purple-500/40">
                Admin
              </span>
            </div>
            <p className="text-sm text-gray-400">
              Manage PDFs used by the RAG pipeline. Upload or delete a file to auto-reindex.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <StatusBadge chunks={chunks} />
            <button
              onClick={handleReindex}
              disabled={busy}
              className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
            >
              {reindexing ? (
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              )}
              {reindexing ? 'Reindexing…' : 'Force Reindex'}
            </button>
            <button
              onClick={() => router.push('/chat')}
              className="text-sm px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
            >
              ← Back to Chat
            </button>
          </div>
        </div>

        {/* ── Upload zone ── */}
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => !busy && fileInput.current?.click()}
          className={`relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-12 cursor-pointer transition-all select-none ${
            dragOver
              ? 'border-purple-400 bg-purple-500/10'
              : 'border-white/15 hover:border-purple-500/50 hover:bg-white/[0.02]'
          } ${busy ? 'pointer-events-none opacity-50' : ''}`}
        >
          <input
            ref={fileInput}
            type="file"
            accept=".pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          {uploading ? (
            <>
              <svg className="w-10 h-10 text-purple-400 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
              </svg>
              <p className="text-sm text-purple-300 font-medium">Uploading & reindexing…</p>
            </>
          ) : (
            <>
              <div className="w-14 h-14 rounded-full bg-purple-500/10 flex items-center justify-center ring-1 ring-purple-500/20">
                <svg className="w-7 h-7 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-gray-200">
                  {dragOver ? 'Drop to upload' : 'Drag & drop PDFs here'}
                </p>
                <p className="text-xs text-gray-500 mt-1">or click to browse · max 50 MB per file</p>
              </div>
            </>
          )}
        </div>

        {/* ── Documents table ── */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
              Documents ({docs.length})
            </h2>
            {fetching && (
              <span className="text-xs text-gray-500 animate-pulse">Refreshing…</span>
            )}
          </div>

          {!fetching && docs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 rounded-xl bg-white/[0.02] border border-white/8">
              <span className="text-4xl">📭</span>
              <p className="text-sm text-gray-500">No documents in the knowledge base yet.</p>
              <p className="text-xs text-gray-600">Upload a PDF above to get started.</p>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-white/10">
              {/* Table header */}
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 px-5 py-3 bg-white/[0.04] border-b border-white/8 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                <span>Document</span>
                <span className="text-right">Size</span>
                <span className="text-right">Last Modified</span>
                <span className="text-right">Action</span>
              </div>

              {/* Rows */}
              <div className="divide-y divide-white/8">
                {docs.map((doc) => {
                  const isDeleting = deletingFile === doc.filename;
                  return (
                    <div
                      key={doc.filename}
                      className="grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center px-5 py-4 hover:bg-white/[0.025] transition-colors"
                    >
                      {/* Name */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-red-500/10 ring-1 ring-red-500/20 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4 text-red-400" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M14.25 2.25H6A2.25 2.25 0 003.75 4.5v15A2.25 2.25 0 006 21.75h12A2.25 2.25 0 0020.25 19.5V8.25l-6-6zm-1.5 1.5L18.75 9H12.75V3.75zM6 20.25a.75.75 0 01-.75-.75V4.5a.75.75 0 01.75-.75h5.25v6h6v9.75a.75.75 0 01-.75.75H6z" />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-100 truncate">{doc.name}</p>
                          <p className="text-xs text-gray-500 truncate">{doc.filename}</p>
                        </div>
                      </div>

                      {/* Size */}
                      <span className="text-sm text-gray-400 whitespace-nowrap text-right">
                        {fmtKB(doc.size_kb)}
                      </span>

                      {/* Date */}
                      <span className="text-sm text-gray-400 whitespace-nowrap text-right hidden sm:block">
                        {fmtDate(doc.modified_at)}
                      </span>

                      {/* Delete */}
                      <button
                        onClick={() => handleDelete(doc.filename)}
                        disabled={isDeleting || busy}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors ring-1 ring-red-500/20 whitespace-nowrap"
                        title={`Delete ${doc.filename}`}
                      >
                        {isDeleting ? (
                          <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                          </svg>
                        ) : (
                          <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        )}
                        {isDeleting ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ── Footer ── */}
        <footer className="text-xs text-gray-600 text-center pt-4 border-t border-white/8">
          Logged in as <span className="text-gray-400">{user?.email}</span> · OptimusAI Admin Panel
        </footer>

      </div>
    </main>
  );
}
