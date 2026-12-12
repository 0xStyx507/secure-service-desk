import type { Ticket, TicketComment } from '../types';

const key = 'secure-service-desk:pages-demo:v1';
const statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'];
const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

interface DemoSnapshot {
  tickets: Ticket[];
  comments: [string, TicketComment[]][];
  noticeReadAt?: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function date(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function validTicketId(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^demo-[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value.slice(5)))
  );
}

function validTicketDetails(value: Record<string, unknown>): boolean {
  return (
    typeof value.number === 'string' &&
    typeof value.subject === 'string' &&
    typeof value.description === 'string' &&
    value.requesterId === 'demo-requester' &&
    (value.assigneeId === undefined || typeof value.assigneeId === 'string') &&
    (value.resolution === undefined || typeof value.resolution === 'string')
  );
}

function isTicket(value: unknown): value is Ticket {
  return (
    record(value) &&
    validTicketId(value._id) &&
    validTicketDetails(value) &&
    typeof value.status === 'string' &&
    statuses.includes(value.status) &&
    typeof value.priority === 'string' &&
    priorities.includes(value.priority) &&
    date(value.createdAt) &&
    date(value.updatedAt) &&
    typeof value.version === 'number' &&
    Number.isSafeInteger(value.version) &&
    value.version >= 0
  );
}

function isComment(value: unknown): value is TicketComment {
  return (
    record(value) &&
    typeof value._id === 'string' &&
    typeof value.body === 'string' &&
    (value.visibility === 'PUBLIC' || value.visibility === 'INTERNAL') &&
    date(value.createdAt)
  );
}

function isSnapshot(value: unknown): value is DemoSnapshot {
  if (
    !record(value) ||
    !Array.isArray(value.tickets) ||
    !value.tickets.length ||
    !value.tickets.every(isTicket) ||
    !Array.isArray(value.comments) ||
    (value.noticeReadAt !== undefined && !date(value.noticeReadAt))
  ) {
    return false;
  }
  const ids = new Set(value.tickets.map((ticket) => ticket._id));
  return (
    ids.size === value.tickets.length &&
    value.comments.every(
      (entry: unknown) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        ids.has(entry[0]) &&
        Array.isArray(entry[1]) &&
        entry[1].every(isComment),
    )
  );
}

export function readDemo(): DemoSnapshot | undefined {
  try {
    const stored = window.localStorage.getItem(key);
    const data: unknown = stored === null ? undefined : JSON.parse(stored);
    return isSnapshot(data) ? data : undefined;
  } catch {
    return undefined;
  }
}

export function saveDemo(snapshot: DemoSnapshot): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function clearDemo(): boolean {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
