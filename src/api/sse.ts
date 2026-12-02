import type { OrderResponse } from './types';

// A hand-rolled SSE reader (fetch + stream) instead of the browser's EventSource, so the abort signal and the
// frame parsing stay under our control. The HttpOnly session cookie goes along with the request on its own.
export function streamOrderStatus(
  orderId: string,
  onStatus: (status: OrderResponse['status']) => void,
  signal: AbortSignal,
): void {
  fetch(`/api/orders/${orderId}/stream`, { credentials: 'same-origin', signal })
    .then(async (response) => {
      if (!response.ok || !response.body) return;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true });

        let separatorIndex = buffer.indexOf('\n\n');
        while (separatorIndex !== -1) {
          const frame = buffer.slice(0, separatorIndex);
          buffer = buffer.slice(separatorIndex + 2);

          const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
          if (dataLine) {
            try {
              const parsed = JSON.parse(dataLine.slice(5).trim()) as { status: OrderResponse['status'] };
              onStatus(parsed.status);
            } catch {
              /* malformed/partial frame — the next complete one still arrives */
            }
          }

          separatorIndex = buffer.indexOf('\n\n');
        }
      }
    })
    .catch((err) => {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      /* stream failed — the page keeps whatever status it last knew */
    });
}
