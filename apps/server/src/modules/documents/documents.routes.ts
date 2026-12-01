/**
 * Knowledge-base documents (admin only, scoped to the admin's workspace).
 *
 * - `GET    /api/documents`               List documents with their processing status
 * - `GET    /api/documents/:id`           One document
 * - `POST   /api/documents/upload`        Upload a PDF, .txt or .md file (multipart field "file")
 * - `POST   /api/documents/text`          Add pasted text: { title, text }
 * - `POST   /api/documents/url`           Import a public web page: { url, title? }
 * - `POST   /api/documents/:id/reprocess` Chunk and embed again
 * - `DELETE /api/documents/:id`           Delete a document and its chunks
 *
 * Creating returns 202 Accepted: the document is stored and processing
 * continues in the background. Poll the document until status is READY.
 */
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { badRequest } from "../../lib/errors.js";
import { currentAdmin, requireAuth } from "../../middleware/requireAuth.js";
import { parse } from "../../middleware/validate.js";
import {
  createDocument,
  deleteDocument,
  getDocument,
  listDocuments,
  reprocessDocument,
} from "./documents.service.js";
import { extractHtmlText, extractPdfText } from "./extract.js";
import { fetchPublicPage } from "./safeFetch.js";

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".txt", ".md"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(extension)) callback(null, true);
    else callback(badRequest("Only PDF, .txt and .md files are supported"));
  },
});

const idParams = z.object({ id: z.string().min(1) });

const textSchema = z.object({
  title: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1, "Text is required"),
});

const urlSchema = z.object({
  url: z.string().trim().url("Enter a valid URL"),
  title: z.string().trim().min(1).max(200).optional(),
});

/** File name without extension, used as the default title. */
function titleFromFileName(fileName: string): string {
  return path.basename(fileName, path.extname(fileName)).replace(/[_-]+/g, " ").trim() || "Untitled";
}

documentsRouter.get("/", async (req, res) => {
  res.json({ documents: await listDocuments(currentAdmin(req).workspaceId) });
});

documentsRouter.get("/:id", async (req, res) => {
  const { id } = parse(req.params, idParams);
  res.json({ document: await getDocument(currentAdmin(req).workspaceId, id) });
});

documentsRouter.post("/upload", upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) throw badRequest('Attach a file in the "file" field');

  const isPdf = path.extname(file.originalname).toLowerCase() === ".pdf";
  const text = isPdf ? await extractPdfText(file.buffer) : file.buffer.toString("utf8");

  const { document } = await createDocument({
    workspaceId: currentAdmin(req).workspaceId,
    title: titleFromFileName(file.originalname),
    source: isPdf ? "PDF" : "TEXT",
    text,
  });
  res.status(202).json({ document });
});

documentsRouter.post("/text", async (req, res) => {
  const body = parse(req.body, textSchema);
  const { document } = await createDocument({
    workspaceId: currentAdmin(req).workspaceId,
    title: body.title,
    source: "TEXT",
    text: body.text,
  });
  res.status(202).json({ document });
});

documentsRouter.post("/url", async (req, res) => {
  const body = parse(req.body, urlSchema);
  const page = await fetchPublicPage(body.url);
  const extracted = extractHtmlText(page.html);

  const { document } = await createDocument({
    workspaceId: currentAdmin(req).workspaceId,
    title: body.title ?? (extracted.title || new URL(page.url).hostname),
    source: "URL",
    sourceUrl: page.url,
    text: extracted.text,
  });
  res.status(202).json({ document });
});

documentsRouter.post("/:id/reprocess", async (req, res) => {
  const { id } = parse(req.params, idParams);
  const { document } = await reprocessDocument(currentAdmin(req).workspaceId, id);
  res.status(202).json({ document });
});

documentsRouter.delete("/:id", async (req, res) => {
  const { id } = parse(req.params, idParams);
  await deleteDocument(currentAdmin(req).workspaceId, id);
  res.status(204).end();
});
