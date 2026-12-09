import { useEffect, useRef, useState } from "react";

function isTextEntryElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  const input = el as HTMLInputElement;
  const nonTextTypes = new Set([
    "checkbox",
    "radio",
    "button",
    "submit",
    "reset",
    "range",
    "file",
    "color",
  ]);
  return !nonTextTypes.has(input.type);
}

/**
 * Tracks whether a mobile soft keyboard is likely open on small viewports
 * so fixed bottom chrome (e.g. MobileNav) can step out of the way and leave
 * active workout weight inputs + action buttons unobstructed.
 */
export function useMobileKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const evaluate = () => {
      const isNarrowViewport = window.innerWidth < 1024;
      if (!isNarrowViewport) {
        setIsOpen(false);
        return;
      }

      const vv = window.visualViewport;
      const viewportShrunk =
        Boolean(vv) && vv!.height < window.innerHeight * 0.78;
      const hasFocusedTextInput = isTextEntryElement(document.activeElement);

      setIsOpen(hasFocusedTextInput || viewportShrunk);
    };

    const scheduleEvaluate = (delayMs = 0) => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (delayMs === 0) {
        evaluate();
      } else {
        settleTimerRef.current = window.setTimeout(evaluate, delayMs);
      }
    };

    const handleFocusIn = () => scheduleEvaluate(0);
    const handleFocusOut = () => scheduleEvaluate(90);
    const handleViewportChange = () => scheduleEvaluate(0);

    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", handleFocusOut, true);
    window.addEventListener("resize", handleViewportChange);
    window.visualViewport?.addEventListener("resize", handleViewportChange);

    evaluate();

    return () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
      }
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", handleFocusOut, true);
      window.removeEventListener("resize", handleViewportChange);
      window.visualViewport?.removeEventListener("resize", handleViewportChange);
    };
  }, []);

  return isOpen;
}
