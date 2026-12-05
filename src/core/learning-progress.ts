import type { ChatRecord, GraphNode, LhMessage } from "./contracts.ts";
import { PRACTICE_CONCLUDE_TOOL, PRACTICE_PROBLEM_TOOL, problemInputForConclude } from "./native-messages.ts";

export type LearningStatus = "notStarted" | "inProgress" | "needsReview" | "mastered";

export type LearningTopicProgress = {
	id: string;
	name: string;
	statement: string;
	status: LearningStatus;
	attempts: number;
	lastOutcome?: string;
	needsRetest: boolean;
};

export type LearningProgress = {
	totalTopics: number;
	coveredTopics: number;
	masteredTopics: number;
	inProgressTopics: number;
	needsReviewTopics: number;
	remainingTopics: number;
	completedProblems: number;
	directSolutions: number;
	directSolutionRate: number | null;
	practiceSessions: number;
	lastActivityAt: string | null;
	topics: LearningTopicProgress[];
};

export type LearningProgressSession = { id: string; title: string };
export type LearningProgressView = {
	sessions: LearningProgressSession[];
	selectedChatId: string | null;
	selectedTitle: string | null;
	progress: LearningProgress;
};

type Conclusion = {
	targets: string[];
	outcome: string;
	rung: unknown;
	retest: boolean;
	at: string;
	order: number;
};

function successfulToolCalls(messages: readonly LhMessage[]): Set<string> {
	return new Set(messages.flatMap((message) =>
		message.role === "toolResult" && !message.isError ? [message.toolCallId] : [],
	));
}

/** Topics belonging to one practice chat: initial picks plus its posed problems.
 * This scope deliberately never borrows topics from another chat. */
export function learningTopicIds(chat: ChatRecord): Set<string> {
	const clean = successfulToolCalls(chat.messages);
	const ids = new Set<string>();
	for (const message of chat.messages) {
		if (message.role === "custom" && message.customType === "graph-context") {
			const propositions = (message.details as { propositions?: unknown } | undefined)?.propositions;
			if (Array.isArray(propositions)) for (const proposition of propositions) {
				if (proposition && typeof proposition === "object" && typeof (proposition as { id?: unknown }).id === "string") ids.add((proposition as { id: string }).id);
			}
		}
		if (message.role !== "assistant") continue;
		for (const block of message.content) {
			if (block.type !== "toolCall" || block.name !== PRACTICE_PROBLEM_TOOL || !clean.has(block.id)) continue;
			const targets = (block.arguments as { target?: unknown }).target;
			if (Array.isArray(targets)) for (const target of targets) if (typeof target === "string") ids.add(target);
		}
	}
	return ids;
}

function conclusionsOf(chat: ChatRecord): Conclusion[] {
	const clean = successfulToolCalls(chat.messages);
	const conclusions: Conclusion[] = [];
	let order = 0;
	for (const message of chat.messages) {
		if (message.role !== "assistant") continue;
		for (const block of message.content) {
			if (block.type !== "toolCall" || block.name !== PRACTICE_CONCLUDE_TOOL || !clean.has(block.id)) continue;
			const input = block.arguments as Record<string, unknown>;
			const problem = problemInputForConclude(chat.messages, block.id);
			const targets = Array.isArray(problem?.target) ? problem.target.filter((target): target is string => typeof target === "string") : [];
			const at = typeof message.timestamp === "number" ? new Date(message.timestamp).toISOString() : chat.updatedAt;
			conclusions.push({
				targets,
				outcome: typeof input.outcome === "string" ? input.outcome : "unknown",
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
	const latest = [...conclusions].sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order).at(-1)!;
	if (latest.retest || !["solved", "solvedWithHints"].includes(latest.outcome)) return "needsReview";
	return latest.outcome === "solved" && latest.rung === null ? "mastered" : "inProgress";
}

/** Derive the learner-facing dashboard from persisted practice outcomes.
 * Only a latest clean solved result with no hint marks a topic mastered. */
export function learningProgress(nodes: readonly GraphNode[], chats: readonly ChatRecord[]): LearningProgress {
	const conclusions = chats.flatMap(conclusionsOf);
	const byTarget = new Map<string, Conclusion[]>();
	for (const conclusion of conclusions) for (const target of conclusion.targets) {
		const list = byTarget.get(target) ?? [];
		list.push(conclusion);
		byTarget.set(target, list);
	}
	const topics = nodes.map((node) => {
		const attempts = byTarget.get(node.id) ?? [];
		const latest = attempts.length ? [...attempts].sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order).at(-1)! : null;
		return {
			id: node.id,
			name: node.name,
			statement: node.statement,
			status: statusFor(attempts),
			attempts: attempts.length,
			...(latest ? { lastOutcome: latest.outcome, needsRetest: latest.retest } : { needsRetest: false }),
		} satisfies LearningTopicProgress;
	});
	const count = (status: LearningStatus) => topics.filter((topic) => topic.status === status).length;
	const directSolutions = conclusions.filter((conclusion) => conclusion.outcome === "solved" && conclusion.rung === null).length;
	const sessionIds = new Set(chats.filter((chat) => conclusionsOf(chat).length > 0).map((chat) => chat.id));
	const latest = conclusions.reduce<Conclusion | null>((current, conclusion) =>
		!current || conclusion.at > current.at || (conclusion.at === current.at && conclusion.order > current.order) ? conclusion : current,
	null);
	return {
		totalTopics: topics.length,
		coveredTopics: topics.length - count("notStarted"),
		masteredTopics: count("mastered"),
		inProgressTopics: count("inProgress"),
		needsReviewTopics: count("needsReview"),
		remainingTopics: topics.length - count("mastered"),
		completedProblems: conclusions.length,
		directSolutions,
		directSolutionRate: conclusions.length === 0 ? null : directSolutions / conclusions.length,
		practiceSessions: sessionIds.size,
		lastActivityAt: latest?.at ?? null,
		topics,
	};
}
