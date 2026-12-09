import type { Paginated, Ticket, TicketComment, TicketFilters, TicketStatus } from '../../types';
import { decodePage, decodeTicket, decodeTicketComment } from '../../lib/contracts';
import { sessionManager } from '../../lib/http/client';
import type { SessionManager } from '../../lib/http/SessionManager';

function queryString(filters: TicketFilters): string {
  const params = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit) });
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.status) params.set('status', filters.status);
  if (filters.priority) params.set('priority', filters.priority);
  return params.toString();
}

export class TicketsApi {
  constructor(private readonly sessions: SessionManager) {}

  list(filters: TicketFilters): Promise<Paginated<Ticket>> {
    return this.sessions
      .authenticatedRequest<unknown>(`/tickets?${queryString(filters)}`)
      .then((value) => decodePage(value, decodeTicket));
  }

  create(subject: string, description: string): Promise<Ticket> {
    return this.sessions
      .authenticatedRequest<unknown>('/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, description }),
      })
      .then(decodeTicket);
  }

  get(id: string): Promise<Ticket> {
    return this.sessions
      .authenticatedRequest<unknown>(`/tickets/${encodeURIComponent(id)}`)
      .then(decodeTicket);
  }
  listComments(id: string, page: number): Promise<Paginated<TicketComment>> {
    return this.sessions
      .authenticatedRequest<unknown>(
        `/tickets/${encodeURIComponent(id)}/comments?page=${page}&limit=50`,
      )
      .then((value) => decodePage(value, decodeTicketComment));
  }

  addComment(
    id: string,
    body: string,
    visibility: TicketComment['visibility'],
  ): Promise<TicketComment> {
    return this.sessions
      .authenticatedRequest<unknown>(`/tickets/${encodeURIComponent(id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body, visibility }),
      })
      .then(decodeTicketComment);
  }

  updateStatus(
    id: string,
    status: TicketStatus,
    version: number,
    resolution?: string,
  ): Promise<Ticket> {
    return this.sessions
      .authenticatedRequest<unknown>(`/tickets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, version, resolution }),
      })
      .then(decodeTicket);
  }
}

export const ticketsApi = new TicketsApi(sessionManager);
