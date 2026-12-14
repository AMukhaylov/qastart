import { createMentorChatUploadUrls } from "@/server/mentor-chat.functions";
import { supabase } from "@/integrations/supabase/client";

export const MAX_CHAT_ATTACHMENTS = 5;
export const MAX_CHAT_ATTACHMENT_SIZE = 12 * 1024 * 1024;
export const MAX_CHAT_ATTACHMENTS_TOTAL = 24 * 1024 * 1024;
export const CHAT_ATTACHMENT_ACCEPT =
  ".jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.rtf,.json,.xml,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx";

export type ChatAttachment = {
  path: string;
  name: string;
  type: string;
  size: number;
};

export type ChatAttachmentView = ChatAttachment & { url: string | null };

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  rtf: "application/rtf",
  json: "application/json",
  xml: "application/xml",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function getChatFileType(file: File) {
  if (file.type && Object.values(MIME_BY_EXTENSION).includes(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? null;
}

export async function uploadMentorChatFiles(
  files: File[],
  input: { accessToken?: string; guestToken?: string; name?: string; email?: string },
) {
  const typedFiles = files.map((file) => ({ file, type: getChatFileType(file) }));
  if (typedFiles.some((item) => !item.type))
    throw new Error("Формат одного из файлов не поддерживается.");
  const result = await createMentorChatUploadUrls({
    data: {
      ...input,
      files: typedFiles.map(({ file, type }) => ({
        name: file.name,
        type: type!,
        size: file.size,
      })),
    },
  });
  const attachments = await Promise.all(
    result.uploads.map(async (upload, index) => {
      const { error } = await supabase.storage
        .from("mentor-chat-attachments")
        .uploadToSignedUrl(upload.path, upload.token, typedFiles[index].file, {
          contentType: upload.type,
          cacheControl: "3600",
        });
      if (error) throw new Error(`Не удалось загрузить файл «${upload.name}».`);
      return {
        path: upload.path,
        name: upload.name,
        type: upload.type,
        size: upload.size,
      } satisfies ChatAttachment;
    }),
  );
  return { conversationId: result.conversationId, attachments };
}

export function validateChatFiles(files: File[], existing: File[] = []) {
  const combined = [...existing, ...files];
  if (combined.length > MAX_CHAT_ATTACHMENTS)
    return `Можно добавить не более ${MAX_CHAT_ATTACHMENTS} файлов.`;
  if (combined.some((file) => file.size > MAX_CHAT_ATTACHMENT_SIZE))
    return "Размер одного файла не должен превышать 12 МБ.";
  if (combined.reduce((sum, file) => sum + file.size, 0) > MAX_CHAT_ATTACHMENTS_TOTAL)
    return "Общий размер файлов не должен превышать 24 МБ.";
  if (combined.some((file) => !getChatFileType(file)))
    return "Формат одного из файлов не поддерживается.";
  return "";
}
