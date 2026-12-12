import type { Notification, Paginated, Ticket, TicketComment, TicketStatus } from '../types';

import { clearDemo, readDemo, saveDemo } from './storage';

const initialDate = '2026-08-14T15:00:00.000Z';
const seed = [
  ['Acceso al portal de soporte', 'La persona usuaria necesita recuperar el acceso al portal.'],
  ['Error al exportar un reporte', 'La descarga no terminó. Soporte está revisando el caso.'],
  ['Notificaciones atrasadas', 'Se revisó la cola de trabajo y se probaron las alertas.'],
] as const;
const tickets = new Map<string, Ticket>();
const comments = new Map<string, TicketComment[]>();
const notice: Notification = {
  _id: 'demo-notice',
  title: 'Bienvenido a Secure Service Desk',
  message: 'Los tickets y las notas de esta demo son ficticios.',
  type: 'TICKET_UPDATED',
  createdAt: initialDate,
};
const transitions: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['WAITING_USER', 'RESOLVED'],
  WAITING_USER: ['IN_PROGRESS', 'RESOLVED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: ['IN_PROGRESS'],
};

function makeTicket(
  index: number,
  subject: string,
  description: string,
  timestamp: string,
): Ticket {
  return {
    _id: `demo-${index}`,
    number: `SD-DEMO-${String(index).padStart(3, '0')}`,
    subject,
    description,
    status: 'OPEN',
    priority: 'MEDIUM',
    requesterId: 'demo-requester',
    createdAt: timestamp,
    updatedAt: timestamp,
    version: 0,
  };
}

function seedTickets() {
  for (const [index, [subject, description]] of seed.entries()) {
    const ticket = makeTicket(index + 1, subject, description, initialDate);
    if (index === 1) {
      ticket.status = 'IN_PROGRESS';
      ticket.priority = 'HIGH';
    }
    if (index === 2) {
      ticket.status = 'RESOLVED';
      ticket.resolution = 'Cola revisada y alertas verificadas.';
    }
    tickets.set(ticket._id, ticket);
  }
}

function loadOrSeed() {
  if (tickets.size) return;
  const stored = readDemo();
  if (!stored) {
    seedTickets();
    return;
  }
  for (const ticket of stored.tickets) tickets.set(ticket._id, ticket);
  for (const [id, items] of stored.comments) comments.set(id, items);
  notice.readAt = stored.noticeReadAt;
}

function persist() {
  saveDemo({
    tickets: [...tickets.values()],
    comments: [...comments],
    noticeReadAt: notice.readAt,
  });
}

export function resetDemo(): boolean {
  const cleared = clearDemo();
  tickets.clear();
  comments.clear();
  delete notice.readAt;
  seedTickets();
  return cleared;
}

function paginate<T>(items: T[], query: URLSearchParams): Paginated<T> {
  const page = Math.max(1, Math.floor(Number(query.get('page')) || 1));
  const limit = Math.max(1, Math.min(50, Math.floor(Number(query.get('limit')) || 10)));
  const offset = (page - 1) * limit;
  return {
    items: items.slice(offset, offset + limit),
    pagination: { page, limit, total: items.length, pages: Math.ceil(items.length / limit) },
  };
}

function problem(status: number, detail: string): Response {
  return Response.json({ status, detail }, { status });
}

function requestBody(init: RequestInit): Record<string, unknown> {
  if (typeof init.body !== 'string') return {};
  try {
    const value: unknown = JSON.parse(init.body);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function ticketsRequest(method: string, query: URLSearchParams, init: RequestInit): Response {
  if (method === 'GET') {
    const search = query.get('search')?.toLocaleLowerCase() ?? '';
    const list = [...tickets.values()]
      .reverse()
      .filter(
        (ticket) =>
          (!query.has('status') || query.get('status') === ticket.status) &&
          (!query.has('priority') || query.get('priority') === ticket.priority) &&
          `${ticket.number} ${ticket.subject} ${ticket.description}`
            .toLocaleLowerCase()
            .includes(search),
      );
    return Response.json(paginate(list, query));
  }
  if (method === 'POST') {
    const { subject, description } = requestBody(init);
    if (
      typeof subject !== 'string' ||
      !subject.trim() ||
      typeof description !== 'string' ||
      !description.trim()
    )
      return problem(400, 'Escribe el asunto y la descripción.');
    const nextId = [...tickets.keys()].reduce((max, id) => Math.max(max, Number(id.slice(5))), 0);
    const ticket = makeTicket(
      nextId + 1,
      subject.trim(),
      description.trim(),
      new Date().toISOString(),
    );
    tickets.set(ticket._id, ticket);
    persist();
    return Response.json(ticket, { status: 201 });
  }
  return problem(405, 'La operación no está disponible en la demo.');
}

function changeStatus(ticket: Ticket, init: RequestInit): Response {
  const { status, version, resolution } = requestBody(init);
  if (version !== ticket.version) return problem(409, 'El ticket cambió.');
  const next = transitions[ticket.status].find((option) => option === status);
  if (!next) return problem(400, 'No se puede aplicar ese cambio de estado.');
  const note = typeof resolution === 'string' ? resolution.trim() : '';
  if (next === 'RESOLVED' && note.length < 5) return problem(400, 'Agrega una resolución.');
  ticket.status = next;
  ticket.version += 1;
  ticket.updatedAt = new Date().toISOString();
  if (next === 'RESOLVED') ticket.resolution = note;
  if (next === 'IN_PROGRESS') delete ticket.resolution;
  persist();
  return Response.json(ticket);
}

function commentRequest(
  ticket: Ticket,
  method: string,
  query: URLSearchParams,
  init: RequestInit,
): Response {
  const items = comments.get(ticket._id) ?? [];
  if (method === 'GET') return Response.json(paginate(items, query));
  if (method !== 'POST' || ticket.status === 'CLOSED')
    return problem(409, 'No puedes comentar este ticket.');
  const { body, visibility } = requestBody(init);
  if (typeof body !== 'string' || !body.trim()) return problem(400, 'Escribe un comentario.');
  const comment: TicketComment = {
    _id: `${ticket._id}-comment-${items.length + 1}`,
    body: body.trim(),
    visibility: visibility === 'INTERNAL' ? 'INTERNAL' : 'PUBLIC',
    createdAt: new Date().toISOString(),
  };
  items.push(comment);
  comments.set(ticket._id, items);
  persist();
  return Response.json(comment, { status: 201 });
}

function notificationRequest(url: URL, method: string): Response {
  const { pathname, searchParams } = url;
  if (pathname === '/api/notifications' && method === 'GET') {
    return Response.json(paginate([notice], searchParams));
  }
  if (pathname === '/api/notifications/demo-notice/read' && method === 'PATCH') {
    notice.readAt = new Date().toISOString();
    persist();
    return Response.json(notice);
  }
  return problem(404, 'Notificación no disponible en la demo.');
}

function route(url: URL, init: RequestInit): Response {
  loadOrSeed();
  const method = init.method?.toUpperCase() ?? 'GET';
  const { pathname, searchParams } = url;
  if (pathname === '/api/tickets') return ticketsRequest(method, searchParams, init);
  if (pathname.startsWith('/api/notifications')) return notificationRequest(url, method);
  const match = /^\/api\/tickets\/(demo-\d+)(\/comments)?$/.exec(pathname);
  const ticket = match ? tickets.get(match[1]) : undefined;
  if (!ticket) return problem(404, 'No disponible en la demo estática.');
  if (match?.[2]) return commentRequest(ticket, method, searchParams, init);
  if (method === 'GET') return Response.json(ticket);
  if (method === 'PATCH') return changeStatus(ticket, init);
  return problem(405, 'La operación no está disponible en la demo.');
}

/** Simulation only. Never delegates unknown paths to the network. */
export const demoFetch: typeof fetch = (input, init = {}) => {
  if (typeof input !== 'string') return Promise.resolve(problem(400, 'Solicitud no admitida.'));
  const url = new URL(input, 'https://demo.example.invalid');
  if (url.origin !== 'https://demo.example.invalid') {
    return Promise.resolve(problem(400, 'La demo no admite servicios externos.'));
  }
  return Promise.resolve(route(url, init));
};
