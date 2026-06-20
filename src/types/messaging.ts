export type MessageAction =
  | "START_INSPECTION"
  | "STOP_INSPECTION"
  | "GET_TECH_STACK"
  | "TRIGGER_DOM_SCRAPE"
  | "TOGGLE_ELEMENT_HIGHLIGHT"
  | "DOM_SCRAPE_RESULT"
  | "ELEMENT_HOVERED"
  | "ELEMENT_SELECTED"
  | "STATE_UPDATED";


export interface MessagePayloads {
  START_INSPECTION: { type: "colors" | "fonts" | "layout" };
  STOP_INSPECTION: undefined;
  GET_TECH_STACK: { forceRefresh?: boolean };
  TRIGGER_DOM_SCRAPE: { options: { assets: boolean; cssVars: boolean } };
  TOGGLE_ELEMENT_HIGHLIGHT: { active: boolean };
  DOM_SCRAPE_RESULT: { rawData: any };
  ELEMENT_HOVERED: { selector: string; boundingBox: DOMRect; computedStyles: Record<string, string> };
  ELEMENT_SELECTED: { selector: string; computedStyles: Record<string, string>; htmlCode: string };
  STATE_UPDATED: { activeTabId: number; data: any };
}

export interface ExtensionMessage<T extends MessageAction = MessageAction> {
  action: T;
  payload: T extends keyof MessagePayloads ? MessagePayloads[T] : any;
  senderId?: string;
}

