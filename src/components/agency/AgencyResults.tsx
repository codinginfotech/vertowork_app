/**
 * Find Talent → Agencies (website: freelancer-profiles/components/AgencyResults.tsx).
 * Cards open the agency's profile, never a freelancer profile. The server
 * orders Agency Plus first, then verified, then newest.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Colors, Spacing } from '../../theme';
import { getAgencies, type Agency } from '../../api/agencyApi';
import AgencyLogo, { AgencyTag } from '../account/AgencyLogo';
import { agencyStyles as s, Btn } from './TeamUi';

const LIMIT = 12;

export default function AgencyResults({ search }: { search: string }) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search]);
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['agencies', 'list', search, page],
    queryFn: () => getAgencies({ page, limit: LIMIT, search: search || undefined }),
  });
  const agencies = data?.agencies ?? [];

  return (
    <FlatList
      data={agencies}
      keyExtractor={a => a._id}
      contentContainerStyle={{ padding: Spacing.base, paddingBottom: Spacing['3xl'] }}
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={Colors.accent} />}
      ListHeaderComponent={
        <Text style={[s.muted, { marginBottom: 8 }]}>
          {isLoading ? 'Loading agencies…' : isError ? 'Failed to load agencies' : `${data?.total ?? 0} agencies`}
        </Text>
      }
      ListEmptyComponent={
        isLoading ? (
          <ActivityIndicator color={Colors.accent} />
        ) : isError ? null : (
          <View style={{ alignItems: 'center', paddingTop: 40, gap: 6 }}>
            <Icon name="users" size={40} color={Colors.gray300} />
            <Text style={s.strong}>No agencies found</Text>
            <Text style={s.muted}>Try a different search.</Text>
          </View>
        )
      }
      renderItem={({ item }) => <AgencyCard agency={item} />}
      ListFooterComponent={
        (data?.totalPages ?? 1) > 1 ? (
          <View style={[s.row, { justifyContent: 'center', marginTop: 8 }]}>
            <Btn small kind="secondary" label="Previous" onPress={() => setPage(p => p - 1)} disabled={page <= 1} />
            <Text style={s.muted}>Page {page} of {data?.totalPages}</Text>
            <Btn small kind="secondary" label="Next" onPress={() => setPage(p => p + 1)} disabled={page >= (data?.totalPages ?? 1)} />
          </View>
        ) : null
      }
    />
  );
}

export function AgencyCard({ agency }: { agency: Agency }) {
  const navigation = useNavigation<any>();
  const members = agency.memberCount ?? 1;
  const tags = [...agency.services, ...agency.skills].slice(0, 5);
  const open = () => navigation.navigate('AgencyProfile', { slug: agency.slug });
  return (
    <TouchableOpacity style={s.card} activeOpacity={0.85} onPress={open}>
      <View style={s.row}>
        <AgencyLogo name={agency.name} logo={agency.logo} size={52} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.strong} numberOfLines={1}>{agency.name}</Text>
          <AgencyTag verified={agency.verified} />
        </View>
      </View>
      {agency.tagline ? <Text style={[s.body, { marginTop: 8 }]} numberOfLines={2}>{agency.tagline}</Text> : null}
      {tags.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {tags.map(t => (
            <View key={t} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: Colors.gray100 }}>
              <Text style={s.muted}>{t}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={[s.row, { marginTop: 10 }]}>
        <Icon name="users" size={13} color={Colors.gray500} />
        <Text style={s.muted}>{agency.teamSize ? `${agency.teamSize} people` : `${members} member${members > 1 ? 's' : ''}`}</Text>
        {agency.location ? (
          <>
            <Icon name="map-pin" size={13} color={Colors.gray500} />
            <Text style={s.muted}>{agency.location}</Text>
          </>
        ) : null}
      </View>
      <Btn small label="View Profile" onPress={open} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
    </TouchableOpacity>
  );
}
