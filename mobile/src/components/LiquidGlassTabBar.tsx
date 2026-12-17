import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { platformShadow } from '../theme/tokens';

const BAR_HEIGHT = 64;
const INNER_PADDING_X = 6;
const ORB_HEIGHT = 50;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Apple iOS 26 / macOS Liquid Glass floating bottom tab bar (used on iOS & Web;
 * Android uses the clean docked system-style tab bar).
 */
export function LiquidGlassTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  const routes = state.routes;
  const routeCount = Math.max(routes.length, 1);

  const [barWidth, setBarWidth] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [isInteracting, setIsInteracting] = useState(false);

  const innerWidth = Math.max(0, barWidth - INNER_PADDING_X * 2);
  const tabWidth = innerWidth > 0 ? innerWidth / routeCount : 0;

  const orbX = useRef(new Animated.Value(0)).current;
  const orbOpacity = useRef(new Animated.Value(0)).current;
  const orbScaleY = useRef(new Animated.Value(0.92)).current;
  const orbScaleX = useRef(new Animated.Value(0.92)).current;

  const prevIndexRef = useRef(state.index);
  const tabWidthRef = useRef(tabWidth);
  tabWidthRef.current = tabWidth;
  const activeIndexRef = useRef(state.index);
  activeIndexRef.current = state.index;
  const hoverIndexRef = useRef<number | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDraggingRef = useRef(false);
  const grantLocXRef = useRef(0);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealOrb = useCallback(
    (boostX = 1.1, boostY = 1.1) => {
      clearHideTimer();
      setIsInteracting(true);
      Animated.parallel([
        Animated.timing(orbOpacity, {
          toValue: 1,
          duration: 110,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(orbScaleX, {
          toValue: boostX,
          tension: 340,
          friction: 22,
          useNativeDriver: true,
        }),
        Animated.spring(orbScaleY, {
          toValue: boostY,
          tension: 340,
          friction: 22,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [clearHideTimer, orbOpacity, orbScaleX, orbScaleY]
  );

  const scheduleHideOrb = useCallback(
    (delayMs = 220) => {
      clearHideTimer();
      hideTimerRef.current = setTimeout(() => {
        setIsInteracting(false);
        Animated.parallel([
          Animated.timing(orbOpacity, {
            toValue: 0,
            duration: 220,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(orbScaleX, {
            toValue: 0.92,
            duration: 200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(orbScaleY, {
            toValue: 0.92,
            duration: 200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]).start();
      }, delayMs);
    },
    [clearHideTimer, orbOpacity, orbScaleX, orbScaleY]
  );

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  useEffect(() => {
    if (tabWidth <= 0) return;

    const targetX = state.index * tabWidth;
    const prevIdx = prevIndexRef.current;

    if (prevIdx !== state.index && !isDraggingRef.current) {
      const distance = Math.abs(state.index - prevIdx);
      const stretchFactor = Math.min(1.22, 1.08 + distance * 0.04);
      prevIndexRef.current = state.index;

      clearHideTimer();
      setIsInteracting(true);
      orbOpacity.setValue(1);

      Animated.parallel([
        Animated.spring(orbX, {
          toValue: targetX,
          tension: 220,
          friction: 20,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(orbScaleX, {
            toValue: stretchFactor,
            duration: 100,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(orbScaleX, {
            toValue: 1.04,
            tension: 260,
            friction: 18,
            useNativeDriver: true,
          }),
        ]),
        Animated.spring(orbScaleY, {
          toValue: 1.06,
          tension: 260,
          friction: 18,
          useNativeDriver: true,
        }),
      ]).start();

      scheduleHideOrb(240);
    } else if (!isDraggingRef.current) {
      orbX.setValue(targetX);
    }
  }, [
    state.index,
    tabWidth,
    clearHideTimer,
    orbX,
    orbOpacity,
    orbScaleX,
    orbScaleY,
    scheduleHideOrb,
  ]);

  const indexFromLocationX = useCallback(
    (locX: number): number => {
      const w = tabWidthRef.current;
      if (w <= 0) return activeIndexRef.current;
      const adjusted = locX - INNER_PADDING_X;
      return clamp(Math.floor(adjusted / w), 0, routeCount - 1);
    },
    [routeCount]
  );

  const commitTabSelection = useCallback(
    (targetIdx: number) => {
      const route = routes[targetIdx];
      if (!route) return;

      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (targetIdx !== activeIndexRef.current && !event.defaultPrevented) {
        navigation.navigate(route.name, route.params);
      }
    },
    [navigation, routes]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,

        onPanResponderGrant: (evt) => {
          const w = tabWidthRef.current;
          if (w <= 0) return;

          isDraggingRef.current = true;
          const locX = evt.nativeEvent.locationX;
          grantLocXRef.current = locX;

          const idx = indexFromLocationX(locX);
          const distance = Math.abs(idx - activeIndexRef.current);
          hoverIndexRef.current = idx;
          setHoveredIndex(idx);

          if (Platform.OS !== 'web') {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }

          Animated.spring(orbX, {
            toValue: idx * w,
            tension: 260,
            friction: 21,
            useNativeDriver: true,
          }).start();

          revealOrb(
            distance > 0 ? Math.min(1.22, 1.1 + distance * 0.03) : 1.1,
            1.1
          );
        },

        onPanResponderMove: (_evt, gestureState) => {
          const w = tabWidthRef.current;
          if (w <= 0) return;

          const locX = grantLocXRef.current + gestureState.dx;
          const centeredX = clamp(
            locX - INNER_PADDING_X - w / 2,
            0,
            Math.max(0, (routeCount - 1) * w)
          );
          orbX.setValue(centeredX);

          const vx = Math.abs(gestureState.vx);
          const velocityStretch = clamp(1.1 + vx * 0.12, 1.1, 1.24);
          orbScaleX.setValue(velocityStretch);
          orbScaleY.setValue(clamp(1.1 - vx * 0.03, 1.02, 1.1));

          const idx = indexFromLocationX(locX);
          if (hoverIndexRef.current !== idx) {
            hoverIndexRef.current = idx;
            setHoveredIndex(idx);
            if (Platform.OS !== 'web') {
              void Haptics.selectionAsync();
            }
          }
        },

        onPanResponderRelease: (_evt, gestureState) => {
          const w = tabWidthRef.current;
          const locX = grantLocXRef.current + gestureState.dx;
          const targetIdx =
            w > 0 ? indexFromLocationX(locX) : activeIndexRef.current;
          const wasChanged = targetIdx !== activeIndexRef.current;

          isDraggingRef.current = false;
          hoverIndexRef.current = null;
          setHoveredIndex(null);

          if (w > 0) {
            prevIndexRef.current = targetIdx;
            Animated.parallel([
              Animated.spring(orbX, {
                toValue: targetIdx * w,
                tension: 240,
                friction: 20,
                useNativeDriver: true,
              }),
              Animated.spring(orbScaleX, {
                toValue: 1.04,
                tension: 280,
                friction: 18,
                useNativeDriver: true,
              }),
              Animated.spring(orbScaleY, {
                toValue: 1.04,
                tension: 280,
                friction: 18,
                useNativeDriver: true,
              }),
            ]).start();
          }

          commitTabSelection(targetIdx);
          scheduleHideOrb(wasChanged ? 240 : 160);
        },

        onPanResponderTerminate: () => {
          const w = tabWidthRef.current;
          isDraggingRef.current = false;
          hoverIndexRef.current = null;
          setHoveredIndex(null);

          if (w > 0) {
            Animated.spring(orbX, {
              toValue: activeIndexRef.current * w,
              tension: 240,
              friction: 20,
              useNativeDriver: true,
            }).start();
          }
          scheduleHideOrb(150);
        },
      }),
    [
      commitTabSelection,
      indexFromLocationX,
      orbScaleX,
      orbScaleY,
      orbX,
      revealOrb,
      routeCount,
      scheduleHideOrb,
    ]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (nextWidth > 0 && nextWidth !== barWidth) {
      setBarWidth(nextWidth);
    }
  };

  const bottomOffset = Math.max(insets.bottom, 14);
  const useNativeIosGlass =
    Platform.OS === 'ios' && isLiquidGlassAvailable();

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
        },
      ]}
    >
      <View
        onLayout={handleLayout}
        {...panResponder.panHandlers}
        style={[styles.barOuter, platformShadow(2, isDark)]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.backdropClip,
            {
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.14)'
                : 'rgba(255, 255, 255, 0.78)',
            },
          ]}
        >
          {useNativeIosGlass ? (
            <GlassView
              glassEffectStyle="regular"
              colorScheme={isDark ? 'dark' : 'light'}
              isInteractive
              style={StyleSheet.absoluteFill}
            />
          ) : Platform.OS === 'web' ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: isDark
                    ? 'rgba(28, 30, 36, 0.72)'
                    : 'rgba(249, 249, 252, 0.76)',
                  backdropFilter: 'blur(24px) saturate(180%)',
                } as any,
              ]}
            />
          ) : (
            <>
              <BlurView
                intensity={72}
                tint={
                  isDark
                    ? 'systemChromeMaterialDark'
                    : 'systemChromeMaterialLight'
                }
                style={StyleSheet.absoluteFill}
              />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: isDark
                      ? 'rgba(26, 28, 34, 0.52)'
                      : 'rgba(255, 255, 255, 0.58)',
                  },
                ]}
              />
            </>
          )}
        </View>

        {tabWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.orbContainer,
              {
                width: tabWidth,
                opacity: orbOpacity,
                transform: [
                  { translateX: orbX },
                  { scaleX: orbScaleX },
                  { scaleY: orbScaleY },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.orbLens,
                {
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.22)'
                    : 'rgba(255, 255, 255, 0.85)',
                },
              ]}
            >
              {useNativeIosGlass ? (
                <GlassView
                  glassEffectStyle="clear"
                  colorScheme={isDark ? 'dark' : 'light'}
                  isInteractive
                  style={StyleSheet.absoluteFill}
                />
              ) : Platform.OS === 'web' ? (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.14)'
                        : 'rgba(255, 255, 255, 0.65)',
                      backdropFilter: 'blur(18px) saturate(200%)',
                    } as any,
                  ]}
                />
              ) : (
                <>
                  <BlurView
                    intensity={52}
                    tint={
                      isDark
                        ? 'systemChromeMaterialDark'
                        : 'systemChromeMaterialLight'
                    }
                    style={StyleSheet.absoluteFill}
                  />
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.13)'
                          : 'rgba(255, 255, 255, 0.64)',
                      },
                    ]}
                  />
                </>
              )}
            </View>
          </Animated.View>
        ) : null}

        <View style={styles.tabsRow} pointerEvents="none">
          {routes.map((route, index) => {
            const { options } = descriptors[route.key]!;
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;

            const isFocused = state.index === index;
            const isHovered = hoveredIndex === index;
            const highlighted =
              isInteracting && hoveredIndex !== null ? isHovered : isFocused;
            const tintColor = highlighted ? colors.primary : colors.textSecondary;

            return (
              <View
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
                style={styles.tabCell}
              >
                {options.tabBarIcon
                  ? options.tabBarIcon({
                      focused: highlighted,
                      color: tintColor,
                      size: 22,
                    })
                  : null}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color: tintColor,
                      fontWeight: highlighted ? '600' : '500',
                    },
                  ]}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'stretch',
    zIndex: 40,
  },
  barOuter: {
    height: BAR_HEIGHT,
    borderRadius: 999,
    paddingHorizontal: INNER_PADDING_X,
    justifyContent: 'center',
    overflow: 'visible',
  },
  backdropClip: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
  },
  orbContainer: {
    position: 'absolute',
    left: INNER_PADDING_X,
    top: (BAR_HEIGHT - ORB_HEIGHT) / 2,
    height: ORB_HEIGHT,
    zIndex: 1,
  },
  orbLens: {
    flex: 1,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  tabCell: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: -0.1,
  },
});
