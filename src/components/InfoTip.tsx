"use client";

import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

interface InfoTipProps {
  term: string;
  children?: ReactNode;
  content?: ReactNode;
  hitArea?: "default" | "compact";
}

interface TooltipPosition {
  left: number;
  top: number;
}

const GAP_PX = 8;
const VIEWPORT_MARGIN_PX = 12;
const FALLBACK_TOOLTIP_WIDTH_PX = 288;

const HIT_AREA_CLASS = {
  default: "-m-3.5 h-11 w-11",
  compact: "-m-1.5 h-7 w-7",
} as const;

export default function InfoTip({ term, children, content, hitArea = "default" }: InfoTipProps) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hoverActiveRef = useRef(false);
  const focusActiveRef = useRef(false);
  const clickPinnedRef = useRef(false);

  const [isMounted, setIsMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({ left: 0, top: 0 });

  const tooltipContent = content ?? children;

  const close = useCallback(() => {
    hoverActiveRef.current = false;
    focusActiveRef.current = false;
    clickPinnedRef.current = false;
    setIsOpen(false);
  }, []);

  const closeIfInactive = useCallback(() => {
    if (!hoverActiveRef.current && !focusActiveRef.current && !clickPinnedRef.current) {
      setIsOpen(false);
    }
  }, []);

  const updatePosition = useCallback(() => {
    const button = buttonRef.current;
    const tooltip = tooltipRef.current;
    if (!button || !tooltip || typeof window === "undefined") return;

    const buttonRect = button.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const tooltipWidth = tooltipRect.width || Math.min(FALLBACK_TOOLTIP_WIDTH_PX, window.innerWidth - VIEWPORT_MARGIN_PX * 2);
    const tooltipHeight = tooltipRect.height || 80;
    const maxLeft = window.innerWidth - tooltipWidth - VIEWPORT_MARGIN_PX;
    const centeredLeft = buttonRect.left + buttonRect.width / 2 - tooltipWidth / 2;
    const left = Math.min(Math.max(centeredLeft, VIEWPORT_MARGIN_PX), Math.max(VIEWPORT_MARGIN_PX, maxLeft));

    const belowTop = buttonRect.bottom + GAP_PX;
    const aboveTop = buttonRect.top - tooltipHeight - GAP_PX;
    const spaceBelow = window.innerHeight - buttonRect.bottom;
    const spaceAbove = buttonRect.top;
    const shouldPlaceAbove = spaceBelow < tooltipHeight + GAP_PX + VIEWPORT_MARGIN_PX && spaceAbove > spaceBelow;
    const unclampedTop = shouldPlaceAbove ? aboveTop : belowTop;
    const maxTop = window.innerHeight - tooltipHeight - VIEWPORT_MARGIN_PX;
    const top = Math.min(Math.max(unclampedTop, VIEWPORT_MARGIN_PX), Math.max(VIEWPORT_MARGIN_PX, maxTop));

    setPosition({ left, top });
  }, []);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    const frame = window.requestAnimationFrame?.(updatePosition);

    return () => {
      if (frame !== undefined) {
        window.cancelAnimationFrame?.(frame);
      }
    };
  }, [isOpen, tooltipContent, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };

    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (buttonRef.current?.contains(target) || tooltipRef.current?.contains(target)) return;

      close();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [close, isOpen, updatePosition]);

  const handleMouseEnter = () => {
    hoverActiveRef.current = true;
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    hoverActiveRef.current = false;
    closeIfInactive();
  };

  const handleFocus = () => {
    focusActiveRef.current = true;
    setIsOpen(true);
  };

  const handleBlur = () => {
    focusActiveRef.current = false;
    closeIfInactive();
  };

  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (isOpen && clickPinnedRef.current) {
      clickPinnedRef.current = false;
      closeIfInactive();
      return;
    }

    clickPinnedRef.current = true;
    setIsOpen(true);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  const tooltipStyle: CSSProperties = {
    left: position.left,
    top: position.top,
    width: "min(18rem, calc(100vw - 1.5rem))",
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`About ${term}`}
        aria-describedby={isOpen ? tooltipId : undefined}
        className={`relative inline-flex shrink-0 items-center justify-center normal-case tracking-normal text-text-muted transition-colors hover:text-civic focus-visible:text-civic ${HIT_AREA_CLASS[hitArea]}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        <span
          aria-hidden="true"
          className="flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-elevated font-mono text-[10px] font-bold leading-none"
        >
          i
        </span>
      </button>

      {isMounted && isOpen && document.body
        ? createPortal(
            <div
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              style={tooltipStyle}
              className="fixed z-[1300] border border-border bg-surface-elevated px-3 py-2 text-left text-xs font-medium leading-5 text-text-secondary"
            >
              {tooltipContent}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
