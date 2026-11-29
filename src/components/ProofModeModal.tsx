import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DashboardBundle,
  EvidenceFile,
  ExerciseSession,
  FocusSession,
  StudySession,
  Task,
} from '../types/focuslock';
import { apiRequest, uploadEvidenceWithProgress, type BundleResponse } from '../services/api';
import { captureNativeCameraPhoto, isNativeMobile } from '../services/nativeBridge';
import { evaluateTaskVerification, isSupportedEvidenceMime } from '../utils/logic';

interface ProofModeModalProps {
  open: boolean;
  task: Task | null;
  existingEvidence: EvidenceFile[];
  studySessions?: StudySession[];
  exerciseSessions?: ExerciseSession[];
  focusSessions?: FocusSession[];
  onClose: () => void;
  onBundleUpdated: (bundle: DashboardBundle) => void;
}

export const ProofModeModal: React.FC<ProofModeModalProps> = ({
  open,
  task,
  existingEvidence,
  studySessions = [],
  exerciseSessions = [],
  focusSessions = [],
  onClose,
  onBundleUpdated,
}) => {
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('proof.jpg');
  const [sourceType, setSourceType] = useState<'camera' | 'gallery'>('camera');
  const [kind, setKind] = useState<'photo' | 'screenshot'>('photo');
  const [runAiSummary, setRunAiSummary] = useState<boolean>(true);
  const [markComplete, setMarkComplete] = useState<boolean>(true);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadFailed, setUploadFailed] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackCaptureRef = useRef<HTMLInputElement | null>(null);

  const taskEvaluation = useMemo(() => {
    if (!task) return null;
    return evaluateTaskVerification(
      task,
      studySessions,
      exerciseSessions,
      existingEvidence,
      focusSessions
    );
  }, [task, studySessions, exerciseSessions, existingEvidence, focusSessions]);

  const otherRequirementsMissing = Boolean(
    taskEvaluation &&
      ((taskEvaluation.needsTimer && !taskEvaluation.timerSatisfied) ||
        (taskEvaluation.needsReflection && !taskEvaluation.hasReflection))
  );

  useEffect(() => {
    if (open && task) {
      setKind(
        task.requiresScreenshot && !task.requiresPhoto
          ? 'screenshot'
          : task.verificationType === 'screenshot'
            ? 'screenshot'
            : 'photo'
      );
      setMarkComplete(!otherRequirementsMissing);
      setUploadProgress(0);
      setUploadFailed(false);
      setError(null);
    }
    return () => {
      stopCamera();
    };
  }, [task, open, otherRequirementsMissing]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const handleOpenCamera = async () => {
    setError(null);
    setUploadFailed(false);

    if (isNativeMobile()) {
      try {
        const photo = await captureNativeCameraPhoto('camera');
        setPreviewDataUrl(photo.dataUrl);
        setFileName(photo.fileName);
        setSourceType('camera');
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to capture photo on device camera.'
        );
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      // Fall back to mobile HTML capture input if getUserMedia is unavailable
      fallbackCaptureRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Camera access denied or unavailable (${err.message}). Use Device Camera Fallback or Upload from Gallery below.`
          : 'Unable to access camera. Use Device Camera Fallback or Upload from Gallery.'
      );
    }
  };

  const handleOpenGallery = async () => {
    setError(null);
    setUploadFailed(false);

    if (isNativeMobile()) {
      try {
        const photo = await captureNativeCameraPhoto('gallery');
        setPreviewDataUrl(photo.dataUrl);
        setFileName(photo.fileName);
        setSourceType('gallery');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to choose image from library.');
      }
      return;
    }

    galleryInputRef.current?.click();
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setPreviewDataUrl(dataUrl);
    setFileName(`camera_${Date.now()}.jpg`);
    setSourceType('camera');
    setUploadFailed(false);
    stopCamera();
  };

  const handleFileSelected = (
    e: React.ChangeEvent<HTMLInputElement>,
    src: 'camera' | 'gallery'
  ) => {
    setError(null);
    setUploadFailed(false);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const extAllowed = /\.(jpg|jpeg|png|webp)$/i.test(file.name);
    if ((mime && !isSupportedEvidenceMime(mime)) || (!mime && !extAllowed)) {
      setError('Unsupported format. Please select a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setError('Image size must be under 7 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result);
        setFileName(file.name);
        setSourceType(src);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!previewDataUrl) {
      setError('Capture a photo or choose a JPG, PNG, or WebP image first.');
      return;
    }
    setSubmitting(true);
    setUploadProgress(5);
    setUploadFailed(false);
    setError(null);
    try {
      const res = await uploadEvidenceWithProgress(
        {
          taskId: task?.id || null,
          dataUrl: previewDataUrl,
          fileName,
          kind,
          runAiSummary,
          markComplete: Boolean(task && markComplete && !otherRequirementsMissing),
        },
        (pct) => setUploadProgress(pct)
      );
      onBundleUpdated(res.bundle);
      setPreviewDataUrl(null);
      setUploadProgress(0);
      if (task && markComplete && !otherRequirementsMissing) {
        onClose();
      }
    } catch (err) {
      setUploadFailed(true);
      setUploadProgress(0);
      setError(err instanceof Error ? err.message : 'Failed to upload evidence.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEvidence = async (id: string) => {
    setError(null);
    try {
      const res = await apiRequest<BundleResponse>(`/api/evidence/${id}`, {
        method: 'DELETE',
      });
      onBundleUpdated(res.bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete evidence.');
    }
  };

  if (!open) return null;

  const taskEvidence = task
    ? existingEvidence.filter((e) => e.taskId === task.id)
    : existingEvidence;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-mode-title"
    >
      <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              id="proof-mode-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            >
              Photo Verification & Proof
            </h3>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {task ? `Mission: ${task.title}` : 'Upload photo or screenshot evidence'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close Proof Mode"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
          Supported formats: JPG, JPEG, PNG, WebP. Evidence is persisted on the server before updating task verification status.
        </p>

        {error && (
          <div
            data-testid="evidence-upload-error"
            className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 space-y-2"
          >
            <p>{error}</p>
            {uploadFailed && previewDataUrl && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Retry Upload
              </button>
            )}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleOpenCamera}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Camera className="h-4 w-4" />
            Open Camera
          </button>
          <button
            type="button"
            onClick={handleOpenGallery}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Upload className="h-4 w-4" />
            Choose Image
          </button>
          <button
            type="button"
            onClick={() => fallbackCaptureRef.current?.click()}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ImagePlus className="h-4 w-4" />
            Camera Fallback
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            onChange={(e) => handleFileSelected(e, 'gallery')}
            className="hidden"
            aria-label="Upload image evidence from gallery"
          />
          <input
            ref={fallbackCaptureRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            capture="environment"
            onChange={(e) => handleFileSelected(e, 'camera')}
            className="hidden"
            aria-label="Mobile camera capture fallback"
          />
        </div>

        {cameraOpen && (
          <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-h-64 object-cover"
            />
            <div className="flex items-center justify-between gap-3 p-3 bg-zinc-950">
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel Camera
              </button>
              <button
                type="button"
                onClick={capturePhoto}
                className="min-h-[40px] rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Capture Photo
              </button>
            </div>
          </div>
        )}

        {previewDataUrl && (
          <div className="mt-4 space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
            <img
              src={previewDataUrl}
              alt="Evidence preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-64 rounded-lg object-contain bg-zinc-100 dark:bg-zinc-900"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-500 truncate max-w-[200px]">{fileName}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDataUrl(null);
                    setUploadFailed(false);
                    if (sourceType === 'camera') {
                      handleOpenCamera();
                    } else {
                      handleOpenGallery();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline font-medium"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {sourceType === 'camera' ? 'Retake Photo' : 'Replace Image'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDataUrl(null);
                    setUploadFailed(false);
                    setError(null);
                  }}
                  className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  Cancel
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-zinc-600 dark:text-zinc-300">
              <div className="flex items-center gap-2">
                <span>Method:</span>
                <select
                  value={kind}
                  aria-label="Evidence verification type"
                  onChange={(e) => setKind(e.target.value as 'photo' | 'screenshot')}
                  className="min-h-[32px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs"
                >
                  <option value="photo">Photo</option>
                  <option value="screenshot">Screenshot</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={runAiSummary}
                  onChange={(e) => setRunAiSummary(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                Analyze with Gemini
              </label>

              {task && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markComplete && !otherRequirementsMissing}
                    disabled={otherRequirementsMissing}
                    onChange={(e) => setMarkComplete(e.target.checked)}
                    className="rounded border-zinc-300 dark:border-zinc-700 disabled:opacity-50"
                  />
                  <span>
                    {otherRequirementsMissing
                      ? 'Complete after remaining requirements'
                      : 'Mark mission completed'}
                  </span>
                </label>
              )}
            </div>

            {submitting && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-zinc-500 tabular-nums">
                  <span>Uploading to persistent storage...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {submitting
                ? `Uploading Evidence (${uploadProgress}%)...`
                : uploadFailed
                  ? 'Retry Upload'
                  : 'Confirm & Submit Evidence'}
            </button>
          </div>
        )}

        {taskEvidence.length > 0 && (
          <div className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-4">
            <h4 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Saved Evidence ({taskEvidence.length})
            </h4>
            <div className="mt-3 space-y-3">
              {taskEvidence.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
                >
                  <img
                    src={ev.fileUrl}
                    alt={ev.fileName}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 shrink-0 rounded-lg object-cover bg-zinc-100 dark:bg-zinc-900"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {ev.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvidence(ev.id)}
                        aria-label={`Delete evidence ${ev.fileName}`}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {ev.kind === 'screenshot' ? 'Screenshot' : 'Photo'} ·{' '}
                      {new Date(ev.createdAt).toLocaleString()}
                    </p>
                    {ev.aiAnalysis && (
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {ev.aiAnalysis}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
