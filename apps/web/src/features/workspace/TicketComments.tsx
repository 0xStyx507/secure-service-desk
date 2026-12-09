import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { formatDate } from '../../lib/format';
import type { Paginated, TicketComment } from '../../types';
import { ticketsApi } from '../tickets/api';

type PageRequest = { page: number; followLatest?: boolean };
type CommentPage =
  | { request: PageRequest; data: Paginated<TicketComment> }
  | { request: PageRequest; error: string };
type Visibility = TicketComment['visibility'];

function useCommentPages(id: string) {
  const [request, setRequest] = useState<PageRequest>({ page: 1 });
  const [result, setResult] = useState<CommentPage>();
  useEffect(() => {
    let active = true;
    void ticketsApi.listComments(id, request.page).then(
      (data) => {
        if (!active) return;
        // After a save, use the server's fresh page count, not the old thread snapshot.
        const lastPage = Math.max(1, data.pagination.pages);
        const target = request.followLatest ? lastPage : Math.min(request.page, lastPage);
        if (target !== request.page) {
          setRequest({ page: target });
          return;
        }
        setResult({ request, data });
      },
      () => {
        if (active) setResult({ request, error: 'No pudimos cargar los comentarios.' });
      },
    );
    return () => {
      active = false;
    };
  }, [id, request]);

  const current = result?.request === request ? result : undefined;
  const data = current && 'data' in current ? current.data : undefined;

  return {
    current,
    data,
    page: request.page,
    setPage: (page: number) => setRequest({ page }),
    reloadPage: () => setRequest((previous) => ({ ...previous })),
    reloadLatest: () => setRequest(({ page }) => ({ page, followLatest: true })),
  };
}

export function TicketComments({
  id,
  canManage,
  closed,
}: {
  id: string;
  canManage: boolean;
  closed: boolean;
}) {
  const pages = useCommentPages(id);

  return (
    <section className="ticket-section" aria-label="Comentarios">
      <h3>Comentarios</h3>
      <CommentThread {...pages} />
      {closed ? (
        <p>Reabre el ticket para agregar comentarios.</p>
      ) : (
        <CommentForm id={id} canManage={canManage} onSaved={pages.reloadLatest} />
      )}
    </section>
  );
}

function CommentThread({
  current,
  data,
  page,
  setPage,
  reloadPage,
}: ReturnType<typeof useCommentPages>) {
  return (
    <>
      {!current && <p role="status">Cargando comentarios…</p>}
      {current && 'error' in current && (
        <div role="alert">
          {current.error}{' '}
          <button type="button" onClick={reloadPage}>
            Reintentar comentarios
          </button>
        </div>
      )}
      {data && (
        <>
          <CommentList items={data.items} />
          {data.pagination.pages > 1 && (
            <div className="ticket-section__actions" aria-label="Páginas de comentarios">
              <button
                className="button button--ghost"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <span>
                {page} / {data.pagination.pages}
              </span>
              <button
                className="button button--ghost"
                type="button"
                disabled={page >= data.pagination.pages}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function CommentList({ items }: { items: TicketComment[] }) {
  if (!items.length) return <p>No hay comentarios en esta página.</p>;
  return (
    <ul className="ticket-comments">
      {items.map((comment) => (
        <li key={comment._id}>
          <small>
            {comment.visibility === 'INTERNAL' ? 'Nota interna' : 'Público'} ·{' '}
            {formatDate(comment.createdAt)}
          </small>
          <p>{comment.body}</p>
        </li>
      ))}
    </ul>
  );
}

interface CommentFormProps {
  id: string;
  canManage: boolean;
  onSaved: () => void;
}

function CommentForm({ id, canManage, onSaved }: CommentFormProps) {
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const comment = body.trim();
    if (!comment || saving) return;
    setSaving(true);
    setFeedback(undefined);
    try {
      await ticketsApi.addComment(id, comment, canManage ? visibility : 'PUBLIC');
      setBody('');
      setVisibility('PUBLIC');
      setFeedback({ message: 'Comentario guardado.', error: false });
      onSaved();
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'No pudimos confirmar el comentario.',
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form className="ticket-section__form" onSubmit={(event) => void submit(event)}>
        <label>
          Comentario
          <textarea
            required
            maxLength={10000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            disabled={saving}
          />
        </label>
        {canManage && (
          <VisibilitySelect
            visibility={visibility}
            setVisibility={setVisibility}
            disabled={saving}
          />
        )}
        <button className="button button--primary" disabled={saving || !body.trim()}>
          {saving ? 'Guardando…' : 'Agregar comentario'}
        </button>
      </form>
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
    </>
  );
}

function VisibilitySelect({
  visibility,
  setVisibility,
  disabled,
}: {
  visibility: Visibility;
  setVisibility: (visibility: Visibility) => void;
  disabled: boolean;
}) {
  return (
    <label>
      Visibilidad
      <select
        value={visibility}
        onChange={(event) =>
          setVisibility(event.target.value === 'INTERNAL' ? 'INTERNAL' : 'PUBLIC')
        }
        disabled={disabled}
      >
        <option value="PUBLIC">Público</option>
        <option value="INTERNAL">Nota interna</option>
      </select>
    </label>
  );
}
