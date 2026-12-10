import { CloseIcon, ShieldIcon } from '../../components/Icons';
import { formatDate, ticketId } from '../../lib/format';
import type { CurrentUser, Ticket } from '../../types';
import { TicketComments } from './TicketComments';
import { TicketWorkflow } from './TicketWorkflow';
import { PriorityBadge, StatusBadge } from './TicketTable';

export function TicketDetail({
  ticket,
  user,
  onClose,
  onUpdated,
}: {
  ticket: Ticket;
  user: CurrentUser;
  onClose: () => void;
  onUpdated: (ticket: Ticket) => void;
}) {
  const id = ticketId(ticket);
  const canManage = user.roles.includes('ADMIN') || user.roles.includes('SUPPORT');

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside
        className="ticket-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-title"
      >
        <button className="dialog__close" onClick={onClose} aria-label="Cerrar">
          <CloseIcon />
        </button>
        <div className="drawer__top">
          <span className="ticket-number">{ticket.number}</span>
          <StatusBadge status={ticket.status} />
        </div>
        <h2 id="ticket-title">{ticket.subject}</h2>
        <p className="drawer__description">{ticket.description}</p>
        <TicketFacts ticket={ticket} />
        {canManage && (
          <TicketWorkflow key={`${id}:${ticket.version}`} ticket={ticket} onUpdated={onUpdated} />
        )}
        <TicketComments
          key={`${user.sub}:${id}:${canManage}`}
          id={id}
          canManage={canManage}
          closed={ticket.status === 'CLOSED'}
        />
        <div className="drawer__audit">
          <p className="eyebrow">ACCESS CONTROL</p>
          <p>
            {import.meta.env.MODE === 'pages'
              ? 'Ticket simulado. No se guardan datos ni se usa la API real.'
              : 'Este recurso fue cargado aplicando el alcance autorizado para tu identidad.'}
          </p>
        </div>
      </aside>
    </div>
  );
}

function TicketFacts({ ticket }: { ticket: Ticket }) {
  return (
    <>
      <div className="ticket-facts">
        <div>
          <span>Prioridad</span>
          <PriorityBadge priority={ticket.priority} />
        </div>
        <div>
          <span>Creado</span>
          <strong>{formatDate(ticket.createdAt)}</strong>
        </div>
        <div>
          <span>Actualizado</span>
          <strong>{formatDate(ticket.updatedAt)}</strong>
        </div>
        <div>
          <span>Versión</span>
          <strong>v{ticket.version}</strong>
        </div>
      </div>
      {ticket.resolution && (
        <div className="resolution">
          <ShieldIcon />
          <div>
            <strong>Resolución</strong>
            <p>{ticket.resolution}</p>
          </div>
        </div>
      )}
    </>
  );
}
