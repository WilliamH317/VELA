/**
 * Pure TS structured logger for Convex runtime.
 * Zero Convex imports — safe to use from any convex/ file.
 * Convex dashboard renders JSON lines natively.
 */

type LogLevel = "debug" | "info" | "warn" | "error";
type LogContext = Record<string, unknown>;

function emit(
  source: string,
  level: LogLevel,
  msg: string,
  context?: LogContext,
): void {
  const entry = {
    source,
    level,
    msg,
    timestamp: new Date().toISOString(),
    ...(context !== undefined ? { context } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function createLogger(source: string) {
  return {
    debug: (msg: string, ctx?: LogContext) => emit(source, "debug", msg, ctx),
    info: (msg: string, ctx?: LogContext) => emit(source, "info", msg, ctx),
    warn: (msg: string, ctx?: LogContext) => emit(source, "warn", msg, ctx),
    error: (msg: string, error?: unknown, ctx?: LogContext) => {
      const merged = {
        ...ctx,
        ...(error instanceof Error
          ? {
              errorName: error.name,
              errorMessage: error.message,
              stack: error.stack,
            }
          : error !== undefined
            ? { error: String(error) }
            : {}),
      };
      emit(source, "error", msg, merged);
    },
  };
}
