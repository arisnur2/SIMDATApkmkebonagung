import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  X,
} from 'lucide-react';
import { fetchAttachmentBlob } from '../lib/api.ts';
import type { RecordAttachment } from '../types.ts';

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AuthImage({
  token,
  attachmentId,
  alt,
  className,
}: {
  token: string;
  attachmentId: number;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    fetchAttachmentBlob(token, attachmentId)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, attachmentId]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F1F5F9] text-[#64748B] ${className ?? ''}`}
      >
        <ImageIcon className="w-4 h-4" />
      </div>
    );
  }

  if (!src) {
    return <div className={`bg-[#E2E8F0] animate-pulse ${className ?? ''}`} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

export async function triggerAttachmentDownload(
  token: string,
  attachment: RecordAttachment,
): Promise<void> {
  const blob = await fetchAttachmentBlob(token, attachment.id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = attachment.label || 'lampiran';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function AttachmentInlineList({
  token,
  attachments,
  onPreviewPhoto,
}: {
  token: string;
  attachments?: RecordAttachment[];
  onPreviewPhoto: (att: RecordAttachment) => void;
}) {
  if (!attachments || attachments.length === 0) return null;

  const files = attachments.filter((a) => a.kind === 'file');
  const photos = attachments.filter((a) => a.kind === 'photo');
  const urls = attachments.filter((a) => a.kind === 'url');

  return (
    <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] space-y-2">
      {photos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onPreviewPhoto(photo)}
              title={`Lihat foto: ${photo.label}`}
              className="group relative w-12 h-12 rounded-md overflow-hidden border border-[#CBD5E1] hover:border-[#0F766E] transition-colors cursor-pointer shrink-0"
            >
              <AuthImage
                token={token}
                attachmentId={photo.id}
                alt={photo.label}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {(files.length > 0 || urls.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {files.map((file) => (
            <button
              key={file.id}
              type="button"
              onClick={() => triggerAttachmentDownload(token, file)}
              className="inline-flex items-center gap-1.5 text-[#0F172A] hover:text-[#0F766E] font-medium cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span className="truncate max-w-[200px]">{file.label}</span>
              <span className="font-mono-tabular text-[#64748B]">
                ({formatFileSize(file.fileSize)})
              </span>
              <Download className="w-3 h-3 text-[#64748B]" />
            </button>
          ))}

          {urls.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#0F766E] hover:underline font-medium"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[220px]">{item.label}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function PhotoLightboxModal({
  token,
  photo,
  onClose,
}: {
  token: string;
  photo: RecordAttachment;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau foto ${photo.label}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75"
    >
      <div className="w-full max-w-3xl bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F172A] truncate">
              {photo.label}
            </p>
            <p className="text-xs text-[#64748B] truncate">
              Diunggah oleh {photo.uploadedBy} ·{' '}
              <span className="font-mono-tabular">
                {formatFileSize(photo.fileSize)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => triggerAttachmentDownload(token, photo)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] border border-[#99F6E4] bg-[#F0FDFA] rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Foto
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau foto"
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="bg-[#0F172A] flex items-center justify-center max-h-[75vh] overflow-auto p-4">
          <AuthImage
            token={token}
            attachmentId={photo.id}
            alt={photo.label}
            className="max-w-full max-h-[68vh] object-contain rounded"
          />
        </div>
      </div>
    </div>
  );
}
