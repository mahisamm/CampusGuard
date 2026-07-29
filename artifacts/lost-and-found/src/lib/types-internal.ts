/** Shape of every error body the API returns. */
export interface ApiErrorBody {
  error: string;
  code?: string;
  fields?: Record<string, string>;
  traceId?: string;
  timestamp?: string;
}
