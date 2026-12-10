import { Keyboard } from 'react-native';

type KeyboardController = Pick<
    typeof Keyboard,
    'addListener' | 'dismiss' | 'isVisible'
>;

/** 键盘打开时等到收起事件，再展示选择面板。 */
export function openAfterKeyboardDismiss(
    openPanel: () => void,
    keyboard: KeyboardController = Keyboard,
) {
    let subscription: ReturnType<typeof keyboard.addListener> | undefined;
    subscription = keyboard.addListener('keyboardDidHide', () => {
        subscription?.remove();
        openPanel();
    });

    if (!keyboard.isVisible()) {
        subscription.remove();
        openPanel();
        return;
    }

    keyboard.dismiss();
}
