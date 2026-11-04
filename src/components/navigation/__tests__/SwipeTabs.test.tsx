import 'react-native-gesture-handler/jestSetup';
import { act, render } from '@testing-library/react-native';
import { Keyboard, Text } from 'react-native';
import { Gesture, GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { SwipeTabs } from '../SwipeTabs';

function swipe() {
  fireGestureHandler<ReturnType<typeof Gesture.Pan>>(getByGestureTestId('tabs-swipe'), [
    { state: State.BEGAN, translationX: 0, translationY: 0, velocityX: 0 },
    { state: State.ACTIVE, translationX: -40, translationY: 2, velocityX: -600 },
    { state: State.END, translationX: -110, translationY: 5, velocityX: -200 },
  ]);
}

afterEach(() => jest.restoreAllMocks());

it('navigates when the registered horizontal pan ends', () => {
  const onNavigate = jest.fn();
  render(
    <GestureHandlerRootView>
      <SwipeTabs pathname="/" onNavigate={onNavigate}>
        <Text>Accueil</Text>
      </SwipeTabs>
    </GestureHandlerRootView>
  );
  act(swipe);
  expect(onNavigate).toHaveBeenCalledWith('/(tabs)/scan');
});

it('disables swipes while the keyboard is open, and enables them again after it closes', async () => {
  const listeners: Record<string, () => void> = {};
  const addListener = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners[name] = () =>
      callback({
        duration: 0,
        easing: 'keyboard',
        endCoordinates: { height: 300, width: 360, screenX: 0, screenY: 400 },
      });
    return addListener(name, callback);
  });
  const onNavigate = jest.fn();
  render(
    <GestureHandlerRootView>
      <SwipeTabs pathname="/" onNavigate={onNavigate}>
        <Text>Accueil</Text>
      </SwipeTabs>
    </GestureHandlerRootView>
  );
  await act(async () => listeners.keyboardDidShow());
  act(swipe);
  expect(onNavigate).not.toHaveBeenCalled();
  await act(async () => listeners.keyboardDidHide());
  act(swipe);
  expect(onNavigate).toHaveBeenCalledWith('/(tabs)/scan');
});
