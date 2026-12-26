import { ApiError } from '../errors.js';

/** Returns the checked body, or throws a 400 that names every wrong field. */
export function readBody(schema, request) {
  const result = schema.safeParse(request.body);
  if (result.success) return result.data;

  const fields = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join('.') || 'body';
    fields[path] ??= explain(issue); // keep the first message for each field
  }
  throw new ApiError(400, 'invalid-input', 'Some fields are not valid.', fields);
}

/** Says what to enter, in place of the library's technical wording. */
function explain(issue) {
  if (issue.code === 'too_small' && issue.origin !== 'array' && issue.origin !== 'string') {
    return `Enter ${issue.minimum} or more.`;
  }
  if (issue.code === 'too_big' && issue.origin !== 'array' && issue.origin !== 'string') {
    return `Enter ${issue.maximum} or less.`;
  }
  if (issue.code === 'invalid_type' && issue.format === 'safeint') return 'Enter a whole number.';
  if (issue.code === 'invalid_type' && ['number', 'int'].includes(issue.expected)) return 'Enter a number.';
  return issue.message;
}
