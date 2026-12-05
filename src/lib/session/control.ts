/**
 * Vidu control WebSocket + billing clock.
 * Protocol: docs/spikes + vidu-s-api websocket-protocol
 *
 * Billing starts only on conn_init_ack.success === true.
 */

export type ControlHandlers = {
  onReady: () => void;
  onFailed: (code: string, message: string) => void;
  onHangup: () => void;
  onLog?: (line: string) => void;
};

export type ControlConnection = {
  close: () => void;
  hangup: () => void;
};

export function openControlSocket(
  wsUrl: string,
  liveId: string,
  connId: string,
  handlers: ControlHandlers
): ControlConnection {
  const log = (m: string) => handlers.onLog?.(m);
  let seq = 1;
  let closed = false;
  let ready = false;

  const ws = new WebSocket(wsUrl);

  const send = (type: number, payload: Record<string, unknown>) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const msg = {
      type,
      live_id: liveId,
      conn_id: connId,
      seq_id: seq++,
      payload,
    };
    ws.send(JSON.stringify(msg));
  };

  ws.onopen = () => {
    log("WS open — sending conn_init");
    send(1, { conn_init: { version: 1 } });
  };

  ws.onmessage = (ev) => {
    let data: any;
    try {
      data = JSON.parse(String(ev.data));
    } catch {
      return;
    }

    const type = data.type;
    const payload = data.payload ?? {};

    if (type === 2) {
      // conn_init_ack
      const ack = payload.conn_init_ack ?? payload;
      if (ack.success === true) {
        if (!ready) {
          ready = true;
          log("conn_init_ack success — billing clock starts");
          handlers.onReady();
        }
      } else if (ack.error_code === "NOT_READY") {
        log("NOT_READY — waiting for automatic success (Editing) or retry");
        // Editing: server auto-sends success; Avatar would resend. Bound wait is caller responsibility.
      } else {
        const code = ack.error_code ?? "LIVE_CONN_INIT_FAILED";
        const msg = ack.error_msg ?? "Control init failed";
        log(`init failed: ${code} ${msg}`);
        handlers.onFailed(code, msg);
      }
      return;
    }

    if (type === 6) {
      log("Server hangup");
      handlers.onHangup();
      return;
    }
  };

  ws.onerror = () => {
    log("WS error");
  };

  ws.onclose = () => {
    log("WS closed");
    if (!closed && !ready) {
      handlers.onFailed("WS_CLOSED", "Control socket closed before ready");
    }
  };

  return {
    close: () => {
      closed = true;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    },
    hangup: () => {
      send(5, { hangup: {} });
      closed = true;
      setTimeout(() => {
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }, 200);
    },
  };
}
