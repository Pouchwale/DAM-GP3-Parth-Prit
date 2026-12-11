import { formatBytes, formatDateTime, qk, type DownloadsResponse } from '@dam/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Printer, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { createPortal } from 'react-dom';
import { AdminBody, AdminHeader } from '@/components/layout/admin-layout';
import { Button } from '@/components/ui/button';
import { Card, Eyebrow } from '@/components/ui/card';
import { EmptyState, QueryBoundary, Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';
import { saveBlob } from '@/lib/download';
import { useNotify } from './admin-kit';

export function DownloadsPage() {
  const downloads = useQuery({ queryKey: qk.admin.downloads, queryFn: () => api.admin.downloads() });
  return (
    <AdminBody>
      <AdminHeader
        section="Downloads"
        title="Get the phone app"
        intro="Install the Android app over the office WiFi, then scan the QR code so the app knows where this server is."
      />
      <QueryBoundary
        query={downloads}
        loading={
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        }
      >
        {(data) => (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ApkCard apk={data.apk} />
              <QrCard url={data.server_public_url} />
            </div>
            <InstallSteps url={data.server_public_url} />
            <PrintSheet url={data.server_public_url} />
          </>
        )}
      </QueryBoundary>
    </AdminBody>
  );
}

function ApkCard({ apk }: { apk: DownloadsResponse['apk'] }) {
  const notify = useNotify();
  const download = useMutation({
    mutationFn: (a: NonNullable<DownloadsResponse['apk']>) => api.getBlob(a.url),
    onSuccess: (blob, a) => {
      saveBlob(blob, a.filename);
      notify.ok(`${a.filename} saved to Downloads.`);
    },
    onError: notify.fail,
  });

  if (!apk) {
    return (
      <EmptyState title="No APK on the server">
        Build the release APK and copy it to the server with the USB bundle; it appears here on the next load.
      </EmptyState>
    );
  }
  return (
    <Card surface="yellow" shadow="ink" className="flex flex-col gap-3">
      <Eyebrow className="text-ink">Android app · latest build</Eyebrow>
      <span className="font-display text-[32px] leading-[0.92] font-black sm:text-[40px]">Version {apk.version}</span>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm font-semibold">
        <dt className="text-xs font-extrabold caps">File</dt>
        <dd className="m-0 font-mono break-all">{apk.filename}</dd>
        <dt className="text-xs font-extrabold caps">Size</dt>
        <dd className="m-0">{formatBytes(apk.size_bytes)}</dd>
        <dt className="text-xs font-extrabold caps">Built</dt>
        <dd className="m-0">{formatDateTime(apk.built_at)}</dd>
      </dl>
      <div>
        <Button variant="primary" size="lg" loading={download.isPending} onClick={() => download.mutate(apk)}>
          <Download className="size-4" aria-hidden />
          Download APK
        </Button>
      </div>
      <p className="m-0 text-sm font-semibold">
        Download it on the phone over the office WiFi, or save it here and copy it to the phone with a USB cable.
      </p>
    </Card>
  );
}

function QrCard({ url }: { url: string }) {
  return (
    <Card shadow="blue" className="flex flex-col items-start gap-4">
      <Eyebrow className="text-blue-shade">Server address · scan in the app</Eyebrow>
      <div className="rounded-md border-2 border-ink bg-white p-3">
        <QRCodeSVG value={url} size={208} fgColor="#111111" bgColor="#ffffff" marginSize={1} level="M" title={`QR code for ${url}`} />
      </div>
      <span className="font-display text-2xl leading-[0.95] font-black [overflow-wrap:anywhere] sm:text-[28px]">{url}</span>
      <Button onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden />
        Print QR
      </Button>
    </Card>
  );
}

function InstallSteps({ url }: { url: string }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="install-steps">
      <h2 id="install-steps" className="flex items-center gap-3 text-[28px] sm:text-[32px]">
        <Smartphone className="size-7" aria-hidden />
        Set up a phone
      </h2>
      <Card shadow="inkSm" className="max-w-3xl">
        <ol className="m-0 flex list-decimal flex-col gap-3 pl-6 text-base leading-[1.45] font-semibold marker:font-extrabold">
          <li className="pl-1">
            Join the office WiFi. Install the APK from this Downloads page; allow installs from this source when Android asks.
          </li>
          <li className="pl-1">
            Open the app and scan the QR code above. The server address{' '}
            <span className="font-mono font-bold whitespace-nowrap">{url}</span> is saved; it can also be typed by hand.
          </li>
          <li className="pl-1">Sign in with the same username and password as the web.</li>
        </ol>
      </Card>
    </section>
  );
}

/**
 * The sheet that prints: a big QR code and the address, nothing else. It sits outside the app root so
 * the print rule below can hide everything else; on screen it is hidden by `print:` variants.
 */
function PrintSheet({ url }: { url: string }) {
  return createPortal(
    <div data-print-qr="" className="hidden print:flex print:flex-col print:items-center print:gap-8 print:pt-16 print:text-center">
      <style>{'@media print { body > *:not([data-print-qr]) { display: none !important; } @page { margin: 16mm; } }'}</style>
      <h1 className="text-5xl">Invoice DAM phone app</h1>
      <div className="rounded-md border-4 border-ink p-6">
        <QRCodeSVG value={url} size={360} fgColor="#111111" bgColor="#ffffff" marginSize={1} level="M" />
      </div>
      <p className="m-0 font-display text-5xl font-black [overflow-wrap:anywhere]">{url}</p>
      <p className="m-0 text-xl font-bold">Open the app and scan this code to connect to the server.</p>
    </div>,
    document.body,
  );
}
