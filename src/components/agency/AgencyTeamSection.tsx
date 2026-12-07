/**
 * Team: members, pending invitations, invite / edit / remove, leave
 * (website: agency-dashboard/components/AgencyTeam.tsx). The server checks
 * every rule: only the owner makes admins, managers with "Manage team" handle
 * plain members, Agency Basic counts pending invites against its seats.
 */
import React, { useState } from 'react';
import { Alert, Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Colors } from '../../theme';
import { WEB_BASE_URL } from '../../config/env';
import {
  apiErrorText,
  getAgencyInvites,
  getAgencyMembers,
  inviteAgencyMember,
  leaveAgency,
  removeAgencyMember,
  resendAgencyInvite,
  revokeAgencyInvite,
  updateAgencyMember,
  type AgencyInvite,
  type AgencyMember,
  type MyAgency,
} from '../../api/agencyApi';
import { useAccountSwitch } from '../../hooks/useAccount';
import { agencyStyles as s, Btn, Dialog, MemberAvatar, RoleBadge, SectionTitle } from './TeamUi';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function useAgencyMembers(agencyId: string) {
  return useQuery({ queryKey: ['agency', agencyId, 'members'], queryFn: () => getAgencyMembers(agencyId) });
}

export default function AgencyTeamSection({ agency }: { agency: MyAgency }) {
  const queryClient = useQueryClient();
  const canManage = agency.myPermissions.manage_team;
  const isOwner = agency.myRole === 'owner';
  const { data, isLoading, isError } = useAgencyMembers(agency._id);
  const { data: invites = [] } = useQuery({
    queryKey: ['agency', agency._id, 'invites'],
    queryFn: () => getAgencyInvites(agency._id),
    enabled: canManage,
  });
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<AgencyMember | null>(null);
  const [removing, setRemoving] = useState<AgencyMember | null>(null);
  const [leaving, setLeaving] = useState(false);

  const members = data?.members ?? [];
  const seats = data?.seats;
  const seatsFull = !!seats && seats.memberLimit != null && seats.used >= seats.memberLimit;
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['agency', agency._id] });
  };

  return (
    <View>
      <SectionTitle title="Team" sub={`People who work with clients as ${agency.name}.`} />
      {canManage &&
        (seatsFull ? (
          <Btn
            label="Upgrade for more members (website)"
            kind="secondary"
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/freelancer-plans`).catch(() => {})}
            style={{ marginBottom: 12 }}
          />
        ) : (
          <Btn label="Invite member" onPress={() => setInviting(true)} style={{ marginBottom: 12 }} />
        ))}

      {seats && seats.memberLimit != null && (
        <View style={[s.card, s.row]}>
          <Icon name="users" size={18} color={seatsFull ? Colors.accentDark : Colors.gray500} />
          <Text style={[s.body, { flex: 1 }]}>
            {seats.used} of {seats.memberLimit} team members on Agency Basic
            <Text style={s.muted}> (pending invites count)</Text>
          </Text>
        </View>
      )}

      <View style={s.card}>
        <Text style={[s.muted, { marginBottom: 8 }]}>
          {isLoading ? 'Loading team…' : `${members.length} member${members.length === 1 ? '' : 's'}`}
        </Text>
        {isError && <Text style={s.error}>Couldn't load the team.</Text>}
        {members.map(m => (
          <View key={m._id} style={[s.row, { paddingVertical: 8 }]}>
            <MemberAvatar name={m.name} photo={m.photo} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.strong} numberOfLines={1}>{m.name}</Text>
              <Text style={s.muted} numberOfLines={1}>
                {[m.title, m.email].filter(Boolean).join(' · ') || 'No title'}
              </Text>
            </View>
            <RoleBadge role={m.role} />
            {m.canManage ? (
              <TouchableOpacity
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={() =>
                  Alert.alert(m.name, undefined, [
                    { text: 'Edit role & title', onPress: () => setEditing(m) },
                    { text: 'Remove from agency', style: 'destructive', onPress: () => setRemoving(m) },
                    { text: 'Cancel', style: 'cancel' },
                  ])
                }>
                <Icon name="more-horizontal" size={18} color={Colors.gray500} />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 18 }} />
            )}
          </View>
        ))}
      </View>

      {canManage && (
        <View style={s.card}>
          <Text style={[s.strong, { marginBottom: 6 }]}>Pending invitations</Text>
          {invites.length === 0 ? (
            <Text style={s.muted}>No pending invitations.</Text>
          ) : (
            invites.map(i => <InviteRow key={i._id} agencyId={agency._id} invite={i} />)
          )}
        </View>
      )}

      {!isOwner && <Btn label={`Leave ${agency.name}`} kind="secondary" onPress={() => setLeaving(true)} />}

      <InviteDialog visible={inviting} agency={agency} onClose={() => { setInviting(false); refresh(); }} />
      {editing && <EditMemberDialog agency={agency} member={editing} onClose={() => { setEditing(null); refresh(); }} />}
      {removing && <RemoveDialog agency={agency} member={removing} onClose={() => { setRemoving(null); refresh(); }} />}
      <LeaveDialog visible={leaving} agency={agency} onClose={() => setLeaving(false)} />
    </View>
  );
}

function InviteRow({ agencyId, invite }: { agencyId: string; invite: AgencyInvite }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<'resend' | 'revoke' | null>(null);
  const [resent, setResent] = useState(false);
  const expired = invite.status === 'expired';
  const run = async (action: 'resend' | 'revoke') => {
    setBusy(action);
    try {
      if (action === 'resend') {
        await resendAgencyInvite(agencyId, invite._id);
        setResent(true);
      } else {
        await revokeAgencyInvite(agencyId, invite._id);
      }
      queryClient.invalidateQueries({ queryKey: ['agency', agencyId] });
    } catch (err) {
      Alert.alert('Invitation', apiErrorText(err, "Couldn't update the invitation."));
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.gray100 }}>
      <Text style={s.strong} numberOfLines={1}>{invite.email}</Text>
      <Text style={s.muted}>
        <Text style={{ textTransform: 'capitalize' }}>{invite.role}</Text>
        {invite.title ? ` · ${invite.title}` : ''} · Sent {fmtDate(invite.createdAt)} ·{' '}
        {expired ? <Text style={{ color: Colors.error }}>Expired</Text> : `Expires ${fmtDate(invite.expiresAt)}`}
      </Text>
      <View style={[s.row, { marginTop: 6 }]}>
        <Btn small kind="secondary" label={busy === 'resend' ? 'Sending…' : resent ? 'Sent' : 'Resend'} onPress={() => run('resend')} disabled={!!busy} />
        <Btn small kind="secondary" label="Revoke" onPress={() => run('revoke')} disabled={!!busy} />
      </View>
    </View>
  );
}

function RoleSelect({ value, onChange, isOwner }: { value: 'admin' | 'member'; onChange: (v: 'admin' | 'member') => void; isOwner: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      {(['member', 'admin'] as const).map(r => {
        const disabled = r === 'admin' && !isOwner;
        const selected = value === r;
        return (
          <TouchableOpacity
            key={r}
            disabled={disabled}
            onPress={() => onChange(r)}
            style={{
              borderWidth: 1.5,
              borderColor: selected ? Colors.accent : Colors.gray200,
              backgroundColor: selected ? '#FFF4EF' : Colors.white,
              borderRadius: 10,
              padding: 10,
              opacity: disabled ? 0.5 : 1,
            }}>
            <Text style={[s.strong, { textTransform: 'capitalize' }]}>{r}</Text>
            <Text style={s.muted}>
              {r === 'member' ? 'Chats with clients and sees jobs.' : isOwner ? 'Manages team, proposals and profile.' : 'Only the owner can add admins.'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function InviteDialog({ visible, agency, onClose }: { visible: boolean; agency: MyAgency; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const close = () => {
    setEmail('');
    setRole('member');
    setTitle('');
    setError('');
    setSentTo('');
    onClose();
  };
  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      await inviteAgencyMember({ agencyId: agency._id, email: email.trim(), role, title: title.trim() || undefined });
      setSentTo(email.trim());
    } catch (err) {
      setError(apiErrorText(err, "Couldn't send the invitation."));
    } finally {
      setBusy(false);
    }
  };
  if (sentTo) {
    return (
      <Dialog visible={visible} title="Invitation sent" onClose={close} footer={<Btn label="Done" onPress={close} />}>
        <Text style={s.body}>
          We emailed an invitation to <Text style={s.strong}>{sentTo}</Text>. It works whether or not they have a
          VertoWork account yet, and expires in 7 days.
        </Text>
      </Dialog>
    );
  }
  return (
    <Dialog
      visible={visible}
      title="Invite a team member"
      onClose={close}
      busy={busy}
      footer={
        <>
          <Btn label="Cancel" kind="secondary" onPress={close} disabled={busy} />
          <Btn label={busy ? 'Sending…' : 'Send invitation'} onPress={submit} loading={busy} />
        </>
      }>
      <Text style={[s.label, { marginTop: 0 }]}>Email</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="name@example.com"
        placeholderTextColor={Colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        style={s.input}
      />
      <Text style={s.hint}>They don't need a VertoWork account. The email lets them create one.</Text>
      <Text style={s.label}>Role</Text>
      <RoleSelect value={role} onChange={setRole} isOwner={agency.myRole === 'owner'} />
      <Text style={s.label}>Job title (optional)</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        placeholder="e.g. UI Designer, Content Writer"
        placeholderTextColor={Colors.textMuted}
        style={s.input}
      />
      <Text style={s.hint}>You can fine-tune exactly what they're allowed to do in Team & Permissions after they join.</Text>
      {!!error && <Text style={s.error}>{error}</Text>}
    </Dialog>
  );
}

function EditMemberDialog({ agency, member, onClose }: { agency: MyAgency; member: AgencyMember; onClose: () => void }) {
  const [role, setRole] = useState<'admin' | 'member'>(member.role === 'admin' ? 'admin' : 'member');
  const [title, setTitle] = useState(member.title ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setError('');
    setBusy(true);
    try {
      await updateAgencyMember({ agencyId: agency._id, memberId: member._id, role, title });
      onClose();
    } catch (err) {
      setError(apiErrorText(err, "Couldn't update this member."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible
      title={`Edit ${member.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Btn label="Cancel" kind="secondary" onPress={onClose} disabled={busy} />
          <Btn label={busy ? 'Saving…' : 'Save'} onPress={save} loading={busy} />
        </>
      }>
      <Text style={[s.label, { marginTop: 0 }]}>Role</Text>
      <RoleSelect value={role} onChange={setRole} isOwner={agency.myRole === 'owner'} />
      {role !== member.role && <Text style={s.hint}>Changing the role resets their permissions to the new role's defaults.</Text>}
      <Text style={s.label}>Job title</Text>
      <TextInput value={title} onChangeText={setTitle} maxLength={120} style={s.input} />
      {!!error && <Text style={s.error}>{error}</Text>}
    </Dialog>
  );
}

function RemoveDialog({ agency, member, onClose }: { agency: MyAgency; member: AgencyMember; onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await removeAgencyMember(agency._id, member._id);
      onClose();
    } catch (err) {
      setError(apiErrorText(err, "Couldn't remove this member."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible
      title="Remove member"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Btn label="Cancel" kind="secondary" onPress={onClose} disabled={busy} />
          <Btn label={busy ? 'Removing…' : 'Remove'} kind="danger" onPress={confirm} loading={busy} />
        </>
      }>
      <Text style={s.body}>
        Remove <Text style={s.strong}>{member.name}</Text> from {agency.name}? They'll lose access to the agency's jobs and
        conversations straight away.
      </Text>
      {!!error && <Text style={s.error}>{error}</Text>}
    </Dialog>
  );
}

function LeaveDialog({ visible, agency, onClose }: { visible: boolean; agency: MyAgency; onClose: () => void }) {
  const { switchAccount } = useAccountSwitch();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(false);
  const confirm = async () => {
    setError('');
    setBusy(true);
    if (!left) {
      try {
        await leaveAgency(agency._id);
        setLeft(true);
      } catch (err) {
        setError(apiErrorText(err, "Couldn't leave the agency."));
        setBusy(false);
        return;
      }
    }
    // Out of agency mode, back to the freelancer side. switchAccount reports
    // failure by returning false; the leave itself is done, so only retry the switch.
    if (!(await switchAccount({ kind: 'freelancer' }))) {
      setError("You've left the agency, but couldn't switch back to your freelancer account. Please try again.");
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible={visible}
      title={`Leave ${agency.name}?`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Btn label="Cancel" kind="secondary" onPress={onClose} disabled={busy} />
          {left ? (
            <Btn label={busy ? 'Switching…' : 'Switch to Freelancer'} onPress={confirm} loading={busy} />
          ) : (
            <Btn label={busy ? 'Leaving…' : 'Leave agency'} kind="danger" onPress={confirm} loading={busy} />
          )}
        </>
      }>
      <Text style={s.body}>You'll lose access to this agency's jobs and conversations. To rejoin, you'll need a new invitation.</Text>
      {!!error && <Text style={s.error}>{error}</Text>}
    </Dialog>
  );
}
