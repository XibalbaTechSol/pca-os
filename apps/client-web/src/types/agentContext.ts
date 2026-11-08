export type ActiveViewType =
  | 'kiosk'
  | 'agency_admin'
  | 'ehr'
  | 'crm'
  | 'unified_hub'
  | 'telehealth'
  | 'pdf_esign'
  | 'camera_scanner'
  | 'regulatory_rag'
  | 'auth';

export interface ContextualPatient {
  id: string;
  name: string;
  dob: string;
  medicaidId: string;
  payer: string;
  conditions: string[];
  carePlanHours: number;
  dnrStatus?: boolean;
  activeAlerts?: string[];
  currentVitals?: {
    bp?: string;
    hr?: number;
    spo2?: number;
    glucose?: number;
  };
}

export interface SuggestedCopilotAction {
  id: string;
  label: string;
  description: string;
  category: 'autofill' | 'clinical' | 'workflow' | 'regulatory';
  icon?: string;
  badge?: string;
  payload?: any;
}

export interface PageContextSnapshot {
  currentView: ActiveViewType;
  viewTitle: string;
  activeModal: string | null;
  activeRole: 'agency_admin' | 'client' | 'pcw';
  activeUser: {
    name: string;
    email: string;
    role: string;
    agency: string;
  };
  patient?: ContextualPatient;
  activeTab?: string;
  formState: Record<string, any>;
  visibleAlerts: string[];
  suggestedActions: SuggestedCopilotAction[];
  lastAutofilledFields: string[];
}

export interface CopilotChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  text: string;
  timestamp: string;
  statutoryCitation?: {
    code: string;
    rule: string;
  };
  actionExecuted?: {
    actionId: string;
    actionLabel: string;
    fieldsAffected: string[];
    canRevert?: boolean;
    revertPayload?: any;
  };
}
