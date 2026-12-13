import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

configure({ asyncUtilTimeout: 10000 })

// Prevent Node/undici WebSocket from opening real TCP sockets in jsdom and throwing Event mismatch errors
globalThis.WebSocket = class TestWebSocket {
  constructor(url) {
    this.url = url
    this.readyState = 1
  }

  close() {
    this.readyState = 3
  }

  send() {}
}
