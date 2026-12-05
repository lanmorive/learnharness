import { readLearningProgress } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
	return Response.json(readLearningProgress(new URL(request.url).searchParams.get("chatId") ?? undefined));
}
