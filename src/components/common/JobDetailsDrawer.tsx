import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Spacing, BorderRadius, Shadows} from '../../theme';

export interface OverviewJob {
  id: string;
  title: string;
  budget: string;
  /** Raw currency code, carried through so the proposal uses the job's own currency. */
  currency?: string;
  category: string;
  description: string;
  skills: string[];
  hasApplied: boolean;
}

interface Props {
  visible: boolean;
  job: OverviewJob | null;
  onClose: () => void;
  onApply?: () => void;
  /** Hide the Apply footer for jobs already in progress (read-only view). */
  showApply?: boolean;
}

export default function JobDetailsDrawer({
  visible,
  job,
  onClose,
  onApply,
  showApply = true,
}: Props) {
  const insets = useSafeAreaInsets();
  if (!job) return null;

  const {title, budget, category, description, skills, hasApplied} = job;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent>
      <View style={styles.overlay}>
        {/* Backdrop for tapping outside */}
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />

        {/* Bottom Sheet Card */}
        <View style={styles.sheet}>
          {/* Draggable indicator handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.sheetHeader}>
            <View style={{flex: 1, minWidth: 0, paddingRight: Spacing.sm}}>
              <Text style={styles.sheetTitle} numberOfLines={1}>Project Overview</Text>
              <Text style={styles.categoryTag} numberOfLines={2}>{category}</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close">
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Scrollable Job Details */}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.body}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.bodyContent}>
            
            {/* Job Title */}
            <Text style={styles.jobTitle}>{title}</Text>

            {/* Budget Box */}
            <View style={styles.budgetBox}>
              <Text style={styles.budgetLabel}>CLIENT BUDGET</Text>
              <Text style={styles.budgetValue}>{budget}</Text>
            </View>

            {/* Project Description Section */}
            <Text style={styles.sectionTitle}>Project Description</Text>
            <Text style={styles.descriptionText}>{description}</Text>

            {/* Required Skills */}
            {skills && skills.length > 0 && (
              <View style={styles.skillsSection}>
                <Text style={styles.sectionTitle}>Required Skills</Text>
                <View style={styles.skillsRow}>
                  {skills.map((skill, index) => (
                    <View key={`${skill}-${index}`} style={styles.skillChip}>
                      <Text style={styles.skillChipText}>{skill}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={{height: showApply ? 24 : 24 + insets.bottom}} />
          </ScrollView>

          {/* Footer with Apply Action */}
          {showApply && (
            <View style={[styles.footer, {paddingBottom: Spacing.lg + insets.bottom}]}>
              <TouchableOpacity
                style={[
                  styles.applyBtn,
                  hasApplied && styles.applyBtnApplied,
                ]}
                onPress={hasApplied ? undefined : onApply}
                activeOpacity={0.85}
                disabled={hasApplied}>
                <Text style={[styles.applyBtnText, hasApplied && styles.applyBtnTextApplied]}>
                  {hasApplied ? 'Already Applied' : 'Apply Now'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(13, 27, 42, 0.5)',
  },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '82%',
    minHeight: '50%',
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: -4},
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 20,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.gray300,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  sheetTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  categoryTag: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.accentNavy,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    fontFamily: Fonts.family,
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: Typography.bold,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  jobTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    lineHeight: 28,
    marginBottom: Spacing.md,
  },
  budgetBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#C8D3E8',
  },
  budgetLabel: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: Colors.accentNavy,
    fontWeight: Typography.semibold,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  budgetValue: {
    fontFamily: Fonts.family,
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.accent,
  },
  sectionTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.xs,
    marginTop: Spacing.sm,
  },
  descriptionText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginBottom: Spacing.md,
  },
  skillsSection: {
    marginTop: Spacing.sm,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: Spacing.sm,
  },
  skillChip: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  skillChipText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#1d4ed8',
    fontWeight: Typography.semibold,
  },
  footer: {
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.gray200,
    backgroundColor: Colors.white,
  },
  applyBtn: {
    backgroundColor: Colors.accent,
    borderRadius: BorderRadius.lg,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accent,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
  },
  applyBtnApplied: {
    backgroundColor: '#dcfce7',
    shadowOpacity: 0,
    elevation: 0,
  },
  applyBtnText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.white,
  },
  applyBtnTextApplied: {
    color: '#15803d',
  },
});
