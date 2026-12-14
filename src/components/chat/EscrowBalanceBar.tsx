/**
 * EscrowBalanceBar — the job's escrow in the chat (client, once assigned).
 * An assigned job whose escrow was never funded offers the deposit here:
 * milestone releases are refused until the budget is paid in.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing } from '../../theme';
import { formatCurrency } from '../../utils/chatUtils';
import { fundJobEscrow } from '../../utils/escrowPayment';
import { useEscrowStatus } from '../../hooks/useChat';
import { apiErrorMessage } from '../../utils/errors';

interface Props {
  jobId: string;
  currency?: string;
}

export default function EscrowBalanceBar({ jobId, currency = 'INR' }: Props) {
  const queryClient = useQueryClient();
  const { data: escrow, isLoading } = useEscrowStatus(jobId);
  const [depositing, setDepositing] = useState(false);
  const [error, setError] = useState('');

  const handleDeposit = async () => {
    if (depositing) return;
    setDepositing(true);
    setError('');
    try {
      await fundJobEscrow(jobId);
      Alert.alert('Deposit Received', 'The escrow is funded. Milestone payments can now be released.');
    } catch (err: any) {
      setError(apiErrorMessage(err, 'Something went wrong.'));
    } finally {
      setDepositing(false);
      queryClient.invalidateQueries({ queryKey: ['escrow-status', jobId] });
      queryClient.invalidateQueries({ queryKey: ['assigned-job'] });
    }
  };

  return (
    <>
      <View style={styles.bar}>
        <View style={styles.titleRow}>
          <Icon name="credit-card" size={14} color={Colors.accentNavy} />
          <Text style={styles.title}>Escrow balance</Text>
        </View>

        {isLoading && !escrow ? (
          <ActivityIndicator size="small" color={Colors.accentNavy} />
        ) : escrow?.needsDeposit ? (
          <TouchableOpacity
            style={styles.depositBtn}
            onPress={handleDeposit}
            disabled={depositing}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}>
            <Text style={styles.depositText}>
              {depositing
                ? 'Processing…'
                : `Deposit escrow${escrow.depositAmount ? ` (${formatCurrency(escrow.depositAmount, currency)})` : ''}`}
            </Text>
          </TouchableOpacity>
        ) : escrow ? (
          <View style={styles.columns}>
            <View style={styles.column}>
              <Text style={styles.columnLabel}>Deposited</Text>
              <Text style={styles.columnValue}>{formatCurrency(escrow.deposited, currency)}</Text>
            </View>
            <View style={styles.column}>
              <Text style={styles.columnLabel}>Released</Text>
              <Text style={styles.columnValue}>{formatCurrency(escrow.released, currency)}</Text>
            </View>
            <View style={styles.column}>
              <Text style={styles.columnLabel}>{escrow.remaining > 0 ? 'Held' : 'Completed'}</Text>
              <Text style={styles.columnValue}>{formatCurrency(escrow.remaining, currency)}</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.muted}>Escrow status unavailable</Text>
        )}
      </View>
      {escrow?.needsDeposit && (
        <Text style={styles.note}>Not funded — milestones can't be paid yet</Text>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: Spacing.base,
    paddingVertical: 6,
    backgroundColor: '#EEF2F8',
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
  },
  columns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flexShrink: 1,
    gap: 12,
  },
  column: {
    alignItems: 'flex-end',
  },
  columnLabel: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textMuted,
  },
  columnValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  depositBtn: {
    flexShrink: 1,
    backgroundColor: Colors.accentNavy,
    borderRadius: 8,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  depositText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.white,
  },
  muted: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.textMuted,
  },
  note: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textSecondary,
    backgroundColor: '#EEF2F8',
    paddingHorizontal: Spacing.base,
    paddingBottom: 6,
  },
  error: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.error,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: Spacing.base,
    paddingVertical: 6,
  },
});
