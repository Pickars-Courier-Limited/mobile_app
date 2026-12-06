/** Shape of an error body returned by the Pickars API. */
export interface ApiErrorBody {
  message: string;
  attemptsLeft?: number;
  [key: string]: unknown;
}

const responseData = (error: unknown): any =>
  (error as any)?.response?.data;

/** Server error message, or the given fallback. */
export const getErrorMessage = (error: unknown, fallback: string): string =>
  responseData(error)?.message || fallback;

/** Full server error body (keeps extra fields like attemptsLeft), or { message: fallback }. */
export const getErrorBody = (error: unknown, fallback: string): ApiErrorBody => {
  const data = responseData(error);
  return data ? (data as ApiErrorBody) : { message: fallback };
};
