import { ApiError } from '../errors.js';

/** Returns the checked body, or throws a 400 that names every wrong field. */
export function readBody(schema, request) {
  const result = schema.safeParse(request.body);
  if (result.success) return result.data;

  const fields = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join('.') || 'body';
    fields[path] ??= issue.message; // keep the first message for each field
  }
  throw new ApiError(400, 'invalid-input', 'Some fields are not valid.', fields);
}
