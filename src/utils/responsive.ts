import {Dimensions, PixelRatio} from 'react-native';

// Read the window size on every call (not once at module load) so values stay
// correct after rotation / split-screen. Callers that bake results into a
// module-level StyleSheet still need useWindowDimensions() to re-render.
const screenWidth = () => Dimensions.get('window').width;
const screenHeight = () => Dimensions.get('window').height;

// Base dimensions (design reference — standard phone)
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

/**
 * Width-percentage based sizing
 * @param percent — 0 to 100
 */
export const wp = (percent: number): number => {
  return (screenWidth() * percent) / 100;
};

/**
 * Height-percentage based sizing
 * @param percent — 0 to 100
 */
export const hp = (percent: number): number => {
  return (screenHeight() * percent) / 100;
};

/**
 * Scale a size relative to screen width (for layout sizes)
 */
export const scale = (size: number): number => {
  return (screenWidth() / BASE_WIDTH) * size;
};

/**
 * Moderate scale — like scale but with a gentler factor for fonts
 * @param size — base size
 * @param factor — 0 = no scaling, 1 = full scaling. Default 0.5
 */
export const moderateScale = (size: number, factor = 0.5): number => {
  return size + (scale(size) - size) * factor;
};

/**
 * Vertical scale relative to screen height
 */
export const verticalScale = (size: number): number => {
  return (screenHeight() / BASE_HEIGHT) * size;
};

/**
 * Returns true if device is a tablet (width > 600)
 */
export const isTablet = (): boolean => screenWidth() >= 600;

/**
 * Returns number of columns for grid layouts based on screen width
 */
export const gridColumns = (minCardWidth = 160): number => {
  return Math.max(1, Math.floor(screenWidth() / minCardWidth));
};

export default {wp, hp, scale, moderateScale, verticalScale, isTablet, gridColumns};
