import * as fs from "node:fs/promises";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { PATHS } from "../../config.ts";
import { readBoundedFormData, FormBodyLimitError } from "../../lib/bounded-form-data.ts";

/** Browser attachments are persisted locally so the existing PDF reader can
 * open them by path on later turns as well. */
export const MAX_CHAT_UPLOAD_BODY_BYTES = 26 * 1024 * 1024;
export const MAX_CHAT_UPLOAD_FILE_BYTES = 25 * 1024 * 1024;
export const CHAT_UPLOADS_DIR = path.join(/* turbopackIgnore: true */ PATHS.data, "chat-uploads");
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export class ChatUploadError extends Error {
	constructor(readonly status: number, message: string) { super(message); }
}

function safePdfName(name: string): string {
	const clean = path.basename(name).replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim();
	if (!clean || !/\.pdf$/i.test(clean)) return "document.pdf";
	return clean.slice(0, 180);
}

/** Accept exactly one genuine PDF and return its private on-disk path. */
export async function saveChatPdfUpload(request: Request): Promise<{ path: string; name: string }> {
	let form: FormData;
	try {
		form = await readBoundedFormData(request, MAX_CHAT_UPLOAD_BODY_BYTES);
	} catch (error) {
		if (error instanceof FormBodyLimitError) throw new ChatUploadError(413, "PDF upload is too large. Max 25 MiB.");
		throw new ChatUploadError(400, "Could not read the PDF upload. Please select the file again.");
	}
	const entries = [...form.entries()];
	const entry = entries[0];
	if (entries.length !== 1 || !entry || entry[0] !== "file" || !(entry[1] instanceof File)) {
		throw new ChatUploadError(400, "Upload exactly one PDF in the file field.");
	}
	const file = entry[1];
	if (file.size > MAX_CHAT_UPLOAD_FILE_BYTES) throw new ChatUploadError(413, "PDF upload is too large. Max 25 MiB.");
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (!PDF_MAGIC.every((byte, index) => bytes[index] === byte)) {
		throw new ChatUploadError(400, "This file is not a PDF.");
	}
	const name = safePdfName(file.name);
	const directory = path.join(/* turbopackIgnore: true */ CHAT_UPLOADS_DIR, randomUUID());
	const target = path.join(/* turbopackIgnore: true */ directory, name);
	await fs.mkdir(directory, { recursive: true, mode: 0o700 });
	try {
		await fs.writeFile(target, bytes, { mode: 0o600, flag: "wx" });
	} catch (error) {
		await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
		throw error;
	}
	return { path: target, name };
}
