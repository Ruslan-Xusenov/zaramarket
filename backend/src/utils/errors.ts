export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, code = 'BAD_REQUEST', details?: unknown) {
  return new AppError(400, code, message, details);
}

export function unauthorized(message = 'Avtorizatsiya talab qilinadi', code = 'UNAUTHORIZED') {
  return new AppError(401, code, message);
}

export function forbidden(message = 'Bu amal uchun ruxsat yo‘q', code = 'FORBIDDEN') {
  return new AppError(403, code, message);
}

export function notFound(message = 'Ma’lumot topilmadi', code = 'NOT_FOUND') {
  return new AppError(404, code, message);
}

export function conflict(message: string, code = 'CONFLICT') {
  return new AppError(409, code, message);
}
