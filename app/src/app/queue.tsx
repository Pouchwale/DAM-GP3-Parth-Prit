/** Upload queue: files waiting on the phone, uploads in progress, and how the server is reading them. */
import {
  DOC_STATUS_LABEL,
  DOC_TYPE_LABEL,
  formatBytes,
  formatDateTime,
  LIVE_STATUSES,
  qk,
  type Job,
} from '@dam/shared';
import { useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, FlatList, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { BottomBar, ScreenHeader } from '../components/Layout';
import { Pill } from '../components/Pill';
import { Banner, EmptyState } from '../components/States';
import { useCan } from '../lib/query';
import {
  clearFinished,
  clearQueue,
  processQueue,
  QUEUE_MAX_FILES,
  removeItem,
  retryItem,
  usageOf,
  useQueue,
  type QueueItem,
} from '../lib/queue';
import { api } from '../lib/session';
import { caps, colors, radius, text } from '../theme';

const ITEM_LOOK: Record<QueueItem['status'], { label: string; bg: string; fg: string }> = {
  waiting: { label: 'Waiting', bg: colors.white, fg: colors.ink },
  uploading: { label: 'Uploading', bg: colors.blueTint, fg: colors.ink },
  uploaded: { label: 'Uploaded', bg: colors.yellow, fg: colors.ink },
  failed: { label: 'Failed', bg: colors.pink, fg: colors.white },
};

function jobText(job: Job | undefined): string {
  if (!job) return 'Checking…';
  if (job.status === 'queued') return 'Queued on the server';
  if (job.status === 'running') return job.step ?? 'Reading';
  if (job.status === 'failed') return `Reading failed${job.error ? `: ${job.error}` : ''}`;
  if (job.status === 'cancelled') return 'Cancelled';
  return job.document_status ? DOC_STATUS_LABEL[job.document_status] : 'Done';
}

export default function QueueScreen() {
  const queue = useQueue();
  const usage = usageOf(queue.items);
  const canReview = useCan('review');

  const jobIds = queue.items.flatMap((i) => (i.status === 'uploaded' ? i.documents.map((d) => d.job_id) : []));
  const jobs = useQueries({
    queries: jobIds.map((id) => ({
      queryKey: qk.job(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => api.jobs.get(id, signal),
      refetchInterval: (q: { state: { data?: Job } }) => {
        const j = q.state.data;
        return !j || LIVE_STATUSES.has(j.status) || (j.document_status && LIVE_STATUSES.has(j.document_status)) ? 4000 : false;
      },
    })),
  });
  const jobById = new Map<number, Job>();
  jobs.forEach((q) => {
    if (q.data) jobById.set(q.data.id, q.data);
  });

  const finished = queue.items.some((i) => i.status === 'uploaded');
  const pendingCount = queue.items.filter((i) => i.status !== 'uploaded').length;

  function confirmClear() {
    Alert.alert(
      'Clear local queue?',
      pendingCount
        ? `${pendingCount} document(s) have not reached the server and will be deleted from this phone. This cannot be undone.`
        : 'This removes the upload history from this phone.',
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clearQueue() },
      ],
    );
  }

  function renderItem({ item }: { item: QueueItem }) {
    const look = ITEM_LOOK[item.status];
    const pages = item.files.length;
    const title = item.source === 'scan' ? `Scan · ${pages} page${pages === 1 ? '' : 's'}` : (item.files[0]?.name ?? 'File');
    const size = item.files.reduce((n, f) => n + f.size, 0);
    return (
      <Card shadow={item.status === 'failed' ? colors.pink : item.status === 'uploaded' ? colors.yellow : colors.ink} gap={8}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text numberOfLines={1} ellipsizeMode="middle" style={[text.bodyStrong, { flex: 1 }]}>
            {title}
          </Text>
          <Pill label={look.label} background={look.bg} color={look.fg} size="sm" />
        </View>
        <Text style={text.small}>
          {DOC_TYPE_LABEL[item.docType]} · {item.companyName ?? 'No company'} · {item.department ?? 'No department'}
        </Text>
        <Text style={text.small}>
          Added {formatDateTime(item.addedAt)} · {formatBytes(size)}
          {item.attempts > 1 && item.status !== 'uploaded' ? ` · tried ${item.attempts} times` : ''}
        </Text>
        {item.error && item.status !== 'uploaded' ? (
          <Text style={[text.note, { color: item.status === 'failed' ? colors.pinkShade : colors.fg2 }]}>{item.error}</Text>
        ) : null}
        {item.status === 'uploaded'
          ? item.documents.map((d) => {
              const job = jobById.get(d.job_id);
              const needsReview = job?.document_status === 'needs_review';
              return (
                <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 2, borderColor: colors.ink, paddingTop: 8 }}>
                  <Text style={[text.body, { flex: 1 }]} numberOfLines={2}>
                    {jobText(job)}
                  </Text>
                  <Button
                    title={needsReview && canReview ? 'Review' : 'Open'}
                    size="md"
                    variant={needsReview && canReview ? 'yellow' : 'secondary'}
                    onPress={() =>
                      needsReview && canReview
                        ? router.push({ pathname: '/review/[id]', params: { id: String(d.id) } })
                        : router.push({ pathname: '/document/[id]', params: { id: String(d.id) } })
                    }
                  />
                </View>
              );
            })
          : null}
        {item.status === 'failed' || item.status === 'waiting' ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {item.status === 'failed' ? <Button title="Try again" icon="refresh" size="md" variant="yellow" onPress={() => retryItem(item.id)} /> : null}
            <Button title="Remove" icon="trash" size="md" variant="secondary" onPress={() => void removeItem(item.id)} />
          </View>
        ) : null}
      </Card>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader colour="blue" back eyebrow="Upload queue" title={'Waiting to\nupload'} />
      <FlatList
        data={queue.items}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 20, gap: 14 }}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <Card shadow={usage.warn ? colors.pink : colors.blue} gap={8}>
              <Text style={caps(11, colors.fg2)}>On this phone</Text>
              <Text style={text.bodyStrong}>
                {usage.files} of {QUEUE_MAX_FILES} files · {formatBytes(usage.bytes)} of 1 GB
              </Text>
              <View style={{ height: 12, borderWidth: 2, borderColor: colors.ink, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.white }}>
                <View style={{ width: `${Math.min(100, Math.round(usage.ratio * 100))}%`, height: '100%', backgroundColor: usage.warn ? colors.pink : colors.blue }} />
              </View>
              {usage.warn ? (
                <Text style={[text.note, { color: colors.ink }]}>
                  {usage.full ? 'The queue is full. New scans cannot be added until files upload.' : 'The queue is over 80% full. Connect to the office WiFi soon.'}
                </Text>
              ) : null}
            </Card>
            {queue.offline ? (
              <Banner
                tone="pink"
                title="Cannot reach the server"
                message="Files wait here and upload by themselves when the phone is back on the office WiFi."
                icon="wifiOff"
              />
            ) : null}
            {queue.busy ? <Banner title="Uploading" message="Sending files to the server…" icon="cloud" /> : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState title="Nothing waiting" message="Scans and files you add show here until they reach the server." icon="cloud" />
        }
      />
      <BottomBar>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {finished ? <Button title="Clear finished" variant="secondary" size="md" onPress={() => void clearFinished()} /> : null}
          <Button title="Clear local queue" variant="secondary" size="md" disabled={queue.items.length === 0} onPress={confirmClear} />
          <Button
            title="Upload now"
            icon="upload"
            size="md"
            grow
            loading={queue.busy}
            disabled={!queue.items.some((i) => i.status === 'waiting')}
            onPress={() => void processQueue()}
          />
        </View>
      </BottomBar>
    </View>
  );
}
