/**
 * OpenUI action dispatcher for Personal Care Agency OS.
 * Adapted from GAIA's `libs/shared/ts/src/utils/openui-actions.ts` and extended
 * with live agency mutation actions (Sandata sync, 837P scrub/submit, DQA sweep,
 * 271 eligibility verify, OIG/SAM sweep, and workspace navigation).
 */

export interface OpenUIActionEventLike {
  type: string;
  humanFriendlyMessage: string;
  params?: Record<string, unknown>;
}

export interface OpenUIActionHandlers {
  appendToInput: (message: string) => void;
  sendCommand?: (message: string) => void;
  openUrl: (url: string) => void;
  navigateView?: (view: string) => void;
  executeAgencyAction?: (
    actionName: string,
    params: Record<string, unknown>,
    humanFriendlyMessage: string,
  ) => Promise<void>;
}

const SAFE_URL_RE = /^https?:\/\//i;

export async function dispatchOpenUIAction(
  event: OpenUIActionEventLike,
  handlers: OpenUIActionHandlers,
): Promise<void> {
  const raw = event.type || "";
  const type = raw.startsWith("action:")
    ? raw.slice("action:".length)
    : raw.startsWith("submit:")
      ? raw.slice("submit:".length)
      : raw;

  if (type === "continue_conversation") {
    if (handlers.sendCommand && event.params?.autoSend === true) {
      handlers.sendCommand(event.humanFriendlyMessage);
    } else {
      handlers.appendToInput(event.humanFriendlyMessage);
    }
    return;
  }

  if (type === "open_url") {
    const url = event.params?.url;
    if (typeof url === "string" && SAFE_URL_RE.test(url)) {
      handlers.openUrl(url);
    }
    return;
  }

  if (type === "navigate_view") {
    const view = event.params?.view;
    if (typeof view === "string" && handlers.navigateView) {
      handlers.navigateView(view);
      return;
    }
  }

  if (type === "agency_action" || type.startsWith("agency:")) {
    const actionName =
      type.startsWith("agency:")
        ? type.slice("agency:".length)
        : String(event.params?.action ?? "");
    if (actionName && handlers.executeAgencyAction) {
      await handlers.executeAgencyAction(
        actionName,
        event.params ?? {},
        event.humanFriendlyMessage,
      );
      return;
    }
  }

  if (type === "cancel") {
    return;
  }

  handlers.appendToInput(event.humanFriendlyMessage);
}
