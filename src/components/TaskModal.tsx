import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  StudySubject,
  Task,
  TaskPriority,
  TaskState,
  TaskSubtask,
  VerificationType,
} from '../types/focuslock';
import { toDateKey } from '../utils/logic';

const DEFAULT_CATEGORIES = [
  'Studying',
  'Homework',
  'Exercise',
  'Reading',
  'Language learning',
  'Personal projects',
  'Household chores',
  'Schoolwork',
  'Work',
  'Other',
];

interface TaskModalProps {
  open: boolean;
  initialTask: Task | null;
  subjects: StudySubject[];
  defaultDate?: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, existingId?: string) => Promise<void>;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  initialTask,
  subjects,
  defaultDate,
  onClose,
  onSave,
}) => {
  const todayStr = defaultDate || toDateKey(new Date());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Studying');
  const [customCategory, setCustomCategory] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [scheduledDate, setScheduledDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('');
  const [deadline, setDeadline] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [recurrence, setRecurrence] = useState<Task['recurrence']>('none');

  // Combinable Multi-Requirement Verification Rules
  const [requiresPhoto, setRequiresPhoto] = useState(false);
  const [requiresScreenshot, setRequiresScreenshot] = useState(false);
  const [requiresTimer, setRequiresTimer] = useState(false);
  const [timerMode, setTimerMode] = useState<'study_timer' | 'exercise_timer'>('study_timer');
  const [requiredTimerMinutes, setRequiredTimerMinutes] = useState(25);
  const [requiresReflection, setRequiresReflection] = useState(false);

  const [isRequired, setIsRequired] = useState(true);
  const [requireForFocusUnlock, setRequireForFocusUnlock] = useState(true);
  const [weight, setWeight] = useState(1);
  const [state, setState] = useState<TaskState>('not_started');
  const [subjectId, setSubjectId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description);
      const isBuiltIn = DEFAULT_CATEGORIES.includes(initialTask.category);
      setCategory(isBuiltIn ? initialTask.category : 'Other');
      setCustomCategory(isBuiltIn ? '' : initialTask.category);
      setPriority(initialTask.priority);
      setScheduledDate(initialTask.scheduledDate);
      setStartTime(initialTask.startTime || '');
      setDeadline(initialTask.deadline || '');
      setEstimatedMinutes(initialTask.estimatedMinutes);
      setRecurrence(initialTask.recurrence);
      setRequiresPhoto(
        Boolean(initialTask.requiresPhoto || initialTask.verificationType === 'photo')
      );
      setRequiresScreenshot(
        Boolean(initialTask.requiresScreenshot || initialTask.verificationType === 'screenshot')
      );
      setRequiresTimer(
        Boolean(
          initialTask.requiresTimer ||
            initialTask.verificationType === 'study_timer' ||
            initialTask.verificationType === 'exercise_timer'
        )
      );
      setTimerMode(
        initialTask.verificationType === 'exercise_timer' ||
          initialTask.category.toLowerCase().includes('exercise')
          ? 'exercise_timer'
          : 'study_timer'
      );
      setRequiredTimerMinutes(initialTask.requiredTimerMinutes || 25);
      setRequiresReflection(
        Boolean(initialTask.requiresReflection || initialTask.verificationType === 'reflection')
      );
      setIsRequired(initialTask.isRequired);
      setRequireForFocusUnlock(initialTask.requireForFocusUnlock);
      setWeight(initialTask.weight || 1);
      setState(initialTask.state);
      setSubjectId(initialTask.subjectId || '');
      setNotes(initialTask.notes);
      setSubtasks(Array.isArray(initialTask.subtasks) ? initialTask.subtasks : []);
      setNewSubtaskTitle('');
    } else {
      setTitle('');
      setDescription('');
      setCategory('Studying');
      setCustomCategory('');
      setPriority('medium');
      setScheduledDate(todayStr);
      setStartTime('');
      setDeadline('');
      setEstimatedMinutes(30);
      setRecurrence('none');
      setRequiresPhoto(false);
      setRequiresScreenshot(false);
      setRequiresTimer(false);
      setTimerMode('study_timer');
      setRequiredTimerMinutes(25);
      setRequiresReflection(false);
      setIsRequired(true);
      setRequireForFocusUnlock(true);
      setWeight(1);
      setState('not_started');
      setSubjectId('');
      setNotes('');
      setSubtasks([]);
      setNewSubtaskTitle('');
    }
  }, [open, initialTask, todayStr]);

  if (!open) return null;

  const deriveVerificationType = (): VerificationType => {
    if (requiresPhoto) return 'photo';
    if (requiresScreenshot) return 'screenshot';
    if (requiresTimer) return timerMode;
    if (requiresReflection) return 'reflection';
    return 'manual';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Mission name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const resolvedCategory =
        category === 'Other' && customCategory.trim() ? customCategory.trim() : category;
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          category: resolvedCategory,
          priority,
          scheduledDate,
          startTime: startTime || null,
          deadline: deadline || null,
          estimatedMinutes: Math.max(1, Number(estimatedMinutes) || 30),
          recurrence,
          verificationType: deriveVerificationType(),
          requiresPhoto,
          requiresScreenshot,
          requiresTimer,
          requiredTimerMinutes: requiresTimer ? Math.max(1, Number(requiredTimerMinutes) || 25) : 0,
          requiresReflection,
          isRequired,
          requireForFocusUnlock,
          weight: Math.max(1, Number(weight) || 1),
          state,
          subjectId: subjectId || null,
          notes: notes.trim(),
          subtasks,
        },
        initialTask?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <h3 id="task-modal-title" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {initialTask ? 'Edit Mission' : 'New Mission'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mission form"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Mission Name
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Complete Chapter 4 Calculus Exercises"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Description
            </label>
            <textarea
              id="task-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Success criteria or scope..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="task-category" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Category
              </label>
              <select
                id="task-category"
                value={category}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategory(val);
                  if (val === 'Exercise') setTimerMode('exercise_timer');
                  else if (val === 'Studying' || val === 'Schoolwork' || val === 'Homework') {
                    setTimerMode('study_timer');
                  }
                }}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              >
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {category === 'Other' ? (
              <div>
                <label htmlFor="task-custom-cat" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Custom Category Name
                </label>
                <input
                  id="task-custom-cat"
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Music Practice"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="task-priority" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Priority
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="task-date" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Scheduled Date
              </label>
              <input
                id="task-date"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label htmlFor="task-start" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Start Time
              </label>
              <input
                id="task-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label htmlFor="task-est" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Est. Minutes
              </label>
              <input
                id="task-est"
                type="number"
                min={1}
                max={480}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label htmlFor="task-weight" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Progress Weight
              </label>
              <input
                id="task-weight"
                type="number"
                min={1}
                max={10}
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Multi-Requirement Verification Rules */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-4 space-y-3">
            <div>
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Verification Requirements (Combinable)
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Leave unchecked for manual completion, or combine timer, photo, screenshot, and reflection proof.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={requiresPhoto}
                  onChange={(e) => setRequiresPhoto(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                Photo Evidence Required
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={requiresScreenshot}
                  onChange={(e) => setRequiresScreenshot(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                Screenshot Evidence Required
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={requiresTimer}
                  onChange={(e) => setRequiresTimer(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                Active Timer Required
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={requiresReflection}
                  onChange={(e) => setRequiresReflection(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                Written Reflection Required
              </label>
            </div>

            {requiresTimer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <label htmlFor="task-timer-mode" className="block text-[11px] text-zinc-500">
                    Timer Type
                  </label>
                  <select
                    id="task-timer-mode"
                    value={timerMode}
                    onChange={(e) =>
                      setTimerMode(e.target.value as 'study_timer' | 'exercise_timer')
                    }
                    className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs"
                  >
                    <option value="study_timer">Study / Focus Timer</option>
                    <option value="exercise_timer">Exercise Timer</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="task-timer-mins" className="block text-[11px] text-zinc-500">
                    Required Active Minutes
                  </label>
                  <input
                    id="task-timer-mins"
                    type="number"
                    min={1}
                    max={240}
                    value={requiredTimerMinutes}
                    onChange={(e) => setRequiredTimerMinutes(Number(e.target.value))}
                    className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="task-subject" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Study Subject (Optional)
              </label>
              <select
                id="task-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value="">None</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-recurrence" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Recurrence
              </label>
              <select
                id="task-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as Task['recurrence'])}
                className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
            <div>
              <label htmlFor="task-deadline" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Deadline (Optional)
              </label>
              <input
                id="task-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1.5 w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-sm text-zinc-700 dark:text-zinc-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => setIsRequired(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-700"
              />
              Required Mission
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={requireForFocusUnlock}
                onChange={(e) => setRequireForFocusUnlock(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-700"
              />
              Required for Focus Lock Unlock
            </label>
          </div>

          {/* Subtasks Checklist Builder */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                Subtasks Checklist ({subtasks.filter((s) => s.completed).length}/{subtasks.length})
              </span>
            </div>
            {subtasks.length > 0 && (
              <div className="space-y-1.5">
                {subtasks.map((st) => (
                  <div key={st.id} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={st.completed}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((item) =>
                              item.id === st.id ? { ...item, completed: !item.completed } : item
                            )
                          )
                        }
                        className="rounded border-zinc-300 dark:border-zinc-700"
                      />
                      <span className={`truncate ${st.completed ? 'line-through text-zinc-400' : ''}`}>
                        {st.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                      aria-label={`Remove subtask ${st.title}`}
                      className="p-1 text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const trimmed = newSubtaskTitle.trim();
                    if (!trimmed) return;
                    setSubtasks((prev) => [
                      ...prev,
                      { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: trimmed, completed: false },
                    ]);
                    setNewSubtaskTitle('');
                  }
                }}
                placeholder="Add subtask step..."
                className="flex-1 min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newSubtaskTitle.trim();
                  if (!trimmed) return;
                  setSubtasks((prev) => [
                    ...prev,
                    { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: trimmed, completed: false },
                  ]);
                  setNewSubtaskTitle('');
                }}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {saving ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Mission'}
          </button>
        </div>
      </form>
    </div>
  );
};
