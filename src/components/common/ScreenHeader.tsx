/**
 * The one header for every pushed screen: back arrow on the left (same place,
 * size and touch area everywhere), title centred, optional actions on the
 * right. Respects the status-bar inset, so a screen can use it inside a plain
 * View or a SafeAreaView with edges={['bottom']}.
 *
 * Back: `onBack` if given (e.g. confirm before leaving a form), otherwise the
 * previous screen; with nothing to go back to it opens the home screen.
 */
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Typography } from '../../theme';

export const HEADER_HEIGHT = 56;
const SIDE = 48; // left and right slots are equal, so the title stays centred

interface Props {
  title?: string;
  subtitle?: string;
  /** Replaces the default goBack (e.g. ask before discarding a form). */
  onBack?: () => void;
  /** Hide the back arrow (only for root screens such as tab homes). */
  hideBack?: boolean;
  /** Left slot instead of the back arrow (e.g. the menu button on tab homes). */
  left?: React.ReactNode;
  /** Buttons on the right. */
  right?: React.ReactNode;
  /** Custom middle (e.g. avatar + name in a chat). Replaces title/subtitle, left-aligned. */
  center?: React.ReactNode;
  /** Set false when a parent SafeAreaView already applies the top inset. */
  applyTopInset?: boolean;
  /** Transparent header over a coloured screen (auth screens). */
  transparent?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function ScreenHeader({
  title,
  subtitle,
  onBack,
  hideBack,
  left,
  right,
  center,
  applyTopInset = true,
  transparent,
  style,
}: Props) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const goBack = () => {
    if (onBack) return onBack();
    if (navigation.canGoBack()) navigation.goBack();
  };

  return (
    <View
      style={[
        styles.container,
        transparent && styles.transparent,
        { paddingTop: applyTopInset ? insets.top : 0 },
        style,
      ]}>
      <View style={styles.row}>
        <View style={styles.side}>
          {left ??
            (hideBack ? null : (
              <TouchableOpacity
                onPress={goBack}
                style={styles.iconBtn}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                testID="header-back">
                <Icon name="arrow-left" size={22} color={Colors.accentNavy} />
              </TouchableOpacity>
            ))}
        </View>
        <View style={[styles.center, center ? styles.centerCustom : null]}>
          {center}
          {!center && title ? (
            <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {!center && subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={[styles.side, styles.sideRight]}>{right}</View>
      </View>
    </View>
  );
}

/** A square header button for the right slot, same size as the back arrow. */
export function HeaderIconButton({
  icon,
  onPress,
  label,
  color = Colors.accentNavy,
}: {
  icon: string;
  onPress: () => void;
  label: string;
  color?: string;
}) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={20} color={color} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.gray200,
  },
  transparent: { backgroundColor: 'transparent', borderBottomWidth: 0 },
  row: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  side: { minWidth: SIDE, flexDirection: 'row', alignItems: 'center' },
  sideRight: { justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  centerCustom: { alignItems: 'stretch' },
  title: { fontFamily: Fonts.family, fontSize: Typography.md, fontWeight: Typography.bold, color: Colors.text },
  subtitle: { fontFamily: Fonts.family, fontSize: Typography.xs, color: Colors.gray500, marginTop: 1 },
  iconBtn: { width: SIDE, height: SIDE, alignItems: 'center', justifyContent: 'center', borderRadius: SIDE / 2 },
});
