/** Home (AppHome.html): search, Scan a document, Upload PDFs or images, counters, Recent, bottom nav. */
import { formatCount, qk, type SearchParams } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { ShadowBox } from '../components/Card';
import { SearchBox } from '../components/Field';
import { Icon } from '../components/Icon';
import { BottomNav, ScreenHeader } from '../components/Layout';
import { DocumentRow, StatCard } from '../components/Rows';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { Heading } from '../components/Text';
import { useBatch } from '../lib/batch';
import { useCan } from '../lib/query';
import { useQueue, waitingCount } from '../lib/queue';
import { api, useSession } from '../lib/session';
import { caps, colors, fonts, radius, text } from '../theme';

const RECENT: SearchParams = { sort: 'uploaded', page: 1, page_size: 10 };

export default function HomeScreen() {
  const { user } = useSession();
  const canUpload = useCan('upload');
  const canReview = useCan('review');
  const batch = useBatch();
  const queue = useQueue();
  const [q, setQ] = useState('');

  const recent = useQuery({ queryKey: qk.search(RECENT), queryFn: ({ signal }) => api.search(RECENT, signal) });
  const review = useQuery({ queryKey: qk.review, queryFn: () => api.review(), enabled: canReview });

  const waiting = waitingCount(queue.items);
  const failed = queue.items.filter((i) => i.status === 'failed').length;

  function submitSearch() {
    router.push({ pathname: '/search', params: q.trim() ? { q: q.trim() } : {} });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader
        colour="pink"
        title={'Find any\ninvoice fast'}
        titleSize={36}
        top={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <Image
              source={require('../../assets/pouchwale-logo-white.png')}
              style={{ height: 28, width: 66 }}
              contentFit="contain"
              accessibilityLabel="PouchWale"
            />
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel={`Settings, signed in as ${user?.display_name ?? ''}`}
              style={{ marginLeft: 'auto', minHeight: 44, justifyContent: 'center' }}
            >
              {({ pressed }) => (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: pressed ? colors.yellowTint : colors.white,
                    borderWidth: 2,
                    borderColor: colors.ink,
                    borderRadius: radius.pill,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                  }}
                >
                  <Text numberOfLines={1} style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.ink, maxWidth: 160 }}>
                    {user?.display_name}
                  </Text>
                  <Icon name="settings" size={16} />
                </View>
              )}
            </Pressable>
          </View>
        }
      >
        <View style={{ marginTop: 6 }}>
          <SearchBox value={q} onChangeText={setQ} onSubmit={submitSearch} />
        </View>
      </ScreenHeader>

      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={recent.isRefetching || review.isRefetching}
            onRefresh={() => {
              void recent.refetch();
              if (canReview) void review.refetch();
            }}
            colors={[colors.pink]}
          />
        }
      >
        {canUpload ? (
          <>
            <ShadowBox
              onPress={() => router.push('/scan-setup')}
              background={colors.yellow}
              radius={radius.lg}
              offset={6}
              accessibilityLabel="Scan a document"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 }}
            >
              <View style={circle(56, colors.pink)}>
                <Icon name="camera" size={28} color={colors.white} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Heading size={24}>Scan a document</Heading>
                <Text style={[text.body, { color: colors.ink }]}>Pick type, company and department, then shoot</Text>
              </View>
            </ShadowBox>

            <ShadowBox
              onPress={() => router.push(batch.chosen ? '/upload' : { pathname: '/scan-setup', params: { next: 'upload' } })}
              shadow={colors.blue}
              radius={16}
              accessibilityLabel="Upload PDFs or images"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14 }}
            >
              <View style={circle(44, colors.blue)}>
                <Icon name="upload" size={22} color={colors.white} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={caps(14)}>Upload PDFs or images</Text>
                <Text style={text.small}>Many at once, from files, gallery or WhatsApp</Text>
              </View>
            </ShadowBox>
          </>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 12 }}>
          {canReview ? (
            <StatCard
              label="Needs review"
              value={review.data ? formatCount(review.data.total) : review.isError ? '—' : '…'}
              shadow={colors.pink}
              onPress={() => router.push('/review')}
            />
          ) : null}
          {canUpload ? (
            <StatCard
              label={failed ? `Waiting · ${failed} failed` : 'Waiting to upload'}
              value={formatCount(waiting)}
              shadow={failed ? colors.pink : colors.ink}
              onPress={() => router.push('/queue')}
            />
          ) : null}
        </View>

        <Heading size={24} style={{ marginTop: 8 }}>
          Recent
        </Heading>
        {recent.isPending ? (
          <LoadingState label="Loading recent documents…" />
        ) : recent.isError ? (
          <ErrorState error={recent.error} onRetry={() => void recent.refetch()} retrying={recent.isRefetching} />
        ) : recent.data.items.length === 0 ? (
          <EmptyState
            title="Nothing uploaded yet"
            message={canUpload ? 'Scan an invoice or upload a PDF and it shows here.' : 'Documents show here once the accounts team uploads them.'}
          />
        ) : (
          <View style={{ gap: 10 }}>
            {recent.data.items.map((d) => (
              <DocumentRow key={d.id} doc={d} />
            ))}
          </View>
        )}
      </ScrollView>
      <BottomNav />
    </View>
  );
}

function circle(size: number, background: string) {
  return {
    width: size,
    height: size,
    borderRadius: radius.pill,
    backgroundColor: background,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexShrink: 0,
  };
}
