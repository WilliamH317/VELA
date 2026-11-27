import * as Sentry from "@sentry/nextjs";

type LogLevel = "debug" | "info" | "warn" | "error";
type LogContext = Record<string, unknown>;

interface LogEntry {
  level: LogLevel;
  msg: string;
  timestamp: string;
  context?: LogContext;
}

function emit(level: LogLevel, msg: string, context?: LogContext): void {
  const entry: LogEntry = {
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

export const logger = {
  debug: (msg: string, context?: LogContext) => emit("debug", msg, context),
  info: (msg: string, context?: LogContext) => emit("info", msg, context),
  warn: (msg: string, context?: LogContext) => {
    emit("warn", msg, context);
    Sentry.addBreadcrumb({ level: "warning", message: msg, data: context });
  },
  error: (msg: string, error?: unknown, context?: LogContext) => {
    const merged = {
      ...context,
      ...(error instanceof Error
        ? { errorName: error.name, errorMessage: error.message }
        : error !== undefined
          ? { error: String(error) }
          : {}),
    };
    emit("error", msg, merged);
    if (error instanceof Error) {
      Sentry.captureException(error, { extra: context });
    } else {
      Sentry.captureMessage(msg, { level: "error", extra: merged });
    }
  },
};
