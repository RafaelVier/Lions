export const NETWORK_ERROR_MESSAGE = 'Não foi possível conectar ao servidor.';
export const GENERIC_ERROR_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente.';
export const FORBIDDEN_MESSAGE = 'Seu perfil não tem permissão para esta operação.';

const GATEWAY_STATUSES = [502, 503, 504];
// Campos padrão do ProblemDetail; o resto vira `extras` (ex.: existingId no 409 de CPF duplicado).
const PROBLEM_FIELDS = ['type', 'title', 'status', 'detail', 'instance', 'errors'];

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  // Erros de validação do backend (400): campo → mensagem.
  readonly fields: Record<string, string>;
  readonly extras: Record<string, unknown>;

  constructor(
    status: number,
    title: string,
    detail: string,
    fields: Record<string, string> = {},
    extras: Record<string, unknown> = {},
  ) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.fields = fields;
    this.extras = extras;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

function readFields(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const fields: Record<string, string> = {};
  for (const [key, message] of Object.entries(value)) {
    if (typeof message === 'string') fields[key] = message;
  }
  return fields;
}

export async function toApiError(res: Response): Promise<ApiError> {
  if (GATEWAY_STATUSES.includes(res.status)) {
    return new ApiError(res.status, 'Servidor indisponível', NETWORK_ERROR_MESSAGE);
  }
  try {
    const body: unknown = await res.json();
    if (body && typeof body === 'object' && 'title' in body && typeof body.title === 'string') {
      const detail = 'detail' in body && typeof body.detail === 'string' ? body.detail : undefined;
      const fields = 'errors' in body ? readFields(body.errors) : {};
      const extras: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(body)) {
        if (!PROBLEM_FIELDS.includes(key)) extras[key] = value;
      }
      return new ApiError(res.status, body.title, detail ?? body.title, fields, extras);
    }
  } catch {
    // corpo vazio ou não-JSON: cai no erro genérico
  }
  return new ApiError(res.status, 'Erro', GENERIC_ERROR_MESSAGE);
}

// Texto para a tela: detalhe do backend e, nos erros de validação, a mensagem de cada campo.
export function errorMessage(e: unknown): string {
  if (!isApiError(e)) return GENERIC_ERROR_MESSAGE;
  if (e.status === 403) return e.detail && e.detail !== e.title ? e.detail : FORBIDDEN_MESSAGE;
  const fieldMessages = Object.values(e.fields);
  if (fieldMessages.length > 0) return `${e.detail} ${fieldMessages.join(' ')}`.trim();
  return e.detail || GENERIC_ERROR_MESSAGE;
}
