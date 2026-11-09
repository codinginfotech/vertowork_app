/**
 * Team & Permissions: what each member may do (website:
 * agency-dashboard/components/AgencyPermissions.tsx). Only differences from
 * the role's defaults are stored; nobody but the owner can grant a permission
 * they don't hold (the server checks too).
 */
import React, { useMemo, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useQueryClient } from '@tanstack/react-query';
import { Colors } from '../../theme';
import {
  AGENCY_PERMISSIONS,
  PERMISSION_INFO,
  ROLE_DEFAULTS,
  apiErrorText,
  updateAgencyMember,
  type AgencyMember,
  type AgencyPermission,
  type AgencyPermissions,
  type MyAgency,
} from '../../api/agencyApi';
import { agencyStyles as s, Btn, Dialog, MemberAvatar, RoleBadge, SectionTitle } from './TeamUi';
import { useAgencyMembers } from './AgencyTeamSection';

export default function AgencyPermissionsSection({ agency }: { agency: MyAgency }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useAgencyMembers(agency._id);
  const [editing, setEditing] = useState<AgencyMember | null>(null);
  const members = data?.members ?? [];
  const canManage = agency.myPermissions.manage_team;

  return (
    <View>
      <SectionTitle
        title="Team & Permissions"
        sub="Each role comes with default permissions. Adjust them per person, for example to let one member see the payments page."
      />
      {!canManage && (
        <View style={s.card}>
          <Text style={s.body}>You can see the team's permissions. Only people with “Manage team” can change them.</Text>
        </View>
      )}
      {isLoading && <Text style={s.muted}>Loading…</Text>}
      {members.map(m => (
        <View key={m._id} style={s.card}>
          <View style={s.row}>
            <MemberAvatar name={m.name} photo={m.photo} />
            <View style={{ flex: 1 }}>
              <Text style={s.strong} numberOfLines={1}>{m.name}</Text>
              <RoleBadge role={m.role} />
            </View>
            {m.role === 'owner' ? (
              <View style={s.row}>
                <Icon name="lock" size={12} color={Colors.gray500} />
                <Text style={s.muted}>Full access</Text>
              </View>
            ) : m.canManage ? (
              <Btn small kind="secondary" label="Edit" onPress={() => setEditing(m)} />
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {AGENCY_PERMISSIONS.map(p => {
              const on = !!m.permissions[p];
              const changed = p in (m.overrides || {});
              return (
                <View
                  key={p}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: on ? Colors.accentNavyGlow : Colors.gray100,
                    borderWidth: changed ? 1 : 0,
                    borderColor: Colors.accent,
                  }}>
                  <Icon name={on ? 'check' : 'x'} size={11} color={on ? Colors.accentNavy : Colors.gray400} />
                  <Text style={[s.muted, { color: on ? Colors.accentNavy : Colors.gray400 }]}>{PERMISSION_INFO[p].label}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      <Text style={s.muted}>✓ Allowed · ✗ Not allowed · orange outline: changed from the role default</Text>
      {editing && (
        <PermissionsDialog
          agency={agency}
          member={editing}
          onClose={() => {
            setEditing(null);
            queryClient.invalidateQueries({ queryKey: ['agency', agency._id] });
          }}
        />
      )}
    </View>
  );
}

function PermissionsDialog({ agency, member, onClose }: { agency: MyAgency; member: AgencyMember; onClose: () => void }) {
  const role = member.role === 'admin' ? 'admin' : 'member';
  const defaults = useMemo(() => new Set<AgencyPermission>(ROLE_DEFAULTS[role]), [role]);
  const [perms, setPerms] = useState<AgencyPermissions>(member.permissions);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isOwner = agency.myRole === 'owner';

  const overrides = useMemo(() => {
    const o: Partial<AgencyPermissions> = {};
    for (const p of AGENCY_PERMISSIONS) if (perms[p] !== defaults.has(p)) o[p] = perms[p];
    return o;
  }, [perms, defaults]);

  const reset = () => {
    const next = {} as AgencyPermissions;
    for (const p of AGENCY_PERMISSIONS) next[p] = defaults.has(p);
    setPerms(next);
  };

  const save = async () => {
    setError('');
    setBusy(true);
    try {
      await updateAgencyMember({ agencyId: agency._id, memberId: member._id, permissions: overrides });
      onClose();
    } catch (err) {
      setError(apiErrorText(err, "Couldn't save permissions."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      visible
      title={`Permissions · ${member.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Btn label={`Reset to ${role} defaults`} kind="plain" onPress={reset} disabled={busy} />
          <Btn label="Cancel" kind="secondary" onPress={onClose} disabled={busy} />
          <Btn label={busy ? 'Saving…' : 'Save permissions'} onPress={save} loading={busy} />
        </>
      }>
      {AGENCY_PERMISSIONS.map(p => {
        // Non-owners can't grant what they don't hold themselves.
        const locked = !isOwner && !agency.myPermissions[p] && !perms[p];
        const changed = perms[p] !== defaults.has(p);
        return (
          <View key={p} style={[s.row, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.gray100 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.strong}>
                {PERMISSION_INFO[p].label}
                {changed ? <Text style={{ color: Colors.accent }}>  Changed</Text> : null}
              </Text>
              <Text style={s.muted}>{PERMISSION_INFO[p].description}</Text>
              <Text style={s.muted}>
                Default for {role}s: {defaults.has(p) ? 'on' : 'off'}
                {locked ? " · You can't give a permission you don't have yourself." : ''}
              </Text>
            </View>
            <Switch
              value={!!perms[p]}
              disabled={locked || busy}
              onValueChange={v => setPerms(cur => ({ ...cur, [p]: v }))}
              trackColor={{ true: Colors.accent, false: Colors.gray300 }}
              thumbColor={Colors.white}
            />
          </View>
        );
      })}
      {!!error && <Text style={s.error}>{error}</Text>}
    </Dialog>
  );
}
