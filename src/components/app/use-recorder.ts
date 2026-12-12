'use client'

import { useEffect, useRef, useState } from 'react'

import { AUDIO_TYPES, MEDIA_LIMITS, baseType, blobToDataUrl } from '@/lib/lvh/midia'
import type { AudioRecording } from '@/lib/lvh/types'
import { medir } from '@/lib/medir'

// Gravação de voz: guarda o áudio de verdade, para a família ouvir depois.
// São áudios curtos, de até 10 segundos, para o que a voz diz melhor do que a escrita: uma palavra difícil,
// uma expressão em outra língua, uma cantiga. A história em si vai escrita
export const MAX_AUDIO_SECONDS = MEDIA_LIMITS.audio.maxSeconds

// Formatos que a API aceita, na ordem de preferência: Opus em WebM (Chrome, Firefox, Android) e AAC em
// MP4 (Safari). O navegador escolhe o primeiro que souber gravar
const PREFERRED_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']

const pickMimeType = () =>
  PREFERRED_TYPES.find(type => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type))

// Voz falada não precisa de mais que isso: 10 s ficam em torno de 60 KB
const AUDIO_BITS_PER_SECOND = 48_000

export function useRecorder(onDone: (recording: AudioRecording) => void, maxSeconds = MAX_AUDIO_SECONDS) {
  const [supported] = useState(() => 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia))
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const onDoneRef = useRef(onDone)

  useEffect(() => {
    onDoneRef.current = onDone
  })

  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    },
    []
  )

  const start = async () => {
    setError(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, {
        ...(mimeType && { mimeType }),
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND
      })
      const chunks: Blob[] = []
      const startedAt = Date.now()

      const timer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)

        setSeconds(elapsed)
        if (elapsed >= maxSeconds && recorder.state === 'recording') recorder.stop()
      }, 250)

      recorder.ondataavailable = event => chunks.push(event.data)
      recorder.onstop = async () => {
        window.clearInterval(timer)
        stream.getTracks().forEach(track => track.stop())
        setRecording(false)

        // Tipo sem parâmetros (audio/webm, não audio/webm;codecs=opus): é o que a API aceita
        const type = baseType(recorder.mimeType || mimeType || '')
        const blob = new Blob(chunks, { type })

        if (!(AUDIO_TYPES as readonly string[]).includes(type)) {
          setError('Este navegador grava num formato que ainda não aceitamos. Tente pelo Chrome ou pelo Safari.')
          return
        }
        if (blob.size > MEDIA_LIMITS.audio.maxBytes) {
          setError('A gravação ficou grande demais. Grave de novo.')
          return
        }

        onDoneRef.current({
          url: await blobToDataUrl(blob),
          seconds: Math.min(maxSeconds, Math.max(1, Math.round((Date.now() - startedAt) / 1000)))
        })
      }

      recorderRef.current = recorder
      recorder.start()
      setSeconds(0)
      setRecording(true)
    } catch (reason) {
      setError('Não foi possível usar o microfone. Verifique a permissão do navegador.')
      medir('erro_microfone', {
        recurso: 'gravacao',
        motivo: (reason as Error)?.name === 'NotAllowedError' ? 'sem_permissao' : 'outro'
      })
    }
  }

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  return { supported, recording, seconds, maxSeconds, error, start, stop }
}
