import { FileText, Paperclip } from "lucide-react";
import type { ChatAttachmentView } from "@/lib/mentor-chat-attachments";

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function MentorChatAttachmentList({
  attachments,
  compact = false,
}: {
  attachments: ChatAttachmentView[];
  compact?: boolean;
}) {
  if (!attachments.length) return null;

  return (
    <div className={`mt-2 flex flex-col gap-2 ${compact ? "max-w-56" : "max-w-md"}`}>
      {attachments.map((file, index) => {
        const key = `${file.path}-${index}`;
        if (file.type.startsWith("image/") && file.url) {
          return (
            <a
              key={key}
              href={file.url}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-xl border border-border/70"
            >
              <img
                src={file.url}
                alt={file.name}
                loading="lazy"
                className="max-h-64 max-w-full object-contain"
              />
              <span className="block truncate px-2 py-1 text-xs">{file.name}</span>
            </a>
          );
        }
        return (
          <a
            key={key}
            href={file.url ?? undefined}
            target="_blank"
            rel="noreferrer"
            download={file.name}
            className="flex min-w-0 items-center gap-2 rounded-xl border border-border/70 bg-background/70 px-3 py-2 text-sm hover:bg-background"
          >
            {file.type === "application/pdf" ? (
              <FileText className="size-4 shrink-0" />
            ) : (
              <Paperclip className="size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatSize(file.size)}</span>
          </a>
        );
      })}
    </div>
  );
}
