import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paginated, TicketComment } from '../../types';
import { TicketComments } from './TicketComments';

const api = vi.hoisted(() => ({ listComments: vi.fn(), addComment: vi.fn() }));
vi.mock('../tickets/api', () => ({ ticketsApi: api }));

function comment(index: number): TicketComment {
  return {
    _id: String(index),
    body: `Comentario de prueba ${index}`,
    createdAt: '2026-07-31T12:00:00.000Z',
    visibility: 'PUBLIC',
  };
}

function page(pageNumber: number, total: number): Paginated<TicketComment> {
  const limit = 50;
  const offset = (pageNumber - 1) * limit;
  return {
    items: Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, index) =>
      comment(offset + index + 1),
    ),
    pagination: { page: pageNumber, limit, total, pages: Math.ceil(total / limit) },
  };
}

function submitComment(saved: TicketComment) {
  fireEvent.change(screen.getByLabelText('Comentario'), { target: { value: saved.body } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar comentario' }));
}

describe('TicketComments pagination', () => {
  beforeEach(() => vi.resetAllMocks());

  it('uses the current last page when another comment fills the previous page before save', async () => {
    const saved = comment(51);
    api.listComments
      .mockResolvedValueOnce(page(1, 49))
      .mockResolvedValueOnce(page(1, 51))
      .mockResolvedValueOnce(page(2, 51))
      .mockResolvedValueOnce(page(1, 51));
    api.addComment.mockResolvedValue(saved);

    render(<TicketComments id="ticket-1" canManage={false} closed={false} />);
    await screen.findByText(comment(49).body);
    submitComment(saved);

    expect(await screen.findByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByText(saved.body)).toBeInTheDocument();
    expect(api.listComments.mock.calls).toEqual([
      ['ticket-1', 1],
      ['ticket-1', 1],
      ['ticket-1', 2],
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await screen.findByText(comment(50).body)).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.queryByText(saved.body)).not.toBeInTheDocument();
  });

  it('finds the last page after a save during initial loading and ignores the stale request', async () => {
    let resolveOriginal!: (result: Paginated<TicketComment>) => void;
    const pending = new Promise<Paginated<TicketComment>>((resolve) => {
      resolveOriginal = resolve;
    });
    const saved = comment(51);
    api.listComments
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(page(1, 51))
      .mockResolvedValueOnce(page(2, 51));
    api.addComment.mockResolvedValue(saved);

    render(<TicketComments id="ticket-2" canManage={false} closed={false} />);
    expect(screen.getByText('Cargando comentarios…')).toBeInTheDocument();
    submitComment(saved);

    expect(await screen.findByText('2 / 2')).toBeInTheDocument();
    await act(async () => resolveOriginal(page(1, 50)));
    expect(screen.getByText(saved.body)).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });
});
