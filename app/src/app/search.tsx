/** Search: one box, the same filters as the web, results with thumbnails, 25 per page with infinite scroll. */
import {
  DOC_STATUS_LABEL,
  DOC_STATUSES,
  DOC_TYPE_LABEL,
  DOC_TYPES,
  formatCount,
  formatDate,
  PAGE_SIZE,
  parseDisplayDate,
  qk,
  type DocStatus,
  type DocType,
  type SearchParams,
} from '@dam/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SearchBox, SelectPills, TextField } from '../components/Field';
import { BottomNav, ScreenHeader } from '../components/Layout';
import { Pill } from '../components/Pill';
import { DocumentRow } from '../components/Rows';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { api } from '../lib/session';
import { caps, colors, text } from '../theme';

type Sort = NonNullable<SearchParams['sort']>;

interface Filters {
  type: DocType | null;
  status: DocStatus | null;
  from: string;
  to: string;
  vendor: string;
  minTotal: string;
  maxTotal: string;
}

const EMPTY: Filters = { type: null, status: null, from: '', to: '', vendor: '', minTotal: '', maxTotal: '' };

function moneyOrUndefined(s: string): string | undefined {
  const plain = s.replace(/[,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(plain) ? plain : undefined;
}

function activeCount(f: Filters): number {
  return [f.type, f.status, f.from, f.to, f.vendor, f.minTotal, f.maxTotal].filter((v) => v !== null && v !== '').length;
}

function checkFilters(f: Filters): Record<string, string> {
  const errors: Record<string, string> = {};
  if (f.from && !parseDisplayDate(f.from)) errors.from = 'Enter a date as dd/mm/yyyy';
  if (f.to && !parseDisplayDate(f.to)) errors.to = 'Enter a date as dd/mm/yyyy';
  if (f.minTotal && !moneyOrUndefined(f.minTotal)) errors.minTotal = 'Enter an amount like 10000';
  if (f.maxTotal && !moneyOrUndefined(f.maxTotal)) errors.maxTotal = 'Enter an amount like 50000';
  return errors;
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [text_, setText] = useState(params.q ?? '');
  const [q, setQ] = useState(params.q ?? '');
  const [sort, setSort] = useState<Sort>(params.q ? 'relevance' : 'uploaded');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const base: SearchParams = {
    q: q || undefined,
    type: filters.type ?? undefined,
    status: filters.status ?? undefined,
    from: parseDisplayDate(filters.from) ?? undefined,
    to: parseDisplayDate(filters.to) ?? undefined,
    vendor: filters.vendor.trim() || undefined,
    min_total: moneyOrUndefined(filters.minTotal),
    max_total: moneyOrUndefined(filters.maxTotal),
    sort: sort === 'relevance' && !q ? 'uploaded' : sort,
    page_size: PAGE_SIZE,
  };

  const results = useInfiniteQuery({
    queryKey: [...qk.search(base), 'infinite'],
    queryFn: ({ pageParam, signal }) => api.search({ ...base, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
  });

  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  const total = results.data?.pages[0]?.total ?? 0;
  const nActive = activeCount(filters);

  function submit() {
    const next = text_.trim();
    setQ(next);
    if (next && sort === 'uploaded') setSort('relevance');
  }

  function applyFilters() {
    const errs = checkFilters(draft);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setFilters(draft);
    setShowFilters(false);
  }

  const sortOptions: { value: Sort; label: string }[] = [
    ...(q ? [{ value: 'relevance' as const, label: 'Best match' }] : []),
    { value: 'date', label: 'Date' },
    { value: 'amount', label: 'Amount' },
    { value: 'uploaded', label: 'Newest' },
  ];

  const header = (
    <View style={{ gap: 12, marginBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Button
          title={nActive ? `Filters · ${nActive}` : 'Filters'}
          icon="filter"
          variant={nActive ? 'yellow' : 'secondary'}
          size="md"
          onPress={() => {
            setDraft(filters);
            setErrors({});
            setShowFilters((v) => !v);
          }}
        />
        {nActive ? <Button title="Clear" variant="ghost" onPress={() => setFilters(EMPTY)} /> : null}
        <Text style={[text.small, { marginLeft: 'auto' }]}>
          {results.data ? `${formatCount(total)} found` : ''}
        </Text>
      </View>
      {showFilters ? (
        <Card shadow={colors.blue} gap={14}>
          <SelectPills
            label="Document type"
            allowClear
            options={DOC_TYPES.map((t) => ({ value: t, label: DOC_TYPE_LABEL[t] }))}
            value={draft.type}
            onChange={(v) => setDraft((d) => ({ ...d, type: v }))}
          />
          <SelectPills
            label="Status"
            allowClear
            options={DOC_STATUSES.map((s) => ({ value: s, label: DOC_STATUS_LABEL[s] }))}
            value={draft.status}
            onChange={(v) => setDraft((d) => ({ ...d, status: v }))}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextField style={{ flex: 1 }} label="From" placeholder="dd/mm/yyyy" value={draft.from} error={errors.from} keyboardType="numbers-and-punctuation" onChangeText={(t) => setDraft((d) => ({ ...d, from: t }))} />
            <TextField style={{ flex: 1 }} label="To" placeholder="dd/mm/yyyy" value={draft.to} error={errors.to} keyboardType="numbers-and-punctuation" onChangeText={(t) => setDraft((d) => ({ ...d, to: t }))} />
          </View>
          <TextField label="Vendor" placeholder="Name or part of it" value={draft.vendor} onChangeText={(t) => setDraft((d) => ({ ...d, vendor: t }))} autoCorrect={false} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextField style={{ flex: 1 }} label="Amount from" placeholder="Rs" value={draft.minTotal} error={errors.minTotal} keyboardType="decimal-pad" onChangeText={(t) => setDraft((d) => ({ ...d, minTotal: t }))} />
            <TextField style={{ flex: 1 }} label="Amount to" placeholder="Rs" value={draft.maxTotal} error={errors.maxTotal} keyboardType="decimal-pad" onChangeText={(t) => setDraft((d) => ({ ...d, maxTotal: t }))} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Reset" variant="secondary" size="md" onPress={() => setDraft(EMPTY)} />
            <Button title="Apply filters" size="md" grow onPress={applyFilters} />
          </View>
        </Card>
      ) : nActive ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {filters.type ? <Pill label={DOC_TYPE_LABEL[filters.type]} size="sm" /> : null}
          {filters.status ? <Pill label={DOC_STATUS_LABEL[filters.status]} size="sm" /> : null}
          {filters.from || filters.to ? (
            <Pill label={`${filters.from ? formatDate(parseDisplayDate(filters.from)) : '…'} – ${filters.to ? formatDate(parseDisplayDate(filters.to)) : '…'}`} size="sm" />
          ) : null}
          {filters.vendor ? <Pill label={`Vendor ${filters.vendor}`} size="sm" /> : null}
          {filters.minTotal || filters.maxTotal ? <Pill label={`Rs ${filters.minTotal || '0'} – ${filters.maxTotal || 'any'}`} size="sm" /> : null}
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
        <Text style={caps(11, colors.fg2)}>Sort</Text>
        {sortOptions.map((o) => (
          <Pill
            key={o.value}
            label={o.label}
            size="sm"
            background={base.sort === o.value ? colors.pink : colors.white}
            color={base.sort === o.value ? colors.white : colors.ink}
            onPress={() => setSort(o.value)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.white }} behavior="height">
      <ScreenHeader colour="pink" back eyebrow="Search" title="Find documents" titleSize={28}>
        <SearchBox value={text_} onChangeText={setText} onSubmit={submit} autoFocus={!params.q} />
      </ScreenHeader>
      <FlatList
        data={results.isError && items.length === 0 ? [] : items}
        keyExtractor={(d) => String(d.id)}
        renderItem={({ item }) => <DocumentRow doc={item} />}
        contentContainerStyle={{ padding: 20, gap: 10 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (results.hasNextPage && !results.isFetchingNextPage) void results.fetchNextPage();
        }}
        refreshing={results.isRefetching && !results.isFetchingNextPage}
        onRefresh={() => void results.refetch()}
        ListEmptyComponent={
          results.isPending ? (
            <LoadingState label="Searching…" />
          ) : results.isError ? (
            <ErrorState error={results.error} onRetry={() => void results.refetch()} retrying={results.isRefetching} />
          ) : (
            <EmptyState
              title="No documents found"
              message={q || nActive ? 'Try fewer words, part of a name, or clear the filters.' : 'Nothing has been uploaded yet.'}
              icon="search"
            />
          )
        }
        ListFooterComponent={
          results.isFetchingNextPage ? (
            <ActivityIndicator color={colors.pink} style={{ marginVertical: 12 }} />
          ) : results.isFetchNextPageError ? (
            <ErrorState error={results.error} onRetry={() => void results.fetchNextPage()} />
          ) : items.length > 0 && !results.hasNextPage ? (
            <Text style={[text.small, { textAlign: 'center', marginTop: 8 }]}>End of results</Text>
          ) : undefined
        }
      />
      <BottomNav />
    </KeyboardAvoidingView>
  );
}
