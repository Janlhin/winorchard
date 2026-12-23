/** An error in one line, for the log. */

/** The message and the first place in the code it came from. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const place = error.stack?.split('\n').find((line) => line.trim().startsWith('at '));
  return `${error.message} ${place?.trim() ?? ''}`.trim();
}
