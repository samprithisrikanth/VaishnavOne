
import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { StatusBadge, PriorityBadge, CategoryBadge } from './Badges';
import type { Complaint } from '@/types';
import {
  MapPin,
  Calendar,
  User,
  Image as ImageIcon,
  Users,
  Loader2,
  Sparkles,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';

interface ComplaintAttachment {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
}

interface EvidenceImage {
  id: string;
  fileName: string;
  url: string;
}

function formatDate(value: string | Date): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}

export function ComplaintDetailModal({
  complaint,
  open,
  onClose,
}: {
  complaint: Complaint | null;
  open: boolean;
  onClose: () => void;
}) {
  const [images, setImages] = useState<EvidenceImage[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadEvidence() {
      if (!complaint?.id || !open) {
        setImages([]);
        setImageError(null);
        return;
      }

      setLoadingImages(true);
      setImageError(null);
      setImages([]);

      try {
        // Retrieve attachment metadata.
        // Supabase RLS controls which records the current user can access.
        const { data: attachments, error: attachmentError } =
          await api
            .from('complaint_attachments')
            .select('id, file_name, storage_path, mime_type')
            .eq('complaint_id', complaint.id);

        if (attachmentError) {
          throw attachmentError;
        }

        if (!attachments?.length) {
          if (!cancelled) setImages([]);
          return;
        }

        // Generate temporary URLs for private Storage objects.
        const results = await Promise.all(
          (attachments as ComplaintAttachment[]).map(
            async (attachment) => {
              const { data, error } = await api.storage
                .from('complaint-evidence')
                .createSignedUrl(attachment.storage_path, 300);

              if (error) {
                throw error;
              }

              return {
                id: attachment.id,
                fileName: attachment.file_name,
                url: data.signedUrl,
              };
            }
          )
        );

        if (!cancelled) {
          setImages(results);
        }
      } catch (error) {
        console.error('Unable to load complaint evidence:', error);

        if (!cancelled) {
          setImageError(
            'Unable to load evidence images. You may not have permission to access them.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingImages(false);
        }
      }
    }

    loadEvidence();

    return () => {
      cancelled = true;
    };
  }, [complaint?.id, open]);

  if (!complaint) return null;

  return (
    <Modal open={open} onClose={onClose} title={complaint.code} size="lg">
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-navy-900">
            {complaint.title}
          </h2>

          <div className="flex flex-wrap gap-2 mt-2">
            <CategoryBadge category={complaint.category} />
            <StatusBadge status={complaint.status} />
            {complaint.aiPriority && (
  <PriorityBadge priority={complaint.aiPriority} />
)}
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          {complaint.description}
        </p>

                {/* AI Complaint Analysis */}
        {(complaint.aiSummary || complaint.aiPriorityReason) && (
          <section className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-brand-600" />
              <h3 className="text-sm font-semibold text-brand-900">
                AI Complaint Intelligence
              </h3>
            </div>

            {complaint.aiSummary && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 mb-1">
                  AI Summary
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {complaint.aiSummary}
                </p>
              </div>
            )}

            {complaint.aiPriorityReason && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 mb-1">
                  Priority Assessment
                </p>

                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-slate-700">
                    AI-recommended priority:
                  </span>
                  <PriorityBadge priority={complaint.priority} />
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {complaint.aiPriorityReason}
                </p>
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-2 gap-3 text-sm border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2 text-slate-600">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
            {complaint.location}
          </div>

          <div className="flex items-center gap-2 text-slate-600">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            {formatDate(complaint.submittedDate)}
          </div>

          <div className="flex items-center gap-2 text-slate-600">
            <User className="h-4 w-4 text-slate-400 shrink-0" />
            {complaint.submittedBy}
          </div>

          <div className="flex items-center gap-2 text-slate-600">
            <Users className="h-4 w-4 text-slate-400 shrink-0" />
            {complaint.upvotes} students affected
          </div>
        </div>

        {/* Complaint Evidence */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-slate-500" />
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Evidence Attachments
            </h4>
          </div>

          {loadingImages && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading evidence...
            </div>
          )}

          {!loadingImages && imageError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {imageError}
            </div>
          )}

          {!loadingImages && !imageError && images.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <ImageIcon className="h-7 w-7 mx-auto text-slate-300" />
              <p className="text-sm text-slate-500 mt-2">
                No evidence images attached.
              </p>
            </div>
          )}

          {!loadingImages && images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {images.map((image) => (
                <a
                  key={image.id}
                  href={image.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative block overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                  title={`Open ${image.fileName}`}
                >
                  <img
                    src={image.url}
                    alt={image.fileName}
                    loading="lazy"
                    className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />

                  <div className="flex items-center justify-between gap-1 p-2">
                    <span className="truncate text-xs text-slate-600">
                      {image.fileName}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Update History */}
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
            Update History
          </h4>

          <div className="space-y-3">
            {complaint.history.map((h) => (
              <div key={h.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className="h-2 w-2 rounded-full bg-navy-500 mt-1.5" />
                  <div className="w-px flex-1 bg-slate-200" />
                </div>

                <div className="pb-2">
                  <p className="text-sm text-slate-700">{h.action}</p>

                  {h.remark && (
                    <p className="text-sm text-slate-500 italic mt-0.5">
                      "{h.remark}"
                    </p>
                  )}

                  <p className="text-xs text-slate-400 mt-0.5">
                    {h.actor} · {formatDate(h.date)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

