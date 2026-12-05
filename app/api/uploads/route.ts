import { apiRequestRefusal } from "@/src/server/desktop-access";
import { ChatUploadError, saveChatPdfUpload } from "@/src/server/chat-uploads";

export const dynamic = "force-dynamic";

/** POST /api/uploads — a local PDF attachment for one chat draft. */
export async function POST(request: Request) {
	const refusal = apiRequestRefusal(request);
	if (refusal) return Response.json({ error: refusal }, { status: 403 });
	try {
		return Response.json(await saveChatPdfUpload(request));
	} catch (error) {
		if (error instanceof ChatUploadError) return Response.json({ error: error.message }, { status: error.status });
		console.error("[chat-upload] failed", error);
		return Response.json({ error: "Could not save the PDF." }, { status: 500 });
	}
}
