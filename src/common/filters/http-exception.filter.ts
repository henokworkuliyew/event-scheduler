import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const responseBody = isHttp ? exception.getResponse() : undefined;
    const message = normalizeMessage(responseBody) ?? (exception as any)?.message ?? 'Internal server error';

    // Avoid leaking secrets; log useful context.
    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.url} -> ${status} (${message})`,
        (exception as any)?.stack,
      );
    } else {
      this.logger.warn(`${req.method} ${req.url} -> ${status} (${message})`);
    }

    res.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: req.url,
      message,
    });
  }
}

function normalizeMessage(resp: unknown): string | undefined {
  if (!resp) return undefined;
  if (typeof resp === 'string') return resp;
  if (typeof resp === 'object') {
    const anyResp = resp as any;
    const msg = anyResp.message;
    if (Array.isArray(msg)) return msg.join('; ');
    if (typeof msg === 'string') return msg;
    if (typeof anyResp.error === 'string') return anyResp.error;
  }
  return undefined;
}

