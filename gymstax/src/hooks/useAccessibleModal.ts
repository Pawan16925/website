import { useEffect } from 'react';

const openModalCloseStack: Array<() => void> = [];

/**
 * Adds LIFO Escape-key dismissal so nested dialogs close one layer at a time.
 */
export function useAccessibleModal(isOpen: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const closeTopModal = () => {
      onClose();
    };
    openModalCloseStack.push(closeTopModal);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const top = openModalCloseStack[openModalCloseStack.length - 1];
        if (top === closeTopModal) {
          event.stopPropagation();
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = openModalCloseStack.lastIndexOf(closeTopModal);
      if (idx !== -1) {
        openModalCloseStack.splice(idx, 1);
      }
    };
  }, [isOpen, onClose]);
}
