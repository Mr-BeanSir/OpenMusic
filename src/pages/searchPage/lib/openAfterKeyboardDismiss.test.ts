import { openAfterKeyboardDismiss } from './openAfterKeyboardDismiss';

describe('openAfterKeyboardDismiss', () => {
    it('键盘已关闭时立即打开面板并移除监听', () => {
        const listener = jest.fn();
        const remove = jest.fn();
        const openPanel = jest.fn();
        const keyboard = {
            addListener: jest.fn((_event: string, callback: () => void) => {
                listener.mockImplementation(callback);
                return { remove };
            }),
            dismiss: jest.fn(),
            isVisible: jest.fn(() => false),
        };

        openAfterKeyboardDismiss(openPanel, keyboard);

        expect(openPanel).toHaveBeenCalledTimes(1);
        expect(keyboard.dismiss).not.toHaveBeenCalled();
        expect(remove).toHaveBeenCalledTimes(1);
    });

    it('键盘打开时先收起，收到隐藏事件后再打开面板', () => {
        let onKeyboardDidHide = () => {};
        const remove = jest.fn();
        const openPanel = jest.fn();
        const keyboard = {
            addListener: jest.fn((_event: string, callback: () => void) => {
                onKeyboardDidHide = callback;
                return { remove };
            }),
            dismiss: jest.fn(),
            isVisible: jest.fn(() => true),
        };

        openAfterKeyboardDismiss(openPanel, keyboard);

        expect(keyboard.dismiss).toHaveBeenCalledTimes(1);
        expect(openPanel).not.toHaveBeenCalled();

        onKeyboardDidHide();

        expect(remove).toHaveBeenCalledTimes(1);
        expect(openPanel).toHaveBeenCalledTimes(1);
    });
});
