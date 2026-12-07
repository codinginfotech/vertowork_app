/**
 * VertoWork Mobile — select field + bottom-sheet option list. Stands in for the
 * website's <select> elements on the Skillz filters and form.
 */
import React, {useState} from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Pressable,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Fonts, Colors, Typography, Spacing, BorderRadius} from '../../theme';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectSheetProps {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Sheet title; defaults to `label`. */
  title?: string;
}

export default function SelectSheet({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select',
  disabled,
  title,
}: SelectSheetProps) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const selected = options.find(o => o.value === value);

  return (
    <View>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <TouchableOpacity
        style={[styles.field, disabled && {opacity: 0.5}]}
        disabled={disabled}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${label || title || 'Select'}: ${selected?.label || placeholder}`}
        onPress={() => setOpen(true)}>
        <Text style={[styles.fieldText, !selected && {color: Colors.textMuted}]} numberOfLines={1}>
          {selected?.label || placeholder}
        </Text>
        <Icon name="chevron-down" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, {paddingBottom: insets.bottom + Spacing.base}]}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle} numberOfLines={2}>{title || label || placeholder}</Text>
          <FlatList
            data={options}
            keyExtractor={o => o.value || '__empty'}
            renderItem={({item}) => {
              const active = item.value === value;
              return (
                <TouchableOpacity
                  style={[styles.option, active && styles.optionActive]}
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}>
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>
                    {item.label}
                  </Text>
                  {active && <Icon name="check" size={18} color={Colors.accentNavy} />}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginBottom: 6,
  },
  field: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldText: {fontFamily: Fonts.family, flex: 1, fontSize: Typography.sm, color: Colors.text},
  backdrop: {flex: 1, backgroundColor: Colors.overlay},
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.base,
    maxHeight: '70%',
    // Full width on phones; a centred sheet on tablets.
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.gray300,
    marginTop: 10,
    marginBottom: Spacing.md,
  },
  sheetTitle: {
    fontFamily: Fonts.family,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
    color: Colors.accentNavy,
    marginBottom: Spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  optionActive: {backgroundColor: Colors.accentNavyGlow},
  optionText: {fontFamily: Fonts.family, flex: 1, fontSize: Typography.base, color: Colors.text},
  optionTextActive: {fontWeight: Typography.semibold, color: Colors.accentNavy},
});
