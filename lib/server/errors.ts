/** An error whose message is safe and useful to show to the person using the app. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;
  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export const notFound = (what: string) => new AppError(404, "not_found", `We couldn't find that ${what}.`);
export const badInput = (message: string, field?: string) => new AppError(400, "bad_input", message, field);
export const pricesDown = () =>
  new AppError(503, "prices_unavailable", "We can't get live prices right now. Wait a minute and try again.");
