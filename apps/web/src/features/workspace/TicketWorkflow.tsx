import { useState } from 'react';
import type { FormEvent } from 'react';
import { ticketId } from '../../lib/format';
import { ApiError } from '../../lib/http/HttpClient';
import type { Ticket, TicketStatus } from '../../types';
import { ticketsApi } from '../tickets/api';

const transitions: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['WAITING_USER', 'RESOLVED'],
  WAITING_USER: ['IN_PROGRESS', 'RESOLVED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: ['IN_PROGRESS'],
};
const labels: Record<TicketStatus, string> = {
  OPEN: 'Abierto',
  IN_PROGRESS: 'En progreso',
  WAITING_USER: 'Esperando usuario',
  RESOLVED: 'Resuelto',
  CLOSED: 'Cerrado',
};

interface WorkflowProps {
  ticket: Ticket;
  onUpdated: (ticket: Ticket) => void;
}

function useTicketWorkflow({ ticket, onUpdated }: WorkflowProps) {
  const [next, setNext] = useState<TicketStatus | ''>('');
  const [resolution, setResolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [stale, setStale] = useState(false);
  const options = transitions[ticket.status];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!next || !options.includes(next) || busy || stale) return;
    const note = next === 'RESOLVED' ? resolution.trim() : undefined;
    if (note !== undefined && note.length < 5) return;
    setBusy(true);
    setError(undefined);
    try {
      onUpdated(await ticketsApi.updateStatus(ticketId(ticket), next, ticket.version, note));
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setStale(true);
        setError('El ticket cambió. Recarga el estado antes de volver a intentarlo.');
      } else {
        setError(reason instanceof Error ? reason.message : 'No pudimos cambiar el estado.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    try {
      const latest = await ticketsApi.get(ticketId(ticket));
      onUpdated(latest);
      setNext('');
      setResolution('');
      setStale(false);
      setError(undefined);
    } catch {
      setError('No pudimos obtener el estado actual. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return { next, setNext, resolution, setResolution, busy, error, stale, options, submit, refresh };
}

export function TicketWorkflow(props: WorkflowProps) {
  const { next, setNext, resolution, setResolution, busy, error, stale, options, submit, refresh } =
    useTicketWorkflow(props);
  const disabled = busy || stale;

  return (
    <section className="ticket-section" aria-label="Flujo del ticket">
      <h3>Cambiar estado</h3>
      <form className="ticket-section__form" onSubmit={(event) => void submit(event)}>
        <label>
          Nuevo estado
          <select
            value={next}
            onChange={(event) =>
              setNext(options.find((option) => option === event.target.value) ?? '')
            }
            disabled={disabled}
            required
          >
            <option value="">Selecciona un estado</option>
            {options.map((option) => (
              <option value={option} key={option}>
                {labels[option]}
              </option>
            ))}
          </select>
        </label>
        {next === 'RESOLVED' && (
          <label>
            Resolución
            <textarea
              required
              minLength={5}
              maxLength={5000}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              disabled={disabled}
            />
          </label>
        )}
        <button
          className="button button--primary"
          disabled={disabled || !next || (next === 'RESOLVED' && resolution.trim().length < 5)}
        >
          Guardar estado
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {stale && (
        <button
          className="button button--ghost"
          type="button"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Recargar ticket
        </button>
      )}
    </section>
  );
}
