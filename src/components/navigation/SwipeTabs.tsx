import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Keyboard, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { swipeTabTarget, TAB_PATHS, type TabRoute } from '../../navigation/swipeTabs';

interface Props {
  pathname: string;
  onNavigate: (route: TabRoute) => void;
  children: ReactNode;
}

export function SwipeTabs({ pathname, onNavigate, children }: Props) {
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .withTestId('tabs-swipe')
        .runOnJS(true)
        .maxPointers(1)
        .activeOffsetX([-30, 30])
        .failOffsetY([-20, 20])
        .enabled(!keyboardVisible && TAB_PATHS.some((path) => path === pathname))
        .onEnd((event, success) => {
          if (!success || keyboardVisible) return;
          const target = swipeTabTarget(pathname, event);
          if (target) onNavigate(target);
        }),
    [keyboardVisible, pathname, onNavigate]
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ flex: 1 }} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}
