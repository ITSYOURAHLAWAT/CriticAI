import { useEffect, useRef, useState } from 'react'
import { API_BASE } from '../config'

const empty = { stage: '', answers: {}, results: [] }

export function applyStudioEvent(prev, event) {
  if (event.stage === 'answer') return { ...prev, answers: { ...prev.answers, [event.key]: event.answer } }
  if (event.stage === 'result') return { ...prev, results: [...prev.results, event] }
  return { ...prev, ...event, running: event.stage !== 'complete' }
}

export default function useStudio(recording) {
  const active = useRef(null)
  const [data, update] = useState(empty)
  useEffect(() => () => active.current?.abort(), [])

  async function start(endpoint, body) {
    const controller = new AbortController()
    active.current = controller
    update({ ...empty, stage: endpoint === 'rag' ? 'extract' : 'rewrite', running: true })
    try {
      const response = await fetch(API_BASE + '/api/studio/' + endpoint, {
        method: 'POST', body, signal: controller.signal,
        headers: body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      })
      if (!response.ok) throw Error('Request failed (HTTP ' + response.status + '). Check the input and backend.')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        buffer += done ? '\n\n' : value
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop()
        for (const frame of frames) {
          if (!frame.startsWith('data:')) continue
          const event = JSON.parse(frame.slice(5))
          if (event.stage === 'error') throw Error(event.message)
          update(prev => applyStudioEvent(prev, event))
          if (event.stage === 'complete') return
        }
        if (done) throw Error('Stream ended before completion. Please retry.')
      }
    } catch (err) {
      const error = controller.signal.aborted || err.name === 'AbortError' ? 'Run stopped.' : err.message
      update(prev => ({ ...prev, running: false, error }))
    } finally {
      active.current = null
    }
  }
  if (recording) return { data: recording.events.slice(0, recording.step).reduce(applyStudioEvent, empty) }
  return { data, start, stop: () => active.current?.abort(), reset: () => update(empty) }
}
