import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { API_BASE } from '../config'

export default function useEvaluatedModels(history) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    const controller = new AbortController()
    axios.get(`${API_BASE}/evaluations?limit=200`, { signal: controller.signal })
      .then(({ data }) => setRows(Array.isArray(data) ? data : []))
      .catch(() => { /* Local history remains available offline. */ })
    return () => controller.abort()
  }, [])
  return useMemo(() => [...new Set([...history, ...rows].map(row => row.model).filter(Boolean))], [history, rows])
}
