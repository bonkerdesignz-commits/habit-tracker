import React, { useMemo, useState } from 'react';
import { Camera, Expand, Image as ImageIcon, Trash2, X } from 'lucide-react';
import type { EvidenceFile, Task } from '../types/focuslock';

interface EvidenceGalleryPanelProps {
  evidence: EvidenceFile[];
  tasks: Task[];
  onDeleteEvidence: (id: string) => Promise<void>;
  initialTaskFilter?: string;
}

export const EvidenceGalleryPanel: React.FC<EvidenceGalleryPanelProps> = ({
  evidence,
  tasks,
  onDeleteEvidence,
  initialTaskFilter = 'all',
}) => {
  const [taskFilter, setTaskFilter] = useState<string>(initialTaskFilter);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceFile | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const taskMap = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  const filtered = useMemo(() => {
    if (taskFilter === 'all') return evidence;
    if (taskFilter === 'unassigned') return evidence.filter((e) => !e.taskId);
    return evidence.filter((e) => e.taskId === taskFilter);
  }, [evidence, taskFilter]);

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await onDeleteEvidence(id);
      if (selectedEvidence?.id === id) {
        setSelectedEvidence(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete evidence.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Evidence Gallery
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Persistent verification photographs and screenshots linked to your missions.
          </p>
        </div>

        <select
          value={taskFilter}
          onChange={(e) => setTaskFilter(e.target.value)}
          aria-label="Filter evidence by mission"
          className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] px-3 text-xs text-zinc-800 dark:text-zinc-200"
        >
          <option value="all">All Evidence ({evidence.length})</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
          <option value="unassigned">General / Unassigned</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-10 text-center">
          <ImageIcon className="h-8 w-8 text-zinc-400 mx-auto mb-2" />
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No uploaded evidence records match this filter yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ev) => {
            const linkedTask = ev.taskId ? taskMap.get(ev.taskId) : null;
            const created = new Date(ev.createdAt);
            const dateLabel = Number.isNaN(created.getTime())
              ? ev.createdAt
              : created.toLocaleDateString();
            const timeLabel = Number.isNaN(created.getTime())
              ? ''
              : created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return (
              <div
                key={ev.id}
                data-testid={`evidence-card-${ev.id}`}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-video bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                  <img
                    src={ev.fileUrl}
                    alt={ev.fileName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedEvidence(ev)}
                    aria-label={`Open full view for ${ev.fileName}`}
                    className="absolute bottom-2 right-2 min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 text-xs font-medium text-white hover:bg-black/85"
                  >
                    <Expand className="h-3.5 w-3.5" />
                    View
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {linkedTask ? linkedTask.title : 'General Verification'}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Camera className="h-3 w-3" />
                            {ev.kind === 'screenshot' ? 'Screenshot' : 'Photo'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{dateLabel}</span>
                          {timeLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{timeLabel}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={deletingId === ev.id}
                        onClick={() => handleDelete(ev.id)}
                        aria-label={`Delete evidence ${ev.fileName}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {ev.aiAnalysis && (
                      <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 line-clamp-3">
                        {ev.aiAnalysis}
                      </p>
                    )}
                  </div>

                  <div className="text-[11px] font-mono text-zinc-400 truncate">
                    {ev.fileName}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Size Image Lightbox */}
      {selectedEvidence && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Evidence image preview"
        >
          <div className="w-full max-w-3xl rounded-2xl border border-zinc-800 bg-[#131519] text-zinc-100 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800">
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">
                  {selectedEvidence.taskId
                    ? taskMap.get(selectedEvidence.taskId)?.title || 'Task Evidence'
                    : 'General Evidence'}
                </div>
                <div className="text-xs text-zinc-400">
                  {selectedEvidence.kind === 'screenshot' ? 'Screenshot' : 'Photo'} ·{' '}
                  {new Date(selectedEvidence.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDelete(selectedEvidence.id)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 text-xs font-medium text-red-400 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEvidence(null)}
                  aria-label="Close image viewer"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="bg-black flex items-center justify-center max-h-[70vh] overflow-hidden">
              <img
                src={selectedEvidence.fileUrl}
                alt={selectedEvidence.fileName}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>

            {selectedEvidence.aiAnalysis && (
              <div className="px-5 py-3 border-t border-zinc-800 text-xs text-zinc-300">
                {selectedEvidence.aiAnalysis}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
