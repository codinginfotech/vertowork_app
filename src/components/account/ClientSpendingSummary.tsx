/**
 * "Client Account Spending" in the Payment Center (website: payment-center
 * ClientDashboard): totals from GET /api/payment-center/client-stats.
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useQuery } from '@tanstack/react-query';
import axiosInstance from '../../api/axiosInstance';
import { Colors, Fonts, Spacing, Typography } from '../../theme';

const inr = (n: any) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function ClientSpendingSummary() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['payment-center', 'client-stats'],
    queryFn: async () => (await axiosInstance.get('/api/payment-center/client-stats')).data,
  });
  const s = data?.success ? data.stats : null;
  if (isLoading) return <ActivityIndicator color={Colors.accent} style={{ marginVertical: Spacing.lg }} />;
  // Don't show ₹0 totals when the stats simply failed to load.
  if (isError || (data && !data.success)) {
    return <Text style={styles.label}>Couldn't load spending totals. Please try again later.</Text>;
  }
  const cards = [
    { label: 'Total Spent', value: inr(s?.totalSpent), icon: 'credit-card' },
    { label: 'This Month', value: inr(s?.thisMonthSpent), icon: 'calendar' },
    { label: 'Secured Project Funds', value: inr(s?.securedProjectFunds), icon: 'lock', note: 'Securely Held' },
    { label: 'Active Projects', value: String(s?.activeProjectsCount || 0), icon: 'briefcase' },
  ];
  return (
    <View style={styles.grid}>
      {cards.map(c => (
        <View key={c.label} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>{c.label}</Text>
            <Icon name={c.icon} size={16} color={Colors.accent} />
          </View>
          <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {c.value}
          </Text>
          {c.note ? <Text style={styles.note}>{c.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  // Two columns on phones, one on very narrow screens (minWidth), never overflowing.
  card: { width: '48%', minWidth: 140, flexGrow: 1, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray200, borderRadius: 14, padding: Spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500, flex: 1 },
  value: { fontFamily: Fonts.family, fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.text, marginTop: 6 },
  note: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.success, marginTop: 2 },
});
