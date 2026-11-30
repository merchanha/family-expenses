import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from '@nestjs/common';
import { isApiErrorCode } from '@tandem/shared';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import type { ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter, logDetail } from './all-exceptions.filter';
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError, UnauthenticatedError } from './domain-error';

function run(exception: unknown) {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ method: 'GET', path: '/x' }) }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return { status: res.status.mock.calls[0][0] as number, body: res.json.mock.calls[0][0] };
}

describe('AllExceptionsFilter', () => {
  it.each([
    [new NotFoundError('nope', 'NOT_FOUND'), 404],
    [new ConflictError('dup', 'EMAIL_TAKEN'), 409],
    [new BusinessRuleError('rule', 'INVITE_NOT_USABLE'), 422],
    [new ForbiddenError('no', 'OWNER_ONLY'), 403],
    [new UnauthenticatedError('who', 'INVALID_CREDENTIALS'), 401],
  ])('maps domain error %p to %i with its code', (err, status) => {
    const { status: s, body } = run(err);
    expect(s).toBe(status);
    expect(body).toEqual({ statusCode: status, message: err.message, error: err.code });
  });

  it('keeps validation issues', () => {
    const { body } = run(new BadRequestException({ message: 'Validation failed', issues: [{ path: 'email', message: 'bad' }] }));
    expect(body).toEqual({
      statusCode: 400,
      message: 'Validation failed',
      error: 'VALIDATION_FAILED',
      issues: [{ path: 'email', message: 'bad' }],
    });
  });

  it('maps Prisma unique violation to 409', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'x' });
    expect(run(err)).toEqual({ status: 409, body: { statusCode: 409, message: 'Resource already exists', error: 'CONFLICT' } });
  });

  it('maps a raw-SQL unique violation (P2010/23505) to 409 without leaking names', () => {
    const err = new Prisma.PrismaClientKnownRequestError('duplicate key value violates "Category_x_key"', {
      code: 'P2010',
      clientVersion: 'x',
      meta: { code: '23505' },
    });
    expect(run(err).body).toEqual({ statusCode: 409, message: 'Resource already exists', error: 'CONFLICT' });
  });

  it('hides unknown errors behind a generic 500', () => {
    const { status, body } = run(new Error('SELECT * FROM secret'));
    expect(status).toBe(500);
    expect(body).toEqual({ statusCode: 500, message: 'Internal server error', error: 'INTERNAL_ERROR' });
  });

  it('passes HttpExceptions through with a code', () => {
    expect(run(new UnauthorizedException()).body).toMatchObject({ statusCode: 401, error: 'UNAUTHENTICATED' });
    expect(run(new ThrottlerException()).body).toMatchObject({ statusCode: 429, error: 'TOO_MANY_REQUESTS' });
    expect(run(new NotFoundException('Cannot GET /x')).body).toEqual({ statusCode: 404, message: 'Cannot GET /x', error: 'NOT_FOUND' });
    expect(run(new HttpException('teapot', 418)).body).toEqual({ statusCode: 418, message: 'teapot', error: 'BAD_REQUEST' });
  });

  it('every HttpException gets a stable ApiErrorCode, never a Nest phrase (P7, FOR-120)', () => {
    expect(run(new BadRequestException('Unexpected token')).body).toEqual({ statusCode: 400, message: 'Unexpected token', error: 'BAD_REQUEST' });
    expect(run(new ForbiddenException()).body).toMatchObject({ statusCode: 403, error: 'FORBIDDEN' });
    expect(run(new ConflictException()).body).toMatchObject({ statusCode: 409, error: 'CONFLICT' });
    expect(run(new PayloadTooLargeException()).body).toMatchObject({ statusCode: 413, error: 'BAD_REQUEST' });
    expect(run(new HttpException('down', 503)).body).toMatchObject({ statusCode: 503, error: 'INTERNAL_ERROR' });
    // Our own codes thrown from guards pass through.
    expect(run(new ForbiddenException({ message: 'Create or join a household first', error: 'HOUSEHOLD_REQUIRED' })).body).toEqual({
      statusCode: 403,
      message: 'Create or join a household first',
      error: 'HOUSEHOLD_REQUIRED',
    });
    // An unknown string in `error` is replaced by the status code's generic code.
    expect(run(new BadRequestException({ message: 'x', error: 'Something Custom' })).body.error).toBe('BAD_REQUEST');
    for (const err of [new UnauthorizedException(), new NotFoundException(), new BadRequestException(), new ThrottlerException()]) {
      expect(isApiErrorCode(run(err).body.error)).toBe(true);
    }
  });
});

describe('logDetail (FOR-99: no financial data in logs)', () => {
  it('logs only class + code for Prisma errors, whose messages can echo query arguments', () => {
    const known = new Prisma.PrismaClientKnownRequestError('Invalid `create()` { amount: "1234.50", description: "rent" }', {
      code: 'P2003',
      clientVersion: '5',
    });
    expect(logDetail(known)).toBe('PrismaClientKnownRequestError code=P2003');
    const validation = new Prisma.PrismaClientValidationError('Argument amount: "999.99" is invalid', { clientVersion: '5' });
    expect(logDetail(validation)).toBe('PrismaClientValidationError');
  });

  it('keeps the stack for other errors', () => {
    expect(logDetail(new TypeError('boom'))).toMatch(/^TypeError: boom/);
    expect(logDetail('weird')).toBe('weird');
  });
});
