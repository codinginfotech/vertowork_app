/**
 * Client-only milestone actions from the website's MilestonePanel:
 * add an extra milestone (funded into escrow up front) and end the project early.
 */
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import RazorpayCheckout from 'react-native-razorpay';
import Icon from 'react-native-vector-icons/Feather';
import { Colors, Fonts, Shadows, Typography } from '../../theme';
import { closeJobEarly, createExtraMilestone, verifyExtraMilestone } from '../../api/milestoneApi';
import { apiErrorMessage, razorpayErrorMessage } from '../../utils/errors';

/** A captured payment changes money state even if verification is refused. */
function useRefreshJobMoney(jobId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['milestones', jobId] });
    queryClient.invalidateQueries({ queryKey: ['escrow-status', jobId] });
    queryClient.invalidateQueries({ queryKey: ['assigned-job'] });
    queryClient.invalidateQueries({ queryKey: ['chat-list'] });
  };
}

export function AddMilestoneModal({
  visible,
  jobId,
  chatId,
  symbol,
  onClose,
}: {
  visible: boolean;
  jobId: string;
  chatId: string;
  symbol: string;
  onClose: () => void;
}) {
  const refresh = useRefreshJobMoney(jobId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setDescription('');
    setAmount('');
    setDeadline('');
    setError('');
  }, [visible]);

  const parsedAmount = parseFloat(amount);

  const submit = async () => {
    setError('');
    if (!title.trim()) return setError('Give the milestone a title.');
    if (!parsedAmount || parsedAmount <= 0) return setError('Enter an amount greater than zero.');
    if (deadline.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())) {
      return setError('Enter the deadline as YYYY-MM-DD.');
    }

    setLoading(true);
    try {
      // 1. Reserve the milestone + create the payment order
      const order = await createExtraMilestone({
        jobId,
        title: title.trim(),
        description: description.trim(),
        amount: parsedAmount,
        deadline: deadline.trim() || null,
      });

      // 2. Collect the escrow top-up
      let payment: any;
      try {
        payment = await RazorpayCheckout.open({
          key: order.razorpayKeyId,
          amount: order.amountInPaise,
          currency: order.currency || 'INR',
          order_id: order.orderId,
          name: 'VertoWork - Additional Milestone',
          description: `${title.trim()} (${order.totalAmount})`,
          theme: { color: '#1B365D' },
        } as any);
      } catch (err: any) {
        throw new Error(`${razorpayErrorMessage(err)} The milestone was not added.`);
      }

      // 3. Confirm it; the freelancer is then asked to accept. The card is
      //    already charged here, so a failure must carry the payment ID.
      try {
        await verifyExtraMilestone({
          razorpay_order_id: payment.razorpay_order_id,
          razorpay_payment_id: payment.razorpay_payment_id,
          razorpay_signature: payment.razorpay_signature,
          milestoneId: order.milestoneId,
          chatId,
        });
      } catch (verifyErr: any) {
        throw new Error(
          `${apiErrorMessage(verifyErr, 'Payment verification failed.')} Contact support with payment ID: ${payment.razorpay_payment_id}`,
        );
      }
      onClose();
    } catch (err: any) {
      setError(apiErrorMessage(err, 'Something went wrong.'));
    } finally {
      setLoading(false);
      refresh();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modal}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Add another milestone</Text>
            <Text style={styles.subtitle}>
              You pay this into escrow now. The freelancer reviews and accepts it, then it follows the same work, submit, approve and release flow as the others.
            </Text>

            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Additional reporting dashboard"
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={styles.label}>What needs to be delivered</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Describe the requirements for this milestone..."
              placeholderTextColor={Colors.textMuted}
            />

            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.label}>Amount *</Text>
                <TextInput
                  style={styles.input}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.label}>Deadline</Text>
                <TextInput
                  style={styles.input}
                  value={deadline}
                  onChangeText={setDeadline}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            </View>

            {!!parsedAmount && (
              <View style={styles.summary}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryText}>Milestone amount</Text>
                  <Text style={styles.summaryText}>{symbol}{parsedAmount.toLocaleString('en-IN')}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryText}>Platform fee (2%)</Text>
                  <Text style={styles.summaryText}>{symbol}{(parsedAmount * 0.02).toFixed(2)}</Text>
                </View>
                <View style={[styles.summaryRow, styles.summaryTotal]}>
                  <Text style={styles.summaryStrong}>You pay now</Text>
                  <Text style={styles.summaryStrong}>{symbol}{(parsedAmount * 1.02).toFixed(2)}</Text>
                </View>
              </View>
            )}

            {!!error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={loading}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.submitBtn} onPress={submit} disabled={loading}>
              <Text style={styles.submitText}>{loading ? 'Processing...' : 'Fund & send for acceptance'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function CloseEarlyModal({
  visible,
  jobId,
  chatId,
  milestones,
  otherUserName,
  onClose,
}: {
  visible: boolean;
  jobId: string;
  chatId: string;
  milestones: any[];
  otherUserName?: string;
  onClose: () => void;
}) {
  const refresh = useRefreshJobMoney(jobId);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState('');
  const [rating, setRating] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setReason('');
    setReview('');
    setRating(0);
    setError('');
  }, [visible]);

  const openCount = milestones.filter(m => !['released', 'cancelled'].includes(m.status)).length;
  const awaitingReview = milestones.some(m => m.status === 'submitted');

  const submit = async () => {
    setError('');
    if (!reason.trim()) return setError('Please give a reason for ending the project.');
    if (!rating) return setError('Please rate the freelancer before closing.');
    setLoading(true);
    try {
      await closeJobEarly(jobId, { reason: reason.trim(), rating, review: review.trim(), chatId });
      refresh();
      onClose();
    } catch (err: any) {
      setError(apiErrorMessage(err, 'Could not close the project.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modal}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>End this project early?</Text>
            <Text style={styles.subtitle}>
              Milestones you have already paid stay paid. The remaining {openCount} milestone{openCount !== 1 ? 's' : ''} will be marked cancelled, and the escrow held against them is refunded to your wallet.
            </Text>

            <View style={styles.list}>
              {milestones.map(m => (
                <View key={m._id} style={styles.listRow}>
                  <Text style={styles.listTitle} numberOfLines={1}>{m.title}</Text>
                  <Text style={m.status === 'released' ? styles.listPaid : styles.listMuted}>
                    {m.status === 'released' ? 'Paid' : m.status === 'cancelled' ? 'Cancelled' : 'Will cancel'}
                  </Text>
                </View>
              ))}
            </View>

            {awaitingReview && (
              <Text style={styles.warning}>
                A milestone is waiting on your review. Approve and pay it, or request a revision, before ending the project.
              </Text>
            )}

            <Text style={styles.label}>Reason for ending early *</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={reason}
              onChangeText={setReason}
              multiline
              placeholder="Explain why the remaining work is no longer needed..."
              placeholderTextColor={Colors.textMuted}
            />

            <Text style={styles.label}>Rate {otherUserName || 'the freelancer'} *</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map(star => (
                <TouchableOpacity key={star} onPress={() => setRating(star)} style={styles.starBtn}>
                  <Icon name="star" size={26} color={rating >= star ? Colors.accent : Colors.gray300} />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.input}
              value={review}
              onChangeText={setReview}
              placeholder="Leave a review (optional)..."
              placeholderTextColor={Colors.textMuted}
            />

            {!!error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={loading}>
              <Text style={styles.cancelText}>Keep project open</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dangerBtn} onPress={submit} disabled={loading}>
              <Text style={styles.submitText}>{loading ? 'Closing...' : 'End project'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderRadius: 18,
    padding: 20,
    maxHeight: '90%',
    ...Shadows.lg,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: 18,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    lineHeight: 19,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.textSecondary,
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    backgroundColor: Colors.inputBg,
  },
  multiline: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  flex: {
    flex: 1,
  },
  summary: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Colors.primaryMid,
    gap: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryTotal: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingTop: 6,
  },
  summaryText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  summaryStrong: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  list: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
    marginVertical: 6,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  listTitle: {
    flex: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.text,
  },
  listPaid: {
    fontFamily: Fonts.family,
    fontSize: 11,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  listMuted: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
  },
  warning: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    lineHeight: 17,
    color: Colors.accentDark,
    backgroundColor: '#FFF4EE',
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  stars: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  starBtn: {
    paddingRight: 6,
    paddingVertical: 2,
    minHeight: 44,
    justifyContent: 'center',
  },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: 10,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  cancelText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    textAlign: 'center',
  },
  submitBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.accentNavy,
  },
  dangerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.error,
  },
  submitText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.white,
    textAlign: 'center',
  },
});
