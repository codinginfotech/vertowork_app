import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, Shadows, BorderRadius } from '../../theme';
import {
  useMilestones,
  useProposeMilestones,
  useApproveMilestones,
  useRejectMilestones,
  useRequestMilestoneRelease,
  useApproveMilestoneRelease,
  useRequestMilestoneRevision,
  useRespondExtraMilestone,
} from '../../hooks/useMilestones';
import { useUploadChatFile } from '../../hooks/useChat';
import type { MilestoneAttachment } from '../../api/milestoneApi';
import { resolveFileUrl } from '../../utils/chatMessages';
import AttachmentPicker from './AttachmentPicker';
import { AddMilestoneModal, CloseEarlyModal } from './MilestoneExtraModals';
import { apiErrorMessage } from '../../utils/errors';

interface MilestoneSheetProps {
  visible: boolean;
  onClose: () => void;
  jobId: string;
  chatId: string;
  myRole: 'client' | 'freelancer';
  jobBudget: number | null;
  jobCurrency: string;
  otherUserName?: string;
}

const currencySymbols: Record<string, string> = { USD: '$', GBP: '£', EUR: '€', INR: '₹' };

export default function MilestoneSheet({
  visible,
  onClose,
  jobId,
  chatId,
  myRole,
  jobBudget,
  jobCurrency,
  otherUserName,
}: MilestoneSheetProps) {
  const symbol = currencySymbols[jobCurrency] || '₹';

  const { data: milestones = [], isLoading, refetch } = useMilestones(jobId);
  const proposeMut = useProposeMilestones();
  const approveMut = useApproveMilestones(jobId);
  const rejectMut = useRejectMilestones(jobId);
  const requestReleaseMut = useRequestMilestoneRelease(jobId);
  const approveReleaseMut = useApproveMilestoneRelease(jobId);
  const requestRevisionMut = useRequestMilestoneRevision(jobId);
  const respondExtraMut = useRespondExtraMilestone(jobId);
  const uploadFileMut = useUploadChatFile();

  // States
  const [showProposeForm, setShowProposeForm] = useState(false);
  const [proposals, setProposals] = useState([{ title: '', amount: '' }]);
  const [actionModal, setActionModal] = useState<'reject' | 'release' | 'revision' | null>(null);
  const [activeMilestoneId, setActiveMilestoneId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<MilestoneAttachment[]>([]);
  const [attachmentPickerVisible, setAttachmentPickerVisible] = useState(false);
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [showCloseEarly, setShowCloseEarly] = useState(false);

  // Auto-close propose form if milestones exist
  useEffect(() => {
    if (visible && milestones.length > 0) {
      setShowProposeForm(false);
    }
  }, [visible, milestones.length]);

  // Ending early only makes sense once work has been paid and something is still open.
  const releasedCount = milestones.filter(m => m.status === 'released').length;
  const openMilestones = milestones.filter(m => !['released', 'cancelled'].includes(m.status));
  const canCloseEarly = myRole === 'client' && releasedCount > 0 && openMilestones.length > 0;

  // The client can extend scope once the plan is agreed and nothing is waiting
  // on the freelancer to accept.
  const hasAgreedPlan = milestones.some(m => !['proposed', 'pending_payment'].includes(m.status));
  const awaitingAcceptance = milestones.some(m => m.status === 'pending_acceptance');
  const canAddMilestone = myRole === 'client' && hasAgreedPlan && !awaitingAcceptance;

  // The first milestone still in the normal flow is the one to work on.
  const NOT_WORKABLE = ['released', 'cancelled', 'pending_payment', 'pending_acceptance'];
  const currentWorkIndex = milestones.findIndex(ms => !NOT_WORKABLE.includes(ms.status));
  const canSubmitWork = (status: string, index: number) =>
    myRole === 'freelancer' &&
    !NOT_WORKABLE.includes(status) &&
    status !== 'submitted' &&
    (status === 'proposed' || status === 'revision' || index === currentWorkIndex);

  const handleAttachment = async (file: { uri: string; name: string; type: string }) => {
    setAttachmentPickerVisible(false);
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.type || 'application/octet-stream',
      } as any);
      formData.append('chatId', chatId);
      const uploaded = await uploadFileMut.mutateAsync(formData);
      const url = uploaded.url || (uploaded as any).fileUrl;
      if (!url) throw new Error('No file URL');
      setAttachments(prev => [...prev, { url, name: file.name, type: file.type }]);
    } catch (err: any) {
      Alert.alert('Upload Failed', apiErrorMessage(err, `Failed to upload ${file.name}`));
    }
  };

  const respondExtra = (milestoneId: string, accept: boolean) =>
    respondExtraMut.mutate(
      { milestoneId, accept, chatId },
      {
        onSuccess: () =>
          Alert.alert(accept ? 'Milestone Accepted' : 'Milestone Declined', accept ? 'The new milestone was added to the plan.' : 'The milestone was declined.'),
        onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not update the milestone.')),
      },
    );

  const handleAddProposal = () => setProposals([...proposals, { title: '', amount: '' }]);
  const handleRemoveProposal = (index: number) => setProposals(proposals.filter((_, i) => i !== index));

  const handlePropose = () => {
    const clean = proposals
      .map(p => ({ title: p.title.trim(), amount: parseFloat(p.amount) }))
      .filter(p => p.title && !isNaN(p.amount) && p.amount > 0);

    if (clean.length === 0) {
      Alert.alert('Error', 'Please add at least one valid milestone.');
      return;
    }

    // Rounded, and compared within a paisa like the server (milestones.routes.js):
    // 10.1 + 20.2 is 30.299999999999997 in floating point.
    const total = Math.round(clean.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
    if (jobBudget && Math.abs(total - Number(jobBudget)) >= 0.01) {
      Alert.alert('Error', `Total milestone amounts (${symbol}${total}) must equal the project budget (${symbol}${jobBudget}).`);
      return;
    }

    proposeMut.mutate(
      { jobId, chatId, proposedBy: myRole, milestones: clean },
      {
        onSuccess: () => {
          setShowProposeForm(false);
          setProposals([{ title: '', amount: '' }]);
          Alert.alert('Milestones Proposed', `Your milestone plan was sent to ${otherUserName || 'the other party'} for approval.`);
        },
        onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not propose milestones.')),
      }
    );
  };

  const handleApproveAll = () => {
    if (!milestones[0]) return;
    Alert.alert('Approve Milestones', 'Are you sure you want to approve and fund these milestones?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: () => approveMut.mutate({ milestoneId: milestones[0]._id, chatId }, {
          onSuccess: () => Alert.alert('Milestones Approved', 'The milestone plan is approved and funded.'),
          onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not approve the milestones.')),
        }),
      },
    ]);
  };

  // One request per tap: the modal's Submit stays disabled while it runs.
  const actionPending = rejectMut.isPending || requestReleaseMut.isPending || requestRevisionMut.isPending;
  const closeActionModal = () => {
    if (!actionPending) setActionModal(null);
  };

  const handleActionSubmit = () => {
    if (actionPending) return;
    if (!activeMilestoneId && actionModal !== 'reject') return;
    if (!inputText.trim()) {
      Alert.alert('Error', 'Please provide details before submitting.');
      return;
    }

    if (actionModal === 'reject') {
      const firstId = milestones[0]._id;
      rejectMut.mutate({ milestoneId: firstId, reason: inputText, chatId }, {
        onSuccess: () => {
          setActionModal(null);
          setInputText('');
          Alert.alert('Proposal Rejected', 'The milestone proposal was rejected.');
        },
        onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not reject the proposal.')),
      });
    } else if (actionModal === 'release') {
      requestReleaseMut.mutate({ milestoneId: activeMilestoneId!, description: inputText, attachments, chatId }, {
        onSuccess: () => {
          setActionModal(null);
          setInputText('');
          setAttachments([]);
          Alert.alert('Work Submitted', 'Your work was submitted. The client will review it and release payment.');
        },
        onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not submit your work.')),
      });
    } else if (actionModal === 'revision') {
      requestRevisionMut.mutate({ milestoneId: activeMilestoneId!, reason: inputText, chatId }, {
        onSuccess: () => {
          setActionModal(null);
          setInputText('');
          Alert.alert('Revision Requested', 'The freelancer has been asked to revise this milestone.');
        },
        onError: (err: any) => Alert.alert('Error', apiErrorMessage(err, 'Could not request a revision.')),
      });
    }
  };

  const renderStatus = (status: string) => {
    switch (status) {
      case 'proposed': return <Text style={[styles.statusBadge, styles.statusProposed]}>Proposed</Text>;
      case 'submitted': return <Text style={[styles.statusBadge, styles.statusSubmitted]}>Review Required</Text>;
      case 'revision': return <Text style={[styles.statusBadge, styles.statusRevision]}>Revision Req.</Text>;
      case 'released': return <Text style={[styles.statusBadge, styles.statusReleased]}>Released</Text>;
      case 'active': return <Text style={[styles.statusBadge, styles.statusActive]}>In Progress</Text>;
      case 'locked': return <Text style={[styles.statusBadge, styles.statusLocked]}>Locked</Text>;
      case 'cancelled': return <Text style={[styles.statusBadge, styles.statusLocked]}>Cancelled</Text>;
      case 'pending_payment': return <Text style={[styles.statusBadge, styles.statusLocked]}>Awaiting payment</Text>;
      case 'pending_acceptance': return <Text style={[styles.statusBadge, styles.statusSubmitted]}>Needs acceptance</Text>;
      // Never render nothing — an unlabelled card looks broken/empty.
      default:
        return (
          <Text style={[styles.statusBadge, styles.statusLocked]}>
            {status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Pending'}
          </Text>
        );
    }
  };

  return (
    <>
      {/* onRequestClose is REQUIRED on Android — without it the hardware/gesture
          back button does nothing and the sheet cannot be dismissed. */}
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1}>
          <TouchableOpacity style={styles.sheet} activeOpacity={1}>
            <View style={styles.handleBar} />

            <View style={styles.header}>
              <Icon name="check-circle" size={20} color={Colors.accentNavy} />
              <Text style={styles.headerTitle}>Project Milestones</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
                <Icon name="x" size={22} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
              {isLoading ? (
                <ActivityIndicator size="large" color={Colors.accentNavy} style={{ marginTop: 40 }} />
              ) : milestones.length === 0 && !showProposeForm ? (
                <View style={styles.emptyState}>
                  <Icon name="layers" size={48} color={Colors.gray300} style={{ marginBottom: 16 }} />
                  <Text style={styles.emptyTitle}>No Milestones Yet</Text>
                  {myRole === 'freelancer' ? (
                    <>
                      <Text style={styles.emptyText}>
                        Break the project into stages. Each stage has a title and amount. The total must equal {jobBudget ? `${symbol}${Number(jobBudget).toLocaleString('en-IN')}` : 'the project budget'}.
                      </Text>
                      <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowProposeForm(true)}>
                        <Icon name="plus" size={16} color="#fff" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryBtnText}>Propose Milestones</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <Text style={styles.emptyText}>
                      The freelancer hasn't proposed any milestones yet. Once they do, you'll be able to review and approve them here.
                    </Text>
                  )}
                </View>
              ) : showProposeForm || (milestones.length > 0 && milestones[0].status === 'proposed') ? (
                // PROPOSAL VIEW
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>
                    {milestones.length > 0 ? 'Proposed Milestones' : 'Create Milestones'}
                  </Text>

                  {milestones.length > 0 ? (
                    // Display existing proposals
                    <View style={styles.milestoneList}>
                      {milestones.map((m, i) => (
                        <View key={m._id} style={styles.milestoneCard}>
                          <View style={styles.milestoneHeaderRow}>
                            <Text style={styles.milestoneIndex}>{i + 1}</Text>
                            <Text style={styles.milestoneTitle}>{m.title}</Text>
                            <Text style={styles.milestoneAmount}>{symbol}{m.amount}</Text>
                          </View>
                        </View>
                      ))}

                      {myRole === 'client' && milestones[0].proposedBy === 'freelancer' && (
                        <View style={styles.actionRow}>
                          <TouchableOpacity 
                            style={[styles.outlineBtn, { flex: 1 }]} 
                            onPress={() => { setActionModal('reject'); setInputText(''); }}
                          >
                            <Text style={styles.outlineBtnText}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity 
                            style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]} 
                            onPress={handleApproveAll}
                            disabled={approveMut.isPending}
                          >
                            {approveMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Approve & Fund</Text>}
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  ) : (
                    // Propose Form
                    <View style={styles.proposeForm}>
                      {proposals.map((p, index) => (
                        <View key={index} style={styles.proposalInputRow}>
                          <View style={styles.inputGroupTitle}>
                            <Text style={styles.label}>Milestone {index + 1}</Text>
                            <TextInput
                              style={styles.input}
                              placeholder="e.g. Design Phase"
                              placeholderTextColor={Colors.textMuted}
                              value={p.title}
                              onChangeText={t => {
                                const newP = [...proposals];
                                newP[index].title = t;
                                setProposals(newP);
                              }}
                            />
                          </View>
                          <View style={styles.inputGroupAmount}>
                            <Text style={styles.label}>Amount</Text>
                            <View style={styles.amountWrap}>
                              <Text style={styles.currencyPrefix}>{symbol}</Text>
                              <TextInput
                                style={styles.amountInput}
                                placeholder="0"
                                placeholderTextColor={Colors.textMuted}
                                keyboardType="numeric"
                                value={p.amount}
                                onChangeText={t => {
                                  const newP = [...proposals];
                                  newP[index].amount = t;
                                  setProposals(newP);
                                }}
                              />
                            </View>
                          </View>
                          {proposals.length > 1 && (
                            <TouchableOpacity onPress={() => handleRemoveProposal(index)} style={styles.removeBtn}>
                              <Icon name="x" size={20} color={Colors.error} />
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}

                      <TouchableOpacity style={styles.addBtn} onPress={handleAddProposal}>
                        <Icon name="plus" size={16} color={Colors.accentNavy} />
                        <Text style={styles.addBtnText}>Add Milestone</Text>
                      </TouchableOpacity>

                      <TouchableOpacity 
                        style={styles.primaryBtn} 
                        onPress={handlePropose}
                        disabled={proposeMut.isPending}
                      >
                        {proposeMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Submit Proposal</Text>}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ) : (
                // ACTIVE MILESTONES
                <View style={styles.section}>
                  {milestones.map((m, i) => {
                    const isActionable = canSubmitWork(m.status, i);
                    return (
                    <View
                      key={m._id}
                      style={[styles.milestoneCard, isActionable && styles.milestoneCardActive]}>
                      <View style={styles.milestoneHeaderRow}>
                        <Text style={styles.milestoneIndex}>{i + 1}</Text>
                        <View style={styles.milestoneTitleWrap}>
                          <Text style={styles.milestoneTitle}>{m.title}</Text>
                          {renderStatus(m.status)}
                        </View>
                        <Text style={styles.milestoneAmount}>
                          {symbol}{Number(m.amount ?? 0).toLocaleString('en-IN')}
                        </Text>
                      </View>

                      {!!m.description && <Text style={styles.milestoneDesc}>{m.description}</Text>}

                      {!!m.latestRequest && (
                        <View style={styles.notesBox}>
                          <Text style={styles.notesLabel}>Work Submitted:</Text>
                          <Text style={styles.notesText}>{m.latestRequest.description}</Text>
                          {m.latestRequest.attachments?.map((att, attIndex) => (
                            <TouchableOpacity
                              key={attIndex}
                              style={styles.attachmentRow}
                              onPress={() => Linking.openURL(resolveFileUrl(att.url)).catch(() => {})}
                            >
                              <Icon name="paperclip" size={13} color={Colors.accentNavy} />
                              <Text style={styles.attachmentName} numberOfLines={1}>{att.name}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}

                      {m.status === 'revision' && !!m.revisionReason && (
                        <View style={[styles.notesBox, styles.revisionBox]}>
                          <Text style={[styles.notesLabel, { color: Colors.error }]}>Revision Requested:</Text>
                          <Text style={styles.notesText}>{m.revisionReason}</Text>
                        </View>
                      )}

                      {/* Actions for Freelancer */}
                      {/* Accept or decline an extra milestone. Declining refunds the client. */}
                      {myRole === 'freelancer' && m.status === 'pending_acceptance' && (
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={[styles.outlineBtn, { flex: 1 }]}
                            onPress={() => respondExtra(m._id, false)}
                            disabled={respondExtraMut.isPending}
                          >
                            <Text style={styles.outlineBtnText}>Decline</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                            onPress={() => respondExtra(m._id, true)}
                            disabled={respondExtraMut.isPending}
                          >
                            {respondExtraMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Accept</Text>}
                          </TouchableOpacity>
                        </View>
                      )}

                      {isActionable && (
                        <TouchableOpacity 
                          style={styles.actionBtnPrimary} 
                          onPress={() => { setActiveMilestoneId(m._id); setActionModal('release'); setInputText(''); setAttachments([]); }}
                        >
                          <Text style={styles.actionBtnTextPrimary}>Submit Work for Payment</Text>
                        </TouchableOpacity>
                      )}

                      {/* Actions for Client */}
                      {myRole === 'client' && m.status === 'submitted' && (
                        <View style={styles.actionRow}>
                          <TouchableOpacity 
                            style={[styles.outlineBtn, { flex: 1 }]} 
                            onPress={() => { setActiveMilestoneId(m._id); setActionModal('revision'); setInputText(''); }}
                          >
                            <Text style={styles.outlineBtnText}>Request Revision</Text>
                          </TouchableOpacity>
                          <TouchableOpacity 
                            style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]} 
                            onPress={() => {
                              Alert.alert('Approve & Release', `Release ${symbol}${m.amount} to freelancer?`, [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Release',
                                  onPress: () => {
                                    if (approveReleaseMut.isPending) return;
                                    approveReleaseMut.mutate({ milestoneId: m._id, chatId }, {
                                      onSuccess: () =>
                                        Alert.alert('Payment Released', `${symbol}${Number(m.amount).toLocaleString('en-IN')} released to the freelancer.`),
                                      onError: (err: any) =>
                                        Alert.alert('Error', apiErrorMessage(err, 'Could not release the payment.')),
                                    });
                                  },
                                }
                              ]);
                            }}
                            disabled={approveReleaseMut.isPending}
                          >
                            {approveReleaseMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Approve Release</Text>}
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                    );
                  })}

                  {canAddMilestone && (
                    <TouchableOpacity style={styles.outlineBtn} onPress={() => setShowAddMilestone(true)}>
                      <Text style={styles.addAnotherText}>+ Add another milestone</Text>
                    </TouchableOpacity>
                  )}

                  {canCloseEarly && (
                    <View style={styles.closeEarlyWrap}>
                      <TouchableOpacity style={styles.closeEarlyBtn} onPress={() => setShowCloseEarly(true)}>
                        <Text style={styles.closeEarlyText}>End project early</Text>
                      </TouchableOpacity>
                      <Text style={styles.closeEarlyHint}>
                        {releasedCount} of {milestones.length} milestones paid · {openMilestones.length} would be cancelled
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* Input Modal for Actions */}
      {actionModal && (
        <Modal visible={true} transparent animationType="fade" onRequestClose={closeActionModal}>
          <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.inputModal}>
              <Text style={styles.modalTitle}>
                {actionModal === 'reject' ? 'Reject Proposal' : 
                 actionModal === 'revision' ? 'Request Revision' : 'Submit Work for Payment'}
              </Text>

              <Text style={styles.modalSubtitle}>
                {actionModal === 'reject' ? 'Reason for rejecting this milestone plan:' :
                 actionModal === 'revision' ? 'What needs to be changed?' : 'Describe the work completed:'}
              </Text>

              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={4}
                value={inputText}
                onChangeText={setInputText}
                placeholder="Type your message here..."
                placeholderTextColor={Colors.textMuted}
                textAlignVertical="top"
              />

              {/* Files with the work (release requests only) */}
              {actionModal === 'release' && (
                <View style={styles.attachmentBox}>
                  {attachments.map((att, index) => (
                    <View key={`${att.url}-${index}`} style={styles.attachmentRow}>
                      <Icon name="paperclip" size={13} color={Colors.accentNavy} />
                      <Text style={styles.attachmentName} numberOfLines={1}>{att.name}</Text>
                      <TouchableOpacity
                        onPress={() => setAttachments(prev => prev.filter((_, i) => i !== index))}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        accessibilityLabel="Remove">
                        <Icon name="x" size={16} color={Colors.error} />
                      </TouchableOpacity>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => setAttachmentPickerVisible(true)}
                    disabled={uploadFileMut.isPending}
                  >
                    {uploadFileMut.isPending ? (
                      <ActivityIndicator size="small" color={Colors.accentNavy} />
                    ) : (
                      <Icon name="paperclip" size={15} color={Colors.accentNavy} />
                    )}
                    <Text style={styles.addBtnText}>Attach file</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.modalActionRow}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={closeActionModal}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSubmitBtn, actionPending && { opacity: 0.6 }]}
                  onPress={handleActionSubmit}
                  disabled={actionPending}
                >
                  {actionPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalSubmitText}>Submit</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
          <AttachmentPicker
            visible={attachmentPickerVisible}
            onClose={() => setAttachmentPickerVisible(false)}
            onPick={handleAttachment}
          />
        </Modal>
      )}

      <AddMilestoneModal
        visible={showAddMilestone}
        jobId={jobId}
        chatId={chatId}
        symbol={symbol}
        onClose={() => setShowAddMilestone(false)}
      />
      <CloseEarlyModal
        visible={showCloseEarly}
        jobId={jobId}
        chatId={chatId}
        milestones={milestones}
        otherUserName={otherUserName}
        onClose={() => setShowCloseEarly(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  milestoneDesc: { fontFamily: Fonts.family, fontSize: 13, color: Colors.textSecondary, marginTop: 8, lineHeight: 18 },
  attachmentBox: { marginTop: 10 },
  attachmentRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  attachmentName: { flex: 1, fontFamily: Fonts.family, fontSize: 13, color: Colors.accentNavy },
  addAnotherText: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.semibold, color: Colors.accentNavy },
  closeEarlyWrap: { marginTop: 12 },
  closeEarlyBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#FECACA', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  closeEarlyText: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.semibold, color: Colors.error },
  closeEarlyHint: { fontFamily: Fonts.family, fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 6 },
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, minHeight: '60%', maxHeight: '90%', width: '100%', maxWidth: 720, alignSelf: 'center' },
  handleBar: { width: 40, height: 4, backgroundColor: Colors.gray300, borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: Colors.gray200, gap: 10 },
  closeBtn: { marginLeft: 'auto', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  headerTitle: { flexShrink: 1, fontFamily: Fonts.family, fontSize: 18, fontWeight: Typography.bold, color: Colors.text },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 50 },

  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, width: '100%' },
  emptyTitle: { fontFamily: Fonts.family, fontSize: 18, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 8 },
  emptyText: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.textMuted, textAlign: 'center', marginBottom: 24, lineHeight: 22 },

  primaryBtn: { backgroundColor: Colors.accentNavy, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', marginTop: 16, alignSelf: 'stretch' },
  primaryBtnText: { color: '#fff', fontFamily: Fonts.family, fontSize: 15, fontWeight: Typography.semibold },
  outlineBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: Colors.gray300, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  outlineBtnText: { color: Colors.text, fontFamily: Fonts.family, fontSize: 15, fontWeight: Typography.semibold },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 },

  section: { flex: 1 },
  sectionTitle: { fontFamily: Fonts.family, fontSize: 16, fontWeight: Typography.semibold, color: Colors.text, marginBottom: 16 },

  milestoneList: { gap: 12 },
  milestoneCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: Colors.gray200, borderRadius: 16, padding: 16, marginBottom: 12, ...Shadows.sm },
  // The milestone you can act on gets a clear accent border so it reads as
  // interactive rather than as another flat card.
  milestoneCardActive: { borderColor: Colors.accentNavy, borderWidth: 2 },
  milestoneHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minWidth: 0 },
  milestoneIndex: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.gray100, textAlign: 'center', lineHeight: 24, fontFamily: Fonts.family, fontSize: 12, fontWeight: Typography.bold, color: Colors.textMuted },
  milestoneTitleWrap: { flex: 1, minWidth: 0 },
  milestoneTitle: { fontFamily: Fonts.family, fontSize: 15, fontWeight: Typography.medium, color: Colors.text, flex: 1 },
  milestoneAmount: { fontFamily: Fonts.family, fontSize: 16, fontWeight: Typography.bold, color: Colors.accentNavy },

  statusBadge: { alignSelf: 'flex-start', fontFamily: Fonts.family, fontSize: 11, fontWeight: Typography.semibold, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, marginTop: 6 },
  statusProposed: { backgroundColor: '#FEF3C7', color: '#B45309' },
  statusSubmitted: { backgroundColor: '#DBEAFE', color: '#1D4ED8' },
  statusRevision: { backgroundColor: '#FEE2E2', color: '#B91C1C' },
  statusReleased: { backgroundColor: '#D1FAE5', color: '#047857' },
  statusActive: { backgroundColor: '#DBEAFE', color: '#1D4ED8' },
  statusLocked: { backgroundColor: Colors.gray100, color: Colors.textMuted },

  notesBox: { backgroundColor: '#F3F4F6', padding: 12, borderRadius: 12, marginTop: 16 },
  revisionBox: { backgroundColor: '#FEF2F2' },
  notesLabel: { fontFamily: Fonts.family, fontSize: 12, fontWeight: Typography.semibold, color: Colors.textMuted, marginBottom: 4 },
  notesText: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.text, lineHeight: 20 },

  actionBtnPrimary: { minHeight: 44, justifyContent: 'center', backgroundColor: Colors.accentNavy, paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginTop: 16 },
  actionBtnTextPrimary: { color: '#fff', fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.semibold },

  proposeForm: { gap: 16 },
  proposalInputRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  inputGroupTitle: { flex: 2, minWidth: 0 },
  inputGroupAmount: { flex: 1, minWidth: 80 },
  label: { fontFamily: Fonts.family, fontSize: 12, fontWeight: Typography.medium, color: Colors.textMuted, marginBottom: 6 },
  input: { height: 46, backgroundColor: Colors.gray100, borderWidth: 1, borderColor: Colors.gray200, borderRadius: 10, paddingHorizontal: 12, fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.text },
  amountWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.gray100, borderWidth: 1, borderColor: Colors.gray200, borderRadius: 10, height: 46, paddingHorizontal: 12 },
  currencyPrefix: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.medium, color: Colors.textMuted, marginRight: 4 },
  amountInput: { flex: 1, fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.text, padding: 0 },
  removeBtn: { width: 46, height: 46, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FEF2F2', borderRadius: 10 },

  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, minHeight: 44, alignSelf: 'flex-start' },
  addBtnText: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.semibold, color: Colors.accentNavy },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  inputModal: { backgroundColor: '#fff', borderRadius: 20, padding: 20, width: '100%', maxWidth: 520, alignSelf: 'center', maxHeight: '90%', ...Shadows.lg },
  modalTitle: { fontFamily: Fonts.family, fontSize: 18, fontWeight: Typography.bold, color: Colors.text, marginBottom: 8 },
  modalSubtitle: { fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.textMuted, marginBottom: 16 },
  textArea: { backgroundColor: Colors.gray100, borderWidth: 1, borderColor: Colors.gray200, borderRadius: 12, padding: 12, minHeight: 100, fontFamily: Fonts.family, fontSize: 14, fontWeight: Typography.regular, color: Colors.text },
  modalActionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12, marginTop: 24 },
  modalCancelBtn: { minHeight: 44, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  modalCancelText: { fontFamily: Fonts.family, fontSize: 15, fontWeight: Typography.medium, color: Colors.textMuted },
  modalSubmitBtn: { minHeight: 44, justifyContent: 'center', backgroundColor: Colors.accentNavy, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  modalSubmitText: { fontFamily: Fonts.family, fontSize: 15, fontWeight: Typography.semibold, color: '#fff' },
});
