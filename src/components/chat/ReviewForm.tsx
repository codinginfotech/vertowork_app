/**
 * ReviewForm — shown after job completion for both client and freelancer
 * Both sides can submit a review after all milestones are released.
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { useSubmitReview, useJobReview } from '../../hooks/useChat';
import { useAuthStore } from '../../store/authStore';
import { apiErrorMessage } from '../../utils/errors';

// The job's own currency; jobs without one are INR (as on the website).
const currencySymbols: Record<string, string> = { USD: '$', GBP: '£', EUR: '€', INR: '₹' };

interface Props {
  jobId: string;
  reviewedUserId: string; // the OTHER party (client reviews freelancer, freelancer reviews client)
  reviewedUserName: string;
  pinnedJob: any;
}

export default function ReviewForm({ jobId, reviewedUserId, reviewedUserName, pinnedJob }: Props) {
  const { user } = useAuthStore();
  const { data: reviewData, isLoading } = useJobReview(jobId);
  const submitReview = useSubmitReview();

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const hasReviewed = reviewData?.hasReviewed;
  const symbol = currencySymbols[pinnedJob?.jobCurrency] || '₹';

  const handleSubmit = () => {
    if (!comment.trim()) {
      Alert.alert('Error', 'Please write a review comment');
      return;
    }
    submitReview.mutate(
      { jobId, rating, comment: comment.trim(), reviewedUserId },
      {
        onSuccess: () => {
          Alert.alert('✅ Review submitted! Thank you.');
        },
        onError: (e: any) => Alert.alert('Error', apiErrorMessage(e, 'Failed to submit review')),
      },
    );
  };

  if (isLoading) return null;
  if (pinnedJob?.jobStatus !== 'completed') return null;

  return (
    <View style={styles.container}>
      {/* Payment Summary */}
      <View style={styles.paymentSummary}>
        <Text style={styles.summaryTitle}>Payment summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total paid to freelancer</Text>
          <Text style={styles.summaryValue}>
            {symbol}
            {Number(pinnedJob?.jobBudget || 0).toLocaleString('en-IN')}
          </Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryHighlight]}>
          <Text style={styles.summaryHighlightLabel}>Freelancer received</Text>
          <Text style={styles.summaryHighlightValue}>
            {symbol}
            {/* 10% platform fee deducted */}
            {Math.round(Number(pinnedJob?.jobBudget || 0) * 0.9).toLocaleString('en-IN')}
          </Text>
        </View>
      </View>

      {/* Review Section */}
      {hasReviewed ? (
        <View style={styles.reviewedState}>
          <Icon name="check-circle" size={20} color={Colors.success} />
          <Text style={styles.reviewedText}>Review submitted! Thank you.</Text>
        </View>
      ) : (
        <View style={styles.reviewBox}>
          <Text style={styles.reviewTitle}>
            {user?.role === 'client'
              ? `Rate your experience with ${reviewedUserName}`
              : `Rate your experience with this client`}
          </Text>

          {/* Star Rating */}
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map(star => (
              <TouchableOpacity
                key={star}
                onPress={() => setRating(star)}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                accessibilityRole="button"
                accessibilityLabel={`${star}`}>
                <Icon
                  name="star"
                  size={32}
                  color={star <= rating ? '#FBBF24' : Colors.gray300}
                  style={{ marginHorizontal: 4 }}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Comment */}
          <TextInput
            style={styles.commentInput}
            placeholder="Write your review..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={4}
            value={comment}
            onChangeText={setComment}
            textAlignVertical="top"
          />

          {/* Submit */}
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmit}
            disabled={submitReview.isPending}
            activeOpacity={0.85}
          >
            {submitReview.isPending ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <>
                <Icon name="send" size={15} color={Colors.white} />
                <Text style={styles.submitBtnText}>Submit Review</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    paddingBottom: 8,
  },
  paymentSummary: {
    padding: Spacing.base,
    gap: 8,
  },
  summaryTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.text,
  },
  summaryHighlight: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    marginTop: 4,
  },
  summaryHighlightLabel: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.success,
  },
  summaryHighlightValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.success,
  },
  reviewedState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    backgroundColor: '#F0FDF4',
    marginHorizontal: Spacing.base,
    marginBottom: 8,
    borderRadius: BorderRadius.md,
  },
  reviewedText: {
    flexShrink: 1,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.success,
  },
  reviewBox: {
    padding: Spacing.base,
    gap: 14,
  },
  reviewTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    textAlign: 'center',
  },
  stars: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  commentInput: {
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: BorderRadius.md,
    padding: 12,
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    minHeight: 90,
  },
  submitBtn: {
    backgroundColor: Colors.accentNavy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
    ...Shadows.sm,
  },
  submitBtnText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },
});
