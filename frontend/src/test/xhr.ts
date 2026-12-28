import { act } from '@testing-library/react'
import { vi } from 'vitest'

export class FakeUpload {
  upload: {
    onprogress: ((event: { loaded: number; total: number }) => void) | null
    onload: (() => void) | null
  } = { onprogress: null, onload: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  status = 0
  responseText = ''
  method = ''
  path = ''
  form?: FormData
  aborted = false
  private headers: Record<string, string> = {}
  private readonly started: (upload: FakeUpload) => void

  constructor(started: (upload: FakeUpload) => void) {
    this.started = started
  }

  open(method: string, path: string) {
    this.method = method
    this.path = path
  }

  send(form: FormData) {
    this.form = form
    this.started(this)
  }

  abort() {
    this.aborted = true
  }

  getAllResponseHeaders() {
    return Object.entries(this.headers)
      .map(([name, value]) => `${name.toLowerCase()}: ${value}\r\n`)
      .join('')
  }

  progress(loaded: number, total: number) {
    act(() => this.upload.onprogress?.({ loaded, total }))
  }

  sent() {
    act(() => this.upload.onload?.())
  }

  async respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
    this.status = status
    this.responseText = body === undefined ? '' : JSON.stringify(body)
    this.headers = headers
    await act(async () => this.onload?.())
  }

  async fail() {
    await act(async () => this.onerror?.())
  }
}

export function stubXhr(calls: string[]) {
  const uploads: FakeUpload[] = []
  const started = (upload: FakeUpload) => {
    calls.push(`${upload.method} ${upload.path}`)
    uploads.push(upload)
  }
  vi.stubGlobal(
    'XMLHttpRequest',
    class extends FakeUpload {
      constructor() {
        super(started)
      }
    },
  )
  return uploads
}
