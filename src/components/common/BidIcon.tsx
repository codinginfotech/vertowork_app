import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import CommunityIcon from 'react-native-vector-icons/MaterialCommunityIcons';

type Props = { size?: number; color?: string; style?: StyleProp<TextStyle> };

/** Coins, for bids and bits. Feather, the app's icon set, has none. */
export default function BidIcon({ size = 16, color = '#1B365D', style }: Props) {
  return <CommunityIcon name="circle-multiple-outline" size={size} color={color} style={style} />;
}
