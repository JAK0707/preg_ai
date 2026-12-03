import type { MonitoringSession, Patient } from '@/types'

// Patients-page fallback only. Kept separate from the shared mock API so
// these records never affect dashboards, monitoring, or other modules.
const demoPatients: Patient[] = [
  { id: 'PT-2401', name: 'Ananya Sharma', age: 29, gestationalAgeWeeks: 32, gravida: 2, para: 1, riskFlag: 'normal', lastSessionAt: '2026-11-28T09:30:00Z', assignedClinician: 'Dr. Meera Iyer', tags: ['routine follow-up', 'third trimester'] },
  { id: 'PT-2402', name: 'Priya Nair', age: 34, gestationalAgeWeeks: 28, gravida: 3, para: 2, riskFlag: 'warning', lastSessionAt: '2026-11-30T11:15:00Z', assignedClinician: 'Dr. Kavita Rao', tags: ['hypertension monitoring'] },
  { id: 'PT-2403', name: 'Fatima Sheikh', age: 26, gestationalAgeWeeks: 21, gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-25T08:45:00Z', assignedClinician: 'Dr. Meera Iyer', tags: ['first pregnancy'] },
  { id: 'PT-2404', name: 'Kavya Reddy', age: 31, gestationalAgeWeeks: 35, gravida: 2, para: 1, riskFlag: 'critical', lastSessionAt: '2026-12-01T07:50:00Z', assignedClinician: 'Dr. Asha Menon', tags: ['high-risk', 'closer monitoring'] },
  { id: 'PT-2405', name: 'Simran Kaur', age: 24, gestationalAgeWeeks: 18, gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-27T10:05:00Z', assignedClinician: 'Dr. Kavita Rao', tags: ['routine follow-up'] },
  { id: 'PT-2406', name: 'Neha Patel', age: 37, gestationalAgeWeeks: 30, gravida: 4, para: 3, riskFlag: 'warning', lastSessionAt: '2026-12-02T09:10:00Z', assignedClinician: 'Dr. Asha Menon', tags: ['advanced maternal age'] },
  { id: 'PT-2407', name: 'Divya Iyer', age: 28, gestationalAgeWeeks: 25, gravida: 2, para: 1, riskFlag: 'normal', lastSessionAt: '2026-11-22T13:20:00Z', assignedClinician: 'Dr. Meera Iyer', tags: ['routine follow-up'] },
  { id: 'PT-2408', name: 'Zoya Khan', age: 33, gestationalAgeWeeks: 37, gravida: 2, para: 1, riskFlag: 'warning', lastSessionAt: '2026-12-03T08:00:00Z', assignedClinician: 'Dr. Kavita Rao', tags: ['third trimester', 'follow-up'] },
  { id: 'PT-2409', name: 'Ritu Malhotra', age: 30, gestationalAgeWeeks: 14, gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: '2026-11-19T12:40:00Z', assignedClinician: 'Dr. Asha Menon', tags: ['first pregnancy'] },
  { id: 'PT-2410', name: 'Sana Thomas', age: 27, gestationalAgeWeeks: 33, gravida: 2, para: 1, riskFlag: 'critical', lastSessionAt: '2026-12-02T14:25:00Z', assignedClinician: 'Dr. Meera Iyer', tags: ['high-risk', 'follow-up'] },
  { id: 'PT-2411', name: 'Meera Joshi', age: 35, gestationalAgeWeeks: 24, gravida: 3, para: 2, riskFlag: 'warning', lastSessionAt: '2026-11-26T09:00:00Z', assignedClinician: 'Dr. Kavita Rao', tags: ['gestational diabetes monitoring'] },
  { id: 'PT-2412', name: 'Lakshmi Menon', age: 22, gestationalAgeWeeks: 11, gravida: 1, para: 0, riskFlag: 'normal', lastSessionAt: null, assignedClinician: 'Dr. Asha Menon', tags: ['new registration'] },
]

export function listDemoPatients(): Patient[] {
  return [...demoPatients]
}

export function findDemoPatient(id: string): Patient | undefined {
  return demoPatients.find((patient) => patient.id === id)
}

export function createDemoPatient(input: Partial<Patient>): Patient {
  const nextId = Math.max(2400, ...demoPatients.map((patient) => Number(patient.id.slice(3)) || 0)) + 1
  const patient: Patient = {
    id: `PT-${nextId}`,
    name: input.name?.trim() || 'Unnamed Patient',
    age: input.age ?? 28,
    gestationalAgeWeeks: input.gestationalAgeWeeks ?? 28,
    gravida: input.gravida ?? 1,
    para: input.para ?? 0,
    riskFlag: 'normal',
    lastSessionAt: null,
    assignedClinician: input.assignedClinician?.trim() || 'Unassigned',
    tags: ['demo record'],
  }
  demoPatients.unshift(patient)
  return patient
}

export function demoSessions(_id: string): MonitoringSession[] {
  return []
}
