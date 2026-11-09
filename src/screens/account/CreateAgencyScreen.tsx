/**
 * Create an agency (website: /create-agency). Only accounts signed up as
 * freelancers, one agency each, unique name. On success the app switches into
 * the new agency, like the website.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Colors } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { useAccountSwitch, useMyAgencies } from '../../hooks/useAccount';
import { TEAM_SIZES, apiErrorText, checkAgencyName, createAgency } from '../../api/agencyApi';
import { formStyles as styles } from './CreateBusinessPageScreen';

const toList = (text: string) => [...new Set(text.split(',').map(x => x.trim()).filter(Boolean))];

const WHY = [
  { icon: 'users', title: 'Work as a team', desc: 'Add team members from any field and give each the right permissions.' },
  { icon: 'briefcase', title: 'Win bigger projects', desc: 'Clients hire your agency, not just one person.' },
  { icon: 'message-square', title: 'Everyone can reply', desc: 'Your team talks to clients and shares updates in one conversation.' },
  { icon: 'shield', title: 'Get verified', desc: "Verify your agency's documents to earn a verification badge." },
];

export default function CreateAgencyScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const user = useAuthStore(st => st.user);
  const isFreelancerSignup = user?.accountRole === 'freelancer';
  const { data: mine, isLoading: mineLoading } = useMyAgencies(isFreelancerSignup);
  const { switchAccount, switching } = useAccountSwitch();

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [services, setServices] = useState('');
  const [location, setLocation] = useState('');
  const [teamSize, setTeamSize] = useState<string>('2-9');
  const [error, setError] = useState('');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const n = name.trim();
    if (n.length < 2) {
      setAvailable(null);
      return;
    }
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        setAvailable(await checkAgencyName(n));
      } catch {
        setAvailable(null);
      } finally {
        setChecking(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [name]);

  const openAgency = async (a: { _id: string; name: string; slug: string; logo: string | null }) => {
    const ok = await switchAccount({ kind: 'agency', agency: { _id: a._id, name: a.name, slug: a.slug, logo: a.logo } }, a._id);
    if (!ok) setError("Your agency was created, but we couldn't switch to it. Use the account menu to open it.");
  };

  const submit = async () => {
    setError('');
    if (name.trim().length < 2) return setError('Agency name must be at least 2 characters.');
    if (available === false) return setError('This agency name is already taken.');
    setCreating(true);
    try {
      const agency = await createAgency({
        name: name.trim(),
        tagline: tagline.trim(),
        services: toList(services),
        location: location.trim(),
        teamSize,
      });
      queryClient.invalidateQueries({ queryKey: ['agencies'] });
      await openAgency(agency);
    } catch (err) {
      setError(apiErrorText(err, "Couldn't create the agency. Please try again."));
    } finally {
      setCreating(false);
    }
  };

  const owned = mine?.agencies.find(a => a.myRole === 'owner');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-left" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Create Agency</Text>
        <View style={{ width: 22 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.h1}>Create Your</Text>
          <Text style={[styles.h1, { color: Colors.accent }]}>Agency</Text>
          <Text style={styles.lead}>
            Win bigger projects as a team. Your agency gets its own profile, its own jobs and earnings, and a team that can
            work and talk with clients together.
          </Text>

          {!isFreelancerSignup ? (
            // Same rule as the website and the server: clients don't create agencies.
            <View style={styles.notice}>
              <Text style={styles.noticeText}>Only freelancer accounts can create an agency.</Text>
            </View>
          ) : mineLoading ? (
            <ActivityIndicator color={Colors.accent} />
          ) : owned ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                You already own <Text style={{ fontWeight: '700', color: Colors.text }}>{owned.name}</Text>. A freelancer account can own one agency.
              </Text>
              <TouchableOpacity style={styles.submit} disabled={!!switching} onPress={() => openAgency(owned)}>
                {switching ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.submitText}>Open my agency</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.label}>Agency name</Text>
              <TextInput
                value={name}
                onChangeText={t => {
                  setName(t);
                  setError('');
                }}
                maxLength={120}
                placeholder="e.g. Coding Infotech"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />
              <View style={styles.hintRow}>
                {checking ? (
                  <Text style={styles.hint}>Checking…</Text>
                ) : available === true ? (
                  <Text style={[styles.hint, { color: Colors.success }]}>✓ Name is available</Text>
                ) : available === false ? (
                  <Text style={[styles.hint, { color: Colors.error }]}>✗ Name already taken</Text>
                ) : (
                  <Text style={styles.hint}>You can change it later.</Text>
                )}
              </View>

              <Text style={styles.label}>Tagline (optional)</Text>
              <TextInput
                value={tagline}
                onChangeText={setTagline}
                maxLength={160}
                placeholder="e.g. Web & mobile apps for growing businesses"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>Services (comma separated)</Text>
              <TextInput
                value={services}
                onChangeText={setServices}
                placeholder="e.g. Web Development, UI/UX Design, SEO"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>Location (optional)</Text>
              <TextInput
                value={location}
                onChangeText={setLocation}
                maxLength={120}
                placeholder="Your city"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>Team size</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TEAM_SIZES.map(t => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setTeamSize(t)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: teamSize === t ? Colors.accent : Colors.gray200,
                      backgroundColor: teamSize === t ? '#FFF4EF' : Colors.white,
                    }}>
                    <Text style={styles.hint}>{t} people</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {!!error && <Text style={styles.error}>{error}</Text>}

              <TouchableOpacity
                style={[styles.submit, (creating || available === false) && styles.submitDisabled]}
                disabled={creating || !!switching || available === false}
                onPress={submit}>
                {creating || switching ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.submitText}>Create Agency</Text>
                )}
              </TouchableOpacity>
            </>
          )}

          <Text style={styles.h2}>Why create an agency?</Text>
          {WHY.map(w => (
            <View key={w.title} style={styles.why}>
              <View style={styles.whyIcon}>
                <Icon name={w.icon} size={18} color={Colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.whyTitle}>{w.title}</Text>
                <Text style={styles.whyDesc}>{w.desc}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
