/** Scan setup (AppScanSetup.html): document type, company and department for the whole batch. */
import { DOC_TYPE_LABEL, DOC_TYPES, type DocType } from '@dam/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button } from '../components/Button';
import { SelectPills, type Option } from '../components/Field';
import { BottomBar, goBack, ScreenHeader } from '../components/Layout';
import { Banner, ErrorState, LoadingState } from '../components/States';
import { Note } from '../components/Text';
import { saveBatch, useBatch } from '../lib/batch';
import { useMeta } from '../lib/query';
import { colors } from '../theme';

export default function ScanSetupScreen() {
  const params = useLocalSearchParams<{ next?: string; return?: string }>();
  const returning = params.return === '1';
  const batch = useBatch();
  const meta = useMeta();

  const [docType, setDocType] = useState<DocType>(batch.docType);
  const [companyId, setCompanyId] = useState<number | null>(batch.companyId);
  const [department, setDepartment] = useState<string | null>(batch.department);
  const [problem, setProblem] = useState<string | null>(null);

  // While the server is unreachable the last saved choice still works, so scanning never blocks.
  const offlineFallback = meta.isError && batch.chosen;
  const companies: Option<number>[] = meta.data
    ? meta.data.companies.map((c) => ({ value: c.id, label: c.name }))
    : offlineFallback && batch.companyId !== null
      ? [{ value: batch.companyId, label: batch.companyName ?? `Company ${batch.companyId}` }]
      : [];
  const departments: Option<string>[] = meta.data
    ? meta.data.departments.map((d) => ({ value: d, label: d }))
    : offlineFallback && batch.department
      ? [{ value: batch.department, label: batch.department }]
      : [];

  async function save(): Promise<boolean> {
    if (companies.length > 0 && companyId === null) {
      setProblem('Pick the company this document belongs to.');
      return false;
    }
    if (departments.length > 0 && !department) {
      setProblem('Pick a department.');
      return false;
    }
    setProblem(null);
    const companyName = companies.find((c) => c.value === companyId)?.label ?? null;
    await saveBatch({ docType, companyId, companyName, department });
    return true;
  }

  async function go(next: 'scan' | 'upload' | 'back') {
    if (!(await save())) return;
    if (next === 'back') goBack();
    else router.replace(next === 'scan' ? '/scan' : '/upload');
  }

  const ready = !!meta.data || offlineFallback;

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader colour="pink" back eyebrow="Step 1 of 2 · Document details" title={'What are you\nscanning?'} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, gap: 22 }}>
        <SelectPills
          label="Document type"
          layout="grid"
          options={DOC_TYPES.map((t) => ({ value: t, label: DOC_TYPE_LABEL[t] }))}
          value={docType}
          onChange={(v) => v && setDocType(v)}
        />

        {meta.isPending ? <LoadingState label="Loading companies and departments…" /> : null}
        {meta.isError && !offlineFallback ? (
          <ErrorState error={meta.error} onRetry={() => void meta.refetch()} retrying={meta.isRefetching} />
        ) : null}
        {offlineFallback ? (
          <Banner
            title="Server not reachable"
            message="Using your last company and department. Scans wait on the phone until the server is back."
            icon="wifiOff"
          />
        ) : null}

        {ready && companies.length > 0 ? (
          <SelectPills label="Company" layout="list" options={companies} value={companyId} onChange={(v) => setCompanyId(v)} />
        ) : null}
        {ready && departments.length > 0 ? (
          <SelectPills label="Department" layout="wrap" options={departments} value={department} onChange={(v) => setDepartment(v)} />
        ) : null}

        {problem ? <Banner tone="pink" title="One more thing" message={problem} icon="alert" /> : null}

        <Note>
          These three are saved for the whole batch — every photo or file you add next carries them. Change them any time
          from the camera or upload screen.
        </Note>
      </ScrollView>
      <BottomBar>
        {returning ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" variant="secondary" onPress={goBack} />
            <Button title="Save" icon="check" grow disabled={!ready} onPress={() => void go('back')} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancel" variant="secondary" onPress={goBack} />
              {params.next === 'upload' ? (
                <Button title="Continue to upload" icon="upload" grow disabled={!ready} onPress={() => void go('upload')} />
              ) : (
                <Button title="Continue to camera" icon="camera" grow disabled={!ready} onPress={() => void go('scan')} />
              )}
            </View>
            {params.next === 'upload' ? (
              <Button title="Or scan with the camera instead" icon="camera" variant="secondary" size="md" disabled={!ready} onPress={() => void go('scan')} />
            ) : (
              <Button title="Or upload PDFs and images instead" icon="upload" variant="secondary" size="md" disabled={!ready} onPress={() => void go('upload')} />
            )}
          </>
        )}
      </BottomBar>
    </View>
  );
}
