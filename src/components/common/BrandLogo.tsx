/**
 * VertoWork logo — mirrors the website's Logo.tsx: the "VW" mark followed by
 * the "Verto" (navy) + "Work" (orange) wordmark.
 */
import React from 'react';
import {View, Text, Image, StyleSheet, StyleProp, ViewStyle} from 'react-native';
import {Fonts, Colors} from '../../theme';

const LOGO = require('../../assets/images/logo.png');
// logo.png is 600x400 (3:2) with built-in padding around the mark.
const LOGO_RATIO = 1.5;

interface BrandLogoProps {
  /** Height of the mark image. */
  size?: number;
  showText?: boolean;
  /** Wordmark font size; defaults to scale with the mark. */
  textSize?: number;
  /** Use on dark backgrounds — "Verto" renders white. */
  light?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function BrandLogo({
  size = 40,
  showText = true,
  textSize,
  light = false,
  style,
}: BrandLogoProps) {
  const fontSize = textSize ?? Math.round(size * 0.55);
  return (
    <View style={[styles.row, style]}>
      <Image
        source={LOGO}
        style={{height: size, width: size * LOGO_RATIO}}
        resizeMode="contain"
        accessibilityLabel="VertoWork"
      />
      {showText && (
        <Text style={[styles.wordmark, {fontSize}]}>
          <Text style={{color: light ? Colors.white : Colors.accentNavy}}>Verto</Text>
          <Text style={{color: Colors.accent}}>Work</Text>
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center'},
  wordmark: {
    fontFamily: Fonts.family,
    fontWeight: '700',
    letterSpacing: -0.3,
    // The mark's padding already provides most of the gap.
    marginLeft: -4,
  },
});
