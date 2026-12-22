import { onBeforeUnmount, onMounted } from 'vue';

/** Whether a key press belongs to something else: a text field, a shortcut, or an open dialog. */
function ignored(event: KeyboardEvent): boolean {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return true;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return true;
    // A Naive dialog or modal (quit confirm, verse preview) is open above the game. Closed modals
    // leave an empty container behind, so look for a shown body.
    return Boolean(document.querySelector('.n-modal-container .n-modal-body-wrapper'));
}

/** Listens to key presses on the window while the component is mounted. Return true to consume one. */
export function useGameKeys(handler: (event: KeyboardEvent) => boolean | void) {
    function onKey(event: KeyboardEvent) {
        if (ignored(event)) return;
        if (handler(event)) event.preventDefault();
    }
    onMounted(() => window.addEventListener('keydown', onKey));
    onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
}
