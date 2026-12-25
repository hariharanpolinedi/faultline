/** An error we expect and can explain to the person using the API. */
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = (what) => new ApiError(404, 'not-found', `This ${what} does not exist.`);
