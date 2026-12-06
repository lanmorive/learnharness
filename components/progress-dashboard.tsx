"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3Icon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CompassIcon,
  PencilIcon,
  TargetIcon,
  XIcon,
} from "lucide-react";
import { ToolContentResponse } from "@/components/ai-elements/message";
import { SubmittedImages } from "@/components/submitted-images";
import { SidebarToggle } from "@/components/sidebar";
import type {
  LearningDayActivity,
  LearningProgress,
  LearningStatus,
  LearningTaskDifficulty,
  LearningTaskHistory,
  LearningTopicProgress,
  LearningProgressView,
} from "@/src/core";

const STATUS: Record<LearningStatus, { label: string; className: string }> = {
  mastered: {
    label: "Освоено",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  inProgress: {
    label: "В работе",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  needsReview: {
    label: "На повтор",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  notStarted: {
    label: "Ещё не было",
    className: "bg-muted text-muted-foreground",
  },
};

const OUTCOME: Record<string, string> = {
  solved: "Решено",
  solvedWithHints: "Решено с подсказками",
  movedOn: "Отложено",
  surrendered: "Сдались",
  dismissed: "Закрыто",
  unknown: "Без итога",
};

const DIFFICULTY: Record<
  LearningTaskDifficulty,
  { label: string; className: string }
> = {
  basic: {
    label: "Базовая",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  intermediate: {
    label: "Средняя",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  advanced: {
    label: "Сложная",
    className: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  },
};

const MODE: Record<string, string> = {
  recall: "Вспомнить",
  discrimination: "Различить",
  composition: "Собрать",
};

function DifficultyBadge({
  difficulty,
}: {
  difficulty: LearningTaskHistory["difficulty"];
}) {
  const item = difficulty
    ? DIFFICULTY[difficulty]
    : { label: "Не задан", className: "bg-muted text-muted-foreground" };
  return (
    <span className={"rounded-full px-2 py-0.5 text-[11px] " + item.className}>
      {item.label}
    </span>
  );
}

function percent(numerator: number, denominator: number): string {
  return denominator === 0
    ? "—"
    : String(Math.round((numerator / denominator) * 100)) + "%";
}

function formatDay(day: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Moscow",
  }).format(new Date(day + "T12:00:00.000Z"));
}

function formatMoment(at: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  }).format(new Date(at));
}

function Metric({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
        </div>
        <span className="rounded-xl bg-muted p-2 text-muted-foreground">
          {icon}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

function TopicList({
  title,
  topics,
  empty,
}: {
  title: string;
  topics: LearningTopicProgress[];
  empty: string;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-medium">{title}</h2>
        <span className="text-sm text-muted-foreground">{topics.length}</span>
      </div>
      {topics.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {topics.slice(0, 6).map((topic) => (
            <li key={topic.id} className="rounded-xl bg-muted/50 px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{topic.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {topic.statement}
                  </p>
                </div>
                <span
                  className={
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] " +
                    STATUS[topic.status].className
                  }
                >
                  {STATUS[topic.status].label}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ActivityChart({ days }: { days: LearningDayActivity[] }) {
  if (days.length === 0)
    return (
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="font-medium">Активность по дням</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          Завершите первую задачу — здесь появится история активности.
        </p>
      </section>
    );
  const width = 640;
  const height = 190;
  const chartBottom = 148;
  const left = 24;
  const right = 18;
  const max = Math.max(1, ...days.map((day) => day.completed));
  const coordinates = days.map((day, index) => {
    const x =
      left + ((width - left - right) * index) / Math.max(1, days.length - 1);
    const y = chartBottom - (day.completed / max) * 104;
    return { ...day, x, y };
  });
  const line = coordinates
    .map((point) => String(point.x) + "," + String(point.y))
    .join(" ");
  const area =
    String(left) +
    "," +
    String(chartBottom) +
    " " +
    line +
    " " +
    String(width - right) +
    "," +
    String(chartBottom);
  const middle = days[Math.floor(days.length / 2)]!;
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-medium">Активность по дням</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Завершённые задачи за последние 14 дней вашего трека
          </p>
        </div>
        <strong className="text-sm text-muted-foreground">
          {days.reduce((sum, day) => sum + day.completed, 0)} задач
        </strong>
      </div>
      <svg
        viewBox={"0 0 " + String(width) + " " + String(height)}
        role="img"
        aria-label="График завершённых задач по дням"
        className="mt-5 block w-full overflow-visible"
      >
        <defs>
          <linearGradient id="activity-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={left}
          x2={width - right}
          y1={chartBottom}
          y2={chartBottom}
          className="stroke-border"
          strokeWidth="1"
        />
        <line
          x1={left}
          x2={width - right}
          y1={chartBottom - 52}
          y2={chartBottom - 52}
          className="stroke-border/70"
          strokeDasharray="3 5"
          strokeWidth="1"
        />
        <polygon
          points={area}
          className="text-primary"
          fill="url(#activity-fill)"
        />
        <polyline
          points={line}
          className="fill-none stroke-primary"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coordinates.map((point) => (
          <g key={point.day}>
            <title>
              {formatDay(point.day) + ": " + String(point.completed) + " задач"}
            </title>
            <circle
              cx={point.x}
              cy={point.y}
              r={point.completed ? 4 : 2}
              className={
                point.completed ? "fill-primary" : "fill-muted-foreground/30"
              }
            />
          </g>
        ))}
        <text x={left} y="178" className="fill-muted-foreground text-[11px]">
          {formatDay(days[0]!.day)}
        </text>
        <text
          x={width / 2}
          y="178"
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          {formatDay(middle.day)}
        </text>
        <text
          x={width - right}
          y="178"
          textAnchor="end"
          className="fill-muted-foreground text-[11px]"
        >
          {formatDay(days.at(-1)!.day)}
        </text>
      </svg>
    </section>
  );
}

function TaskDetails({
  task,
  onClose,
}: {
  task: LearningTaskHistory | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!task) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [task, onClose]);
  if (!task) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-black/45 p-0 sm:items-center sm:justify-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-details-title"
        className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border bg-background p-5 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Задача · {formatMoment(task.at)}
            </p>
            <h2 id="task-details-title" className="mt-1 text-xl font-semibold">
              Разбор задачи
            </h2>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Закрыть просмотр задачи"
          >
            <XIcon className="size-5" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <DifficultyBadge difficulty={task.difficulty} />
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {task.mode ? (MODE[task.mode] ?? task.mode) : "Тип не задан"}
          </span>
          <span
            className={
              "rounded-full px-2 py-0.5 text-[11px] " +
              (task.outcome === "solved"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : task.outcome === "solvedWithHints"
                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300")
            }
          >
            {OUTCOME[task.outcome] ?? task.outcome}
          </span>
          {task.rung && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              {task.rung}
            </span>
          )}
          {task.retest && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-800 dark:text-amber-300">
              на повтор
            </span>
          )}
        </div>
        <section className="mt-5 rounded-xl border bg-muted/20 p-4">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Условие
          </h3>
          <ToolContentResponse className="lh-prose mt-2 text-sm">
            {task.statement}
          </ToolContentResponse>
        </section>
        {task.topics.length > 0 && (
          <section className="mt-4">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Темы
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {task.topics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
                >
                  {topic}
                </span>
              ))}
            </div>
          </section>
        )}
        {task.photoTranscript && (
          <section className="mt-5 rounded-xl border bg-sky-500/5 p-4">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Распознано с фото
            </h3>
            <ToolContentResponse className="lh-prose mt-2 text-sm">
              {task.photoTranscript}
            </ToolContentResponse>
          </section>
        )}

        <section className="mt-5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Ваше решение
          </h3>
          {task.submissions.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Текст или фото решения не сохранены.
            </p>
          ) : (
            <div className="mt-2 space-y-3">
              {task.submissions.map((submission, index) => (
                <div key={index} className="rounded-xl border bg-muted/20 p-3">
                  {submission.text && (
                    <ToolContentResponse className="lh-prose text-sm text-foreground/80">
                      {submission.text}
                    </ToolContentResponse>
                  )}
                  <SubmittedImages images={submission.images} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="mt-5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Результат проверки
          </h3>
          {task.verdict ? (
            <ToolContentResponse className="lh-prose mt-2 text-sm text-foreground/80">
              {task.verdict}
            </ToolContentResponse>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Комментарий проверки не сохранён.
            </p>
          )}
        </section>
        <section className="mt-5 border-t pt-5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Эталонное решение
          </h3>
          {task.modelSolution ? (
            <ToolContentResponse className="lh-prose mt-2 text-sm">
              {task.modelSolution}
            </ToolContentResponse>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              Эталонное решение не сохранено в этой записи.
            </p>
          )}
        </section>
      </section>
    </div>
  );
}

function TaskHistory({ history }: { history: LearningTaskHistory[] }) {
  type DifficultyFilter = "all" | "unassigned" | LearningTaskDifficulty;
  const [filter, setFilter] = useState<DifficultyFilter>("all");
  const [selectedTask, setSelectedTask] = useState<LearningTaskHistory | null>(
    null,
  );
  const filters: { id: DifficultyFilter; label: string }[] = [
    { id: "all", label: "Все" },
    { id: "basic", label: "Базовые" },
    { id: "intermediate", label: "Средние" },
    { id: "advanced", label: "Сложные" },
    { id: "unassigned", label: "Не задан" },
  ];
  const visible = history.filter(
    (task) =>
      filter === "all" ||
      (filter === "unassigned"
        ? task.difficulty === null
        : task.difficulty === filter),
  );
  return (
    <section className="mt-5 rounded-2xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="font-medium">История задач</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Новые сверху; выберите задачу, чтобы открыть полный разбор
          </p>
        </div>
        <span className="text-sm text-muted-foreground">
          {visible.length} из {history.length}
        </span>
      </div>
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Завершённых задач пока нет.
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={
                  "rounded-full px-2.5 py-1 text-xs transition-colors " +
                  (filter === item.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground")
                }
              >
                {item.label}
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              В этой категории пока нет задач.
            </p>
          ) : (
            <ol className="max-h-[34rem] divide-y overflow-y-auto rounded-xl border bg-muted/20">
              {visible.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedTask(task)}
                    className="w-full p-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatMoment(task.at)}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        <DifficultyBadge difficulty={task.difficulty} />
                        <span
                          className={
                            "rounded-full px-2 py-0.5 text-[11px] " +
                            (task.outcome === "solved"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : task.outcome === "solvedWithHints"
                                ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                : "bg-amber-500/15 text-amber-800 dark:text-amber-300")
                          }
                        >
                          {OUTCOME[task.outcome] ?? task.outcome}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm">
                      {task.statement}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {task.topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {topic}
                        </span>
                      ))}
                      {task.retest && (
                        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                          на повтор
                        </span>
                      )}
                      {task.rung && (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {task.rung}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      <TaskDetails task={selectedTask} onClose={() => setSelectedTask(null)} />
    </section>
  );
}
function ChatScope({ view }: { view: LearningProgressView }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(view.selectedTitle ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setTitle(view.selectedTitle ?? "");
    setEditing(false);
    setError("");
  }, [view.selectedChatId, view.selectedTitle]);
  if (!view.selectedChatId) return null;
  const save = async () => {
    const next = title.trim();
    if (!next || next === view.selectedTitle) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        "/api/chats/" + encodeURIComponent(view.selectedChatId!),
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: next }),
        },
      );
      const body = (await response.json().catch(() => null)) as {
        title?: string;
        error?: string;
      } | null;
      if (!response.ok || !body?.title)
        throw new Error(body?.error || "Не удалось переименовать чат.");
      window.dispatchEvent(
        new CustomEvent("lh:chat-renamed", {
          detail: { id: view.selectedChatId, title: body.title },
        }),
      );
      setTitle(body.title);
      setEditing(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Не удалось переименовать чат.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="mb-6 rounded-2xl border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            Практический чат
          </span>
          <select
            value={view.selectedChatId}
            onChange={(event) =>
              router.push(
                "/progress?chatId=" + encodeURIComponent(event.target.value),
              )
            }
            className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"
          >
            <option value={view.selectedChatId}>{view.selectedTitle}</option>
            {view.sessions
              .filter((session) => session.id !== view.selectedChatId)
              .map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                </option>
              ))}
          </select>
        </label>
        <div className="min-w-0 flex-1">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            Название трека
          </span>
          {editing ? (
            <div className="mt-1.5 flex gap-2">
              <input
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void save();
                  if (event.key === "Escape") {
                    setTitle(view.selectedTitle ?? "");
                    setEditing(false);
                  }
                }}
                className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                className="rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-60"
              >
                {saving ? "…" : "Сохранить"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-1.5 flex h-10 max-w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-medium transition-colors hover:bg-accent"
            >
              <span className="truncate">{view.selectedTitle}</span>
              <PencilIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          )}
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      </div>
    </section>
  );
}

function Metrics({ progress }: { progress: LearningProgress }) {
  const review = progress.topics.filter(
    (topic) => topic.status === "needsReview",
  );
  const working = progress.topics.filter(
    (topic) => topic.status === "inProgress",
  );
  const untouched = progress.topics.filter(
    (topic) => topic.status === "notStarted",
  );
  return (
    <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric
          label="Прорешено"
          value={progress.completedProblems}
          detail="всего завершённых задач"
          icon={<BarChart3Icon className="size-5" />}
        />
        <Metric
          label="Решено"
          value={progress.solvedProblems}
          detail="включая задачи с подсказками"
          icon={<CheckCircle2Icon className="size-5" />}
        />
        <Metric
          label="Покрытие"
          value={percent(progress.coveredTopics, progress.totalTopics)}
          detail={
            String(progress.coveredTopics) +
            " из " +
            String(progress.totalTopics) +
            " тем уже были в практике"
          }
          icon={<TargetIcon className="size-5" />}
        />
        <Metric
          label="Освоено"
          value={progress.masteredTopics}
          detail="последняя задача решена без подсказки"
          icon={<CheckCircle2Icon className="size-5" />}
        />
        <Metric
          label="Осталось"
          value={progress.remainingTopics}
          detail="тем до уверенного освоения"
          icon={<CompassIcon className="size-5" />}
        />
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <ActivityChart days={progress.dailyActivity} />
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="font-medium">Качество решений</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Доля задач, решённых без подсказки
          </p>
          <p className="mt-5 text-4xl font-semibold tracking-tight">
            {progress.directSolutionRate === null
              ? "—"
              : percent(progress.directSolutions, progress.completedProblems)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {progress.directSolutions} из {progress.completedProblems}{" "}
            завершённых задач без подсказок
          </p>
          <div className="mt-5 border-t pt-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              На повтор
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {progress.needsReviewTopics}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              тем требуют следующей попытки
            </p>
          </div>
        </div>
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-3">
        <TopicList
          title="На повтор"
          topics={review}
          empty="Тем, требующих повторения, пока нет."
        />
        <TopicList
          title="Закрепить"
          topics={working}
          empty="Нет тем, решённых только с подсказками."
        />
        <TopicList
          title="Ещё не начато"
          topics={untouched}
          empty="Все темы этого чата уже были в практике."
        />
      </section>
      <TaskHistory history={progress.history} />
    </>
  );
}

export function ProgressDashboard({ view }: { view: LearningProgressView }) {
  const noSessions = view.sessions.length === 0;
  const noTopics = !noSessions && view.progress.totalTopics === 0;
  return (
    <main className="min-h-dvh overflow-y-auto bg-muted/30">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-7 sm:py-8">
        <header className="mb-8 flex items-start gap-3">
          <SidebarToggle />
          <div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <BarChart3Icon className="size-4" />
              <span className="text-xs uppercase tracking-[0.16em]">
                Learning dashboard
              </span>
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Прогресс
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Показатели относятся только к выбранному практическому чату. Темы
              других чатов в расчёт не попадают.
            </p>
          </div>
        </header>
        {noSessions ? (
          <section className="rounded-2xl border bg-card p-8 text-center">
            <CompassIcon className="mx-auto size-8 text-muted-foreground" />
            <h2 className="mt-4 text-lg font-medium">
              Практических чатов пока нет
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Создайте практику — здесь появится её отдельный трек, темы и
              прогресс.
            </p>
            <Link
              href="/chat/new?mode=practice"
              className="mt-5 inline-flex rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              Начать практику
            </Link>
          </section>
        ) : (
          <>
            <ChatScope view={view} />
            {noTopics ? (
              <section className="rounded-2xl border bg-card p-8 text-center">
                <TargetIcon className="mx-auto size-8 text-muted-foreground" />
                <h2 className="mt-4 text-lg font-medium">
                  В этом чате ещё нет отмеченных тем
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  Следующая задача с привязкой к теме появится здесь
                  автоматически. Другие чаты не будут добавлены в расчёт.
                </p>
              </section>
            ) : (
              <Metrics progress={view.progress} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
