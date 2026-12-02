export interface UserResponse {
  id: string;
  name: string;
  email: string;
  role: 'Player' | 'Admin';
  createdAtUtc: string;
}

// The token itself is not here on purpose: it travels only in the HttpOnly cookie.
export interface LoginResponse {
  expiresAtUtc: string;
}

export interface MeResponse {
  id: string;
  email: string;
  role: 'Player' | 'Admin';
}

export interface AuthConfig {
  googleSignInEnabled: boolean;
  googleClientId: string | null;
}

export interface GameResponse {
  id: string;
  title: string;
  genre: string;
  platform: string;
  price: number;
  releaseDate: string;
  description: string | null;
  coverImageUrl: string | null;
  createdAtUtc: string;
  // Mean of the visible reviews (null while there are none) and how many. A derived copy the backend
  // recomputes asynchronously after each review change, so it can lag a review by a moment.
  ratingAverage: number | null;
  ratingCount: number;
}

export interface CreateGameRequest {
  title: string;
  genre: string;
  platform: string;
  price: number;
  releaseDate: string;
  description: string | null;
  coverImageUrl: string | null;
}

export type UpdateGameRequest = CreateGameRequest;

export interface OrderItemResponse {
  gameId: string;
  price: number;
}

export interface OrderResponse {
  id: string;
  userId: string;
  items: OrderItemResponse[];
  totalPrice: number;
  status: 'Pending' | 'Paid' | 'Failed';
  createdAtUtc: string;
}

export interface LibraryItemResponse {
  gameId: string;
  orderId: string;
  purchasedAtUtc: string;
}

export interface OrderEventResponse {
  id: string;
  eventType: string;
  payload: string;
  occurredAtUtc: string;
}

export interface UserEventResponse {
  id: string;
  eventType: string;
  payload: string;
  occurredAtUtc: string;
}

export interface PaymentResponse {
  id: string;
  orderId: string;
  userId: string;
  price: number;
  status: 'Approved' | 'Rejected';
  gateway: string;
  requestPayload: string;
  responsePayload: string;
  processedAtUtc: string;
}

export interface NotificationResponse {
  id: string;
  type: 'Welcome' | 'PurchaseConfirmation' | 'PaymentFailed';
  userId: string;
  orderId: string | null;
  recipient: string;
  subject: string;
  body: string;
  channel: 'Console' | 'Resend';
  status: 'Pending' | 'Sent' | 'Failed';
  providerRequestPayload: string | null;
  providerResponsePayload: string | null;
  createdAtUtc: string;
  // Who processed it: the function on AWS ('lambda'), the same function on the local stand-in ('lambda-local') or
  // notifications-api itself inside the cluster ('local').
  source: 'lambda' | 'lambda-local' | 'local';
  // The service that did the processing: notifications-api for 'local', notifications-function for both Lambda variants.
  origin: 'notifications-api' | 'notifications-function';
}

export type NotificationSource = 'local' | 'lambda-local' | 'lambda';

// Whether one notification source can be listed in this installation and, if not, why (reason codes come from notifications-api).
export interface NotificationSourceStatus {
  source: NotificationSource;
  origin: 'notifications-api' | 'notifications-function';
  state: 'available' | 'disabled' | 'unreachable';
  reason: 'not-configured' | 'unreachable' | 'access-denied' | 'table-missing' | 'error' | null;
  detail: string | null;
  // True when new notifications are being written there in the current Helm mode; false means only the history is listed.
  processing: boolean;
}

export interface QuotationResponse {
  usdToBrlRate: number;
  asOf: string;
  source: string;
}

export interface PaymentCheckoutResponse {
  status: string;
  gateway: string;
  price: number;
  pixCopyPasteCode: string | null;
  pixQrCodeBase64: string | null;
}

export interface ServiceVersionResponse {
  sha: string;
  buildTime: string;
}

export interface PodResponse {
  name: string;
  application: string;
  namespace: string;
  node: string | null;
  phase: string;
  readyContainers: number;
  totalContainers: number;
  restartCount: number;
  startTimeUtc: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export type ModerationReasonCode = 'Spam' | 'Offensive' | 'OffTopic' | 'Spoiler' | 'Other';

export interface ReviewModeration {
  reasonCode: ModerationReasonCode;
  note: string | null;
  moderatedAtUtc: string;
}

export interface ReviewResponse {
  id: string;
  gameId: string;
  userId: string;
  // Resolved by users-api (first name and the initial of the last), never supplied by the client.
  authorName: string;
  rating: number;
  comment: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  // Whether the author had bought the game when the review was last saved; null = could not be checked.
  purchased: boolean | null;
  status: 'Visible' | 'Removed';
  // Only present for admins and for the review's own author.
  moderation: ReviewModeration | null;
}

export interface ReviewSummary {
  gameId: string;
  reviewCount: number;
  averageRating: number;
}

export interface UpsertReviewRequest {
  rating: number;
  comment: string | null;
}

export interface ModerateReviewRequest {
  reasonCode: ModerationReasonCode;
  note: string;
}
