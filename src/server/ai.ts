import { GoogleGenAI, Type } from '@google/genai';
import { getDashboardBundle, db } from './db.ts';
import {
  calculateDailyProgress,
  calculateHabitStreaks,
  calculateWeeklyOverview,
  getWeekDates,
  toDateKey,
  addDays,
} from '../utils/logic.ts';
import crypto from 'node:crypto';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildUserContextSnapshot(userId: string): string {
  const bundle = getDashboardBundle(userId);
  const todayStr = toDateKey(new Date());
  const daily = calculateDailyProgress(bundle.tasks, todayStr);
  const weekDates = getWeekDates(todayStr, bundle.settings.firstDayOfWeek);
  const prevWeekDates = getWeekDates(addDays(todayStr, -7), bundle.settings.firstDayOfWeek);
  const weekly = calculateWeeklyOverview(
    bundle.studySessions,
    bundle.exerciseSessions,
    bundle.tasks,
    bundle.weeklyGoals,
    weekDates,
    prevWeekDates
  );

  const todaysTasks = bundle.tasks
    .filter((t) => t.scheduledDate === todayStr)
    .map((t) => ({
      title: t.title,
      category: t.category,
      priority: t.priority,
      state: t.state,
      startTime: t.startTime,
      estimatedMinutes: t.estimatedMinutes,
      isRequired: t.isRequired,
      verificationType: t.verificationType,
    }));

  const overdueTasks = bundle.tasks
    .filter((t) => t.state === 'overdue' || (t.scheduledDate < todayStr && t.state !== 'completed'))
    .map((t) => ({ title: t.title, scheduledDate: t.scheduledDate, priority: t.priority, category: t.category }));

  const habitsSummary = bundle.habits.map((h) => {
    const s = calculateHabitStreaks(h, bundle.habitLogs, todayStr);
    return {
      name: h.name,
      currentStreak: s.currentStreak,
      longestStreak: s.longestStreak,
      completionRatePct: s.completionRatePct,
      completedToday: s.completedToday,
    };
  });

  const revisionTopics = bundle.subjects.flatMap((s) =>
    s.chapters.flatMap((c) =>
      c.topics
        .filter((t) => t.status === 'needs_revision' || (t.nextRevisionDate && t.nextRevisionDate <= todayStr))
        .map((t) => ({ subject: s.name, chapter: c.title, topic: t.title, status: t.status }))
    )
  );

  const upcomingExams = bundle.exams.map((e) => ({
    name: e.name,
    subject: e.subjectName,
    examDate: e.examDate,
    prepStatus: e.prepStatus,
  }));

  return JSON.stringify(
    {
      todayDate: todayStr,
      availability: {
        start: bundle.settings.dailyAvailabilityStart,
        end: bundle.settings.dailyAvailabilityEnd,
      },
      dailyProgress: daily,
      todaysTasks,
      overdueTasks,
      weeklyActivity: {
        totalStudyHours: weekly.totalStudyHours,
        totalExerciseHours: weekly.totalExerciseHours,
        combinedHours: weekly.combinedHours,
        totalStudySessions: weekly.totalStudySessions,
        totalExerciseSessions: weekly.totalExerciseSessions,
        prevWeekStudyHours: weekly.prevWeekStudyHours,
        prevWeekExerciseHours: weekly.prevWeekExerciseHours,
        weeklyCompletionPct: weekly.weeklyCompletionPct,
        goalProgress: weekly.goalProgress.map((g) => ({
          title: g.goal.title,
          targetHours: g.goal.targetHours,
          actualHours: g.actualHours,
          completionPct: g.completionPct,
        })),
      },
      habits: habitsSummary,
      topicsNeedingRevision: revisionTopics,
      upcomingExams,
      personalGoals: bundle.goals.map((g) => ({
        title: g.title,
        horizon: g.horizon,
        progressPct: g.progressPct,
        targetDate: g.targetDate,
      })),
    },
    null,
    2
  );
}

export async function runFocusAiChat(
  userId: string,
  message: string,
  fastMode = false,
  includeContext = true
): Promise<{ reply: string; modelUsed: string }> {
  const ai = getClient();
  const contextJson = includeContext ? buildUserContextSnapshot(userId) : null;
  const model = fastMode ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

  const promptContent = contextJson
    ? `User database snapshot (authoritative facts only):\n${contextJson}\n\nUser question:\n${message}`
    : `User question (workspace context sharing disabled by user):\n${message}`;

  const response = await ai.models.generateContent({
    model,
    contents: promptContent,
    config: {
      systemInstruction: contextJson
        ? 'You are FOCUS AI, the personal productivity assistant inside FOCUSLOCK. Ground every answer strictly in the provided JSON snapshot of the user database. Never invent statistics, hours, tasks, or streaks that are not in the snapshot. Keep answers clear, concise, actionable, and honest.'
        : 'You are FOCUS AI, a personal productivity coach inside FOCUSLOCK. The user disabled workspace context sharing for this query, so answer using general productivity principles and state clearly if personal stats are needed.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Empty response returned by Gemini.');
  }

  db.prepare(
    `INSERT INTO ai_plans (id, user_id, kind, prompt, response_text, created_at)
     VALUES (?, ?, 'chat', ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, message, text, new Date().toISOString());

  return { reply: text, modelUsed: model };
}

export async function generateAiDailyPlan(
  userId: string,
  availableHours: number,
  focusGoal: string,
  includeContext = true
): Promise<{
  summary: string;
  blocks: Array<{ startTime: string; endTime: string; title: string; category: string; rationale: string }>;
}> {
  const ai = getClient();
  const contextJson = includeContext ? buildUserContextSnapshot(userId) : null;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: contextJson
      ? `User database snapshot:\n${contextJson}\n\nUser available hours today: ${availableHours}\nPrimary goal: ${focusGoal || 'Complete required missions and advance study/exercise targets.'}`
      : `User available hours today: ${availableHours}\nPrimary goal: ${focusGoal || 'Structured study, exercise, and deep-work schedule.'}\nNote: Workspace database snapshot disabled by user preference.`,
    config: {
      systemInstruction:
        'Create a realistic, non-overlapping daily plan based strictly on the provided inputs, available hours, breaks, study needs, and exercise targets. Include short breaks and never fabricate existing tasks.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          blocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    summary?: string;
    blocks?: Array<{ startTime: string; endTime: string; title: string; category: string; rationale: string }>;
  };

  db.prepare(
    `INSERT INTO ai_plans (id, user_id, kind, prompt, response_text, created_at)
     VALUES (?, ?, 'daily_plan', ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, focusGoal || 'Daily Plan', JSON.stringify(parsed), new Date().toISOString());

  return {
    summary: parsed.summary || 'Structured plan ready for review.',
    blocks: parsed.blocks || [],
  };
}

export async function generateAiTaskBreakdown(
  userId: string,
  goalTitle: string,
  targetDate: string
): Promise<{
  overview: string;
  subtasks: Array<{
    title: string;
    category: string;
    estimatedMinutes: number;
    priority: 'low' | 'medium' | 'high' | 'critical';
    verificationType: 'manual' | 'study_timer' | 'exercise_timer' | 'photo' | 'reflection';
  }>;
}> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Break down this large goal/task into 4 to 7 concrete, actionable tasks.\nGoal: "${goalTitle}"\nTarget completion date: ${targetDate}`,
    config: {
      systemInstruction:
        'You are FOCUS AI. Break down a large goal into realistic, concrete sub-missions with accurate time estimates (15-60 mins) and appropriate verification methods.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overview: { type: Type.STRING },
          subtasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                estimatedMinutes: { type: Type.INTEGER },
                priority: { type: Type.STRING },
                verificationType: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    overview?: string;
    subtasks?: Array<{
      title: string;
      category: string;
      estimatedMinutes: number;
      priority: 'low' | 'medium' | 'high' | 'critical';
      verificationType: 'manual' | 'study_timer' | 'exercise_timer' | 'photo' | 'reflection';
    }>;
  };

  return {
    overview: parsed.overview || 'Mission breakdown generated.',
    subtasks: (parsed.subtasks || []).map((s) => ({
      title: s.title,
      category: s.category || 'Studying',
      estimatedMinutes: Math.max(15, Math.min(180, Number(s.estimatedMinutes) || 30)),
      priority: (['low', 'medium', 'high', 'critical'].includes(s.priority)
        ? s.priority
        : 'medium') as 'low' | 'medium' | 'high' | 'critical',
      verificationType: (['manual', 'study_timer', 'exercise_timer', 'photo', 'reflection'].includes(
        s.verificationType
      )
        ? s.verificationType
        : 'manual') as 'manual' | 'study_timer' | 'exercise_timer' | 'photo' | 'reflection',
    })),
  };
}

export async function generateAiWeeklyReview(userId: string): Promise<{ report: string }> {
  const ai = getClient();
  const contextJson = buildUserContextSnapshot(userId);
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Generate a structured Weekly Productivity Review using strictly these real user metrics:\n${contextJson}`,
    config: {
      systemInstruction:
        'Provide a concise, analytical weekly review covering: 1) Study vs Exercise hours & week-over-week delta, 2) Completed vs missed tasks, 3) Habit consistency, 4) Goal progress, and 5) 3 concrete recommendations for next week. Never invent numbers.',
    },
  });

  const report = (response.text ?? '').trim();
  if (!report) {
    throw new Error('Failed to generate weekly review.');
  }
  return { report };
}

export async function analyzeEvidenceImageWithGemini(
  base64Data: string,
  mimeType: string,
  taskTitle: string
): Promise<{ summary: string }> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `Describe factually what is visible in this user-submitted Proof Mode photo or screenshot related to the task "${taskTitle}". Note clearly that visual description supports user self-journaling and does not cryptographically prove an offline activity occurred.`,
        },
      ],
    },
  });

  const summary = (response.text ?? '').trim();
  return {
    summary:
      summary ||
      'Image uploaded and stored. Visual description unavailable.',
  };
}
