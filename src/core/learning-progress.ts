import type { ImageContent } from "@earendil-works/pi-ai";
import type { ChatRecord, GraphNode, LhMessage } from "./contracts.ts";
import {
  PRACTICE_CONCLUDE_TOOL,
  PRACTICE_PROBLEM_TOOL,
  problemInputForConclude,
} from "./native-messages.ts";

export type LearningStatus =
  "notStarted" | "inProgress" | "needsReview" | "mastered";

export type LearningTopicProgress = {
  id: string;
  name: string;
  statement: string;
  status: LearningStatus;
  attempts: number;
  lastOutcome?: string;
  needsRetest: boolean;
};

export type LearningDayActivity = {
  day: string;
  completed: number;
  solved: number;
  directSolutions: number;
};

export type LearningTaskDifficulty = "basic" | "intermediate" | "advanced";

export type LearningTaskHistory = {
  id: string;
  at: string;
  statement: string;
  topics: string[];
  mode: string | null;
  difficulty: LearningTaskDifficulty | null;
  outcome: string;
  rung: string | null;
  retest: boolean;
  verdict: string | null;
  modelSolution: string | null;
  photoTranscript: string | null;
  submissions: LearningTaskSubmission[];
};

export type LearningTaskSubmission = {
  text: string;
  images: ImageContent[];
};

export type LearningProgress = {
  totalTopics: number;
  coveredTopics: number;
  masteredTopics: number;
  inProgressTopics: number;
  needsReviewTopics: number;
  remainingTopics: number;
  completedProblems: number;
  solvedProblems: number;
  directSolutions: number;
  directSolutionRate: number | null;
  practiceSessions: number;
  lastActivityAt: string | null;
  topics: LearningTopicProgress[];
  dailyActivity: LearningDayActivity[];
  history: LearningTaskHistory[];
};

export type LearningProgressSession = { id: string; title: string };
export type LearningProgressView = {
  sessions: LearningProgressSession[];
  selectedChatId: string | null;
  selectedTitle: string | null;
  progress: LearningProgress;
};

type Conclusion = {
  id: string;
  targets: string[];
  statement: string;
  mode: unknown;
  difficulty: unknown;
  modelSolution: unknown;
  photoTranscript: unknown;
  submissions: LearningTaskSubmission[];
  outcome: string;
  verdict: unknown;
  rung: unknown;
  retest: boolean;
  at: string;
  order: number;
};

function successfulToolCalls(messages: readonly LhMessage[]): Set<string> {
  return new Set(
    messages.flatMap((message) =>
      message.role === "toolResult" && !message.isError
        ? [message.toolCallId]
        : [],
    ),
  );
}

/** Topics belonging to one practice chat: initial picks plus its posed problems.
 * This scope deliberately never borrows topics from another chat. */
export function learningTopicIds(chat: ChatRecord): Set<string> {
  const clean = successfulToolCalls(chat.messages);
  const ids = new Set<string>();
  for (const message of chat.messages) {
    if (message.role === "custom" && message.customType === "graph-context") {
      const propositions = (
        message.details as { propositions?: unknown } | undefined
      )?.propositions;
      if (Array.isArray(propositions))
        for (const proposition of propositions) {
          if (
            proposition &&
            typeof proposition === "object" &&
            typeof (proposition as { id?: unknown }).id === "string"
          )
            ids.add((proposition as { id: string }).id);
        }
    }
    if (message.role !== "assistant") continue;
    for (const block of message.content) {
      if (
        block.type !== "toolCall" ||
        block.name !== PRACTICE_PROBLEM_TOOL ||
        !clean.has(block.id)
      )
        continue;
      const targets = (block.arguments as { target?: unknown }).target;
      if (Array.isArray(targets))
        for (const target of targets)
          if (typeof target === "string") ids.add(target);
    }
  }
  return ids;
}

function problemCallIdForConclude(messages: readonly LhMessage[], concludeCallId: string): string | null {
  let messageIndex = messages.findIndex((message) => message.role === "assistant" && message.content.some((block) => block.type === "toolCall" && block.id === concludeCallId));
  if (messageIndex < 0) return null;
  const concludeMessageIndex = messageIndex;
  const clean = successfulToolCalls(messages);
  for (; messageIndex >= 0; messageIndex--) {
    const message = messages[messageIndex];
    if (!message || message.role !== "assistant") continue;
    const lastIndex = messageIndex === concludeMessageIndex
      ? message.content.findIndex((block) => block.type === "toolCall" && block.id === concludeCallId) - 1
      : message.content.length - 1;
    for (let contentIndex = lastIndex; contentIndex >= 0; contentIndex--) {
      const block = message.content[contentIndex];
      if (!block || block.type !== "toolCall" || !clean.has(block.id)) continue;
      if (block.name === PRACTICE_PROBLEM_TOOL) return block.id;
    }
  }
  return null;
}

function submissionsForProblem(messages: readonly LhMessage[], problemCallId: string | null): LearningTaskSubmission[] {
  if (!problemCallId) return [];
  return messages.flatMap((message) => {
    if (message.role !== "custom" || message.customType !== "practice-thinking") return [];
    const details = message.details as { problemCallId?: unknown; text?: unknown; images?: unknown } | undefined;
    if (details?.problemCallId !== problemCallId) return [];
    const images = Array.isArray(details.images) ? details.images.filter((image): image is ImageContent =>
      !!image && typeof image === "object" && (image as { type?: unknown }).type === "image" && typeof (image as { data?: unknown }).data === "string" && typeof (image as { mimeType?: unknown }).mimeType === "string",
    ).map((image) => ({ ...image })) : [];
    return [{ text: typeof details.text === "string" ? details.text : "", images }];
  });
}

function conclusionsOf(chat: ChatRecord): Conclusion[] {
  const clean = successfulToolCalls(chat.messages);
  const conclusions: Conclusion[] = [];
  let order = 0;
  for (const message of chat.messages) {
    if (message.role !== "assistant") continue;
    for (const block of message.content) {
      if (
        block.type !== "toolCall" ||
        block.name !== PRACTICE_CONCLUDE_TOOL ||
        !clean.has(block.id)
      )
        continue;
      const input = block.arguments as Record<string, unknown>;
      const problem = problemInputForConclude(chat.messages, block.id);
      const targets = Array.isArray(problem?.target)
        ? problem.target.filter(
            (target): target is string => typeof target === "string",
          )
        : [];
      const at =
        typeof message.timestamp === "number"
          ? new Date(message.timestamp).toISOString()
          : chat.updatedAt;
      conclusions.push({
        id: block.id,
        targets,
        statement:
          typeof problem?.statement === "string"
            ? problem.statement
            : "Завершённая задача",
        mode: problem?.mode,
        difficulty: problem?.difficulty,
        modelSolution: problem?.modelSolution,
        photoTranscript: input.photoTranscript,
        submissions: submissionsForProblem(chat.messages, problemCallIdForConclude(chat.messages, block.id)),
        outcome: typeof input.outcome === "string" ? input.outcome : "unknown",
        verdict: input.verdict,
        rung: input.rung,
        retest: input.retest === true,
        at,
        order: order++,
      });
    }
  }
  return conclusions;
}

function statusFor(conclusions: readonly Conclusion[]): LearningStatus {
  if (conclusions.length === 0) return "notStarted";
  const latest = [...conclusions]
    .sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order)
    .at(-1)!;
  if (latest.retest || !["solved", "solvedWithHints"].includes(latest.outcome))
    return "needsReview";
  return latest.outcome === "solved" && latest.rung === null
    ? "mastered"
    : "inProgress";
}

function activityDay(at: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(at));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return [value("year"), value("month"), value("day")].join("-");
}

function dailyActivity(
  conclusions: readonly Conclusion[],
): LearningDayActivity[] {
  if (conclusions.length === 0) return [];
  const counts = new Map<string, LearningDayActivity>();
  for (const conclusion of conclusions) {
    const day = activityDay(conclusion.at);
    const prior = counts.get(day) ?? {
      day,
      completed: 0,
      solved: 0,
      directSolutions: 0,
    };
    prior.completed++;
    if (
      conclusion.outcome === "solved" ||
      conclusion.outcome === "solvedWithHints"
    )
      prior.solved++;
    if (conclusion.outcome === "solved" && conclusion.rung === null)
      prior.directSolutions++;
    counts.set(day, prior);
  }
  const last = [...counts.keys()].sort().at(-1)!;
  const cursor = new Date(last + "T12:00:00.000Z");
  const days: LearningDayActivity[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date(cursor);
    date.setUTCDate(cursor.getUTCDate() - i);
    const day = date.toISOString().slice(0, 10);
    days.push(
      counts.get(day) ?? { day, completed: 0, solved: 0, directSolutions: 0 },
    );
  }
  return days;
}

/** Derive the learner-facing dashboard from persisted practice outcomes.
 * Only a latest clean solved result with no hint marks a topic mastered. */
export function learningProgress(
  nodes: readonly GraphNode[],
  chats: readonly ChatRecord[],
): LearningProgress {
  const conclusions = chats.flatMap(conclusionsOf);
  const byTarget = new Map<string, Conclusion[]>();
  for (const conclusion of conclusions)
    for (const target of conclusion.targets) {
      const list = byTarget.get(target) ?? [];
      list.push(conclusion);
      byTarget.set(target, list);
    }
  const topics = nodes.map((node) => {
    const attempts = byTarget.get(node.id) ?? [];
    const latest = attempts.length
      ? [...attempts]
          .sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order)
          .at(-1)!
      : null;
    return {
      id: node.id,
      name: node.name,
      statement: node.statement,
      status: statusFor(attempts),
      attempts: attempts.length,
      ...(latest
        ? { lastOutcome: latest.outcome, needsRetest: latest.retest }
        : { needsRetest: false }),
    } satisfies LearningTopicProgress;
  });
  const count = (status: LearningStatus) =>
    topics.filter((topic) => topic.status === status).length;
  const directSolutions = conclusions.filter(
    (conclusion) => conclusion.outcome === "solved" && conclusion.rung === null,
  ).length;
  const solvedProblems = conclusions.filter(
    (conclusion) =>
      conclusion.outcome === "solved" ||
      conclusion.outcome === "solvedWithHints",
  ).length;
  const sessionIds = new Set(
    chats
      .filter((chat) => conclusionsOf(chat).length > 0)
      .map((chat) => chat.id),
  );
  const latest = conclusions.reduce<Conclusion | null>(
    (current, conclusion) =>
      !current ||
      conclusion.at > current.at ||
      (conclusion.at === current.at && conclusion.order > current.order)
        ? conclusion
        : current,
    null,
  );
  const names = new Map(nodes.map((node) => [node.id, node.name]));
  const history = [...conclusions]
    .sort((a, b) => b.at.localeCompare(a.at) || b.order - a.order)
    .map((conclusion) => ({
      id: conclusion.id,
      at: conclusion.at,
      statement: conclusion.statement,
      topics: conclusion.targets.flatMap((target) =>
        names.has(target) ? [names.get(target)!] : [],
      ),
      mode: typeof conclusion.mode === "string" ? conclusion.mode : null,
      difficulty:
        conclusion.difficulty === "basic" ||
        conclusion.difficulty === "intermediate" ||
        conclusion.difficulty === "advanced"
          ? conclusion.difficulty
          : null,
      outcome: conclusion.outcome,
      rung: typeof conclusion.rung === "string" ? conclusion.rung : null,
      retest: conclusion.retest,
      verdict:
        typeof conclusion.verdict === "string" && conclusion.verdict.trim()
          ? conclusion.verdict
          : null,
      modelSolution:
        typeof conclusion.modelSolution === "string" &&
        conclusion.modelSolution.trim()
          ? conclusion.modelSolution
          : null,
      photoTranscript: typeof conclusion.photoTranscript === "string" && conclusion.photoTranscript.trim() ? conclusion.photoTranscript : null,
      submissions: conclusion.submissions.map((submission) => ({ text: submission.text, images: submission.images.map((image) => ({ ...image })) })),
    }));
  return {
    totalTopics: topics.length,
    coveredTopics: topics.length - count("notStarted"),
    masteredTopics: count("mastered"),
    inProgressTopics: count("inProgress"),
    needsReviewTopics: count("needsReview"),
    remainingTopics: topics.length - count("mastered"),
    completedProblems: conclusions.length,
    solvedProblems,
    directSolutions,
    directSolutionRate:
      conclusions.length === 0 ? null : directSolutions / conclusions.length,
    practiceSessions: sessionIds.size,
    lastActivityAt: latest?.at ?? null,
    topics,
    dailyActivity: dailyActivity(conclusions),
    history,
  };
}
