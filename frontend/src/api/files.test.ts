import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorMessage, isApiError, toApiError } from '@/api/errors';
import { fileNameFromDisposition, http, resetHttp } from '@/api/http';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  resetHttp();
});

describe('downloads and uploads', () => {
  it('reads the file name from Content-Disposition, preferring filename*', () => {
    expect(fileNameFromDisposition('attachment; filename="relatorio.csv"', 'x')).toBe(
      'relatorio.csv',
    );
    expect(
      fileNameFromDisposition(
        `attachment; filename="termo.pdf"; filename*=UTF-8''termo%20n%C2%BA1.pdf`,
        'x',
      ),
    ).toBe('termo nº1.pdf');
    expect(fileNameFromDisposition(null, 'padrao.pdf')).toBe('padrao.pdf');
  });

  it('downloads a binary response with its file name', async () => {
    fetchMock.mockResolvedValue(
      new Response('a;b', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="relatorio-inventario.csv"',
        },
      }),
    );
    const file = await http.download('/relatorios/INVENTARIO', 'fallback.csv');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/relatorios/INVENTARIO');
    expect(new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers).get('Accept')).toBe(
      '*/*',
    );
    expect(file.fileName).toBe('relatorio-inventario.csv');
    expect(file.blob.size).toBe(3);
  });

  it('sends FormData as multipart without forcing the JSON content type', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":1}', { status: 200 }));
    const form = new FormData();
    form.append('signerName', 'Maria');
    await http.postForm('/emprestimos/1/assinatura-fisica', form);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(form);
    expect(new Headers(init.headers).has('Content-Type')).toBe(false);
  });
});

describe('validation errors', () => {
  it('keeps the field messages and extra properties of a ProblemDetail', async () => {
    const error = await toApiError(
      new Response(
        JSON.stringify({
          title: 'Conflito',
          status: 409,
          detail: 'Já existe beneficiário ativo com este CPF.',
          existingId: 7,
          errors: { cpf: 'CPF inválido.' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );
    expect(isApiError(error)).toBe(true);
    expect(error.fields).toEqual({ cpf: 'CPF inválido.' });
    expect(error.extras).toEqual({ existingId: 7 });
    expect(errorMessage(error)).toBe('Já existe beneficiário ativo com este CPF. CPF inválido.');
  });

  it('falls back to a generic text for unknown errors', () => {
    expect(errorMessage(new Error('x'))).toBe('Ocorreu um erro inesperado. Tente novamente.');
  });
});
