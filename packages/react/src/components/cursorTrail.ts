import { ViewPlugin } from "@codemirror/view";

export const cursorTrail = ViewPlugin.define((view) => {
    const trail = view.dom.ownerDocument.createElement("div");
    trail.className =
        "uidex:absolute uidex:z-[1] uidex:pointer-events-none uidex:w-px uidex:origin-left uidex:opacity-0 uidex:rounded-none uidex:motion-reduce:hidden uidex:[clip-path:polygon(0_0,100%_45%,100%_55%,0_100%)]";
    trail.dataset.vimCursorTrail = "";
    trail.setAttribute("aria-hidden", "true");
    view.dom.append(trail);

    const editorWindow = view.dom.ownerDocument.defaultView ?? window;
    const reducedMotion = editorWindow.matchMedia("(prefers-reduced-motion: reduce)");
    let previous: { head: number; x: number; y: number } | undefined;
    let animation: Animation | undefined;
    let frame = 0;

    function measure() {
        frame = 0;
        const from = previous;
        previous = undefined;
        if (reducedMotion.matches || !view.hasFocus) {
            animation?.cancel();
            return;
        }
        const head = view.state.selection.main.head;
        // Read after CodeMirror has laid out and scrolled the destination into view.
        if (!view.coordsAtPos(head)) return;
        const block = view.scrollDOM.querySelector(
            view.scrollDOM.classList.contains("cm-vimMode")
                ? ".cm-fat-cursor.cm-cursor-primary"
                : ".cm-cursor.cm-cursor-primary",
        );
        const cursor = block?.getBoundingClientRect();
        const scroller = view.scrollDOM.getBoundingClientRect();
        if (
            !block ||
            !cursor?.width ||
            !cursor.height ||
            cursor.bottom <= scroller.top ||
            cursor.top >= scroller.bottom
        ) {
            animation?.cancel();
            return;
        }
        const editor = view.dom.getBoundingClientRect();
        const x = (cursor.left + cursor.width / 2 - editor.left) / view.scaleX;
        const y = ((cursor.top + cursor.bottom) / 2 - editor.top) / view.scaleY;
        previous = { head, x, y };
        if (!from || (from.head === head && from.x === x && from.y === y)) return;
        animation?.cancel();
        if (from.head === head || Math.abs(from.head - head) <= 1) return;
        const dx = from.x - x;
        const dy = from.y - y;
        if (Math.abs(dx) < 2 * view.defaultCharacterWidth && Math.abs(dy) < 1.5 * view.defaultLineHeight) return;

        const length = Math.hypot(dx, dy);
        // Project the block onto the axis perpendicular to the jump.
        const thickness =
            ((Math.abs(dx) * cursor.height) / view.scaleY + (Math.abs(dy) * cursor.width) / view.scaleX) / length;
        const style = editorWindow.getComputedStyle(block);
        trail.style.backgroundColor = style.backgroundColor;
        trail.style.height = String(thickness) + "px";
        trail.style.left = String(x) + "px";
        trail.style.top = String(y) + "px";
        const direction = `translateY(-50%) rotate(${String(Math.atan2(dy, dx))}rad)`;
        animation = trail.animate(
            [
                { transform: `${direction} scaleX(${String(length)})`, opacity: style.opacity },
                { transform: `${direction} scaleX(0)`, opacity: 0 },
            ],
            { duration: 180, easing: "ease-out" },
        );
    }

    function schedule() {
        if (!frame) frame = editorWindow.requestAnimationFrame(measure);
    }
    schedule();
    view.scrollDOM.addEventListener("scroll", schedule);
    reducedMotion.addEventListener("change", schedule);
    return {
        update(update) {
            if (update.docChanged || update.focusChanged) {
                previous = undefined;
                animation?.cancel();
            }
            if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged) schedule();
        },
        destroy() {
            editorWindow.cancelAnimationFrame(frame);
            view.scrollDOM.removeEventListener("scroll", schedule);
            reducedMotion.removeEventListener("change", schedule);
            animation?.cancel();
            trail.remove();
        },
    };
});
