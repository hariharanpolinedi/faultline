import { InputError } from '@faultline/engine';
import { ApiError } from '../errors.js';

// The names MongoDB's driver gives to errors about reaching the database.
const DATABASE_LOST = /^Mongo(ose)?(ServerSelection|Network|NotConnected|TopologyClosed)/;

/** Every error leaves the API in one shape: { error: { code, message, fields } }. */
export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    next(error);
    return;
  }
  const known = toApiError(error);
  if (known.status >= 500) console.error(error); // the details stay on the server
  const { status, code, message, fields } = known;
  response.status(status).json({ error: { code, message, fields } });
}

function toApiError(error) {
  if (error instanceof ApiError) return error;
  // The engine explains what is wrong with a system, such as calls in a circle.
  if (error instanceof InputError) return new ApiError(400, 'invalid-input', error.message);
  if (error.type === 'entity.parse.failed') {
    return new ApiError(400, 'invalid-json', 'The request body is not valid JSON.');
  }
  if (error.type === 'entity.too.large') {
    return new ApiError(413, 'too-large', 'The request body is too large.');
  }
  if (DATABASE_LOST.test(error.name)) {
    return new ApiError(503, 'database-unavailable', 'The database cannot be reached. Try again soon.');
  }
  return new ApiError(500, 'unexpected', 'Something went wrong on the server.');
}
