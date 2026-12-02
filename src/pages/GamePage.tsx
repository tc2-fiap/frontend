import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { catalogApi, ordersApi } from '../api/endpoints';
import type { GameResponse } from '../api/types';
import { useCart } from '../cart/CartContext';
import { ReviewsSection } from '../components/ReviewsSection';
import { StarDisplay } from '../components/StarRating';
import { ArrowLeftIcon, CheckoutIcon, PlusIcon, TrashIcon } from '../components/NavIcons';
import { useLocale } from '../i18n/LocaleContext';
import { LOCALE_CURRENCY } from '../i18n/locale-currency';
import { useQuotation } from '../hooks/useQuotation';
import { brlToUsd, formatPrice } from '../utils/currency';

// One game: its details, its rating, and its reviews. Reached from the catalog cards.
export function GamePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const cart = useCart();
  const { t, locale } = useLocale();
  const rate = useQuotation();

  const [game, setGame] = useState<GameResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [owned, setOwned] = useState(false);
  const timers = useRef<number[]>([]);

  const loadGame = useCallback(() => {
    if (!id) return;
    catalogApi
      .get(id)
      .then(setGame)
      .catch((err) => setError(err instanceof ApiError && err.status === 404 ? t('game.notFound') : t('game.loadError')));
  }, [id, t]);

  useEffect(loadGame, [loadGame]);

  useEffect(() => {
    ordersApi
      .library()
      .then((result) => setOwned(result.items.some((item) => item.gameId === id)))
      .catch(() => {
        /* only hides the buy buttons; the backend's own conflict guard stays the authority */
      });
  }, [id]);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  // The average on the game is recomputed by an event after a review changes, so it lags the save by a moment:
  // look again shortly after, instead of showing the old number until a manual reload.
  function onReviewsChanged() {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [window.setTimeout(loadGame, 1500), window.setTimeout(loadGame, 4000)];
  }

  if (error)
    return (
      <div>
        <p className="error">{error}</p>
        <Link to="/catalog">{t('common.backToCatalog')}</Link>
      </div>
    );
  if (!game) return <p aria-busy="true">{t('game.loading')}</p>;

  const useUsd = LOCALE_CURRENCY[locale] === 'USD' && rate !== null;
  const price = useUsd ? formatPrice(brlToUsd(game.price, rate), 'USD') : formatPrice(game.price, 'BRL');
  const inCart = cart.items.some((item) => item.gameId === game.id);

  function addToCart() {
    cart.addItem({ gameId: game!.id, title: game!.title, price: game!.price, coverImageUrl: game!.coverImageUrl });
  }

  return (
    <div>
      <div className="page-title-row">
        <h1 className="page-title">
          <Link to="/catalog" className="page-title-back" aria-label={t('common.backToCatalog')} title={t('common.backToCatalog')}>
            <ArrowLeftIcon size={20} />
          </Link>
          {game.title}
        </h1>
      </div>

      <div className="card game-detail">
        {game.coverImageUrl ? (
          <img className="game-detail-cover" src={game.coverImageUrl} alt={game.title} />
        ) : (
          <div className="game-detail-cover game-card-cover-fallback" aria-hidden="true">
            {game.title.charAt(0)}
          </div>
        )}
        <div className="game-detail-info">
          <div className="meta">
            {game.genre} · {game.platform}
          </div>
          <StarDisplay value={game.ratingAverage} count={game.ratingCount} size={18} />
          <div className="price">{price}</div>
          {game.description && <p>{game.description}</p>}
          {owned ? (
            <span className="badge paid">{t('catalog.owned')}</span>
          ) : (
            <div className="game-card-actions">
              <button type="button" className={inCart ? 'btn danger' : 'btn secondary'} onClick={() => (inCart ? cart.removeItem(game.id) : addToCart())}>
                {inCart ? <TrashIcon size={16} /> : <PlusIcon size={16} />}
                {inCart ? t('cart.remove') : t('catalog.addToCart')}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  addToCart();
                  navigate('/checkout');
                }}
              >
                <CheckoutIcon size={16} />
                {t('catalog.buyNow')}
              </button>
            </div>
          )}
        </div>
      </div>

      <ReviewsSection gameId={game.id} onChanged={onReviewsChanged} />
    </div>
  );
}
