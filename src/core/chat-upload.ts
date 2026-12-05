export const PDF_ONLY_NOTICE = "Attach a PDF file.";
export function isPdfFile(file: File): boolean { return file.type === "application/pdf" || /\.pdf$/i.test(file.name); }
export async function uploadChatPdf(file: File, fetchImpl: typeof fetch = fetch): Promise<string> {
	if (!isPdfFile(file)) throw new Error(PDF_ONLY_NOTICE);
	const form = new FormData(); form.append("file", file);
	const response = await fetchImpl("/api/uploads", { method: "POST", body: form });
	const body: unknown = await response.json().catch(() => undefined);
	if (response.ok && body && typeof body === "object" && typeof (body as { path?: unknown }).path === "string") return (body as { path: string }).path;
	const message = body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string" ? (body as { error: string }).error : "Could not attach the PDF.";
	throw new Error(message);
}
