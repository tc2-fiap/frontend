import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { reviewsApi } from '../api/endpoints';
import type { ModerationReasonCode, PagedResult, ReviewResponse, ReviewSummary } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import { ConfirmModal } from './ConfirmModal';
import { Pagination } from './Pagination';
import { StarDisplay, StarInput } from './StarRating';

const PAGE_SIZE = 10;
const MAX_COMMENT = 1000;
const MAX_NOTE = 500;
const REASONS: ModerationReasonCode[] = ['Spam', 'Offensive', 'OffTopic', 'Spoiler', 'Other'];

interface Props {
  gameId: string;
  // Called after anything that can change the average (the game page refreshes its header from it).
  onChanged?: () => void;
}

// Everything about the reviews of one game: the summary, the list of everyone's reviews (the viewer's own, if any, leads
// page 1) and, for admins, taking a review down with a criterion and a reason. There is no separate "my review" read:
// the review whose author is the viewer carries the edit and delete buttons, and a "write your review" form shows up
// only while the viewer has none. Who the author is, whether they bought the game and whether it was moderated all come
// from the server; this component never decides any of that.
export function ReviewsSection({ gameId, onChanged }: Props) {
  const { t } = useLocale();
  const { user, isAdmin } = useAuth();

  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [list, setList] = useState<PagedResult<ReviewResponse> | null>(null);
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Whether the viewer has a review, known from page 1 (their own review always leads it); null until page 1 loaded.
  const [hasMine, setHasMine] = useState<boolean | null>(null);
  // The review being edited in place, or the "new review" form when null and hasMine is false.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [moderating, setModerating] = useState<ReviewResponse | null>(null);
  const [reason, setReason] = useState<ModerationReasonCode>('Spam');
  const [note, setNote] = useState('');
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [moderationBusy, setModerationBusy] = useState(false);

  const loadList = useCallback(() => {
    reviewsApi
      .list(gameId, { page, pageSize: PAGE_SIZE })
      .then((result) => {
        setList(result);
        setLoadError(null);
        if (page === 1) setHasMine(result.items.some((review) => review.userId === user?.id));
      })
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : t('reviews.loadError')));
  }, [gameId, page, t, user?.id]);

  const loadSummary = useCallback(() => {
    reviewsApi
      .summary(gameId)
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [gameId]);

  useEffect(loadList, [loadList]);
  useEffect(loadSummary, [loadSummary]);

  function refreshAll() {
    loadList();
    loadSummary();
    onChanged?.();
  }

  function startEditing(review: ReviewResponse) {
    setEditingId(review.id);
    setRating(review.rating);
    setComment(review.comment ?? '');
    setFormError(null);
  }

  function stopEditing() {
    setEditingId(null);
    setRating(0);
    setComment('');
    setFormError(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (rating < 1) {
      setFormError(t('reviews.pickStars'));
      return;
    }
    setSaving(true);
    try {
      await reviewsApi.save(gameId, { rating, comment: comment.trim() === '' ? null : comment.trim() });
      stopEditing();
      setPage(1);
      refreshAll();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t('reviews.saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function removeMine() {
    setSaving(true);
    try {
      await reviewsApi.removeMine(gameId);
      setConfirmDelete(false);
      stopEditing();
      refreshAll();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t('reviews.deleteError'));
      setConfirmDelete(false);
    } finally {
      setSaving(false);
    }
  }

  function openModeration(review: ReviewResponse) {
    setModerating(review);
    setReason('Spam');
    setNote('');
    setModerationError(null);
  }

  async function submitModeration(event: React.FormEvent) {
    event.preventDefault();
    if (!moderating) return;
    if (note.trim() === '') {
      setModerationError(t('reviews.moderation.reasonRequired'));
      return;
    }
    setModerationBusy(true);
    try {
      await reviewsApi.moderate(gameId, moderating.id, { reasonCode: reason, note: note.trim() });
      setModerating(null);
      refreshAll();
    } catch (err) {
      setModerationError(err instanceof ApiError ? err.message : t('reviews.moderation.error'));
    } finally {
      setModerationBusy(false);
    }
  }

  async function restore(review: ReviewResponse) {
    try {
      await reviewsApi.restore(gameId, review.id);
      refreshAll();
    } catch {
      setLoadError(t('reviews.moderation.error'));
    }
  }

  const totalPages = list ? Math.max(1, Math.ceil(list.totalCount / PAGE_SIZE)) : 1;

  // The rating/comment form, used both to write the first review and to edit one in place.
  const reviewForm = (
    <form onSubmit={save} noValidate>
      <div className="field">
        <label id="rating-label">{t('reviews.rating')}</label>
        <StarInput value={rating} onChange={setRating} disabled={saving} labelledBy="rating-label" />
      </div>
      <div className="field">
        <label htmlFor="review-comment">{t('reviews.comment')}</label>
        <textarea
          id="review-comment"
          rows={4}
          maxLength={MAX_COMMENT}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('reviews.commentPlaceholder')}
          disabled={saving}
        />
        <span className="muted review-counter">
          {comment.length}/{MAX_COMMENT}
        </span>
      </div>
      {formError && <p className="error">{formError}</p>}
      <div className="review-actions">
        <button type="submit" className="btn" disabled={saving} aria-busy={saving || undefined}>
          {saving && <span className="btn-spinner" aria-hidden="true" />}
          {editingId ? t('reviews.saveChanges') : t('reviews.publish')}
        </button>
        {editingId && (
          <button type="button" className="btn secondary" disabled={saving} onClick={stopEditing}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  );

  return (
    <section className="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="section-title">
        {t('reviews.title')}
      </h2>
      <div className="reviews-summary">
        <StarDisplay value={summary && summary.reviewCount > 0 ? summary.averageRating : null} count={summary?.reviewCount} size={20} />
      </div>

      {/* ---- write the first review: only while the viewer has none ---- */}
      {hasMine === false && page === 1 && editingId === null && (
        <div className="card review-mine">
          <h3 id="my-review-title">{t('reviews.writeYours')}</h3>
          {reviewForm}
        </div>
      )}

      {/* ---- everyone's reviews ---- */}
      {loadError && <p className="error">{loadError}</p>}
      {list && list.items.length === 0 && <p className="empty-state">{t('reviews.empty')}</p>}
      {list?.items.map((review) => {
        const isMine = review.userId === user?.id;
        const removed = review.status === 'Removed';
        const editing = editingId === review.id;
        return (
          <article key={review.id} className={`card review${removed ? ' review-removed' : ''}${isMine ? ' review-own' : ''}`}>
            <header className="review-header">
              <strong>{isMine ? t('reviews.you') : review.authorName}</strong>
              {/* the id, next to the name, so two different people with the same name are visibly different users */}
              <span className="muted review-user-id" title={t('reviews.userIdTitle', { id: review.userId })}>
                #{shortId(review.userId)}
              </span>
              {review.purchased === true && <span className="badge paid">{t('reviews.bought')}</span>}
              {review.purchased === false && <span className="badge pending">{t('reviews.notBought')}</span>}
              {removed && <span className="badge failed">{t('reviews.removed')}</span>}
            </header>

            {editing ? (
              reviewForm
            ) : (
              <>
                <StarDisplay value={review.rating} size={16} />
                {review.comment && <p className="review-comment">{review.comment}</p>}
                <p className="muted review-date">{reviewDate(review, t)}</p>
              </>
            )}

            {removed && review.moderation && (
              <div className={isMine ? 'review-moderation-notice' : 'muted'} role={isMine ? 'status' : undefined}>
                {isMine && <strong>{t('reviews.moderation.yourRemoved')}</strong>}
                <p>
                  {t('reviews.moderation.criterion')}: {t(`reviews.reason.${review.moderation.reasonCode}`)}
                  {review.moderation.note ? ` — ${review.moderation.note}` : ''}
                </p>
                {isMine && <p className="muted">{t('reviews.moderation.cannotEdit')}</p>}
              </div>
            )}

            {/* the author's own, visible review: edit and delete live right here */}
            {isMine && !removed && !editing && (
              <div className="review-actions">
                <button type="button" className="btn secondary" onClick={() => startEditing(review)}>
                  {t('reviews.edit')}
                </button>
                <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
                  {t('reviews.delete')}
                </button>
              </div>
            )}

            {isAdmin && !isMine && (
              <div className="review-actions">
                {removed ? (
                  <button type="button" className="btn secondary" onClick={() => restore(review)}>
                    {t('reviews.moderation.restore')}
                  </button>
                ) : (
                  <button type="button" className="btn danger" onClick={() => openModeration(review)}>
                    {t('reviews.moderation.remove')}
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

      {confirmDelete && (
        <ConfirmModal
          title={t('reviews.deleteTitle')}
          message={t('reviews.deleteMessage')}
          confirmLabel={t('reviews.delete')}
          cancelLabel={t('common.cancel')}
          danger
          busy={saving}
          onConfirm={removeMine}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {moderating && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModerating(null)}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="moderation-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitModeration}
            noValidate
          >
            <h2 id="moderation-title">{t('reviews.moderation.title')}</h2>
            <p>{t('reviews.moderation.intro', { author: `${moderating.authorName} (#${shortId(moderating.userId)})` })}</p>
            <div className="field">
              <label htmlFor="moderation-reason">{t('reviews.moderation.criterion')}</label>
              <select id="moderation-reason" value={reason} onChange={(e) => setReason(e.target.value as ModerationReasonCode)}>
                {REASONS.map((code) => (
                  <option key={code} value={code}>
                    {t(`reviews.reason.${code}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="moderation-note">{t('reviews.moderation.reason')}</label>
              <textarea
                id="moderation-note"
                rows={3}
                maxLength={MAX_NOTE}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('reviews.moderation.reasonPlaceholder')}
              />
              <span className="muted review-counter">
                {note.length}/{MAX_NOTE}
              </span>
            </div>
            {moderationError && <p className="error">{moderationError}</p>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setModerating(null)} disabled={moderationBusy}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn danger" disabled={moderationBusy} aria-busy={moderationBusy || undefined}>
                {moderationBusy && <span className="btn-spinner" aria-hidden="true" />}
                {t('reviews.moderation.confirm')}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

// The first block of the user's id (8 hex characters): short enough to read, long enough to tell two users apart.
function shortId(userId: string): string {
  return userId.slice(0, 8);
}

function reviewDate(review: ReviewResponse, t: (key: string, params?: Record<string, string | number>) => string): string {
  const created = new Date(review.createdAtUtc).toLocaleDateString();
  if (review.updatedAtUtc && review.updatedAtUtc !== review.createdAtUtc) {
    const edited = new Date(review.updatedAtUtc);
    // The very first save sets UpdatedAtUtc = CreatedAtUtc to the millisecond; only call it "edited" when it differs.
    if (Math.abs(edited.getTime() - new Date(review.createdAtUtc).getTime()) > 2000) {
      return t('reviews.dateEdited', { created, edited: edited.toLocaleDateString() });
    }
  }
  return t('reviews.date', { created });
}
