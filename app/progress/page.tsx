import { ProgressDashboard } from "@/components/progress-dashboard";
import { readLearningProgress } from "@/src/server";

export const dynamic = "force-dynamic";

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ chatId?: string }> }) {
	const { chatId } = await searchParams;
	return <ProgressDashboard view={readLearningProgress(chatId)} />;
}
