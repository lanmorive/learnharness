import { learningProgress, learningTopicIds, type LearningProgressView } from "../core/learning-progress.ts";
import { stores } from "./stores.ts";

/** Server composition for one chat-scoped learning dashboard. */
export function readLearningProgress(chatId?: string): LearningProgressView {
	const sessions = stores.chatStore.listChats()
		.filter((chat) => chat.kind === "practice")
		.map((chat) => ({ id: chat.id, title: chat.title }));
	const selected = sessions.find((chat) => chat.id === chatId) ?? sessions[0] ?? null;
	const record = selected ? stores.chatStore.getChat(selected.id) : null;
	const ids = record ? learningTopicIds(record) : new Set<string>();
	const nodes = ids.size === 0 ? [] : stores.graphStore.readNodes().filter((node) => ids.has(node.id));
	return {
		sessions,
		selectedChatId: selected?.id ?? null,
		selectedTitle: selected?.title ?? null,
		progress: learningProgress(nodes, record ? [record] : []),
	};
}
