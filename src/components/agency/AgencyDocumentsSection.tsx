/**
 * Agency verification documents (website: components/verification/AgencyDocuments.tsx).
 * Needs "Manage verification". One document per type (a rejected type can be
 * sent again); GST needs the GSTIN; JPG, PNG or PDF up to 5MB.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Colors } from '../../theme';
import {
  AGENCY_DOC_TYPES,
  apiErrorText,
  getAgencyDocuments,
  uploadAgencyDocuments,
  type AgencyDocument,
} from '../../api/agencyApi';
import { resolveFileUrl } from '../../utils/chatMessages';
import { agencyStyles as s, Btn, SectionTitle } from './TeamUi';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const VALID_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
const STATUS: Record<AgencyDocument['verificationStatus'], { label: string; color: string; bg: string }> = {
  pending: { label: 'Under review', color: Colors.accentDark, bg: '#FFF4EF' },
  approved: { label: 'Verified', color: Colors.accentNavy, bg: Colors.accentNavyGlow },
  rejected: { label: 'Rejected', color: Colors.error, bg: '#FEF2F2' },
};
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

export default function AgencyDocumentsSection({ agencyId }: { agencyId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['agency', agencyId, 'documents'],
    queryFn: () => getAgencyDocuments(agencyId),
  });
  const docs = data?.data ?? [];
  const [adding, setAdding] = useState(false);

  const latestByType = new Map<string, AgencyDocument>();
  for (const d of docs) if (!latestByType.has(d.documentType)) latestByType.set(d.documentType, d);
  const blockedTypes = new Set(
    [...latestByType.values()].filter(d => d.verificationStatus !== 'rejected').map(d => d.documentType),
  );
  const canAddMore = AGENCY_DOC_TYPES.some(t => !blockedTypes.has(t.value));
  const pending = docs.some(d => d.verificationStatus === 'pending');

  return (
    <View>
      <SectionTitle
        title="Agency verification"
        sub="Upload a business document. Once an admin approves it, your agency gets the verified tick on its profile and in Find Talent."
      />
      {isLoading ? (
        <ActivityIndicator color={Colors.accent} />
      ) : isError ? (
        <Text style={s.error}>Could not load your documents.</Text>
      ) : (
        <>
          {data?.verified ? (
            <View style={[s.card, { backgroundColor: Colors.accentNavyGlow }]}>
              <Text style={s.strong}>Your agency is verified</Text>
              <Text style={s.muted}>The verified tick shows on your agency profile and in Find Talent. You can still add more documents.</Text>
            </View>
          ) : pending ? (
            <View style={[s.card, { backgroundColor: '#FFF4EF' }]}>
              <Text style={s.strong}>⏳ Under review</Text>
              <Text style={s.muted}>An admin is reviewing your documents. You'll get a notification and an e-mail.</Text>
            </View>
          ) : null}

          {docs.map(d => {
            const st = STATUS[d.verificationStatus] ?? STATUS.pending;
            return (
              <View key={d._id} style={[s.card, s.row, { alignItems: 'flex-start' }]}>
                <Icon name="file-text" size={20} color={Colors.accentNavy} />
                <View style={{ flex: 1 }}>
                  <Text style={s.strong}>{d.label}</Text>
                  {d.documentNumber ? <Text style={s.muted}>{d.documentNumber}</Text> : null}
                  <Text style={s.muted}>
                    Uploaded {fmtDate(d.uploadedAt)} ·{' '}
                    <Text style={{ color: Colors.accent }} onPress={() => Linking.openURL(resolveFileUrl(d.url)).catch(() => {})}>
                      View file
                    </Text>
                  </Text>
                  {d.verificationStatus === 'rejected' && d.rejectionReason ? (
                    <Text style={[s.muted, { color: Colors.error }]}>Reason: {d.rejectionReason} — please upload it again.</Text>
                  ) : null}
                </View>
                <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={[s.muted, { color: st.color, fontWeight: '600' }]}>{st.label}</Text>
                </View>
              </View>
            );
          })}

          {adding ? (
            <AddDocumentForm agencyId={agencyId} blockedTypes={blockedTypes} onDone={() => setAdding(false)} />
          ) : canAddMore ? (
            <Btn label={docs.length ? 'Add another document' : 'Upload a document'} onPress={() => setAdding(true)} />
          ) : (
            <Text style={s.muted}>Every document type has been submitted.</Text>
          )}
          <Text style={[s.muted, { marginTop: 8 }]}>Supported formats: JPG, PNG, PDF · Max size: 5MB · One document per type</Text>
        </>
      )}
    </View>
  );
}

function AddDocumentForm({ agencyId, blockedTypes, onDone }: { agencyId: string; blockedTypes: Set<string>; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [docType, setDocType] = useState('');
  const [number, setNumber] = useState('');
  const [file, setFile] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const type = AGENCY_DOC_TYPES.find(t => t.value === docType);
  const numberValue = number.trim().toUpperCase().replace(/\s+/g, '');
  const numberError =
    type?.number &&
    numberValue &&
    ((type.number.pattern && !type.number.pattern.test(numberValue)) || (type.number.check && !type.number.check(numberValue)))
      ? `Enter a valid ${type.number.label}${type.number.placeholder ? ` (e.g. ${type.number.placeholder})` : ''}.`
      : '';
  const valid = !!type && !!file && !numberError && (!type.number?.required || !!numberValue);

  const choose = async () => {
    try {
      const [f] = await pick({ type: [types.pdf, types.images] });
      const mime = f.type || '';
      if (!VALID_TYPES.includes(mime)) return setError('Invalid file type. JPG, PNG or PDF only.');
      if ((f.size ?? 0) > MAX_FILE_SIZE) return setError('The file is larger than 5MB.');
      setError('');
      setFile({ uri: f.uri, name: f.name || `document_${Date.now()}`, type: mime });
    } catch (err) {
      if (!(isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED)) setError("Couldn't open the file.");
    }
  };

  const submit = async () => {
    if (!valid || !type || !file) return;
    setError('');
    setBusy(true);
    const formData = new FormData();
    formData.append('files', file as any);
    formData.append('documentType', type.value);
    if (numberValue) formData.append('documentNumber', numberValue);
    try {
      await uploadAgencyDocuments(agencyId, formData);
      queryClient.invalidateQueries({ queryKey: ['agency', agencyId, 'documents'] });
      onDone();
    } catch (err) {
      setError(apiErrorText(err, 'Upload failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={[s.label, { marginTop: 0 }]}>Document type</Text>
      {AGENCY_DOC_TYPES.map(t => {
        const blocked = blockedTypes.has(t.value);
        const selected = docType === t.value;
        return (
          <TouchableOpacity
            key={t.value}
            disabled={blocked}
            onPress={() => {
              setDocType(t.value);
              setNumber('');
              setError('');
            }}
            style={[s.row, { paddingVertical: 7, opacity: blocked ? 0.45 : 1 }]}>
            <Icon name={selected ? 'check-circle' : 'circle'} size={16} color={selected ? Colors.accent : Colors.gray400} />
            <Text style={s.body}>
              {t.label}
              {blocked ? ' — already submitted' : ''}
            </Text>
          </TouchableOpacity>
        );
      })}
      {type?.number && (
        <>
          <Text style={s.label}>
            {type.number.label} {type.number.required ? '*' : '(optional)'}
          </Text>
          <TextInput
            value={number}
            onChangeText={v => setNumber(v.toUpperCase())}
            placeholder={type.number.placeholder}
            placeholderTextColor={Colors.textMuted}
            maxLength={30}
            autoCapitalize="characters"
            style={s.input}
          />
          {!!numberError && <Text style={[s.hint, { color: Colors.error }]}>{numberError}</Text>}
        </>
      )}
      {type && (
        <View style={{ marginTop: 12 }}>
          {file ? (
            <View style={s.row}>
              <Icon name="file" size={16} color={Colors.accentNavy} />
              <Text style={[s.body, { flex: 1 }]} numberOfLines={1}>{file.name}</Text>
              <TouchableOpacity onPress={() => setFile(null)}>
                <Icon name="x" size={18} color={Colors.gray500} />
              </TouchableOpacity>
            </View>
          ) : (
            <Btn kind="secondary" label={`Choose the ${type.label}`} onPress={choose} />
          )}
          <Text style={s.hint}>JPG, PNG, PDF · Max 5MB</Text>
        </View>
      )}
      {!!error && <Text style={s.error}>⚠️ {error}</Text>}
      <View style={[s.row, { justifyContent: 'flex-end', marginTop: 12 }]}>
        <Btn label="Cancel" kind="secondary" onPress={onDone} disabled={busy} />
        <Btn label={busy ? 'Uploading…' : 'Submit for verification'} onPress={submit} disabled={!valid} loading={busy} />
      </View>
    </View>
  );
}
