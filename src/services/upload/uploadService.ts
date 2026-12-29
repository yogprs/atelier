import apiClient, { ApiError } from "@/lib/apiClient";
import type { Message } from "@/types/chatMessage";
import type { ApiResponse } from "@/types/general";
import type { ConfirmedUpload, PresignedBatch, UploadBatch } from "@/types/upload";

/** Limits of the backend. It checks them again, this only answers sooner. */
export const MAX_FILES = 10;
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const DOCUMENT_TYPES = ["application/pdf"];

const PARALLEL_UPLOADS = 3;
const REQUEST_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 5 * 60_000;
/** The backend copies and checks every file before it answers. */
const CONFIRM_TIMEOUT_MS = 60_000;
/** Upload links work for 10 minutes. Stop using them a little earlier. */
const LINK_LIFETIME_MS = 9 * 60_000;

/**
 * Upload files to the storage, then let the backend turn them into one message.
 * `batch` holds the progress: pass the same one again to continue after a
 * failure without sending a file, or the message, twice.
 */
export async function sendAttachments(options: {
  roomId: string;
  content: string;
  /** Keeps the message single when its files are sent again in another batch. */
  clientMessageId: string;
  files: File[];
  batch: UploadBatch | null;
  /** Called when the progress to continue from changes. */
  setBatch: (batch: UploadBatch | null) => UploadBatch | null;
  /** True once the message may no longer be sent, for example after a logout. */
  isCancelled: () => boolean;
}): Promise<{ message: Message; rejected: string[] } | null> {
  const { roomId, content, clientMessageId, files, setBatch, isCancelled } =
    options;

  let batch = options.batch;
  const isExpired =
    batch !== null &&
    Date.now() > batch.expiresAt &&
    batch.files.some((f) => f.state === "pending");
  if (!batch || isExpired) batch = setBatch(await presign(roomId, files));
  if (!batch || isCancelled()) return null;

  try {
    await uploadPending(batch);
    if (isCancelled()) return null;

    const uploaded = batch.files.filter((f) => f.state === "uploaded");
    if (uploaded.length === 0) {
      throw new ApiError("The file is too large.", 400);
    }

    const result = await confirm(
      { roomId, content, clientMessageId },
      batch.id,
      uploaded,
    );
    return {
      message: result.message,
      rejected: [
        ...batch.files.filter((f) => f.state === "rejected"),
        ...(result.failed_files ?? []),
      ].map((f) => f.file_name),
    };
  } catch (error) {
    // The links or the uploaded files cannot be used again.
    if (error instanceof ApiError && [400, 403].includes(error.status)) {
      setBatch(null);
    }
    throw error;
  }
}

async function presign(roomId: string, files: File[]): Promise<UploadBatch> {
  const response = await apiClient
    .post<ApiResponse<PresignedBatch>>(
      "/message/upload/presign",
      {
        room_id: roomId,
        files: files.map((file) => ({ file_name: file.name || "file" })),
      },
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    )
    .catch(explain("The file could not be uploaded."));
  const presigned = response.data as PresignedBatch;

  return {
    id: presigned.batch_id,
    expiresAt: Date.now() + LINK_LIFETIME_MS,
    // The answer keeps the order of the request.
    files: presigned.files.map((target, index) => ({
      ...target,
      file: files[index],
      state: "pending",
    })),
  };
}

async function uploadPending(batch: UploadBatch): Promise<void> {
  const queue = batch.files.filter((f) => f.state === "pending");
  let failure: unknown = null;

  const worker = async () => {
    while (queue.length > 0 && !failure) {
      const next = queue.shift()!;
      try {
        next.state = await upload(next);
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_UPLOADS }, worker));

  if (failure) throw failure;
}

/** Not sent with apiClient: the storage must not receive our access token. */
async function upload(
  target: UploadBatch["files"][number],
): Promise<"uploaded" | "rejected"> {
  const form = new FormData();
  for (const [name, value] of Object.entries(target.fields ?? {})) {
    form.append(name, value);
  }
  // The storage ignores every field after the file.
  form.append("file", target.file);

  const response = await fetch(target.presigned_url, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });
  if (response.ok) return "uploaded";

  const answer = await response.text().catch(() => "");
  if (answer.includes("EntityTooLarge")) return "rejected";
  throw new ApiError("The file could not be uploaded.", response.status);
}

async function confirm(
  message: { roomId: string; content: string; clientMessageId: string },
  batchId: string,
  files: UploadBatch["files"],
): Promise<ConfirmedUpload> {
  const response = await apiClient
    .post<ApiResponse<ConfirmedUpload>>(
      "/message/upload/confirm",
      {
        room_id: message.roomId,
        batch_id: batchId,
        client_message_id: message.clientMessageId,
        content: message.content,
        files: files.map(({ object_key, file_name }) => ({
          object_key,
          file_name,
        })),
      },
      { signal: AbortSignal.timeout(CONFIRM_TIMEOUT_MS) },
    )
    .catch(explain("The server does not accept this file."));
  return response.data as ConfirmedUpload;
}

/** The text is shown under the message, and the server's own is technical. */
function explain(refused: string): (error: unknown) => never {
  return (error) => {
    if (error instanceof ApiError && error.status === 400) {
      throw new ApiError(refused, 400, error.body);
    }
    if (error instanceof ApiError && error.status === 403) {
      throw new ApiError("You cannot send files to this chat.", 403, error.body);
    }
    throw error;
  };
}
