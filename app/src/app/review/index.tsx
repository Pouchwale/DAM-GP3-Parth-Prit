/** Documents needing review, oldest first (GET /review). */
import { formatCount, qk } from '@dam/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { BottomNav, ScreenHeader } from '../../components/Layout';
import { DocumentRow } from '../../components/Rows';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { useCan } from '../../lib/query';
import { api } from '../../lib/session';
import { colors, text } from '../../theme';

export default function ReviewListScreen() {
  const canReview = useCan('review');
  const review = useQuery({ queryKey: qk.review, queryFn: () => api.review(), enabled: canReview });

  let body;
  if (!canReview) {
    body = <EmptyState title="Not for your role" message="Viewers can search and read documents; reviewing is for the accounts team." icon="review" />;
  } else if (review.isPending) {
    body = <LoadingState label="Loading documents to review…" />;
  } else if (review.isError) {
    body = <ErrorState error={review.error} onRetry={() => void review.refetch()} retrying={review.isRefetching} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader
        colour="orange"
        back
        eyebrow={review.data ? `${formatCount(review.data.total)} waiting · oldest first` : 'Review'}
        title="Needs review"
      />
      {body ? (
        <View style={{ padding: 20 }}>{body}</View>
      ) : (
        <FlatList
          data={review.data?.items ?? []}
          keyExtractor={(d) => String(d.id)}
          contentContainerStyle={{ padding: 20, gap: 10 }}
          refreshControl={<RefreshControl refreshing={review.isRefetching} onRefresh={() => void review.refetch()} colors={[colors.pink]} />}
          ListHeaderComponent={
            review.data && review.data.total > review.data.items.length ? (
              <Text style={text.note}>
                Showing the oldest {review.data.items.length} of {formatCount(review.data.total)}.
              </Text>
            ) : undefined
          }
          ListEmptyComponent={<EmptyState title="All caught up" message="Every document has been checked. New ones show here when the reader flags a field." icon="check" />}
          renderItem={({ item }) => (
            <View style={{ gap: 4 }}>
              <DocumentRow doc={item} onPress={() => router.push({ pathname: '/review/[id]', params: { id: String(item.id) } })} />
              {item.flag_counts.red || item.flag_counts.yellow ? (
                <Text style={[text.small, { paddingLeft: 4 }]}>
                  {[item.flag_counts.red ? `${item.flag_counts.red} red` : null, item.flag_counts.yellow ? `${item.flag_counts.yellow} yellow` : null]
                    .filter(Boolean)
                    .join(' · ')}{' '}
                  to check
                </Text>
              ) : null}
            </View>
          )}
        />
      )}
      <BottomNav />
    </View>
  );
}
