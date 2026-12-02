import { useState } from 'react';
import { useLocale } from '../i18n/LocaleContext';

const STARS = [1, 2, 3, 4, 5];

interface StarDisplayProps {
  // null = nothing to show yet (no reviews)
  value: number | null;
  count?: number;
  size?: number;
}

// Read-only stars, filled proportionally (4.3 fills four and a bit), with the number and the review count beside them.
export function StarDisplay({ value, count, size = 16 }: StarDisplayProps) {
  const { t } = useLocale();

  if (value === null || count === 0) {
    return (
      <span className="star-display muted" style={{ fontSize: size }}>
        {t('reviews.noReviewsYet')}
      </span>
    );
  }

  const label = t('reviews.ratingOf', { rating: value.toFixed(1) });
  return (
    <span className="star-display" style={{ fontSize: size }} role="img" aria-label={label}>
      <span className="stars" aria-hidden="true">
        <span className="stars-fill" style={{ width: `${Math.max(0, Math.min(100, (value / 5) * 100))}%` }}>
          ★★★★★
        </span>
      </span>
      <span className="star-display-value" aria-hidden="true">
        {value.toFixed(1)}
        {count !== undefined && <span className="muted"> ({count})</span>}
      </span>
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
  labelledBy?: string;
}

// A radio group of five stars: usable with the mouse and with the arrow keys, and announced as "3 of 5 stars".
export function StarInput({ value, onChange, disabled, labelledBy }: StarInputProps) {
  const { t } = useLocale();
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  function onKeyDown(event: React.KeyboardEvent) {
    if (disabled) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      onChange(Math.min(5, (value || 0) + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      onChange(Math.max(1, (value || 2) - 1));
    }
  }

  return (
    <div
      className={`star-input${disabled ? ' disabled' : ''}`}
      role="radiogroup"
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      onMouseLeave={() => setHover(0)}
    >
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={t('reviews.starsOf', { stars: star })}
          tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
          className={star <= shown ? 'star on' : 'star'}
          disabled={disabled}
          onClick={() => onChange(star)}
          onMouseEnter={() => setHover(star)}
        >
          ★
        </button>
      ))}
    </div>
  );
}
