import { qk, type DocumentDetail } from '@dam/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { errorMessage } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { saveBlob } from '@/lib/download';

export function FullTextButton({ doc }: { doc: DocumentDetail }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <FileText className="size-4" aria-hidden />
        Full text
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Full text" description="Everything read from the page, as plain text." className="max-w-3xl">
        {doc.full_text ? (
          <pre className="m-0 font-mono text-sm leading-[1.5] break-words whitespace-pre-wrap">{doc.full_text}</pre>
        ) : (
          <p className="m-0 text-base font-semibold text-fg2">No text has been read from this document yet.</p>
        )}
      </Dialog>
    </>
  );
}

export function DownloadOriginalButton({ doc }: { doc: DocumentDetail }) {
  const toast = useToast();
  const { can } = useAuth();
  const dl = useMutation({
    mutationFn: () => api.getBlob(api.documents.originalPath(doc.id)),
    onSuccess: (blob) => saveBlob(blob, doc.original_filename ?? `document-${doc.id}`),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!can('download')) return null;
  return (
    <Button size="sm" loading={dl.isPending} onClick={() => dl.mutate()}>
      <Download className="size-4" aria-hidden />
      Download original
    </Button>
  );
}

/** Queues a new OCR job; the corrections a person already made are kept by the server. */
export function ReprocessButton({ doc, onQueued }: { doc: DocumentDetail; onQueued?: () => void }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: () => api.documents.reprocess(doc.id),
    onSuccess: () => {
      setOpen(false);
      toast('Queued to read again. Fields update when the worker finishes.');
      void queryClient.invalidateQueries({ queryKey: qk.document(doc.id) });
      void queryClient.invalidateQueries({ queryKey: qk.review });
      onQueued?.();
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!can('reprocess')) return null;
  const busy = doc.status === 'queued' || doc.status === 'processing';
  return (
    <>
      <Button size="sm" disabled={busy} onClick={() => setOpen(true)}>
        <RefreshCw className="size-4" aria-hidden />
        Re-run OCR
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Read this document again?"
        body="The AI reads the page again from the start. Unsaved changes on this screen are lost."
        confirmLabel="Re-run OCR"
        loading={run.isPending}
        onConfirm={() => run.mutate()}
      />
    </>
  );
}
