import { useCallback, useEffect, useState } from 'react'
import type { Patient } from '@/types'
import { patientService } from '@/services/patientService'
import { mockPatientService } from '@/services/mock/mockPatientService'
import { useAuth } from '@/context/AuthContext'

export function usePatients() {
  const { user } = useAuth()
  const [patients, setPatients] = useState<Patient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    // The remote demo account has no /patients backend endpoint. Give it the
    // same synthetic patient roster as local demo mode instead of an empty list.
    const request = user?.isDemo ? mockPatientService.list() : patientService.list()
    request
      .then(setPatients)
      .catch(() => setError('Unable to load patients right now.'))
      .finally(() => setLoading(false))
  }, [user?.isDemo])

  useEffect(() => { reload() }, [reload])

  return { patients, loading, error, reload }
}
