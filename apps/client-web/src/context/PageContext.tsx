import React, { createContext, useContext, useState, useRef, useCallback } from 'react';
import { PageContextSnapshot } from '../types/agentContext';

interface PageContextValue {
  context: PageContextSnapshot;
  updateContext: (updater: (prev: PageContextSnapshot) => PageContextSnapshot) => void;
  setPartialContext: (partial: Partial<PageContextSnapshot>) => void;
  updateFormState: (fields: Record<string, any>) => void;
  registerAction: (actionId: string, handler: (payload?: any) => Promise<any> | any) => () => void;
  executeAction: (actionId: string, payload?: any) => Promise<any>;
  hasAction: (actionId: string) => boolean;
  highlightFields: (fieldKeys: string[]) => void;
  clearHighlights: () => void;
  isCopilotOpen: boolean;
  setIsCopilotOpen: (open: boolean) => void;
  toggleCopilot: () => void;
}

const defaultContext: PageContextSnapshot = {
  currentView: 'kiosk',
  viewTitle: 'Client Home Kiosk',
  activeModal: null,
  activeRole: 'client',
  activeUser: {
    name: 'Eleanor M. Jenkins',
    email: 'eleanor.jenkins@patient.wi.gov',
    role: 'Client / Recipient',
    agency: 'Lakeshore Health Services LLC',
  },
  patient: {
    id: 'PT_98402',
    name: 'Eleanor M. Jenkins',
    dob: '03/15/1948',
    medicaidId: 'WI9840218843',
    payer: 'Wisconsin ForwardHealth Title XIX',
    conditions: ['Osteoarthritis (M19.90)', 'Type 2 Diabetes (E11.9)', 'Stage 2 Sacral Ulcer (L89.152)'],
    carePlanHours: 28.5,
    dnrStatus: true,
    activeAlerts: [
      'Wis. DHS 105.17 60-Day RN Supervisory Visit due in 4 days',
      'Stage 2 Sacral Pressure Ulcer weekly RN reassessment required',
    ],
    currentVitals: {
      bp: '126/80',
      hr: 74,
      spo2: 98,
      glucose: 118,
    },
  },
  activeTab: 'overview',
  formState: {},
  visibleAlerts: [
    'Wis. DHS 105.17 60-Day RN Supervisory Visit due in 4 days',
    'Stage 2 Sacral Pressure Ulcer weekly RN reassessment required',
  ],
  suggestedActions: [],
  lastAutofilledFields: [],
};

const PageContext = createContext<PageContextValue | undefined>(undefined);

export const PageContextProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [context, setContextState] = useState<PageContextSnapshot>(defaultContext);
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(false);
  const actionRegistryRef = useRef<Map<string, (payload?: any) => Promise<any> | any>>(new Map());

  const updateContext = useCallback((updater: (prev: PageContextSnapshot) => PageContextSnapshot) => {
    setContextState((prev) => updater(prev));
  }, []);

  const setPartialContext = useCallback((partial: Partial<PageContextSnapshot>) => {
    setContextState((prev) => ({
      ...prev,
      ...partial,
      formState: partial.formState ? { ...prev.formState, ...partial.formState } : prev.formState,
    }));
  }, []);

  const updateFormState = useCallback((fields: Record<string, any>) => {
    setContextState((prev) => ({
      ...prev,
      formState: {
        ...prev.formState,
        ...fields,
      },
    }));
  }, []);

  const registerAction = useCallback((actionId: string, handler: (payload?: any) => Promise<any> | any) => {
    actionRegistryRef.current.set(actionId, handler);
    return () => {
      actionRegistryRef.current.delete(actionId);
    };
  }, []);

  const hasAction = useCallback((actionId: string) => {
    return actionRegistryRef.current.has(actionId);
  }, []);

  const executeAction = useCallback(async (actionId: string, payload?: any) => {
    const handler = actionRegistryRef.current.get(actionId);
    if (!handler) {
      console.warn(`[NurseRachel Agent] Action '${actionId}' not registered on current page.`);
      return { success: false, error: `Action '${actionId}' not available on current screen.` };
    }
    try {
      const result = await handler(payload);
      return { success: true, result };
    } catch (err: any) {
      console.error(`[NurseRachel Agent] Failed executing '${actionId}':`, err);
      return { success: false, error: err?.message || 'Action failed' };
    }
  }, []);

  const highlightFields = useCallback((fieldKeys: string[]) => {
    setContextState((prev) => ({
      ...prev,
      lastAutofilledFields: fieldKeys,
    }));
    // Auto-clear highlight after 6 seconds
    setTimeout(() => {
      setContextState((prev) => ({
        ...prev,
        lastAutofilledFields: prev.lastAutofilledFields.filter((k) => !fieldKeys.includes(k)),
      }));
    }, 6000);
  }, []);

  const clearHighlights = useCallback(() => {
    setContextState((prev) => ({
      ...prev,
      lastAutofilledFields: [],
    }));
  }, []);

  const toggleCopilot = useCallback(() => {
    setIsCopilotOpen((prev) => !prev);
  }, []);

  return (
    <PageContext.Provider
      value={{
        context,
        updateContext,
        setPartialContext,
        updateFormState,
        registerAction,
        executeAction,
        hasAction,
        highlightFields,
        clearHighlights,
        isCopilotOpen,
        setIsCopilotOpen,
        toggleCopilot,
      }}
    >
      {children}
    </PageContext.Provider>
  );
};

export const usePageContext = (): PageContextValue => {
  const ctx = useContext(PageContext);
  if (!ctx) {
    throw new Error('usePageContext must be used within a PageContextProvider');
  }
  return ctx;
};
