/**
 * VertoWork Mobile — My Skillz owner dashboard (website: /skillz/my, MyServices.tsx)
 */
import React, {useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {useNavigation} from '@react-navigation/native';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';
import {useMySkillz, useUpdateSkillz, useDeleteSkillz} from '../../hooks/useSkillz';
import {Service, skillzErrorMessage} from '../../api/skillzApi';
import SkillzCard, {SkeletonSkillzCard} from '../../components/skillz/SkillzCard';

export default function MySkillzScreen() {
  const navigation = useNavigation<any>();
  const {data: services = [], isLoading, isError, refetch} = useMySkillz();
  const updateMutation = useUpdateSkillz();
  const deleteMutation = useDeleteSkillz();

  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Service | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const activeCount = services.filter(s => s.status === 'active').length;
  const totalViews = services.reduce((sum, s) => sum + (s.views || 0), 0);

  const busyId =
    (updateMutation.isPending && updateMutation.variables?.id) ||
    (deleteMutation.isPending && deleteMutation.variables) ||
    null;

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const toggleStatus = (service: Service) => {
    setError('');
    updateMutation.mutate(
      {id: service._id, input: {status: service.status === 'active' ? 'paused' : 'active'}},
      {onError: err => setError(skillzErrorMessage(err, 'Could not update this Skillz'))},
    );
  };

  const doDelete = () => {
    if (!confirmDelete) return;
    setError('');
    deleteMutation.mutate(confirmDelete._id, {
      onSuccess: () => setConfirmDelete(null),
      onError: err => {
        setConfirmDelete(null);
        setError(skillzErrorMessage(err, 'Could not delete this Skillz'));
      },
    });
  };

  const renderActions = (service: Service) => {
    const busy = busyId === service._id;
    const paused = service.status === 'paused';
    return (
      <>
        <TouchableOpacity
          style={styles.smallBtn}
          disabled={busy}
          hitSlop={7}
          onPress={() => navigation.navigate('SkillzForm', {id: service._id})}>
          <Icon name="edit-2" size={14} color={Colors.accentNavy} />
          <Text style={styles.smallBtnText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.smallBtn}
          disabled={busy}
          hitSlop={7}
          onPress={() => toggleStatus(service)}>
          {busy && updateMutation.isPending ? (
            <ActivityIndicator size="small" color={Colors.accentNavy} />
          ) : (
            <Icon name={paused ? 'play' : 'pause'} size={14} color={Colors.accentNavy} />
          )}
          <Text style={styles.smallBtnText}>{paused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.smallBtn, styles.deleteBtn]}
          disabled={busy}
          hitSlop={7}
          onPress={() => setConfirmDelete(service)}>
          <Icon name="trash-2" size={14} color={Colors.error} />
          <Text style={[styles.smallBtnText, {color: Colors.error}]}>Delete</Text>
        </TouchableOpacity>
      </>
    );
  };

  const header = (
    <View>
      <Text style={styles.title}>My Skillz</Text>
      <Text style={styles.subtitle}>
        {services.length} Skillz · {activeCount} active · {totalViews} total views
      </Text>
      <View style={styles.headerActions}>
        <TouchableOpacity style={styles.outlineBtn} onPress={() => navigation.navigate('Skillz')}>
          <Icon name="search" size={16} color={Colors.accentNavy} />
          <Text style={styles.outlineBtnText}>Browse Skillz</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.accentBtn} onPress={() => navigation.navigate('SkillzForm')}>
          <Icon name="plus" size={16} color={Colors.white} />
          <Text style={styles.accentBtnText}>Post a Skillz</Text>
        </TouchableOpacity>
      </View>

      {!!error && (
        <View style={styles.errorBanner}>
          <Icon name="alert-circle" size={16} color="#B91C1C" />
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      )}

      {isLoading && [1, 2].map(i => <SkeletonSkillzCard key={i} />)}
      {isError && !isLoading && (
        <Text style={styles.errorText}>Could not load your Skillz. Pull down to refresh.</Text>
      )}
    </View>
  );

  const empty =
    isLoading || isError ? null : (
      <View style={styles.empty}>
        <Icon name="zap" size={44} color={Colors.textMuted} />
        <Text style={styles.emptyTitle}>You haven't posted a Skillz yet</Text>
        <Text style={styles.emptySub}>
          Tell buyers what you do and what it costs — per hour, per day or per project. It's free.
        </Text>
        <TouchableOpacity
          style={[styles.accentBtn, {flex: 0, paddingHorizontal: 20, marginTop: Spacing.base}]}
          onPress={() => navigation.navigate('SkillzForm')}>
          <Icon name="plus" size={16} color={Colors.white} />
          <Text style={styles.accentBtnText}>Post your first Skillz</Text>
        </TouchableOpacity>
      </View>
    );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon name="arrow-left" size={20} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Skillz</Text>
      </View>

      <FlatList
        data={isLoading ? [] : services}
        keyExtractor={s => s._id}
        renderItem={({item}) => (
          <SkillzCard
            service={item}
            onPress={() => navigation.navigate('SkillzDetail', {id: item._id})}
            ownerActions={renderActions(item)}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accentNavy} />
        }
      />

      {/* Delete confirmation */}
      <Modal
        visible={!!confirmDelete}
        transparent
        animationType="fade"
        onRequestClose={() => !deleteMutation.isPending && setConfirmDelete(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !deleteMutation.isPending && setConfirmDelete(null)}>
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete this Skillz?</Text>
            <Text style={styles.modalBody}>
              “{confirmDelete?.title}” will be removed from the marketplace. This can't be undone.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.outlineBtn}
                disabled={deleteMutation.isPending}
                onPress={() => setConfirmDelete(null)}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.accentBtn, {backgroundColor: '#DC2626'}]}
                disabled={deleteMutation.isPending}
                onPress={doDelete}>
                <Text style={styles.accentBtnText}>
                  {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.primaryLight},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
    ...Shadows.sm,
  },
  backBtn: {padding: 6},
  headerTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginLeft: Spacing.md,
  },
  listContent: {padding: Spacing.base, paddingBottom: Spacing['2xl']},

  title: {fontFamily: Fonts.family, fontSize: Typography['2xl'], fontWeight: Typography.bold, color: Colors.accentNavy},
  subtitle: {fontFamily: Fonts.family, fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4},
  headerActions: {flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.base, marginBottom: Spacing.base},
  outlineBtn: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.accentNavy,
    backgroundColor: Colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  outlineBtnText: {fontFamily: Fonts.family, color: Colors.accentNavy, fontWeight: Typography.semibold, fontSize: Typography.sm},
  accentBtn: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  accentBtnText: {fontFamily: Fonts.family, color: Colors.white, fontWeight: Typography.semibold, fontSize: Typography.sm},

  errorBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.base,
  },
  errorBannerText: {fontFamily: Fonts.family, flex: 1, color: '#B91C1C', fontSize: Typography.sm},
  errorText: {fontFamily: Fonts.family, color: Colors.error, fontSize: Typography.sm, paddingVertical: Spacing.lg},

  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.gray300,
  },
  deleteBtn: {marginLeft: 'auto', borderColor: '#FECACA'},
  smallBtnText: {fontFamily: Fonts.family, fontSize: Typography.xs, fontWeight: Typography.semibold, color: Colors.accentNavy},

  empty: {alignItems: 'center', paddingVertical: 40, paddingHorizontal: Spacing.base},
  emptyTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: Spacing.md,
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 19,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {backgroundColor: Colors.white, borderRadius: BorderRadius.md, padding: Spacing.lg},
  modalTitle: {fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text},
  modalBody: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    lineHeight: 20,
  },
  modalActions: {flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg},
});
