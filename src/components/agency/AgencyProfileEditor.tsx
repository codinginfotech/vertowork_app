/**
 * Agency Profile (website: agency-dashboard/components/AgencyProfileEditor.tsx).
 * Read-only without "Edit agency profile". Logo and cover are stored as
 * resized data URLs, like the website (logo 400px, cover 1600px). Agency Plus
 * privacy switches are shown locked on Agency Basic.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Linking, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { launchImageLibrary } from 'react-native-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { Colors, Spacing } from '../../theme';
import { WEB_BASE_URL } from '../../config/env';
import { TEAM_SIZES, apiErrorText, updateAgency, type MyAgency, type PortfolioItem } from '../../api/agencyApi';
import AgencyLogo, { agencyLogoUri } from '../account/AgencyLogo';
import { agencyStyles as s, Btn, SectionTitle } from './TeamUi';

const toList = (text: string) => [...new Set(text.split(',').map(x => x.trim()).filter(Boolean))];

function fromAgency(a: MyAgency) {
  return {
    name: a.name,
    tagline: a.tagline,
    about: a.about,
    logo: a.logo ?? '',
    coverPhoto: a.coverPhoto ?? '',
    services: a.services.join(', '),
    skills: a.skills.join(', '),
    languages: a.languages.join(', '),
    location: a.location,
    website: a.website,
    hourlyRateMin: a.hourlyRateMin == null ? '' : String(a.hourlyRateMin),
    hourlyRateMax: a.hourlyRateMax == null ? '' : String(a.hourlyRateMax),
    teamSize: a.teamSize,
    foundedYear: a.foundedYear == null ? '' : String(a.foundedYear),
  };
}
type Form = ReturnType<typeof fromAgency>;

export default function AgencyProfileEditor({ agency, onOpenPublic }: { agency: MyAgency; onOpenPublic: () => void }) {
  const queryClient = useQueryClient();
  const canEdit = agency.myPermissions.edit_profile;
  const [form, setForm] = useState<Form>(() => fromAgency(agency));
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(agency.portfolio);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // The saved values the form started from. A refetch (privacy switch, pull to
  // refresh, a teammate's save) only replaces fields the user hasn't edited.
  const baseline = useRef({ form: fromAgency(agency), portfolio: agency.portfolio });
  const resetTo = (a: MyAgency) => {
    const next = { form: fromAgency(a), portfolio: a.portfolio };
    const prev = baseline.current;
    baseline.current = next;
    setForm(f => {
      const out = { ...f };
      for (const k of Object.keys(f) as (keyof Form)[]) if (f[k] === prev.form[k]) out[k] = next.form[k];
      return out;
    });
    setPortfolio(p => (JSON.stringify(p) === JSON.stringify(prev.portfolio) ? next.portfolio : p));
  };
  useEffect(() => {
    resetTo(agency);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agency]);

  const dirty =
    JSON.stringify(form) !== JSON.stringify(fromAgency(agency)) ||
    JSON.stringify(portfolio) !== JSON.stringify(agency.portfolio);

  const set = (key: keyof Form) => (v: string) => {
    setForm(f => ({ ...f, [key]: v }));
    setSaved(false);
  };

  const pickImage = async (key: 'logo' | 'coverPhoto') => {
    const max = key === 'logo' ? 400 : 1600;
    const res = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: max, maxHeight: max, quality: 0.8 });
    if (res.didCancel) return;
    const asset = res.assets?.[0];
    if (!asset?.base64) return setError("This image couldn't be used.");
    setError('');
    setForm(f => ({ ...f, [key]: `data:${asset.type || 'image/jpeg'};base64,${asset.base64}` }));
    setSaved(false);
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['agency'] });
    queryClient.invalidateQueries({ queryKey: ['agencies'] });
  };

  const save = async () => {
    setError('');
    setSaved(false);
    setSaving(true);
    try {
      const updated = await updateAgency({
        id: agency._id,
        name: form.name.trim(),
        tagline: form.tagline,
        about: form.about,
        logo: form.logo || null,
        coverPhoto: form.coverPhoto || null,
        services: toList(form.services),
        skills: toList(form.skills),
        languages: toList(form.languages),
        location: form.location,
        website: form.website,
        hourlyRateMin: form.hourlyRateMin === '' ? null : Number(form.hourlyRateMin),
        hourlyRateMax: form.hourlyRateMax === '' ? null : Number(form.hourlyRateMax),
        teamSize: form.teamSize,
        foundedYear: form.foundedYear === '' ? null : Number(form.foundedYear),
        portfolio: portfolio.filter(p => p.title.trim()),
      });
      // Saved: the form now shows what the server stored.
      baseline.current = { form: fromAgency(updated), portfolio: updated.portfolio };
      setForm(baseline.current.form);
      setPortfolio(baseline.current.portfolio);
      setSaved(true);
      refresh();
    } catch (err) {
      setError(apiErrorText(err, "Couldn't save the profile. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof Form, opts: { placeholder?: string; multiline?: boolean; numeric?: boolean; max?: number } = {}) => (
    <>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={form[key]}
        onChangeText={set(key)}
        editable={canEdit && !saving}
        placeholder={opts.placeholder}
        placeholderTextColor={Colors.textMuted}
        multiline={opts.multiline}
        maxLength={opts.max}
        keyboardType={opts.numeric ? 'number-pad' : 'default'}
        style={[s.input, opts.multiline && { minHeight: 110, textAlignVertical: 'top' }, !canEdit && { opacity: 0.7 }]}
      />
    </>
  );

  const coverUri = agencyLogoUri(form.coverPhoto);

  return (
    <View>
      <SectionTitle
        title="Agency Profile"
        sub={!canEdit ? 'View only' : saving ? 'Saving…' : dirty ? 'Unsaved changes' : saved ? '✓ All changes saved' : 'This is what clients see on your public agency page.'}
      />
      <View style={[s.row, { marginBottom: Spacing.md }]}>
        <Btn small kind="secondary" label="View public profile" onPress={onOpenPublic} />
        {canEdit && <Btn small label={saving ? 'Saving…' : 'Save changes'} onPress={save} disabled={!dirty} loading={saving} />}
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
      {!canEdit && (
        <View style={s.card}>
          <Text style={s.body}>You can view the agency profile. Ask the owner or an admin for the “Edit agency profile” permission to change it.</Text>
        </View>
      )}

      <View style={s.card}>
        <View style={{ height: 110, borderRadius: 12, backgroundColor: Colors.accentNavyGlow, overflow: 'hidden' }}>
          {coverUri ? <Image source={{ uri: coverUri }} style={{ width: '100%', height: '100%' }} /> : null}
        </View>
        <View style={[s.row, { marginTop: -28, paddingHorizontal: 12 }]}>
          <AgencyLogo name={form.name || agency.name} logo={form.logo || null} size={64} style={{ borderWidth: 3, borderColor: Colors.white }} />
        </View>
        {canEdit && (
          <View style={[s.row, { flexWrap: 'wrap', marginTop: 10 }]}>
            <Btn small kind="secondary" label="Logo" onPress={() => pickImage('logo')} />
            {!!form.logo && <Btn small kind="plain" label="Remove logo" onPress={() => setForm(f => ({ ...f, logo: '' }))} />}
            <Btn small kind="secondary" label="Cover" onPress={() => pickImage('coverPhoto')} />
            {!!form.coverPhoto && <Btn small kind="plain" label="Remove cover" onPress={() => setForm(f => ({ ...f, coverPhoto: '' }))} />}
          </View>
        )}
      </View>

      <View style={s.card}>
        <Text style={s.strong}>Basics</Text>
        {field('Agency name', 'name', { max: 120 })}
        {field('Tagline', 'tagline', { max: 160, placeholder: 'One line about what you do' })}
        {field('About the agency', 'about', { multiline: true, max: 5000, placeholder: "Who you are, what you're great at, how you work with clients…" })}
        <Text style={s.label}>Team size</Text>
        <View style={[s.row, { flexWrap: 'wrap' }]}>
          {TEAM_SIZES.map(t => (
            <TouchableOpacity
              key={t}
              disabled={!canEdit}
              onPress={() => set('teamSize')(t)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: form.teamSize === t ? Colors.accent : Colors.gray200,
                backgroundColor: form.teamSize === t ? '#FFF4EF' : Colors.white,
              }}>
              <Text style={s.muted}>{t} people</Text>
            </TouchableOpacity>
          ))}
        </View>
        {field('Founded', 'foundedYear', { numeric: true, placeholder: 'e.g. 2019', max: 4 })}
        {field('Location', 'location', { max: 120, placeholder: 'City, Country' })}
        {field('Website', 'website', { max: 255, placeholder: 'https://…' })}
      </View>

      <View style={s.card}>
        <Text style={s.strong}>Services & rates</Text>
        {field('Services (comma separated)', 'services', { placeholder: 'Web Development, UI/UX Design, SEO' })}
        {field('Skills (comma separated)', 'skills', { placeholder: 'React, Node.js, Figma' })}
        {field('Languages (comma separated)', 'languages', { placeholder: 'English, Hindi' })}
        {field('Hourly rate from ($)', 'hourlyRateMin', { numeric: true })}
        {field('Hourly rate to ($)', 'hourlyRateMax', { numeric: true })}
      </View>

      <View style={s.card}>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={s.strong}>Portfolio</Text>
          {canEdit && portfolio.length < 20 && (
            <Btn small kind="secondary" label="+ Add project" onPress={() => setPortfolio(p => [...p, { title: '', description: '', url: '' }])} />
          )}
        </View>
        {portfolio.length === 0 && <Text style={[s.muted, { marginTop: 8 }]}>No projects yet. Show clients what your team has delivered.</Text>}
        {portfolio.map((p, i) => {
          const upd = (k: keyof PortfolioItem) => (v: string) => setPortfolio(all => all.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
          return (
            <View key={i} style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.gray100, gap: 6 }}>
              <View style={s.row}>
                <TextInput value={p.title} onChangeText={upd('title')} editable={canEdit} maxLength={120} placeholder="Project title" placeholderTextColor={Colors.textMuted} style={[s.input, { flex: 1 }]} />
                {canEdit && (
                  <TouchableOpacity onPress={() => setPortfolio(all => all.filter((_, j) => j !== i))}>
                    <Icon name="trash-2" size={18} color={Colors.error} />
                  </TouchableOpacity>
                )}
              </View>
              <TextInput value={p.description} onChangeText={upd('description')} editable={canEdit} multiline maxLength={1000} placeholder="What you built and the result" placeholderTextColor={Colors.textMuted} style={[s.input, { minHeight: 60, textAlignVertical: 'top' }]} />
              <TextInput value={p.url ?? ''} onChangeText={upd('url')} editable={canEdit} maxLength={500} placeholder="Link (optional)" placeholderTextColor={Colors.textMuted} autoCapitalize="none" style={s.input} />
            </View>
          );
        })}
      </View>

      <AgencyPlusSettings agency={agency} canEdit={canEdit} onSaved={refresh} />
    </View>
  );
}

function AgencyPlusSettings({ agency, canEdit, onSaved }: { agency: MyAgency; canEdit: boolean; onSaved: () => void }) {
  const isPlus = !!agency.plan?.isPlus;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = async (key: 'hideBudgets' | 'hideEarnings', value: boolean) => {
    setError('');
    setBusy(true);
    try {
      await updateAgency({ id: agency._id, [key]: value });
      onSaved();
    } catch (err) {
      setError(apiErrorText(err, "Couldn't save the setting."));
    } finally {
      setBusy(false);
    }
  };
  const SWITCHES = [
    { key: 'hideBudgets' as const, label: 'Hide project budgets', hint: "Budgets of your jobs aren't shown in Work History on your public profile." },
    { key: 'hideEarnings' as const, label: 'Hide earnings', hint: "Your total earnings aren't shown on your public profile." },
  ];
  return (
    <View style={s.card}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text style={s.strong}>Privacy on your public profile</Text>
        {!isPlus && <Text style={[s.muted, { color: Colors.accentDark }]}>Agency Plus</Text>}
      </View>
      {!isPlus && (
        <TouchableOpacity onPress={() => Linking.openURL(`${WEB_BASE_URL}/freelancer-plans`).catch(() => {})}>
          <Text style={[s.hint, { color: Colors.accent }]}>
            Hiding budgets and earnings, and agency videos, are part of Agency Plus. Upgrade on the website →
          </Text>
        </TouchableOpacity>
      )}
      {SWITCHES.map(sw => (
        <View key={sw.key} style={[s.row, { marginTop: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.strong}>{sw.label}</Text>
            <Text style={s.muted}>{sw.hint}</Text>
          </View>
          <Switch
            value={!!agency[sw.key] && isPlus}
            disabled={!isPlus || !canEdit || busy}
            onValueChange={v => toggle(sw.key, v)}
            trackColor={{ true: Colors.accent, false: Colors.gray300 }}
            thumbColor={Colors.white}
          />
        </View>
      ))}
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}
