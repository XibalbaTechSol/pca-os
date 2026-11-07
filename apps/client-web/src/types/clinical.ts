export type ActionSpaceZone = 'GREEN' | 'YELLOW' | 'RED';

export interface VitalRecord {
  systolic: number;
  diastolic: number;
  heartRate: number;
  bloodGlucose?: number;
  spo2: number;
  timestamp: string;
}

export interface ADLItem {
  id: string;
  name: string;
  category: 'bathing' | 'dressing' | 'grooming' | 'toileting' | 'transferring' | 'eating' | 'mobility';
  completed: boolean;
  assistance: 'independent' | 'standby' | 'partial' | 'full';
  notes?: string;
}

export interface TriageEscalation {
  id: string;
  urgency: 'routine' | 'urgent' | 'immediate_emergency';
  summary: string;
  timestamp: string;
}
