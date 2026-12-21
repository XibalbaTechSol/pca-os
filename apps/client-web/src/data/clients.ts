/**
 * UI-facing client record shape plus the explicit offline fallback roster.
 *
 * Live data comes from the clinical-core API through
 * `services/clinicalApi.ts` and `hooks/useClinicalClients.ts`. The records
 * below are ONLY used when neither the API nor a cached snapshot of it is
 * available; the UI labels that state as OFFLINE so it is never mistaken for
 * live clinical data.
 */

export interface ClientRecord {
  id: string;
  subjectCode: string;
  name: string;
  shortName: string;
  dob: string;
  medicaidId: string;
  payer: string;
  paWeeklyCap: number;
  paHoursLogged: number;
  supervisoryDays: number;
  supervisoryStatus: 'COMPLIANT' | 'DUE_SOON' | 'OVERDUE_AUDIT_RISK';
  primaryIcd10: string;
  conditions: string[];
  inquiry: string;
  supervisingRN: string;
  assignedPCW: string;
  dnrStatus: boolean;
  activeAlerts: string[];
  vitals: {
    bp: string;
    hr: number;
    spo2: number;
    glucose?: number;
  };
  nextVisit: string;
}

/** Client scope used by the client/family role when the roster is offline. */
export const CLIENT_FAMILY_LOCKED_ID = 'WI_LTC_9901';

/**
 * Labelled offline fallback. Never presented as live: the header shows an
 * OFFLINE badge whenever these are in use.
 */
export const OFFLINE_FALLBACK_CLIENTS: ClientRecord[] = [
  {
    id: 'WI_LTC_9901',
    subjectCode: 'SUBJECT_WI_LTC_9901',
    name: 'Eleanor M. Jenkins',
    shortName: 'Eleanor',
    dob: '03/15/1948',
    medicaidId: 'WI9840218843',
    payer: 'Wisconsin ForwardHealth Title XIX',
    paWeeklyCap: 28.5,
    paHoursLogged: 14.0,
    supervisoryDays: 28,
    supervisoryStatus: 'COMPLIANT',
    primaryIcd10: 'M19.90 (Osteoarthritis)',
    conditions: [
      'Osteoarthritis (M19.90)',
      'Type 2 Diabetes (E11.9)',
      'Stage 2 Sacral Ulcer (L89.152)',
    ],
    inquiry:
      "How was Eleanor's transfer out of bed this morning? Any knee stiffness or ambulation discomfort?",
    supervisingRN: 'Sarah Miller, RN (#4401)',
    assignedPCW: 'Brenda Clark, PCW',
    dnrStatus: true,
    activeAlerts: [
      'Stage 2 Sacral Pressure Ulcer weekly RN skin reassessment on file',
    ],
    vitals: {
      bp: '126/80',
      hr: 74,
      spo2: 98,
      glucose: 118,
    },
    nextVisit: 'Today · 8:00 AM – 12:00 PM (Brenda Clark, PCW)',
  },
  {
    id: 'WI_LTC_9902',
    subjectCode: 'SUBJECT_WI_LTC_9902',
    name: 'Arthur Kowalski',
    shortName: 'Arthur',
    dob: '08/20/1955',
    medicaidId: 'WI4490112940',
    payer: 'Wisconsin ForwardHealth Title XIX',
    paWeeklyCap: 35.0,
    paHoursLogged: 28.0,
    supervisoryDays: 54,
    supervisoryStatus: 'DUE_SOON',
    primaryIcd10: "G20.A1 (Parkinson's Disease)",
    conditions: ["Parkinson's Disease (G20.A1)", 'Essential Hypertension (I10)'],
    inquiry:
      "How was Arthur's gait stability during morning transfers? Any tremor increase or balance hesitancy?",
    supervisingRN: 'Sarah Miller, RN (#4401)',
    assignedPCW: 'Brenda Clark, PCW',
    dnrStatus: false,
    activeAlerts: [
      'Wis. DHS 105.17 60-Day RN Supervisory Visit due in 6 days',
    ],
    vitals: {
      bp: '134/84',
      hr: 78,
      spo2: 97,
    },
    nextVisit: 'Today · 1:00 PM – 4:00 PM (Brenda Clark, PCW)',
  },
  {
    id: 'WI_LTC_9903',
    subjectCode: 'SUBJECT_WI_LTC_9903',
    name: 'Dorothy Zimmerman',
    shortName: 'Dorothy',
    dob: '11/04/1942',
    medicaidId: 'WI4490123899',
    payer: 'Wisconsin ForwardHealth Title XIX',
    paWeeklyCap: 20.0,
    paHoursLogged: 10.0,
    supervisoryDays: 63,
    supervisoryStatus: 'OVERDUE_AUDIT_RISK',
    primaryIcd10: 'I50.9 (Heart Failure)',
    conditions: [
      'Heart Failure (I50.9)',
      'Chronic Kidney Disease Stage 3 (N18.3)',
    ],
    inquiry:
      'Did Dorothy report any morning shortness of breath, ankle edema, or overnight weight gain?',
    supervisingRN: 'Sarah Miller, RN (#4401)',
    assignedPCW: 'Brenda Clark, PCW',
    dnrStatus: true,
    activeAlerts: [
      'OVERDUE: Wis. DHS 105.17 60-Day RN Supervisory Visit at Day 63 (audit risk)',
    ],
    vitals: {
      bp: '138/86',
      hr: 82,
      spo2: 95,
    },
    nextVisit: 'Tomorrow · 9:00 AM – 12:00 PM (RN Supervisory Visit Required)',
  },
];

export function getClientById(
  clientId: string,
  clients: ClientRecord[] = OFFLINE_FALLBACK_CLIENTS,
): ClientRecord {
  const roster = clients.length > 0 ? clients : OFFLINE_FALLBACK_CLIENTS;
  return roster.find((client) => client.id === clientId) ?? roster[0];
}
