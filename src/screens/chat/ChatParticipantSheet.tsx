/**
 * ChatParticipantSheet — Chat Info bottom sheet
 * Shows participant details, shared media, files, links, and proposal.
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Image,
  Linking,
  FlatList,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { getInitials, getLocalTime } from '../../utils/chatUtils';
import { useChatStore } from '../../store/chatStore';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useChatFiles } from '../../hooks/useChat';
import { useActingUserId } from '../../hooks/useAccount';
import { getChatProposals, getMyDisputes } from '../../api/chatApi';
import { DisputeSteps } from './DisputeDetailScreen';
import DisputeModal from '../../components/chat/DisputeModal';
import { useUpcomingCallCount } from '../../components/chat/ScheduledCalls';
import { API_BASE_URL } from '../../config/env';

interface Props {
  visible: boolean;
  onClose: () => void;
  participant: any;
  displayName: string;
  chatId: string;
  pinnedJob: any;
  myRole: string;
  onSearchMessages?: () => void;
  onOpenRecaps?: () => void;
  onReportUser?: () => void;
  blockedByMe?: boolean;
  onToggleBlock?: () => void;
}

type Section = 'main' | 'files' | 'proposal';

const AVATAR_COLORS = ['#1B365D', '#FF6B35', '#2C4A7F'];
function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash += name.charCodeAt(i);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function FileItem({ file }: { file: any }) {
  const isImage = file.fileType?.startsWith('image') || file.messageType === 'image';
  const isLink = file.messageType === 'link' || (!file.fileUrl && file.content?.startsWith('http'));

  const rawUrl = file.fileUrl || file.content || '';
  const url = rawUrl.startsWith('http') || rawUrl.startsWith('file://') || rawUrl.startsWith('content://')
    ? rawUrl
    : `${API_BASE_URL}${rawUrl}`;

  const handleOpen = async () => {
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      // silent
    }
  };

  if (isImage) {
    return (
      <TouchableOpacity style={styles.mediaThumb} onPress={handleOpen}>
        <Image
          source={{ uri: url }}
          style={styles.mediaThumbImg}
          resizeMode="cover"
        />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.fileRow} onPress={handleOpen}>
      <View style={styles.fileIconWrap}>
        <Icon name={isLink ? 'link' : 'file'} size={18} color={Colors.accentNavy} />
      </View>
      <View style={styles.fileInfo}>
        <Text style={styles.fileName} numberOfLines={1}>
          {file.fileName || file.content || 'File'}
        </Text>
        <Text style={styles.fileType} numberOfLines={1}>
          {isLink ? 'Link' : (file.fileType || 'Document')}
        </Text>
      </View>
      <Icon name="external-link" size={14} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

export default function ChatParticipantSheet({
  visible,
  onClose,
  participant,
  displayName,
  chatId,
  pinnedJob,
  myRole,
  onSearchMessages,
  onOpenRecaps,
  onReportUser,
  blockedByMe,
  onToggleBlock,
}: Props) {
  const upcomingCallCount = useUpcomingCallCount(visible ? chatId : null);
  const navigation = useNavigation<any>();
  const { onlineUsers } = useChatStore();
  const me = useActingUserId();
  const [disputeVisible, setDisputeVisible] = useState(false);
  const [section, setSection] = useState<Section>('main');
  const { data: files = [] } = useChatFiles(chatId);

  // The current dispute: the open one, otherwise the latest.
  const { data: disputes = [] } = useQuery({
    queryKey: ['my-disputes', chatId],
    queryFn: () => getMyDisputes(chatId),
    enabled: visible && !!chatId,
  });
  const dispute = disputes.find((d: any) => d.status !== 'resolved') || disputes[0] || null;
  const disputeOpen = !!dispute && dispute.status !== 'resolved';
  const openDispute = () => {
    handleClose();
    navigation.navigate('DisputeDetail', { disputeId: dispute.id });
  };
  // What's still expected from this user on the open dispute.
  const canRespond =
    disputeOpen &&
    (dispute.raisedBy === myRole
      ? false
      : myRole === 'freelancer'
      ? !dispute.hasFreelancerResponse
      : !dispute.hasClientStatement);

  const { data: proposalData, isLoading: proposalLoading, isError: proposalError } = useQuery({
    queryKey: ['chat-proposals', pinnedJob?.jobId, participant?._id],
    queryFn: () => getChatProposals({ jobId: pinnedJob?.jobId, freelancerId: participant?._id }),
    enabled: section === 'proposal' && !!(pinnedJob?.jobId || participant?._id),
  });
  const proposals = proposalData?.proposals || [];

  const isOnline = !!onlineUsers[participant?._id ?? ''];
  const initials = getInitials(displayName);
  const avatarColor = getAvatarColor(displayName);

  const imageFiles = files.filter((f: any) => f.fileType?.startsWith('image') || f.messageType === 'image');
  const docFiles = files.filter((f: any) => !f.fileType?.startsWith('image') && f.messageType !== 'image');

  // Same ids as the website (UserProfilePanel): "me" on my side, the other
  // participant on theirs. In agency mode "me" is the agency.
  const disputeClientId = myRole === 'client' ? (pinnedJob?.clientId || me) : (participant?._id || '');
  const disputeFreelancerId = myRole === 'freelancer' ? me : (participant?._id || '');
  // A dispute is about a job: without a pinned job the server can't take one.
  const canRaiseDispute = !!pinnedJob?.jobId && !!participant?._id;

  const handleClose = () => {
    setSection('main');
    onClose();
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
        <TouchableOpacity style={styles.backdrop} onPress={handleClose} activeOpacity={1}>
          <TouchableOpacity style={styles.sheet} activeOpacity={1}>
            {/* Handle bar */}
            <View style={styles.handleBar} />

            {/* Back button for sub-sections: same size and place as the screen header's arrow */}
            {section !== 'main' && (
              <View style={styles.backRow}>
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setSection('main')}
                  accessibilityRole="button"
                  accessibilityLabel="Go back">
                  <Icon name="arrow-left" size={22} color={Colors.accentNavy} />
                </TouchableOpacity>
              </View>
            )}

            {section === 'main' && (
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Avatar */}
                <View style={styles.avatarSection}>
                  <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                  <View style={[styles.onlineDot, { backgroundColor: isOnline ? Colors.success : Colors.gray300 }]} />
                </View>

                {/* Name & status */}
                <Text style={styles.name} numberOfLines={2}>{displayName}</Text>
                <Text style={styles.onlineLabel}>{isOnline ? 'Online' : 'Offline'}</Text>
                {participant?.title ? (
                  <Text style={styles.jobTitle}>{participant.title}</Text>
                ) : null}

                {/* Meta info */}
                <View style={styles.metaSection}>
                  {participant?.location ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Location</Text>
                      <Text style={styles.metaValue} numberOfLines={2}>{participant.location}</Text>
                    </View>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Local time</Text>
                    <Text style={styles.metaValue}>{getLocalTime()}</Text>
                  </View>
                </View>

                {/* Search messages */}
                {!!onSearchMessages && (
                  <TouchableOpacity style={styles.menuItem} onPress={onSearchMessages}>
                    <Icon name="search" size={16} color={Colors.accentNavy} />
                    <Text style={styles.menuItemText}>Search messages</Text>
                    <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}

                {/* View Proposal */}
                {pinnedJob?.jobId ? (
                  <TouchableOpacity style={styles.menuItem} onPress={() => setSection('proposal')}>
                    <Icon name="eye" size={16} color={Colors.accentNavy} />
                    <Text style={styles.menuItemText}>View Proposal</Text>
                    <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                ) : null}

                {/* Meeting recaps */}
                {!!onOpenRecaps && (
                  <TouchableOpacity style={styles.menuItem} onPress={onOpenRecaps}>
                    <Icon name="calendar" size={16} color={Colors.accentNavy} />
                    <Text style={styles.menuItemText}>Meeting recaps</Text>
                    {upcomingCallCount > 0 && (
                      <View style={styles.filesBadge}>
                        <Text style={styles.filesBadgeText}>{upcomingCallCount}</Text>
                      </View>
                    )}
                    <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}

                {/* Files & links */}
                <TouchableOpacity style={styles.menuItem} onPress={() => setSection('files')}>
                  <Icon name="paperclip" size={16} color={Colors.accentNavy} />
                  <Text style={styles.menuItemText}>Files and Links</Text>
                  {files.length > 0 && (
                    <View style={styles.filesBadge}>
                      <Text style={styles.filesBadgeText}>{files.length}</Text>
                    </View>
                  )}
                  <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                </TouchableOpacity>

                {/* View Profile */}
                {myRole === 'client' && !!participant?._id && (
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => {
                      handleClose();
                      navigation.navigate('ClientFreelancerProfile', { userId: participant._id });
                    }}
                  >
                    <Icon name="user" size={16} color={Colors.accentNavy} />
                    <Text style={styles.menuItemText}>View Profile</Text>
                    <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}

                {/* Report / Dispute */}
                {disputeOpen ? (
                  <View style={styles.disputeBox}>
                    <TouchableOpacity style={styles.disputeRow} onPress={openDispute}>
                      <Icon name="alert-triangle" size={16} color={Colors.accentDark} />
                      <Text style={[styles.menuItemText, { color: Colors.accentDark }]}>View Dispute & Status</Text>
                      <Icon name="chevron-right" size={16} color={Colors.accentDark} />
                    </TouchableOpacity>
                    <DisputeSteps current={dispute.disputeWorkflowStatus} />
                    {canRespond && (
                      <TouchableOpacity style={styles.disputeBtn} onPress={openDispute}>
                        <Text style={styles.disputeBtnText}>Submit Your Response</Text>
                      </TouchableOpacity>
                    )}
                    {dispute.raisedBy === myRole && (
                      <TouchableOpacity style={styles.disputeBtn} onPress={openDispute}>
                        <Text style={styles.disputeBtnText}>Submit Additional Evidence</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <>
                    {!!dispute && (
                      <TouchableOpacity style={styles.menuItem} onPress={openDispute}>
                        <Icon name="check-circle" size={16} color={Colors.accentNavy} />
                        <Text style={styles.menuItemText}>Dispute Resolved — View Report</Text>
                        <Icon name="chevron-right" size={16} color={Colors.textMuted} />
                      </TouchableOpacity>
                    )}
                    {canRaiseDispute && (
                      <TouchableOpacity
                        style={[styles.menuItem, styles.disputeItem]}
                        onPress={() => { handleClose(); setDisputeVisible(true); }}
                      >
                        <Icon name="alert-triangle" size={16} color={Colors.error} />
                        <Text style={[styles.menuItemText, { color: Colors.error }]}>
                          Raise a dispute
                        </Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}

                {/* Report / block the person (UGC safety), separate from payment disputes above */}
                {!!onReportUser && (
                  <TouchableOpacity style={styles.menuItem} onPress={onReportUser}>
                    <Icon name="flag" size={16} color={Colors.error} />
                    <Text style={[styles.menuItemText, { color: Colors.error }]}>Report user</Text>
                  </TouchableOpacity>
                )}
                {!!onToggleBlock && (
                  <TouchableOpacity style={styles.menuItem} onPress={onToggleBlock}>
                    <Icon name={blockedByMe ? 'shield' : 'slash'} size={16} color={Colors.error} />
                    <Text style={[styles.menuItemText, { color: Colors.error }]}>
                      {blockedByMe ? 'Unblock user' : 'Block user'}
                    </Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            )}

            {/* Files & Links Section */}
            {section === 'files' && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionTitle}>Files & Links</Text>

                {files.length === 0 ? (
                  <View style={styles.emptySection}>
                    <Icon name="paperclip" size={36} color={Colors.gray300} />
                    <Text style={styles.emptyText}>No files shared yet</Text>
                  </View>
                ) : (
                  <>
                    {/* Shared images gallery */}
                    {imageFiles.length > 0 && (
                      <>
                        <Text style={styles.subSectionLabel}>Media ({imageFiles.length})</Text>
                        <View style={styles.mediaGrid}>
                          {imageFiles.map((f: any, i: number) => (
                            <FileItem key={f._id || i} file={f} />
                          ))}
                        </View>
                      </>
                    )}

                    {/* Documents & links */}
                    {docFiles.length > 0 && (
                      <>
                        <Text style={styles.subSectionLabel}>Documents ({docFiles.length})</Text>
                        {docFiles.map((f: any, i: number) => (
                          <FileItem key={f._id || i} file={f} />
                        ))}
                      </>
                    )}
                  </>
                )}
              </ScrollView>
            )}

            {/* View Proposal Section */}
            {section === 'proposal' && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionTitle}>Freelancer proposal</Text>
                {proposalLoading ? (
                  <View style={styles.emptySection}>
                    <Text style={styles.emptyText}>Loading proposals…</Text>
                  </View>
                ) : proposalError ? (
                  <View style={styles.emptySection}>
                    <Text style={styles.emptyText}>Failed to load proposals.</Text>
                  </View>
                ) : proposals.length > 0 ? (
                  proposals.map((proposal: any) => (
                    <View key={proposal._id} style={styles.proposalCard}>
                      <Text style={styles.proposalValue}>
                        {proposal.freelancerProfile?.name || 'Unknown Freelancer'}
                      </Text>
                      <View style={styles.proposalRow}>
                        <Text style={styles.proposalLabel}>Bid amount</Text>
                        <Text style={styles.proposalValue}>{proposal.bidAmount} {proposal.currency}</Text>
                      </View>
                      <View style={styles.proposalRow}>
                        <Text style={styles.proposalLabel}>Deposit required</Text>
                        <Text style={styles.proposalValue}>{proposal.depositRequired} {proposal.currency}</Text>
                      </View>
                      <View style={styles.proposalRow}>
                        <Text style={styles.proposalLabel}>Duration</Text>
                        <Text style={styles.proposalValue}>{proposal.estimatedDuration || 'Not specified'}</Text>
                      </View>
                      <View style={styles.proposalRow}>
                        <Text style={styles.proposalLabel}>Status</Text>
                        <View style={[styles.statusBadge, { backgroundColor: '#DBEAFE' }]}>
                          <Text style={[styles.statusBadgeText, { color: '#1E40AF' }]}>
                            {pinnedJob?.assigned ? 'Job assigned' : proposal.status}
                          </Text>
                        </View>
                      </View>
                      {!!(proposal.coverLetter || proposal.proposalText) && (
                        <View style={styles.proposalDescWrap}>
                          <Text style={styles.proposalLabel}>Cover letter</Text>
                          <Text style={styles.proposalDesc}>{proposal.coverLetter || proposal.proposalText}</Text>
                        </View>
                      )}
                      <Text style={styles.proposalDate}>
                        Submitted: {new Date(proposal.createdAt).toLocaleString()}
                      </Text>
                    </View>
                  ))
                ) : (
                  <View style={styles.emptySection}>
                    <Icon name="file-text" size={36} color={Colors.gray300} />
                    <Text style={styles.emptyText}>No proposal found</Text>
                  </View>
                )}
              </ScrollView>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Dispute Modal */}
      <DisputeModal
        visible={disputeVisible}
        onClose={() => setDisputeVisible(false)}
        chatId={chatId}
        jobId={pinnedJob?.jobId || ''}
        clientId={disputeClientId}
        freelancerId={disputeFreelancerId}
        escrowAmount={pinnedJob?.jobBudget}
      />
    </>
  );
}

const styles = StyleSheet.create({
  disputeBox: {
    gap: 10,
    marginVertical: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFF4EE',
  },
  disputeRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  disputeBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.accent,
  },
  disputeBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  proposalDate: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Spacing.base,
    paddingBottom: 40,
    paddingTop: 12,
    maxHeight: '85%',
    // Full width on phones; a centred, readable sheet on tablets.
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.gray300,
    alignSelf: 'center',
    marginBottom: 12,
  },
  // Matches ScreenHeader: 56dp row, 48dp button, 4dp from the edge (sheet pads 16).
  backRow: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: -(Spacing.base - 4),
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 16,
    marginTop: 4,
  },
  avatarSection: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 12,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
    borderColor: Colors.white,
  },
  name: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  onlineLabel: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    marginTop: 2,
  },
  jobTitle: {
    textAlign: 'center',
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 4,
    marginBottom: 4,
  },
  metaSection: {
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.md,
    padding: 12,
    gap: 8,
    marginVertical: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  metaValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  menuItem: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  menuItemText: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    fontWeight: Typography.medium,
  },
  filesBadge: {
    backgroundColor: Colors.gray200,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  filesBadgeText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.bold,
    color: Colors.textSecondary,
  },
  disputeItem: {
    borderBottomWidth: 0,
    marginTop: 4,
  },
  // Files section
  subSectionLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    marginBottom: 10,
    marginTop: 4,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 16,
  },
  mediaThumb: {
    width: 90,
    height: 90,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.gray100,
  },
  mediaThumbImg: {
    width: '100%',
    height: '100%',
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  fileIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.text,
  },
  fileType: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  emptySection: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  emptyText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  // Proposal section
  proposalCard: {
    backgroundColor: Colors.primaryLight,
    borderRadius: BorderRadius.lg,
    padding: 16,
    gap: 12,
  },
  proposalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  proposalLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textMuted,
    flex: 1,
  },
  proposalValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    flex: 2,
    textAlign: 'right',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
  },
  statusBadgeText: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.bold,
    textTransform: 'capitalize',
  },
  proposalDescWrap: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingTop: 12,
    gap: 6,
  },
  proposalDesc: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    lineHeight: 20,
  },
});
