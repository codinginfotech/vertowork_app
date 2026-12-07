/**
 * Shared layout helpers for the client screens.
 *
 * - `centeredContent`: put on a ScrollView's contentContainerStyle (or a page
 *   wrapper) so main content is capped at MAX_CONTENT_WIDTH and centred on
 *   tablets / wide windows; it is a no-op on phones.
 * - `useResponsiveLayout()`: live window size (re-renders on rotation /
 *   split-screen) plus a column count for card grids.
 */
import {useWindowDimensions, type ViewStyle} from 'react-native';

export const MAX_CONTENT_WIDTH = 720;
export const WIDE_BREAKPOINT = 600;

export const centeredContent: ViewStyle = {
  width: '100%',
  maxWidth: MAX_CONTENT_WIDTH,
  alignSelf: 'center',
};

export function useResponsiveLayout() {
  const {width, height} = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const isNarrow = width < 360;
  const contentWidth = Math.min(width, MAX_CONTENT_WIDTH);
  /** Columns that fit cards of at least `minCardWidth` in the content area. */
  const columns = (minCardWidth = 300, horizontalPadding = 32) =>
    Math.max(1, Math.floor((contentWidth - horizontalPadding) / minCardWidth));
  return {width, height, isWide, isNarrow, contentWidth, columns};
}
