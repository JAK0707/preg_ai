import { useCallback, useEffect, useState } from 'react'
import type { Patient } from '@/types'
import { patientService } from '@/services/patientService'
import { useAuth } from '@/context/AuthContext'

export function usePatients() {
  const { user } = useAuth()
  const [patients, setPatients] = useState<Patient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    if (user?.isDemo) { setPatients([]); setLoading(false); return }
    setLoading(true)
    setError(null)
    patientService
      .list()
      .then(setPatients)
      .catch(() => setError('Unable to load patients right now.'))
      .finally(() => setLoading(false))
  }, [user?.isDemo])

  useEffect(() => { reload() }, [reload])

  return { patients, loading, error, reload }
}
