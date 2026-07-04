"use client";

import { useCallback, useRef, type RefCallback } from "react";
import L from "leaflet";

type LeafletContainedElement = HTMLElement & {
  _leaflet_disable_click?: boolean;
};

const CLICK_EVENTS = "mousedown touchstart dblclick contextmenu";
const SCROLL_EVENTS = "wheel";
const TOUCH_AND_POINTER_EVENTS = "touchmove touchend touchcancel pointerdown pointermove pointerup";

export function useLeafletInteractionContainment<T extends HTMLElement>(): RefCallback<T> {
  const currentElementRef = useRef<T | null>(null);

  return useCallback((node) => {
    if (currentElementRef.current === node) return;

    if (currentElementRef.current) {
      removeInteractionContainment(currentElementRef.current);
    }

    if (node) {
      containInteraction(node);
    }

    currentElementRef.current = node;
  }, []);
}

function containInteraction(element: HTMLElement) {
  L.DomEvent.disableScrollPropagation(element);
  L.DomEvent.disableClickPropagation(element);
  L.DomEvent.on(element, TOUCH_AND_POINTER_EVENTS, L.DomEvent.stopPropagation);
}

function removeInteractionContainment(element: HTMLElement) {
  L.DomEvent.off(element, SCROLL_EVENTS, L.DomEvent.stopPropagation);
  L.DomEvent.off(element, CLICK_EVENTS, L.DomEvent.stopPropagation);
  L.DomEvent.off(element, TOUCH_AND_POINTER_EVENTS, L.DomEvent.stopPropagation);
  delete (element as LeafletContainedElement)._leaflet_disable_click;
}
